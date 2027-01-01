#[cfg(any(
    all(target_os = "windows", target_arch = "x86_64"),
    all(target_os = "macos", target_arch = "aarch64")
))]
pub mod native;
#[cfg(any(
    all(target_os = "windows", target_arch = "x86_64"),
    all(target_os = "macos", target_arch = "aarch64")
))]
pub mod verification;

pub const BUTTONS: [(&str, u32); 9] = [
    ("triangle", 4),
    ("circle", 5),
    ("cross", 6),
    ("square", 7),
    ("select", 8),
    ("start", 11),
    ("ps", 16),
    ("move", 19),
    ("t", 20),
];

pub fn pressed(mut down: impl FnMut(&str, u32) -> bool) -> String {
    let names: Vec<_> = BUTTONS
        .iter()
        .filter_map(|&(name, bit)| down(name, bit).then_some(name))
        .collect();
    if names.is_empty() {
        "-".into()
    } else {
        names.join("+")
    }
}

mod optical;
pub use optical::Detector;
pub mod osc;
#[cfg(all(target_os = "windows", target_arch = "x86_64"))]
pub mod pair;
mod power;
pub mod profile;
pub mod server;
