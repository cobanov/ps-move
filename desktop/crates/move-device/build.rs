fn main() {
    println!("cargo:rerun-if-changed=../../../ui");
    println!("cargo:rerun-if-changed=../../../games/neon-hat");
    if std::env::var_os("CARGO_FEATURE_SHELL").is_some() {
        println!("cargo:rerun-if-changed=../../frontend/dist");
    }
}
