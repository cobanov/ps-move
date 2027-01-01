fn main() {
    #[cfg(target_os = "macos")]
    {
        println!("cargo:rerun-if-changed=src/macos_pair.m");
        cc::Build::new()
            .file("src/macos_pair.m")
            .flag("-fobjc-arc")
            .compile("move_mac_setup");
        for framework in [
            "AppKit",
            "IOBluetooth",
            "IOKit",
            "CoreFoundation",
            "Foundation",
        ] {
            println!("cargo:rustc-link-lib=framework={framework}");
        }
    }
    tauri_build::build()
}
