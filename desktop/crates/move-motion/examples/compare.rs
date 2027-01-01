//! Compare native captures with scripts/validation/replay_imu.py. No device access.
use move_motion::Tracker;
use std::{
    collections::BTreeMap,
    fs::File,
    io::{BufRead, BufReader},
};
#[derive(Default)]
struct Run {
    tracker: Tracker,
    errors: Vec<f64>,
    first: Option<f64>,
}
fn main() -> Result<(), Box<dyn std::error::Error>> {
    let paths: Vec<_> = std::env::args().skip(1).collect();
    if paths.len() != 2 {
        return Err("expected capture.imu.csv python-reference.csv".into());
    }
    let mut runs = BTreeMap::<usize, Run>::new();
    let mut expected = BufReader::new(File::open(&paths[1])?).lines().skip(1);
    for row in BufReader::new(File::open(&paths[0])?).lines().skip(1) {
        let line = row?;
        let actual: Vec<_> = line.split(',').collect();
        let line = expected.next().ok_or("missing reference row")??;
        let reference: Vec<_> = line.split(',').collect();
        if actual.len() != 17 || reference.len() != 7 || actual[..3] != reference[..3] {
            return Err("frame mismatch".into());
        }
        let run = runs.entry(actual[0].parse()?).or_default();
        let t = actual[1].parse::<f64>()? / 1e9;
        let mut halves = [[[0.; 3]; 2]; 2];
        for (v, s) in halves.iter_mut().flatten().flatten().zip(&actual[5..]) {
            *v = s.parse()?;
        }
        let q = run
            .tracker
            .update(t, actual[2].parse()?, halves, actual[3].parse()?);
        let r = reference[3..]
            .iter()
            .map(|s| s.parse::<f64>())
            .collect::<Result<Vec<_>, _>>()?;
        let dot = |a: &[f64], b: &[f64]| a.iter().zip(b).map(|(x, y)| x * y).sum::<f64>();
        let cos = dot(&q, &r).abs() / (dot(&q, &q) * dot(&r, &r)).sqrt();
        if !cos.is_finite() {
            return Err("non-finite orientation".into());
        }
        if t - *run.first.get_or_insert(t) >= 2. {
            run.errors.push(2. * cos.clamp(0., 1.).acos().to_degrees());
        }
    }
    if expected.next().is_some() || runs.is_empty() {
        return Err("empty or extra input".into());
    }
    for (device, mut run) in runs {
        let v = &mut run.errors;
        if v.is_empty() {
            return Err("need more than two seconds of data".into());
        }
        v.sort_by(f64::total_cmp);
        let p95 = v[(v.len() * 95).div_ceil(100) - 1];
        println!(
            "device {device} after 2s: {} samples, p95={p95:.7} deg, max={:.7} deg",
            v.len(),
            v.last().unwrap()
        );
        if p95 > 1. {
            return Err("exceeded orientation tolerance".into());
        }
    }
    Ok(())
}
