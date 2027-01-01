//! In-memory, mirrored PS Eye frames. Kill the helper before joining the pipe reader.
use crate::{profile, server::Preview};
use anyhow::{Context, Result, ensure};
use serde_json::{Value, json};
use std::{
    collections::VecDeque,
    io::{Read, Write},
    process::{Child, Command, Stdio},
    sync::{Arc, Mutex},
    thread,
    time::Instant,
};

const W: usize = 640;
const H: usize = 480;
const BULB: f64 = 0.045;
const DEFAULT: f64 = 554.2563;
#[derive(Default, Clone)]
struct Ball {
    history: VecDeque<[f64; 3]>,
    prev: Option<[f64; 4]>,
    point: Value,
}
impl Ball {
    fn update(&mut self, best: Option<(f64, [f64; 3])>, t: f64, f: f64) {
        self.point = Value::Null;
        let Some((quality, [mut u, mut v, mut d])) = best else {
            self.prev = None;
            self.history.clear();
            return;
        };
        let old = self.prev.filter(|[s, x, y, a]| {
            t - s < 0.15 && (u - x).hypot(v - y) <= 80. && (d / a).ln().abs() <= 0.65
        });
        if old.is_none() {
            self.history.clear()
        }
        if self.history.len() >= 16 {
            self.history.pop_front();
        }
        self.history.push_back([u, v, d]);
        if let Some([s, x, y, a]) = old {
            let dt = (t - s).clamp(0.001, 0.08);
            let blend = 1.
                - (-dt
                    / if (u - x).hypot(v - y) > 3. {
                        0.010
                    } else {
                        0.030
                    })
                .exp();
            let depth = 1. - (-dt / if (d - a).abs() > 1.5 { 0.035 } else { 0.083 }).exp();
            u = x + blend * (u - x);
            v = y + blend * (v - y);
            d = a + depth * (d - a);
        }
        self.prev = Some([t, u, v, d]);
        if self.history.len() < 3 {
            return;
        }
        let z = BULB * f / d;
        self.point = json!({"timestamp":t,"uv":[u/640.,v/480.],"position":[(u-319.5)*z/f,(239.5-v)*z/f,z],"diameter":d,"quality":quality});
    }
    fn focal(&self, t: f64, m: f64) -> Result<f64> {
        ensure!(
            self.history.len() == 16 && self.prev.is_some_and(|v| t - v[0] <= 0.1),
            "Hold the lit sphere steady"
        );
        for (i, center, range) in [(0, 320., 120.), (1, 240., 100.), (2, 0., f64::MAX)] {
            let avg = self.history.iter().map(|a| a[i]).sum::<f64>() / 16.;
            let dev = (self
                .history
                .iter()
                .map(|a| (a[i] - avg).powi(2))
                .sum::<f64>()
                / 16.)
                .sqrt();
            ensure!(
                (avg - center).abs() <= range && dev <= if i == 2 { avg * 0.065 } else { 5. },
                "Hold still near the center"
            );
        }
        let mut diameters = self.history.iter().map(|a| a[2]).collect::<Vec<_>>();
        diameters.sort_by(f64::total_cmp);
        let f = (diameters[7] + diameters[8]) * 0.5 * m / BULB;
        ensure!(f > 250. && f < 1100., "Check lens-to-sphere distance");
        Ok(f)
    }
}
// OpenCV-compatible hue (0..180). Label cyan and magenta in a single pass.
fn label([b, g, r]: [u8; 3]) -> u8 {
    let peak = b.max(g).max(r) as i32;
    let delta = peak - b.min(g).min(r) as i32;
    if peak < 70 || delta * 255 < 75 * peak {
        return 0;
    }
    let (b, g, r) = (b as i32, g as i32, r as i32);
    let h = if peak == r {
        (30 * (g - b) / delta).rem_euclid(180)
    } else if peak == g {
        60 + 30 * (b - r) / delta
    } else {
        120 + 30 * (r - g) / delta
    };
    if (48..=112).contains(&h) {
        1
    } else if h >= 132 || (h <= 7 && peak >= 85 && delta * 255 >= 95 * peak) {
        2
    } else {
        0
    }
}
fn locate(
    bytes: &mut [u8],
    mask: &mut [u8],
    stack: &mut Vec<usize>,
    balls: &mut [Ball; 2],
    t: f64,
    f: f64,
) {
    for (row, pixels) in bytes.chunks_exact_mut(W * 3).enumerate() {
        for x in 0..W / 2 {
            for c in 0..3 {
                pixels.swap(3 * x + c, 3 * (W - 1 - x) + c)
            }
        }
        for (x, bgr) in pixels.chunks_exact(3).enumerate() {
            mask[row * W + x] = label([bgr[0], bgr[1], bgr[2]]);
        }
    }
    let mut best: [Option<(f64, [f64; 3])>; 2] = [None, None];
    for i in 0..mask.len() {
        let id = mask[i];
        if id == 0 {
            continue;
        }
        mask[i] = 0;
        stack.push(i);
        let (mut left, mut top, mut right, mut bottom, mut area) = (W, H, 0, 0, 0);
        while let Some(p) = stack.pop() {
            let (x, y) = (p % W, p / W);
            left = left.min(x);
            top = top.min(y);
            right = right.max(x);
            bottom = bottom.max(y);
            area += 1;
            for n in [p.wrapping_sub(W), p + W, p.wrapping_sub(1), p + 1] {
                if n < mask.len() && mask[n] == id {
                    mask[n] = 0;
                    stack.push(n)
                }
            }
        }
        if !(20..=24000).contains(&area)
            || left == 0
            || top == 0
            || right >= W - 1
            || bottom >= H - 1
        {
            continue;
        }
        let (w, h) = ((right - left + 1) as f64, (bottom - top + 1) as f64);
        let ratio = w.min(h) / w.max(h);
        let fill = area as f64 / (w * h);
        if w.min(h) < 5. || ratio < 0.61 || fill < 0.50 {
            continue;
        }
        let x = (left + right) as f64 * 0.5;
        let y = (top + bottom) as f64 * 0.5;
        let d = 2. * (area as f64 / std::f64::consts::PI).sqrt();
        let k = id as usize - 1;
        let prior = balls[k]
            .prev
            .filter(|a| t - a[0] < 0.15)
            .map_or(0., |a| (-((x - a[1]).hypot(y - a[2])) / 50.).exp());
        let quality = ratio * (1. - (fill - 0.785).abs()) * (d / 18.).min(1.) + 0.5 * prior;
        if best[k].is_none_or(|(q, _)| quality > q) {
            best[k] = Some((quality, [x, y, d]));
        }
    }
    for (k, b) in balls.iter_mut().enumerate() {
        b.update(best[k], t, f)
    }
}
#[derive(Default)]
struct State {
    balls: [Ball; 2],
    frames: u64,
    last: f64,
    hz: f64,
    focal: f64,
}
struct Worker {
    process: Child,
    thread: Option<thread::JoinHandle<()>>,
}
impl Drop for Worker {
    fn drop(&mut self) {
        let _ = self.process.kill();
        let _ = self.process.wait();
        if let Some(h) = self.thread.take() {
            let _ = h.join();
        }
    }
}
pub struct Camera {
    worker: Option<Worker>,
    state: Arc<Mutex<State>>,
    img: Preview,
    start: Instant,
    config: Value,
    exposure: u64,
    error: String,
}
impl Camera {
    pub fn new(img: Preview, start: Instant, config: Value) -> Self {
        let exposure = config["exposure"].as_u64().unwrap_or(28);
        let focal = config["focal"].as_f64().unwrap_or(DEFAULT);
        Self {
            worker: None,
            state: Arc::new(Mutex::new(State {
                focal,
                ..Default::default()
            })),
            img,
            start,
            config,
            exposure,
            error: String::new(),
        }
    }
    pub fn enabled(&self) -> bool {
        self.worker.is_some()
    }
    fn start(&mut self) -> Result<()> {
        if self.enabled() {
            return Ok(());
        }
        let bin = std::env::current_exe()?.with_file_name("eye_stream.exe");
        let path = if bin.is_file() {
            bin
        } else {
            std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
                .join("../../../vendor/PS3EYEDriver/eye_stream.exe")
        };
        let mut cmd = Command::new(path);
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            cmd.creation_flags(0x08000000);
        }
        let process = cmd
            .stdout(Stdio::piped())
            .stdin(Stdio::piped())
            .stderr(Stdio::null())
            .spawn()
            .context("PS Eye helper unavailable")?;
        let mut w = Worker {
            process,
            thread: None,
        };
        let mut pipe = w.process.stdout.take().unwrap();
        writeln!(w.process.stdin.as_mut().unwrap(), "{}", self.exposure)?;
        let start = self.start;
        let shared = self.state.clone();
        let preview = self.img.clone();
        let mut local = [Ball::default(), Ball::default()];
        w.thread = Some(thread::spawn(move || {
            let mut buf = vec![0; W * H * 3];
            let mut mask = vec![0; W * H];
            let mut stack = Vec::new();
            let mut times = VecDeque::new();
            let mut sent = -1.;
            while pipe.read_exact(&mut buf).is_ok() {
                let now = Instant::now();
                let t = start.elapsed().as_secs_f64();
                let f = shared.lock().unwrap().focal;
                locate(&mut buf, &mut mask, &mut stack, &mut local, t, f);
                times.push_back(t);
                while times.len() > 60 {
                    times.pop_front();
                }
                {
                    let mut s = shared.lock().unwrap();
                    s.balls.clone_from(&local);
                    s.frames += 1;
                    s.last = t;
                    s.hz = (times.len() - 1) as f64 / (t - times[0]).max(0.01);
                }
                if t - sent >= 0.04 {
                    let mut bytes = Vec::new();
                    if jpeg_encoder::Encoder::new(&mut bytes, 80)
                        .encode(&buf, W as u16, H as u16, jpeg_encoder::ColorType::Bgr)
                        .is_ok()
                    {
                        *preview.lock().unwrap() = Some((now, bytes));
                    }
                    sent = t;
                }
            }
        }));
        self.worker = Some(w);
        self.error.clear();
        Ok(())
    }
    fn stop(&mut self) {
        self.worker = None;
        *self.img.lock().unwrap() = None;
        let mut s = self.state.lock().unwrap();
        s.balls = Default::default();
        s.last = 0.;
        s.hz = 0.;
    }
    pub fn point(&self, id: usize, t: f64) -> Value {
        if !self.enabled() {
            return Value::Null;
        }
        let s = self.state.lock().unwrap();
        if !(0.0..=0.1).contains(&(t - s.last)) {
            return Value::Null;
        }
        s.balls[id].point.clone()
    }
    pub fn command(&mut self, v: &Value, t: f64) -> Result<()> {
        let val = &v["value"];
        match v["action"].as_str() {
            Some("eye") => {
                if val.as_bool().context("Expected boolean")? {
                    self.start()?
                } else {
                    self.stop()
                }
            }
            Some("exposure") => {
                let n = val
                    .as_u64()
                    .filter(|n| (2..=140).contains(n))
                    .context("Invalid exposure")?;
                if let Some(w) = &mut self.worker {
                    writeln!(w.process.stdin.as_mut().unwrap(), "{n}")?;
                }
                self.exposure = n;
            }
            Some("resetScale") => {
                profile::save(".eye.calibration", &Value::Null)?;
                self.config = Value::Null;
                self.state.lock().unwrap().focal = DEFAULT;
            }
            Some("calibrate") => {
                let id = v["id"]
                    .as_u64()
                    .filter(|x| *x < 2)
                    .context("Invalid slot")? as usize;
                let m = val
                    .as_f64()
                    .filter(|m| (0.35..=3.).contains(m))
                    .context("Invalid distance")?;
                let f = self.state.lock().unwrap().balls[id].focal(t, m)?;
                let cfg = json!({"exposure":self.exposure,"slot":id,"metres":m,"focal":f});
                profile::save(".eye.calibration", &cfg)?;
                self.config = cfg;
                self.state.lock().unwrap().focal = f;
            }
            _ => anyhow::bail!("Unsupported camera command"),
        }
        Ok(())
    }
    pub fn status(&mut self, t: f64) -> Value {
        if self
            .worker
            .as_ref()
            .is_some_and(|w| w.thread.as_ref().unwrap().is_finished())
        {
            self.stop();
            self.error = "PS Eye disconnected or in use".into();
        }
        let s = self.state.lock().unwrap();
        let running = self.enabled() && s.last > 0. && t - s.last < 0.4;
        json!({"enabled":self.enabled(),"running":running,"hz":if running{s.hz}else{0.},"frames":s.frames,"focal":s.focal,"reference":self.config["metres"],"referenceSlot":self.config["slot"],"exposure":self.exposure,"calibrated":!self.config.is_null(),"error":self.error,"notice":""})
    }
}
