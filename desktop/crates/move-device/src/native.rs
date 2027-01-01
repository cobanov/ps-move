//! Only this module crosses the C boundary. Signatures follow 4.0.12/include/psmove.h.
use super::pressed;
use anyhow::{Context, Result, ensure};
#[cfg(target_os = "macos")]
use libloading::os::unix::{Library, RTLD_LOCAL, RTLD_NOW};
#[cfg(windows)]
use libloading::os::windows::{LOAD_LIBRARY_SEARCH_SYSTEM32, Library};
use sha2::{Digest, Sha256};
use std::{
    ffi::c_void,
    fs::File,
    io::{BufWriter, Write},
    net::TcpListener,
    path::Path,
    ptr::NonNull,
    time::{Duration, Instant},
};

#[cfg(windows)]
const SDK: &str = "psmoveapi-4.0.12-windows-msvc2017-x64";
const STALE: Duration = Duration::from_millis(250);
#[cfg(windows)]
const DLL_SHA256: &str = "b0cf9d566d35d7adf4cdd08829d1ba89b2a8462cf695e3a7456a56d90b2427b7";
const PROJECT: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../../..");
type Handle = *mut c_void;
type Sensor = unsafe extern "C" fn(Handle, i32, *mut f32, *mut f32, *mut f32);
type Property = unsafe extern "C" fn(Handle) -> i32;

type Raw = unsafe extern "C" fn(Handle, *mut i32, *mut i32, *mut i32);
mod hub;
pub use hub::run;
struct Api {
    serial: unsafe extern "C" fn(Handle) -> *mut i8,
    release: unsafe extern "C" fn(*mut i8),
    battery: Property,
    mag: Raw,
    acc_raw: Raw,
    gyro_raw: Raw,
    led: unsafe extern "C" fn(Handle, u8, u8, u8),
    rumble: unsafe extern "C" fn(Handle, u8),
    write: Property,
    count: unsafe extern "C" fn() -> i32,
    connect: unsafe extern "C" fn(i32) -> Handle,
    disconnect: unsafe extern "C" fn(Handle),
    model: Property,
    link: Property,
    poll: Property,
    calibrated: Property,
    trigger: unsafe extern "C" fn(Handle) -> u8,
    buttons: unsafe extern "C" fn(Handle) -> u32,
    accel: Sensor,
    gyro: Sensor,
    _library: Library,
}

#[cfg(target_os = "macos")]
pub fn verified_sdk() -> Result<(std::path::PathBuf, File)> {
    let exe = std::env::current_exe()?;
    let dir = exe.parent().context("No executable directory")?;
    let file = if dir.ends_with("Contents/MacOS") {
        dir.join("../Frameworks/libpsmoveapi.dylib")
    } else {
        dir.join("libpsmoveapi.dylib")
    };
    let expected = option_env!("MOVE_MAC_SDK_SHA256")
        .context("Run desktop/Prepare-macOS.sh before building the native app")?;
    let mut input = File::open(&file).context("PS Move API arm64 library missing")?;
    let mut bytes = Vec::new();
    std::io::Read::read_to_end(&mut input, &mut bytes)?;
    ensure!(
        Sha256::digest(&bytes)
            .iter()
            .map(|b| format!("{b:02x}"))
            .collect::<String>()
            == expected,
        "Unexpected macOS SDK digest"
    );
    Ok((file, input))
}

// Keep the verified file locked through LoadLibrary on Windows.
#[cfg(windows)]
pub fn verified_sdk() -> Result<(std::path::PathBuf, File)> {
    let beside = std::env::current_exe()?.with_file_name("psmoveapi.dll");
    let file = if beside.is_file() {
        beside
    } else {
        ensure!(
            cfg!(debug_assertions),
            "psmoveapi.dll missing beside Move Studio"
        );
        Path::new(PROJECT)
            .join("vendor")
            .join(SDK)
            .join(SDK)
            .join("lib/psmoveapi.dll")
    };
    // Keep a read handle open without write/delete sharing while checking and loading.
    use std::os::windows::fs::OpenOptionsExt;
    let mut input = File::options()
        .read(true)
        .share_mode(1)
        .open(&file)
        .context("Install the verified 4.0.12 Windows x64 SDK in vendor first")?;
    let mut bytes = Vec::new();
    std::io::Read::read_to_end(&mut input, &mut bytes)?;
    let digest: String = Sha256::digest(&bytes)
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect();
    ensure!(digest == DLL_SHA256, "DLL digest mismatch");
    Ok((file, input))
}
pub fn check_linkage() -> Result<()> {
    Api::resolve(false).map(drop)
}
impl Api {
    fn load() -> Result<Self> {
        Self::resolve(true)
    }
    fn resolve(initialize: bool) -> Result<Self> {
        let (file, _pin) = verified_sdk()?;
        // SAFETY: verified native image, absolute path, system dependencies only. The library
        // outlives all function pointers and every Wand borrows Api for its entire lifetime.
        unsafe {
            #[cfg(target_os = "macos")]
            let lib = Library::open(Some(file.canonicalize()?), RTLD_NOW | RTLD_LOCAL)
                .context("PS Move API arm64 yüklenemedi")?;
            #[cfg(windows)]
            let lib = Library::load_with_flags(file.canonicalize()?, LOAD_LIBRARY_SEARCH_SYSTEM32)
                .context(
                    "PS Move API yüklenemedi. Windows x64 Visual C++ çalışma zamanını kontrol et.",
                )?;
            let init = *lib.get::<unsafe extern "C" fn(i32) -> i32>(b"psmove_init")?;
            let local = *lib.get::<unsafe extern "C" fn(i32)>(b"psmove_set_remote_config")?;
            let api = Self {
                serial: *lib.get(b"psmove_get_serial")?,
                release: *lib.get(b"psmove_free_mem")?,
                led: *lib.get(b"psmove_set_leds")?,
                rumble: *lib.get(b"psmove_set_rumble")?,
                write: *lib.get(b"psmove_update_leds")?,
                battery: *lib.get(b"psmove_get_battery")?,
                mag: *lib.get(b"psmove_get_magnetometer")?,
                acc_raw: *lib.get(b"psmove_get_accelerometer")?,
                gyro_raw: *lib.get(b"psmove_get_gyroscope")?,
                count: *lib.get(b"psmove_count_connected")?,
                connect: *lib.get(b"psmove_connect_by_id")?,
                disconnect: *lib.get(b"psmove_disconnect")?,
                model: *lib.get(b"psmove_get_model")?,
                link: *lib.get(b"psmove_connection_type")?,
                poll: *lib.get(b"psmove_poll")?,
                calibrated: *lib.get(b"psmove_has_calibration")?,
                trigger: *lib.get(b"psmove_get_trigger")?,
                buttons: *lib.get(b"psmove_get_buttons")?,
                accel: *lib.get(b"psmove_get_accelerometer_frame")?,
                gyro: *lib.get(b"psmove_get_gyroscope_frame")?,
                _library: lib,
            };
            if initialize {
                ensure!(init(0x04000c) != 0, "PS Move API version mismatch");
                local(1); // PSMove_OnlyLocal
            }
            Ok(api)
        }
    }

    fn device(&self, index: i32) -> Option<Wand<'_>> {
        // SAFETY: only call after initialization. Every handle has a single owner.
        let handle = NonNull::new(unsafe { (self.connect)(index) })?;
        let mut wand = Wand {
            api: self,
            handle,
            index,
            calibrated: false,
            stats: Stats::default(),
        };
        wand.calibrated = unsafe { (self.calibrated)(wand.ptr()) != 0 };
        Some(wand)
    }
    fn open(&self) -> Result<Vec<Wand<'_>>> {
        let mut devices = Vec::new();
        // SAFETY: enumeration follows initialization. Each successful connect is
        // owned immediately, including when the device is USB-only or unsupported.
        for index in 0..unsafe { (self.count)() } {
            let Some(handle) = NonNull::new(unsafe { (self.connect)(index) }) else {
                eprintln!("Device {index} unavailable");
                continue;
            };
            let mut wand = Wand {
                api: self,
                handle,
                index,
                calibrated: false,
                stats: Stats::default(),
            };
            let (model, link) = unsafe { ((self.model)(wand.ptr()), (self.link)(wand.ptr())) };
            println!(
                "Device {index} {} {}",
                match model {
                    1 => "ZCM1",
                    2 => "ZCM2",
                    _ => "unknown model",
                },
                match link {
                    0 => "Bluetooth",
                    1 => "USB preview",
                    _ => "unknown link",
                }
            );
            if link == 0 && model == 1 {
                wand.calibrated = unsafe { (self.calibrated)(wand.ptr()) != 0 };
                devices.push(wand);
            }
        }
        ensure!(!devices.is_empty(), "No Bluetooth ZCM1 available");
        Ok(devices)
    }
}

struct Wand<'a> {
    api: &'a Api,
    handle: NonNull<c_void>,
    index: i32,
    calibrated: bool,
    stats: Stats,
}

impl Drop for Wand<'_> {
    fn drop(&mut self) {
        // SAFETY: exactly one owner, and the library is still loaded.
        unsafe { (self.api.disconnect)(self.ptr()) };
    }
}

#[derive(Default)]
struct Stats {
    first: Option<Duration>,
    last: Duration,
    prev_seq: Option<u8>,
    repeats: u64,
    jumps: u64,
    breaks: u64,
    reports: u64,
    trigger: u8,
    buttons: u32,
}

impl Stats {
    fn add(&mut self, t: Duration, seq: u8, trigger: u8, buttons: u32) {
        // A four-bit counter is ambiguous across a disconnected session.
        if self.prev_seq.is_some() && t.saturating_sub(self.last) >= STALE {
            self.prev_seq = None;
            self.breaks += 1;
        }
        if let Some(prev) = self.prev_seq {
            match seq.wrapping_sub(prev) & 15 {
                0 => self.repeats += 1,
                1 => (),
                _ => self.jumps += 1,
            }
        }
        self.prev_seq = Some(seq);
        self.first.get_or_insert(t);
        self.last = t;
        self.reports += 1;
        self.trigger = trigger;
        self.buttons = buttons;
    }

    fn rate(&self) -> Option<f64> {
        let span = (self.last - self.first?).as_secs_f64();
        (span > 0.).then(|| (self.reports - 1) as f64 / span)
    }
}

impl Wand<'_> {
    fn ptr(&self) -> Handle {
        self.handle.as_ptr()
    }

    fn sample(&self, sensor: Sensor, half: i32) -> Result<[f32; 3]> {
        let mut out = [f32::NAN; 3];
        // SAFETY: calibrated ZCM1 with a fresh report, three distinct writable floats.
        let [x, y, z] = &mut out;
        unsafe { sensor(self.ptr(), half, x, y, z) };
        ensure!(out.iter().all(|v| v.is_finite()), "Invalid IMU half");
        Ok(out)
    }

    fn poll(&mut self, start: Instant, csv: &mut Option<BufWriter<File>>) -> Result<bool> {
        let handle = self.ptr();
        // SAFETY: handle is owned, connected over Bluetooth and polled on one thread.
        let result = unsafe { (self.api.poll)(handle) };
        if result == 0 {
            return Ok(false);
        }
        ensure!((1..=16).contains(&result), "Unexpected poll result");
        let now = start.elapsed();
        let seq = (result - 1) as u8;
        let (trigger, buttons) =
            unsafe { ((self.api.trigger)(handle), (self.api.buttons)(handle)) };
        self.stats.add(now, seq, trigger, buttons);
        if let Some(writer) = csv {
            write!(
                writer,
                "{},{},{},{},{}",
                self.index,
                now.as_nanos(),
                seq,
                buttons,
                trigger
            )?;
            for half in 0..=1 {
                for sensor in [self.api.accel, self.api.gyro] {
                    for value in self.sample(sensor, half)? {
                        write!(writer, ",{}", f64::from(value))?;
                    }
                }
            }
            writeln!(writer)?;
        }
        Ok(true)
    }

    fn show(&self, now: Duration) {
        let stats = &self.stats;
        print!("Device {} ", self.index);
        match stats.rate() {
            Some(rate) if now.saturating_sub(stats.last) < Duration::from_millis(250) => {
                let buttons = pressed(|_, bit| stats.buttons & (1 << bit) != 0);
                println!(
                    "{rate:.2} Hz trigger={} buttons={buttons} reports={} seq_jumps={} repeats={}",
                    stats.trigger, stats.reports, stats.jumps, stats.repeats
                );
            }
            _ => println!("waiting for fresh reports"),
        }
    }
}

pub fn check() -> Result<()> {
    let _api = Api::load()?;
    println!(
        "Verified PS Move API 4.0.12 {}, digest, version and symbols. No HID devices opened.",
        std::env::consts::ARCH
    );
    Ok(())
}

pub fn read(duration: Duration, path: Option<&Path>) -> Result<()> {
    // Reserve the existing bridge's loopback port for this short test. No requests are accepted.
    let _guard = TcpListener::bind("127.0.0.1:8765")
        .context("Direct read refused: Studio or another probe owns port 8765. Use bridge mode.")?;
    let api = Api::load()?;
    let mut devices = api.open()?;
    let mut csv = if let Some(path) = path {
        ensure!(
            devices.iter().all(|w| w.calibrated),
            "Recording needs calibrated IMU data"
        );
        ensure!(
            path.is_absolute() && path.to_string_lossy().ends_with(".imu.csv"),
            "Use an absolute path ending in .imu.csv"
        );
        let folder = path
            .parent()
            .context("Missing output directory")?
            .canonicalize()?;
        ensure!(
            !folder.starts_with(Path::new(PROJECT).canonicalize()?),
            "Keep captures outside the repository"
        );
        let mut writer = BufWriter::new(File::create_new(path)?);
        writeln!(
            writer,
            "device,ns,seq,buttons,trigger,ax0,ay0,az0,gx0,gy0,gz0,ax1,ay1,az1,gx1,gy1,gz1"
        )?;
        Some(writer)
    } else {
        None
    };
    let start = Instant::now();
    let mut next = Duration::from_secs(1);
    while start.elapsed() < duration {
        let mut active = false;
        for wand in &mut devices {
            active |= wand.poll(start, &mut csv)?;
        }
        let now = start.elapsed();
        if now >= next && next < duration {
            for wand in &devices {
                wand.show(now);
            }
            next += Duration::from_secs(1);
        }
        if !active {
            std::thread::sleep(Duration::from_millis(1));
        }
    }
    if let Some(writer) = csv.as_mut() {
        writer.flush()?;
    }
    for wand in &devices {
        wand.show(start.elapsed());
    }
    ensure!(
        devices.iter().all(|w| w.stats.rate().is_some()
            && start.elapsed().saturating_sub(w.stats.last) < Duration::from_millis(250)),
        "Missing or stale Bluetooth reports"
    );
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn wrap_repeat_and_jump_are_distinct() {
        let mut stats = Stats::default();
        assert_eq!(stats.rate(), None);
        for (i, seq) in [14, 15, 0, 0, 3].into_iter().enumerate() {
            stats.add(Duration::from_millis(10 * i as u64), seq, 0, 0);
        }
        assert_eq!((stats.jumps, stats.repeats), (1, 1));
        assert_eq!(stats.rate(), Some(100.0));
        stats.add(Duration::from_millis(290), 9, 0, 0);
        assert_eq!((stats.breaks, stats.jumps, stats.repeats), (1, 1, 1));
    }
}
