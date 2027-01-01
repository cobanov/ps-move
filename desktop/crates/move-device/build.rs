fn main() {
    println!("cargo:rerun-if-changed=../../../ui");
    println!("cargo:rerun-if-changed=../../../games/neon-hat");
    if std::env::var_os("CARGO_FEATURE_SHELL").is_some() {
        println!("cargo:rerun-if-changed=../../frontend/dist");
    }
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() != Ok("macos") {
        return;
    }
    let sdk = "../../vendor/macos/libpsmoveapi.dylib";
    println!("cargo:rerun-if-changed={sdk}");
    if std::path::Path::new(sdk).is_file() {
        let result = std::process::Command::new("/usr/bin/shasum")
            .args(["-a", "256", sdk])
            .output()
            .expect("Read local arm64 SDK digest");
        assert!(result.status.success());
        let text = String::from_utf8(result.stdout).unwrap();
        let digest = text.split_whitespace().next().unwrap();
        assert_eq!(digest.len(), 64);
        println!("cargo:rustc-env=MOVE_MAC_SDK_SHA256={digest}");
    }
}
