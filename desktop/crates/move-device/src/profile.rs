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
            ids.into_iter().eq(0..m.len() as u64)
                && m.keys()
                    .all(|k| k.len() == 64 && k.bytes().all(|b| b.is_ascii_hexdigit()))
        }),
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
pub struct Settings {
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
