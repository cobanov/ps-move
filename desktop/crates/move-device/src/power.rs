use std::collections::VecDeque;
type Acc = [f64; 3];
fn norm(v: Acc) -> f64 {
    v.iter().map(|a| a * a).sum::<f64>().sqrt()
}
#[derive(Default)]
pub struct Power {
    pub idle: bool,
    since: Option<f64>,
    unsteady: Option<f64>,
    baseline: Option<Acc>,
    tilt: Option<f64>,
    last: Option<f64>,
    samples: VecDeque<(f64, f64)>,
}
impl Power {
    pub fn wake(&mut self) {
        *self = Self::default();
    }
    fn pickup(&mut self, t: f64, a: Acc) -> bool {
        let Some(b) = self.baseline else { return false };
        if self.last.replace(t).is_none_or(|last| t - last > 0.08) {
            self.tilt = None;
            self.samples.clear();
        }
        let n = norm(a);
        let g = norm(b);
        if n > 0.65
            && n < 1.35
            && a.iter().zip(b).map(|(x, y)| x * y).sum::<f64>() < n * g * 28_f64.to_radians().cos()
        {
            if t - *self.tilt.get_or_insert(t) >= 0.14 {
                return true;
            }
        } else {
            self.tilt = None
        }
        self.samples.push_back((t, (n - g).clamp(-0.3, 0.3)));
        while self.samples.len() > 1 && t - self.samples[1].0 >= 0.14 {
            self.samples.pop_front();
        }
        self.samples.len() >= 5
            && t - self.samples[0].0 >= 0.14
            && (self.samples.iter().map(|r| r.1).sum::<f64>() / self.samples.len() as f64).abs()
                >= 0.14
    }
    pub fn update(&mut self, t: f64, a: Acc, quiet: bool, pressed: bool, delay: u64) {
        if pressed || delay == 0 {
            self.wake()
        } else if self.idle {
            if self.pickup(t, a) {
                self.wake()
            }
        } else if !quiet {
            let elapsed = t - *self.unsteady.get_or_insert(t);
            if self.since.is_some() && (elapsed >= 2.1 || self.pickup(t, a)) {
                self.wake()
            }
        } else {
            self.unsteady = None;
            let b = self.baseline.unwrap_or(a);
            self.baseline = Some(std::array::from_fn(|i| 0.94 * b[i] + 0.06 * a[i]));
            self.idle = t - *self.since.get_or_insert(t) >= delay as f64;
        }
    }
}
