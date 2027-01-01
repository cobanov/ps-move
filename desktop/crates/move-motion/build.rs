fn main() {
    println!("cargo:rerun-if-changed=src/filter.cpp");
    println!("cargo:rerun-if-changed=vendor/vqf");
    cc::Build::new()
        .cpp(true)
        .std("c++17")
        .include("vendor/vqf")
        .files(["src/filter.cpp", "vendor/vqf/vqf.cpp"])
        .compile("move_vqf");
}
