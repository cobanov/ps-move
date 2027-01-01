use super::*;
use crate::{
    BUTTONS,
    optical::Camera,
    osc::{self, Outlet},
    power::Power,
    profile::{self, Settings},
    server::{Command, Preview, Stop},
};
use move_motion::Tracker;
use serde_json::{Value, json};
use std::{
    collections::{BTreeMap, VecDeque},
    ffi::CStr,
};
use tokio::sync::{mpsc, watch};

struct Device<'a> {
    wand: Wand<'a>,
    id: usize,
    bt: bool,
    key: String,
    opened: f64,
    data: Value,
    filter: Tracker,
    power: Power,
    window: VecDeque<f64>,
    hz: f64,
    presses: [u32; 9],
    prior: u32,
    color: [u8; 3],
    until: f64,
    written: Option<([u8; 3], bool)>,
    next: f64,
    output: &'static str,
}
impl Wand<'_> {
    fn key(&self) -> Option<String> {
        // SAFETY: serial is an owned NUL-terminated string released by the same SDK.
        unsafe {
            let p = (self.api.serial)(self.ptr());
            if p.is_null() {
                return None;
            }
            let serial = CStr::from_ptr(p).to_bytes().to_ascii_lowercase();
            (self.api.release)(p);
            if serial.is_empty() {
                return None;
            }
            Some(
                Sha256::digest(&serial)
                    .iter()
                    .map(|b| format!("{b:02x}"))
                    .collect(),
            )
        }
    }
    fn raw(&self, f: Raw) -> [i32; 3] {
        let mut out = [0; 3];
        let [x, y, z] = &mut out;
        unsafe { f(self.ptr(), x, y, z) };
        out
    }
    fn drive(&self, [r, g, b]: [u8; 3], pulse: bool) -> i32 {
        unsafe {
            (self.api.led)(self.ptr(), r, g, b);
            (self.api.rumble)(self.ptr(), if pulse { 170 } else { 0 });
            (self.api.write)(self.ptr())
        }
    }
}
impl Drop for Device<'_> {
    fn drop(&mut self) {
        if self.written.is_some() {
            for _ in 0..4 {
                if self.wand.drive([0; 3], false) != 2 {
                    break;
                }
                std::thread::sleep(Duration::from_millis(10));
            }
        }
    }
}
fn battery(v: i32) -> &'static str {
    match v {
        0 => "<20%",
        1 => "20–39%",
        2 => "40–59%",
        3 => "60–79%",
        4 => "80–99%",
        5 => "100%",
        238 => "Charging",
        239 => "Full",
        _ => "Unknown",
    }
}
impl<'a> Device<'a> {
    fn new(wand: Wand<'a>, id: usize, bt: bool, key: String, t: f64) -> Self {
        Self {
            wand,
            id,
            bt,
            key,
            opened: t,
            data: Value::Null,
            filter: Tracker::default(),
            power: Power::default(),
            window: VecDeque::new(),
            hz: 0.,
            presses: [0; 9],
            prior: 0,
            color: if !bt {
                [0; 3]
            } else if id == 0 {
                [59, 213, 238]
            } else {
                [255, 126, 87]
            },
            until: 0.,
            written: None,
            next: 0.,
            output: "Pending",
        }
    }
    fn live(&self, t: f64) -> bool {
        self.bt
            && self
                .window
                .back()
                .is_some_and(|s| t - s < STALE.as_secs_f64())
    }
    fn light(&self, eye: bool) -> [u8; 3] {
        if self.power.idle {
            [0; 3]
        } else if eye && self.bt {
            if self.id == 0 {
                [0, 255, 208]
            } else {
                [255, 0, 123]
            }
        } else {
            self.color
        }
    }
    fn output(&mut self, t: f64, eye: bool) -> Result<()> {
        if self.output == "Write failed" && t < self.next {
            anyhow::bail!("Controller write failed");
        }
        let desired = (self.light(eye), t < self.until);
        if self.written != Some(desired) || t >= self.next {
            let code = self.wand.drive(desired.0, desired.1);
            if code == 2 && self.written == Some(desired) && self.output == "Write OK" {
                self.next = t + 1.;
                return Ok(());
            }
            if code != 1 {
                self.output = "Write failed";
                // Never mark a failed packet as applied. Retry motor shutdown promptly.
                self.next = t + 0.04;
                anyhow::bail!(if code == 2 {
                    "Update deferred by device"
                } else {
                    "Controller write failed"
                });
            }
            self.output = "Write OK";
            self.next = t + 1.;
            self.written = Some(desired);
        }
        Ok(())
    }
    fn poll(
        &mut self,
        start: Instant,
        delay: u64,
        camera: &Camera,
        out: &mut Outlet,
    ) -> Result<bool> {
        if !self.bt || !self.wand.poll(start, &mut None)? {
            return Ok(false);
        }
        let w = &self.wand;
        let s = &w.stats;
        let t = s.last.as_secs_f64();
        let buttons = s.buttons;
        if self
            .window
            .back()
            .is_some_and(|p| t - p >= STALE.as_secs_f64())
        {
            self.filter = Tracker::default();
            self.power.wake();
            self.window.clear();
            self.opened = t;
            self.presses.fill(0);
            self.prior = buttons;
            self.until = 0.;
        }
        let trigger = s.trigger;
        let bat = unsafe { (w.api.battery)(w.ptr()) };
        let mut down = json!({});
        let mut presses = json!({});
        for (i, (name, bit)) in BUTTONS.iter().enumerate() {
            let mask = 1 << bit;
            if (buttons & !self.prior) & mask != 0 {
                self.presses[i] += 1
            }
            down[*name] = json!(i32::from(buttons & mask != 0));
            presses[*name] = json!(self.presses[i]);
        }
        self.prior = buttons;
        self.window.push_back(t);
        while t - self.window[0] > 1. {
            self.window.pop_front();
        }
        let span = t - self.window[0];
        self.hz = if span > 0.3 {
            ((self.window.len() - 1) as f64 / span * 10.).round() / 10.
        } else {
            0.
        };
        let mut data = json!({"timestamp":t,"session":self.opened,"presses":presses,"frame":s.reports,"buttons":down,"trigger":trigger,"battery":bat,"batteryText":battery(bat),"mag":w.raw(w.api.mag),"quat":null,"tracking":null,"seq":s.prev_seq});
        if w.calibrated {
            let mut halves = [[[0.; 3]; 2]; 2];
            for (i, half) in halves.iter_mut().enumerate() {
                *half = [
                    w.sample(w.api.accel, i as i32)?.map(f64::from),
                    w.sample(w.api.gyro, i as i32)?.map(f64::from),
                ];
            }
            let q = self.filter.update(t, s.prev_seq.unwrap(), halves, buttons);
            ensure!(q.iter().all(|x| x.is_finite()), "Non-finite orientation");
            self.power.update(
                t,
                halves[1][0],
                self.filter.still,
                buttons != 0 || trigger > 32,
                delay,
            );
            data["accel"] = json!(halves[1][0]);
            data["gyro"] = json!(halves[1][1]);
            data["quat"] = json!(q);
            data["tracking"] = json!({"ready":self.filter.ready,"still":self.filter.still,"biasDps":self.filter.bias,"mode":if self.filter.pose{"pose"}else{"heading"},"centers":self.filter.centers});
        } else {
            data["accel"] = json!(w.raw(w.api.acc_raw));
            data["gyro"] = json!(w.raw(w.api.gyro_raw));
        }
        data["idle"] = json!(self.power.idle);
        if !self.power.idle {
            data["optical"] = camera.point(self.id, t);
        }
        out.send(self.id, &osc::frame(&data, w.calibrated, self.hz));
        self.data = data;
        Ok(true)
    }
    fn snapshot(&self, t: f64, eye: bool) -> Value {
        let live = self.live(t);
        let [r, g, b] = self.light(eye);
        let mut data = if live { self.data.clone() } else { Value::Null };
        if data["optical"]["timestamp"]
            .as_f64()
            .is_some_and(|s| !eye || t - s > 0.1)
        {
            data["optical"] = Value::Null;
        }
        let intervals = if live && self.window.len() > 2 {
            let mut dt = self
                .window
                .iter()
                .zip(self.window.iter().skip(1))
                .map(|(a, b)| (b - a) * 1000.)
                .collect::<Vec<_>>();
            dt.sort_by(f64::total_cmp);
            let n = dt.len();
            json!({"medianMs":(dt[(n-1)/2]+dt[n/2])*0.5,"p95Ms":dt[(95*n).div_ceil(100)-1],"maxMs":dt[n-1]})
        } else {
            Value::Null
        };
        json!({"id":self.id,"model":"ZCM1","link":if self.bt{"Bluetooth"}else{"USB"},"calibrated":self.wand.calibrated,
 "data":data,"frames":self.wand.stats.reports,"hz":if live{self.hz}else{0.},"color":format!("#{r:02x}{g:02x}{b:02x}"),"output":self.output,"idle":self.power.idle,"pulse":self.until>t,
 "stats":{"intervals":intervals,"sequenceJumps":self.wand.stats.jumps,"repeats":self.wand.stats.repeats,"streamBreaks":self.wand.stats.breaks}})
    }
}
type Devices<'a> = BTreeMap<usize, Device<'a>>;
fn scan<'a>(
    api: &'a Api,
    devices: &mut Devices<'a>,
    settings: &mut Settings,
    t: f64,
    out: &mut Outlet,
) -> Result<()> {
    // Preserve healthy handles when another device connects or drops.
    let count = unsafe { (api.count)() };
    let mut seen_usb = std::collections::BTreeSet::new();
    devices.retain(|&id, d| {
        let keep = if d.bt {
            // Stop showing data after 250 ms. Give the existing handle a short
            // window to recover before closing it. Errors force a fresh open.
            d.window
                .back()
                .map_or(t - d.opened < 2., |last| t - last < 1.)
        } else {
            d.wand.index < count
        };
        if !keep {
            out.status(id, false, false)
        }
        keep
    });
    for index in 0..count {
        if devices.values().any(|d| d.wand.index == index && d.live(t))
            && count == devices.len() as i32
        {
            continue;
        }
        let Some(wand) = api.device(index) else {
            continue;
        };
        let (model, link) = unsafe { ((api.model)(wand.ptr()), (api.link)(wand.ptr())) };
        if model != 1 || !matches!(link, 0 | 1) {
            continue;
        }
        let Some(key) = wand.key() else { continue };
        let id = settings.slot(key.clone())?;
        if link == 1 {
            seen_usb.insert(id);
        }
        if let Some(d) = devices.get_mut(&id)
            && d.key == key
            && (d.bt || link == 1)
        {
            if d.bt == (link == 0) {
                d.wand.index = index;
            }
            continue;
        }
        devices.insert(id, Device::new(wand, id, link == 0, key, t));
    }
    devices.retain(|&id, d| {
        if d.bt || seen_usb.contains(&id) {
            return true;
        }
        out.status(id, false, false);
        false
    });
    Ok(())
}
fn command(
    v: &Value,
    settings: &mut Settings,
    devices: &mut Devices,
    camera: &mut Camera,
    out: &mut Outlet,
    t: f64,
) -> Result<()> {
    let op = v["action"].as_str().unwrap_or("");
    let val = &v["value"];
    if op == "oscPort" {
        let port = val
            .as_u64()
            .and_then(|p| u16::try_from(p).ok())
            .filter(|p| *p > 0)
            .context("Expected a UDP port from 1 to 65535")?;
        if port != out.port {
            profile::save(".osc.json", val)?;
            for &id in devices.keys() {
                out.status(id, false, false)
            }
            settings.port = port;
            out.port = port;
        }
        return Ok(());
    }
    if op == "importProfile" {
        ensure!(
            !camera.enabled(),
            "Turn off PS Eye before importing settings"
        );
        let keys: Vec<_> = devices.values().map(|d| d.key.as_str()).collect();
        let imported = profile::import_selected(val, &keys)?;
        // Reassign on the device thread. Never expose a transient identity to clients.
        for (old, mut d) in std::mem::take(devices) {
            out.status(old, false, false);
            d.id = imported.slots[&d.key];
            d.power.wake();
            d.opened = t;
            d.data = Value::Null;
            d.window.clear();
            devices.insert(d.id, d);
        }
        camera.restore_scale(&imported.camera);
        *settings = imported;
        return Ok(());
    }
    if op == "idleDelay" {
        let seconds = val.as_u64().context("Expected seconds")?;
        profile::save(".idle.json", val)?;
        settings.delay = seconds;
        for d in devices.values_mut() {
            d.power.wake()
        }
        return Ok(());
    }
    if matches!(op, "eye" | "calibrate" | "resetScale" | "exposure") {
        return camera.command(v, t);
    }
    let id = v["id"].as_u64().context("Missing slot")? as usize;
    let d = devices.get_mut(&id).context("Controller offline")?;
    let previous = (d.color, d.until);
    match op {
        "center" => {
            ensure!(d.live(t) && d.wand.calibrated, "No live orientation");
            ensure!(
                val.is_null() || val == "pose" || val == "heading",
                "Invalid reference"
            );
            d.filter.recenter(val == "pose");
        }
        "pulse" => {
            d.until = t + 0.35;
            d.power.wake();
        }
        "color" => {
            ensure!(!camera.enabled() || !d.bt, "Turn off PS Eye first");
            let hex = val
                .as_str()
                .and_then(|s| s.strip_prefix('#'))
                .context("Expected #RRGGBB")?;
            ensure!(
                hex.len() == 6 && hex.bytes().all(|c| c.is_ascii_hexdigit()),
                "Expected #RRGGBB"
            );
            for i in 0..3 {
                d.color[i] = u8::from_str_radix(&hex[i * 2..i * 2 + 2], 16)?;
            }
            d.power.wake();
        }
        _ => anyhow::bail!("Unsupported command"),
    }
    if op != "center"
        && let Err(err) = d.output(t, camera.enabled())
    {
        (d.color, d.until) = previous;
        return Err(err);
    }
    Ok(())
}
pub fn run(
    stop: Stop,
    mut rx: mpsc::Receiver<Command>,
    state: watch::Sender<String>,
    img: Preview,
) -> Result<()> {
    let api = Api::load()?;
    let mut settings = Settings::load()?;
    let start = Instant::now();
    let mut camera = Camera::new(img, start, settings.camera.clone());
    let mut devices = Devices::new();
    let mut out = Outlet::new(settings.port)?;
    let (mut discover, mut publish, mut heartbeat) = (0., 0., 0.);
    let mut warning = String::new();
    while !stop.stopped() {
        let t = start.elapsed().as_secs_f64();
        // No empty slot when both controllers are streaming. Avoid a blocking
        // HID enumeration on the thread responsible for the two input queues.
        if t >= discover && (devices.len() < 2 || devices.values().any(|d| !d.live(t))) {
            warning = scan(&api, &mut devices, &mut settings, t, &mut out)
                .err()
                .map(|e| e.to_string())
                .unwrap_or_default();
            discover = start.elapsed().as_secs_f64() + 1.;
        }
        let t = start.elapsed().as_secs_f64();
        for _ in 0..8 {
            let Ok(c) = rx.try_recv() else { break };
            if !c.reply.is_closed() {
                let _ = c.reply.send(
                    command(
                        &c.value,
                        &mut settings,
                        &mut devices,
                        &mut camera,
                        &mut out,
                        t,
                    )
                    .map_err(|e| e.to_string()),
                );
            }
        }
        let mut active = false;
        for (&id, d) in &mut devices {
            let was_live = d.data.is_object();
            match d.poll(start, settings.delay, &camera, &mut out) {
                Ok(more) => active |= more,
                Err(e) => {
                    warning = format!("Move 0{}: {e}", id + 1);
                    d.window.clear();
                    d.opened = t - 3.;
                    d.data = Value::Null;
                    out.status(id, false, false);
                    discover = t;
                    continue;
                }
            }
            let live = d.live(start.elapsed().as_secs_f64());
            if was_live && !live {
                d.data = Value::Null;
                out.status(id, false, false);
            }
            if t >= heartbeat {
                out.status(id, !d.bt, live)
            }
            if d.output != "Write failed" || t >= d.next {
                let _ = d.output(t, camera.enabled());
            }
        }
        if t >= heartbeat {
            heartbeat = t + 0.5
        }
        let t = start.elapsed().as_secs_f64();
        if t >= publish {
            let list = devices
                .values()
                .map(|d| d.snapshot(t, camera.enabled()))
                .collect::<Vec<_>>();
            stop.update(
                out.port,
                std::array::from_fn(|id| {
                    devices
                        .get(&id)
                        .filter(|d| d.live(t))
                        .map(|d| (d.key.clone(), d.opened))
                }),
            );
            state.send_replace(json!({"version":1,"devices":list,"camera":camera.status(t),"ready":true,"idleDelay":settings.delay,"osc":out.port,"sent":out.sent,"error":if warning.is_empty(){&out.error}else{&warning}}).to_string());
            publish = t + 0.016;
        }
        if !active {
            std::thread::sleep(Duration::from_millis(if devices.is_empty() {
                10
            } else {
                1
            }));
        }
    }
    for id in devices.keys() {
        out.status(*id, false, false);
    }
    Ok(())
}
