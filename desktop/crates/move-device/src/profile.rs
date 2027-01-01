//! Application settings are never written to the legacy installation.
use anyhow::{Context, Result, ensure};
use serde_json::Value;
use std::{
    collections::BTreeMap,
    fs,
    io::Write,
    path::{Path, PathBuf},
};

pub const FILES: [&str; 3] = [".slots.json", ".idle.json", ".eye.calibration"];
pub fn root() -> Result<PathBuf> {
    let dir = if cfg!(windows) {
        PathBuf::from(std::env::var_os("APPDATA").context("APPDATA unavailable")?)
    } else {
        PathBuf::from(std::env::var_os("HOME").context("HOME unavailable")?)
            .join("Library/Application Support")
    };
    Ok(dir.join("dev.cobanov.movestudio"))
}
fn valid(name: &str, value: &Value) -> bool {
    match name {
        ".slots.json" => value.as_object().is_some_and(|m| {
            let mut ids = m.values().filter_map(Value::as_u64).collect::<Vec<_>>();
            ids.sort_unstable();
            m.len() <= 2
                && ids.into_iter().eq(0..m.len() as u64)
                && m.keys()
                    .all(|k| k.len() == 64 && k.bytes().all(|b| b.is_ascii_hexdigit()))
        }),
        ".osc.json" => matches!(value.as_u64(), Some(1..=65535)),
        ".idle.json" => matches!(value.as_u64(), Some(0 | 60 | 180 | 300)),
        ".eye.calibration" => {
            value.is_null()
                || (value["focal"]
                    .as_f64()
                    .is_some_and(|v| (150.0..=1500.).contains(&v))
                    && value["metres"]
                        .as_f64()
                        .is_some_and(|v| (0.35..=3.).contains(&v))
                    && matches!(value["exposure"].as_u64(), Some(2..=140))
                    && matches!(value["slot"].as_u64(), Some(0 | 1) | None))
        }
        _ => false,
    }
}
fn read(dir: &Path, name: &str) -> Result<Option<Value>> {
    let p = dir.join(name);
    if !p.try_exists()? {
        return Ok(None);
    }
    let value = serde_json::from_slice(&fs::read(p)?)
        .with_context(|| format!("Cannot parse {name}. Original preserved."))?;
    ensure!(valid(name, &value), "Invalid {name}. Original preserved.");
    Ok(Some(value))
}
pub fn save(name: &str, value: &Value) -> Result<()> {
    ensure!(valid(name, value), "Invalid setting");
    let dir = root()?;
    fs::create_dir_all(&dir)?;
    read(&dir, name)?;
    let mut temp = tempfile::NamedTempFile::new_in(&dir)?;
    temp.write_all(&serde_json::to_vec(value)?)?;
    temp.as_file().sync_all()?;
    temp.persist(dir.join(name))?;
    Ok(())
}
pub fn import(source: &Path) -> Result<()> {
    let dir = root()?;
    fs::create_dir_all(&dir)?;
    let mut files = Vec::new();
    for name in FILES {
        if let Some(value) = read(source, name)? {
            ensure!(
                !dir.join(name).try_exists()?,
                "{name} exists. No files imported."
            );
            files.push((name, value));
        }
    }
    ensure!(!files.is_empty(), "No Move Studio settings found.");
    for (name, value) in files {
        let mut tmp = tempfile::NamedTempFile::new_in(&dir)?;
        tmp.write_all(&serde_json::to_vec(&value)?)?;
        tmp.persist_noclobber(dir.join(name))?;
    }
    Ok(())
}
// Only the three user-selected JSON values cross the bridge. Never read a
// caller-supplied filesystem path. Keep previous settings in a unique backup.
fn apply_profile(dir: &Path, data: &Value, connected: &[&str]) -> Result<()> {
    let files = data
        .as_object()
        .context("Choose the legacy settings files")?;
    ensure!(!files.is_empty(), "No settings selected");
    for (name, value) in files {
        ensure!(
            FILES.contains(&name.as_str()) && valid(name, value),
            "Invalid profile file"
        );
        if name == FILES[0] {
            ensure!(
                connected.iter().all(|k| value.get(*k).is_some()),
                "Disconnect controllers missing from the selected slot map first"
            );
        }
        read(dir, name)?;
    }
    fs::create_dir_all(dir)?;
    let backup = tempfile::Builder::new()
        .prefix("before-import-")
        .tempdir_in(dir)?;
    let mut pending = Vec::new();
    for (name, value) in files {
        let original = dir.join(name);
        if original.try_exists()? {
            fs::copy(&original, backup.path().join(name))?;
        }
        let mut file = tempfile::NamedTempFile::new_in(dir)?;
        serde_json::to_writer(&mut file, value)?;
        file.as_file().sync_all()?;
        pending.push((name, file));
    }
    let backup = backup.keep();
    let mut saved = Vec::<&str>::new();
    for (name, file) in pending {
        if let Err(e) = file.persist(dir.join(name)) {
            for n in saved {
                if backup.join(n).exists() {
                    fs::copy(backup.join(n), dir.join(n))?;
                } else {
                    fs::remove_file(dir.join(n))?;
                }
            }
            return Err(e.into());
        }
        saved.push(name);
    }
    Ok(())
}
pub fn import_selected(data: &Value, connected: &[&str]) -> Result<Settings> {
    apply_profile(&root()?, data, connected)?;
    Settings::load()
}
pub struct Settings {
    pub port: u16,
    pub slots: BTreeMap<String, usize>,
    pub delay: u64,
    pub camera: Value,
}
impl Settings {
    pub fn load() -> Result<Self> {
        let dir = root()?;
        let slots = read(&dir, FILES[0])?
            .map(serde_json::from_value)
            .transpose()?
            .unwrap_or_default();
        let delay = read(&dir, FILES[1])?.and_then(|v| v.as_u64()).unwrap_or(60);
        let camera = read(&dir, FILES[2])?.unwrap_or(Value::Null);
        Ok(Self {
            port: read(&dir, ".osc.json")?
                .and_then(|v| v.as_u64())
                .unwrap_or(9000) as u16,
            slots,
            delay,
            camera,
        })
    }
    pub fn slot(&mut self, key: String) -> Result<usize> {
        if let Some(&i) = self.slots.get(&key) {
            return Ok(i);
        }
        let i = self.slots.len();
        ensure!(
            i < 2,
            "Two slots already assigned. Check controller settings."
        );
        let mut next = self.slots.clone();
        next.insert(key, i);
        save(FILES[0], &serde_json::to_value(&next)?)?;
        self.slots = next;
        Ok(i)
    }
}

#[cfg(test)]
mod checks {
    use super::*;
    use serde_json::json;
    #[test]
    fn ports_must_be_udp_ports() {
        for p in [json!(-1), json!(0), json!(2.8), json!("9000"), json!(65536)] {
            assert!(!valid(".osc.json", &p));
        }
        assert!(valid(".osc.json", &json!(9001)));
    }
    #[test]
    fn reject_invalid_profile_before_writing() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        for data in [
            json!({".idle.json":60,"../other":true}),
            json!({".idle.json":60,".slots.json":{"index0":0}}),
            json!({".idle.json":60,".eye.calibration":{"focal":300}}),
        ] {
            assert!(apply_profile(root, &data, &[]).is_err());
            assert!(!root.join(".idle.json").exists());
        }
        fs::write(root.join(".idle.json"), "broken").unwrap();
        assert!(apply_profile(root, &json!({".idle.json":60}), &[]).is_err());
        assert_eq!(
            fs::read_to_string(root.join(".idle.json")).unwrap(),
            "broken"
        );
    }
    #[test]
    fn import_keeps_backup_and_checks_current_ids() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        fs::write(root.join(".idle.json"), "180").unwrap();
        let files = json!({".idle.json":300,".slots.json":{}});
        assert!(apply_profile(root, &files, &["active"]).is_err());
        apply_profile(root, &files, &[]).unwrap();
        assert_eq!(read(root, ".idle.json").unwrap().unwrap(), 300);
        let backup = root
            .read_dir()
            .unwrap()
            .flatten()
            .map(|e| e.path())
            .find(|p| p.is_dir())
            .unwrap();
        assert_eq!(read(&backup, ".idle.json").unwrap().unwrap(), 180);
    }
}
