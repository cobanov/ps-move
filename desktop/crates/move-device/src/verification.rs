use crate::server::Stop;
use anyhow::{Result, bail};
use sha2::{Digest, Sha256};
use std::time::{Duration, Instant};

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
pub fn verify_stream(addr: [u8; 6], stop: &Stop) -> Result<()> {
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
    bail!("Bu koldan 12 saniye kesintisiz veri alınamadı. USB kablosunu çıkarıp PS’ye bas.")
}
