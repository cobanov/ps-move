//! The default path never loads a native library or opens HID.
use anyhow::{Context, Result, bail, ensure};
use serde_json::Value;
use std::time::Duration;

#[cfg(any(
    all(target_os = "windows", target_arch = "x86_64"),
    all(target_os = "macos", target_arch = "aarch64")
))]
use move_device::native;
use move_device::pressed;

fn state(agent: &ureq::Agent) -> Result<Vec<Value>> {
    let mut response = agent
        .get("http://127.0.0.1:8765/state")
        .call()
        .context("Move Studio unavailable on loopback. Start it to use bridge mode.")?;
    ensure!(response.status() == 200, "Unexpected bridge response");
    let bytes = response
        .body_mut()
        .with_config()
        .limit(256 * 1024)
        .read_to_vec()?;
    let mut state: Value = serde_json::from_slice(&bytes)?;
    match state["devices"].take() {
        Value::Array(devices) => Ok(devices),
        _ => bail!("Unexpected Move Studio state"),
    }
}

fn bridge() -> Result<()> {
    // Only advancing counters within one session constitute live input.
    let agent = ureq::Agent::config_builder()
        .proxy(None)
        .max_redirects(0)
        .timeout_global(Some(Duration::from_secs(2)))
        .build()
        .new_agent();
    let before = state(&agent)?;
    std::thread::sleep(Duration::from_secs(1));
    let after = state(&agent)?;
    println!("Source: Move Studio snapshots (no direct HID)");
    if after.is_empty() {
        println!("No devices");
    }
    for device in after {
        let slot = device["id"].as_u64().context("Missing slot")?;
        let model = match device["model"].as_str() {
            Some("ZCM1") => "ZCM1",
            Some("ZCM2") => "ZCM2",
            _ => "unknown",
        };
        print!("Move {:02} {model} ", slot.saturating_add(1));
        match device["link"].as_str() {
            Some("USB") => {
                println!("USB preview");
                continue;
            }
            Some("Bluetooth") => print!("Bluetooth "),
            _ => {
                println!("unknown transport");
                continue;
            }
        }
        let current = &device["data"];
        let previous = before
            .iter()
            .find(|d| d["id"] == slot && d["link"] == "Bluetooth");
        let Some(rate) = previous.and_then(|d| report_rate(&d["data"], current)) else {
            println!("waiting for consecutive reports");
            continue;
        };
        let trigger = current["trigger"]
            .as_u64()
            .filter(|&t| t <= 255)
            .context("Invalid trigger")?;
        let buttons = pressed(|name, _| current["buttons"][name] == 1);
        let mode = if device["idle"] == true {
            "idle light"
        } else {
            "live"
        };
        println!("{mode} {rate:.2} Hz trigger={trigger} buttons={buttons}");
    }
    Ok(())
}

fn report_rate(a: &Value, b: &Value) -> Option<f64> {
    if a["session"].as_f64()? != b["session"].as_f64()? {
        return None;
    }
    let count = b["frame"].as_u64()?.checked_sub(a["frame"].as_u64()?)?;
    let seconds = b["timestamp"].as_f64()? - a["timestamp"].as_f64()?;
    (seconds > 0. && count > 0).then(|| count as f64 / seconds)
}

const HELP: &str = "move-probe serve        Run the native bridge on 127.0.0.1:8765
move-probe import DIR    Copy a chosen legacy profile into an empty profile
move-probe [bridge]      Inspect existing Move Studio (default)
move-probe check         Verify the PS Move API library without opening a wand
move-probe read SECONDS [FILE.imu.csv]   Windows x64 or Apple Silicon direct read, Studio stopped (1..600 s)";

fn main() -> Result<()> {
    let args: Vec<_> = std::env::args().skip(1).collect();
    match args.first().map(String::as_str) {
        #[cfg(any(
            all(target_os = "windows", target_arch = "x86_64"),
            all(target_os = "macos", target_arch = "aarch64")
        ))]
        Some("serve") if args.len() == 1 => {
            move_device::server::serve(move_device::server::bind()?, Default::default())
        }
        Some("import") if args.len() == 2 => {
            let _guard = move_device::server::bind()?;
            move_device::profile::import(std::path::Path::new(&args[1]))
        }
        None | Some("bridge") if args.len() <= 1 => bridge(),
        Some("--help" | "-h") => {
            println!("{HELP}");
            Ok(())
        }
        #[cfg(any(
            all(target_os = "windows", target_arch = "x86_64"),
            all(target_os = "macos", target_arch = "aarch64")
        ))]
        Some("check") if args.len() == 1 => native::check(),
        #[cfg(any(
            all(target_os = "windows", target_arch = "x86_64"),
            all(target_os = "macos", target_arch = "aarch64")
        ))]
        Some("read") if (2..=3).contains(&args.len()) => {
            let seconds = args[1].parse::<u64>().context("Expected seconds")?;
            ensure!((1..=600).contains(&seconds), "Expected 1..600 seconds");
            native::read(
                Duration::from_secs(seconds),
                args.get(2).map(std::path::Path::new),
            )
        }
        _ => bail!("{HELP}"),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    // Counter arithmetic only. These are not sensor samples.
    #[test]
    fn rate_uses_elapsed_time_and_ignores_stale_or_restarted_counters() {
        let a = json!({"frame": 4, "session": 12, "timestamp": 13});
        let mut b = json!({"frame": 10, "session": 12, "timestamp": 15});
        assert_eq!(report_rate(&a, &b), Some(3.));
        assert_eq!(report_rate(&a, &a), None);
        assert_eq!(report_rate(&b, &a), None);
        b["session"] = json!(14);
        assert_eq!(report_rate(&a, &b), None);
        assert_eq!(report_rate(&a, &Value::Null), None);
    }

    #[test]
    fn button_masks_follow_the_sdk() {
        assert_eq!(pressed(|_, _| false), "-");
        assert_eq!(pressed(|_, bit| (1 << bit) & 0xc0 != 0), "cross+square");
        assert_eq!(pressed(|_, bit| (1 << bit) & 0x180000 != 0), "move+t");
    }
}
