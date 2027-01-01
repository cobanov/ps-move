//! Camera-free ZCM1 orientation. Each report supplies two calibrated samples in time order.
use std::{array::from_fn, collections::VecDeque, ffi::c_void, ptr::NonNull};
type Vec3 = [f64; 3];
type Quat = [f64; 4];
const RAD: f64 = std::f64::consts::PI / 180.;
const ID: Quat = [1., 0., 0., 0.];

unsafe extern "C" {
    fn filter_create() -> *mut c_void;
    fn filter_drop(f: *mut c_void);
    fn filter_update(f: *mut c_void, g: *const f64, a: *const f64);
    fn filter_get(f: *mut c_void, q: *mut f64);
    fn filter_bias(f: *mut c_void, b: *mut f64);
    fn filter_seed(f: *mut c_void, b: *mut f64);
    fn filter_rest(f: *mut c_void, state: bool);
}

fn product([w, x, y, z]: Quat, [s, i, j, k]: Quat) -> Quat {
    [
        w * s - x * i - y * j - z * k,
        w * i + x * s + y * k - z * j,
        w * j - x * k + y * s + z * i,
        w * k + x * j - y * i + z * s,
    ]
}
fn norm(v: Vec3) -> f64 {
    v.iter().map(|a| a * a).sum::<f64>().sqrt()
}
fn axis([x, y, z]: Vec3) -> Vec3 {
    [x, -z, y]
}
fn heading([w, x, y, z]: Quat) -> Quat {
    let xx = 1. - 2. * (y * y + z * z);
    let zx = 2. * (x * z - w * y);
    let a = if xx.hypot(zx) > 0.15 {
        (-zx).atan2(xx)
    } else {
        (2. * (x * z + w * y)).atan2(1. - 2. * (x * x + y * y))
    } / 2.;
    [a.cos(), 0., -a.sin(), 0.]
}

pub struct Tracker {
    filter: NonNull<c_void>,
    last: Option<(f64, u8)>,
    epoch: f64,
    count: u64,
    rate: f64,
    reference: Quat,
    raw: Option<Quat>,
    previous: Option<Quat>,
    held: Option<f64>,
    fired: bool,
    window: VecDeque<(f64, Vec3, Vec3)>,
    checked: f64,
    pub still: bool,
    pub ready: bool,
    pub centers: u32,
    pub pose: bool,
    pub bias: Vec3,
}

impl Drop for Tracker {
    fn drop(&mut self) {
        // SAFETY: each constructor allocates a unique VQF instance. No copies escape.
        unsafe { filter_drop(self.filter.as_ptr()) }
    }
}
impl Default for Tracker {
    fn default() -> Self {
        Self {
            filter: NonNull::new(unsafe { filter_create() }).expect("VQF allocation"),
            last: None,
            epoch: 0.,
            count: 0,
            rate: 88.,
            reference: ID,
            raw: None,
            previous: None,
            held: None,
            fired: false,
            window: VecDeque::new(),
            checked: -1.,
            still: false,
            ready: false,
            centers: 0,
            pose: false,
            bias: [0.; 3],
        }
    }
}
impl Tracker {
    pub fn recenter(&mut self, pose: bool) {
        if let Some(q @ [w, x, y, z]) = self.raw {
            self.reference = if pose { [w, -x, -y, -z] } else { heading(q) };
            self.centers += 1;
            self.previous = None;
            self.pose = pose;
        }
    }
    fn estimate(&self) -> Vec3 {
        let mut b = [0.; 3];
        unsafe { filter_bias(self.filter.as_ptr(), b.as_mut_ptr()) };
        b
    }
    fn calibrate(&mut self, t: f64) {
        while self.window.front().is_some_and(|r| t - r.0 > 1.6) {
            self.window.pop_front();
        }
        if t - self.checked < 0.12 {
            return;
        }
        self.checked = t;
        let mut quiet = false;
        let n = self.window.len() as f64;
        if n >= 65. && t - self.window[0].0 >= 1.36 {
            let stats = |g: bool| {
                let parts = || self.window.iter().map(|r| if g { r.2 } else { r.1 });
                let mean: Vec3 = from_fn(|i| parts().map(|v| v[i]).sum::<f64>() / n);
                let dev = from_fn(|i| {
                    (parts().map(|v| (v[i] - mean[i]).powi(2)).sum::<f64>() / n).sqrt()
                });
                (mean, norm(dev))
            };
            let (a, ad) = stats(false);
            let (mut g, gd) = stats(true);
            let b = self.estimate();
            quiet = norm(a) > 0.90
                && norm(a) < 1.10
                && ad < 0.012
                && gd < 2.2 * RAD
                && norm(g) < 6. * RAD
                && (!self.ready || norm(from_fn(|i| g[i] - b[i])) < 0.55 * RAD);
            if quiet && !self.ready {
                unsafe { filter_seed(self.filter.as_ptr(), g.as_mut_ptr()) };
                self.ready = true;
            }
        }
        if quiet != self.still {
            unsafe { filter_rest(self.filter.as_ptr(), quiet) };
        }
        self.still = quiet;
        let [x, y, z] = self.estimate();
        self.bias = [x, z, -y].map(|v| (v / RAD * 1000.).round() / 1000.);
    }
    pub fn update(&mut self, t: f64, seq: u8, halves: [[Vec3; 2]; 2], buttons: u32) -> Quat {
        let mut step = 1;
        if let Some((_, prev)) = self.last.filter(|(last, _)| t - last <= 0.25) {
            step = seq.wrapping_sub(prev) & 15;
            if !(1..=5).contains(&step) {
                step = 1
            }
            self.count += step as u64;
            let span = t - self.epoch;
            if span >= 2. {
                let measured = self.count as f64 / span;
                if measured > 45. && measured < 135. {
                    self.rate = 0.7 * self.rate + 0.3 * measured;
                }
                self.count = 0;
                self.epoch = t;
            }
        } else {
            self.epoch = t;
            self.count = 0;
            self.window.clear();
            self.held = None;
            self.fired = false;
            self.checked = -1.;
        }
        self.last = Some((t, seq));
        let bias = self.estimate();
        let pair = halves.map(|half| half.map(axis));
        // SAFETY: VQF borrows fixed three-element buffers for each call. No magnetic correction.
        for (i, [a, g]) in pair.iter().enumerate() {
            let factor = 88. / self.rate * if i == 0 { f64::from(2 * step - 1) } else { 1. };
            let gyro: Vec3 = from_fn(|j| bias[j] + (g[j] - bias[j]) * factor);
            let acc = a.map(|v| v * 9.80665);
            unsafe { filter_update(self.filter.as_ptr(), gyro.as_ptr(), acc.as_ptr()) };
        }
        let avg = |k: usize| from_fn(|i| (pair[0][k][i] + pair[1][k][i]) * 0.5);
        self.window.push_back((t, avg(0), avg(1)));
        self.calibrate(t);
        let mut rot = [0.; 4];
        unsafe { filter_get(self.filter.as_ptr(), rot.as_mut_ptr()) };
        let [w, x, y, z] = rot;
        let raw = [w, x, z, -y];
        self.raw = Some(raw);
        if buttons & 0x900 == 0x900 {
            if t - *self.held.get_or_insert(t) >= 0.7 && !self.fired {
                self.recenter(false);
                self.fired = true;
            }
        } else {
            self.held = None;
            self.fired = false;
        }
        let mut q = product(self.reference, raw);
        if self
            .previous
            .is_some_and(|prev| prev.iter().zip(q).map(|(a, b)| a * b).sum::<f64>() < 0.)
        {
            q = q.map(|x| -x);
        }
        self.previous = Some(q);
        q
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn heading_removes_yaw() {
        let a = 0.42_f64;
        let q = [a.cos(), 0., a.sin(), 0.];
        let reset = product(heading(q), q);
        assert!((reset[0] - 1.).abs() < 1e-12);
    }
    #[test]
    fn heading_preserves_pitch() {
        let a = 0.6_f64;
        let q = [a.cos(), a.sin(), 0., 0.];
        assert_eq!(product(heading(q), q), q);
    }
}
