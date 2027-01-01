//! Offline only. Compare reference bundles over stdin, never open a device or socket.
use anyhow::{Result, ensure};
use move_device::osc;
use serde_json::Value;
use std::io::{self, BufRead};
fn main() -> Result<()> {
    let (mut total, mut poses) = (0, [0usize; 2]);
    for line in io::stdin().lock().lines() {
        let (slot, sample, calibrated, hz, reference): (usize, Value, bool, f64, String) =
            serde_json::from_str(&line?)?;
        let fields = osc::frame(&sample, calibrated, hz);
        let bytes = osc::bundle(slot, &fields);
        total += 1;
        let same = reference.len() == bytes.len() * 2
            && bytes.iter().enumerate().all(|(i, b)| {
                u8::from_str_radix(&reference[i * 2..i * 2 + 2], 16).ok() == Some(*b)
            });
        if !same {
            let expected = (0..reference.len())
                .step_by(2)
                .map(|i| u8::from_str_radix(&reference[i..i + 2], 16))
                .collect::<Result<Vec<_>, _>>()?;
            let off = bytes
                .iter()
                .zip(&expected)
                .position(|(a, b)| a != b)
                .unwrap_or(bytes.len().min(expected.len()));
            anyhow::bail!(
                "OSC discrepancy at input line {total} slot {slot} offset {off}, sizes {} and {}",
                bytes.len(),
                expected.len()
            );
        }
        if fields["pose_valid"] == 1 {
            ensure!(
                fields["pose_frame"] == sample["frame"]
                    && fields["pose"].as_array().is_some_and(|a| a.len() == 7)
            );
            poses[slot] += 1;
        }
    }
    ensure!(total > 0, "No captures supplied");
    println!("{total} bundles matched. Poses per slot {poses:?}");
    Ok(())
}
