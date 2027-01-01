//! Explicit, foreground-only Windows pairing. Never exposed as an HTTP/WS command.
use anyhow::{Context, Result, bail, ensure};
use std::{
    mem::size_of,
    ptr::null_mut,
    sync::atomic::{AtomicBool, Ordering},
    time::{Duration, Instant},
};
use windows_sys::{
    Win32::{
        Devices::Bluetooth::*,
        Foundation::{CloseHandle, HANDLE},
        UI::WindowsAndMessaging::*,
    },
    core::GUID,
};

use crate::server::Stop;
use sha2::{Digest, Sha256};

// USB report addresses are little endian. Compare only the digest used by
// the owner of the Bluetooth stream, never a slot number or enumeration order.
fn target_keys(addr: [u8; 6]) -> Vec<String> {
    let parts = addr
        .iter()
        .rev()
        .map(|v| format!("{v:02x}"))
        .collect::<Vec<_>>();
    [":", "-", ""]
        .iter()
        .map(|sep| {
            Sha256::digest(parts.join(sep))
                .iter()
                .map(|b| format!("{b:02x}"))
                .collect()
        })
        .collect()
}
fn verify_stream(addr: [u8; 6], stop: &Stop) -> Result<()> {
    let keys = target_keys(addr);
    let start = Instant::now();
    let mut session = None;
    let mut since = start;
    while start.elapsed() < Duration::from_secs(35) && !stop.stopped() {
        let now = stop.session(&keys);
        if now.is_none() || now != session {
            session = now;
            since = Instant::now();
        } else if since.elapsed() >= Duration::from_secs(12) {
            return Ok(());
        }
        std::thread::sleep(Duration::from_millis(150));
    }
    bail!(
        "HID etkin, ancak bu koldan 12 saniye kesintisiz veri alınamadı. USB kablosunu çıkarıp PS’ye bas."
    )
}
const HID: GUID = GUID::from_u128(0x00001124_0000_1000_8000_00805f9b34fb);
struct Radio {
    handle: HANDLE,
    incoming: bool,
    visible: bool,
}
impl Radio {
    fn one() -> Result<Self> {
        let mut h = null_mut();
        // SAFETY: Windows writes to initialized handles. Enumeration always closes its search handle.
        unsafe {
            let params = BLUETOOTH_FIND_RADIO_PARAMS {
                dwSize: size_of::<BLUETOOTH_FIND_RADIO_PARAMS>() as u32,
            };
            let iter = BluetoothFindFirstRadio(&params, &mut h);
            ensure!(!iter.is_null(), "Bluetooth adaptörü bulunamadı.");
            let mut extra = null_mut();
            let ambiguous = BluetoothFindNextRadio(iter, &mut extra) != 0;
            BluetoothFindRadioClose(iter);
            if ambiguous {
                CloseHandle(extra);
                CloseHandle(h);
                bail!("Birden çok Bluetooth adaptörü var. Kola yazılmadı.")
            }
        }
        Ok(Self {
            handle: h,
            incoming: false,
            visible: false,
        })
    }
    fn host(&self) -> Result<[u8; 6]> {
        let mut info = BLUETOOTH_RADIO_INFO {
            dwSize: size_of::<BLUETOOTH_RADIO_INFO>() as u32,
            ..Default::default()
        };
        unsafe {
            ensure!(
                BluetoothGetRadioInfo(self.handle, &mut info) == 0,
                "Adaptör okunamadı."
            );
            let host = info.address.Anonymous.rgBytes;
            ensure!(host != [0; 6], "Adaptör adresi geçersiz.");
            Ok(host)
        }
    }
    fn enable(&mut self) -> Result<()> {
        unsafe {
            if BluetoothIsConnectable(self.handle) == 0 {
                ensure!(
                    BluetoothEnableIncomingConnections(self.handle, 1) != 0,
                    "Gelen Bluetooth bağlantıları açılamadı."
                );
                self.incoming = true;
            }
            if BluetoothIsDiscoverable(self.handle) == 0 {
                ensure!(
                    BluetoothEnableDiscovery(self.handle, 1) != 0,
                    "Bluetooth görünürlüğü açılamadı."
                );
                self.visible = true;
            }
        }
        Ok(())
    }
    fn restore(&mut self) -> Result<()> {
        unsafe {
            if self.visible && BluetoothEnableDiscovery(self.handle, 0) != 0 {
                self.visible = false;
            }
            if self.incoming && BluetoothEnableIncomingConnections(self.handle, 0) != 0 {
                self.incoming = false;
            }
        }
        ensure!(
            !self.visible && !self.incoming,
            "Geçici Bluetooth ayarı geri alınamadı. Windows ayarlarını kontrol et."
        );
        Ok(())
    }
    fn target(&self, id: [u8; 6], inquiry: bool) -> Option<BLUETOOTH_DEVICE_INFO> {
        let mut device = BLUETOOTH_DEVICE_INFO {
            dwSize: size_of::<BLUETOOTH_DEVICE_INFO>() as u32,
            ..Default::default()
        };
        let params = BLUETOOTH_DEVICE_SEARCH_PARAMS {
            dwSize: size_of::<BLUETOOTH_DEVICE_SEARCH_PARAMS>() as u32,
            fReturnAuthenticated: 1,
            fReturnRemembered: 1,
            fReturnUnknown: 1,
            fReturnConnected: 1,
            fIssueInquiry: i32::from(inquiry),
            cTimeoutMultiplier: 1,
            hRadio: self.handle,
        };
        // SAFETY: exact USB-derived address match. No operations on other Bluetooth devices.
        unsafe {
            let finder = BluetoothFindFirstDevice(&params, &mut device);
            if finder.is_null() {
                return None;
            }
            let result = loop {
                if device.Address.Anonymous.rgBytes == id {
                    break Some(device);
                }
                if BluetoothFindNextDevice(finder, &mut device) == 0 {
                    break None;
                }
            };
            BluetoothFindDeviceClose(finder);
            result
        }
    }
    fn connect(&self, id: [u8; 6], stop: &Stop) -> Result<()> {
        let start = Instant::now();
        let mut next_inquiry = start;
        while start.elapsed() < Duration::from_secs(75) && !stop.stopped() {
            // Prefer cached status over another blocking radio inquiry.
            let mut target = self.target(id, false);
            if target.is_none_or(|d| d.fConnected == 0) && Instant::now() >= next_inquiry {
                target = self.target(id, true);
                next_inquiry = Instant::now() + Duration::from_secs(3);
            }
            if stop.stopped() {
                break;
            }
            if let Some(device) = target
                && device.fConnected != 0
            {
                let mut services = [GUID::from_u128(0); 32];
                let mut count = services.len() as u32;
                unsafe {
                    let status = BluetoothEnumerateInstalledServices(
                        self.handle,
                        &device,
                        &mut count,
                        services.as_mut_ptr(),
                    );
                    if status == 0
                        && services.iter().take(count as usize).any(|v| {
                            v.data1 == HID.data1
                                && v.data2 == HID.data2
                                && v.data3 == HID.data3
                                && v.data4 == HID.data4
                        })
                    {
                        return Ok(());
                    }
                    if status == 0 && BluetoothSetServiceState(self.handle, &device, &HID, 1) == 0 {
                        return Ok(());
                    }
                }
            }
            std::thread::sleep(Duration::from_millis(250));
        }
        bail!("Canlı HID bağlantısı henüz doğrulanamadı. Kolu şarj edip tekrar dene.")
    }
}
impl Drop for Radio {
    fn drop(&mut self) {
        let _ = self.restore();
        unsafe {
            CloseHandle(self.handle);
        }
    }
}

fn report(device: &hidapi::HidDevice) -> Result<[u8; 16]> {
    let mut buf = [0; 16];
    buf[0] = 4;
    ensure!(
        device.get_feature_report(&mut buf)? == 16 && buf[0] == 4 && buf[1..7] != [0; 6],
        "Kolun USB raporu okunamadı."
    );
    Ok(buf)
}
fn dialog(text: &str, flags: u32) -> i32 {
    let text: Vec<u16> = text.encode_utf16().chain([0]).collect();
    let title: Vec<u16> = "Move Studio · Bluetooth"
        .encode_utf16()
        .chain([0])
        .collect();
    unsafe {
        MessageBoxW(
            null_mut(),
            text.as_ptr(),
            title.as_ptr(),
            flags | MB_SETFOREGROUND,
        )
    }
}
fn pair(stop: &Stop) -> Result<()> {
    let mut radio = Radio::one()?;
    let host = radio.host()?;
    let usb = hidapi::HidApi::new()?;
    let mut matches = usb.device_list().filter(|d| {
        d.vendor_id() == 0x054c
            && d.product_id() == 0x03d5
            && d.usage_page() == 0xff02
            && d.path()
                .to_bytes()
                .to_ascii_lowercase()
                .windows(17)
                .any(|w| w == b"vid_054c&pid_03d5")
    });
    let target = matches
        .next()
        .context("Tek bir ZCM1 kolunu Mini-USB veri kablosuyla bağla.")?;
    ensure!(
        matches.next().is_none(),
        "Sadece bir USB kolu bağlı olmalı."
    );
    let device = target.open_device(&usb)?;
    let before = report(&device)?;
    if dialog(
        "Bağlı USB kolunun Bluetooth hedefi bu PC olacak. Önceki bilgisayarda yeniden eşleştirmen gerekebilir. Eşleştirme sırasında PC kısa süre görünür olabilir. Devam edilsin mi?",
        MB_YESNO | MB_DEFBUTTON2,
    ) != IDYES
        || stop.stopped()
    {
        return Ok(());
    }
    ensure!(
        Radio::one()?.host()? == host && report(&device)? == before,
        "Cihaz seçimi değişti. Yeniden dene."
    );
    if before[10..] != host {
        let mut req = [0u8; 23];
        req[0] = 5;
        req[1..7].copy_from_slice(&host);
        device.send_feature_report(&req)?;
    }
    let after = report(&device)?;
    ensure!(
        after[1..7] == before[1..7] && after[10..] == host,
        "USB eşleştirme doğrulanamadı."
    );
    let addr = after[1..7].try_into()?;
    drop(device);
    if dialog(
        "USB hedefi doğrulandı. Kabloyu çıkar. Tamam’a bastıktan sonra PS’ye iki saniyede bir kısa bas. Işık sabitlenince dur.",
        MB_OKCANCEL,
    ) != IDOK
        || stop.stopped()
    {
        return Ok(());
    }
    radio.enable()?;
    let result = radio.connect(addr, stop);
    radio.restore()?;
    result?;
    verify_stream(addr, stop)?;
    if !stop.stopped() {
        dialog(
            "Bu koldan Bluetooth üzerinden 12 saniye boyunca canlı veri alındı.",
            MB_OK,
        );
    }
    Ok(())
}
static BUSY: AtomicBool = AtomicBool::new(false);
pub fn start(stop: Stop) -> Option<std::thread::JoinHandle<()>> {
    if BUSY.swap(true, Ordering::AcqRel) {
        return None;
    }
    Some(std::thread::spawn(move || {
        if let Err(e) = pair(&stop)
            && !stop.stopped()
        {
            dialog(&e.to_string(), MB_OK | MB_ICONWARNING);
        }
        BUSY.store(false, Ordering::Release);
    }))
}
pub fn show_error(message: &str) {
    dialog(message, MB_OK | MB_ICONWARNING);
}
