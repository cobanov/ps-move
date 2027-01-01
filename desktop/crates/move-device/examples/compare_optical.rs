//! Offline stdin only. Never opens a camera or writes an image.
use anyhow::Result;
use move_device::Detector;
use serde_json::json;
use std::{
    io::{self, BufRead, Read, Write},
    time::Instant,
};
fn main() -> Result<()> {
    let mut input = io::stdin().lock();
    let mut output = io::stdout().lock();
    let mut detector = Detector::default();
    let mut frame = vec![0; 640 * 480 * 3];
    while !input.fill_buf()?.is_empty() {
        let mut header = [0; 8];
        input.read_exact(&mut header)?;
        input.read_exact(&mut frame)?;
        let t = f64::from_le_bytes(header);
        let start = Instant::now();
        let observations = detector.detect(&mut frame, t, 554.2563)?;
        let us = start.elapsed().as_secs_f64() * 1e6;
        writeln!(output, "{}", json!({"us":us,"observations":observations}))?;
        output.flush()?;
    }
    Ok(())
}
