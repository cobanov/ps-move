# One-off development build. Does not install tools or change the public game.
[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$Sysroot,
    [string]$Llvm = "$env:ProgramFiles/LLVM/bin"
)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path -LiteralPath $Sysroot).Path.Replace('\','/')
if (!(Test-Path "$root/lib/wasm32-wasip1/noeh/libc++.a") -or !(Test-Path "$root/include/c++/v1/cmath")) {
    throw 'Pass the extracted WASI SDK 35 sysroot directory.'
}
if ($root -match '\s') {throw 'Choose a sysroot path without spaces for the C++ flags.'}
$vars = @{
    CXX_wasm32_wasip1 = "$Llvm/clang++.exe"
    AR_wasm32_wasip1 = "$Llvm/llvm-ar.exe"
    CXXFLAGS_wasm32_wasip1 = "--sysroot=$root -I$root/include/c++/v1 -fno-exceptions -fno-rtti -DNDEBUG"
    CXXSTDLIB_wasm32_wasip1 = ''
    CARGO_TARGET_WASM32_WASIP1_RUSTFLAGS = "-Lnative=$root/lib/wasm32-wasip1/noeh -lstatic=c++ -lstatic=c++abi"
}
$previous = @{}
Push-Location "$PSScriptRoot/../../desktop"
try {
    foreach ($key in $vars.Keys) {
        $previous[$key] = [Environment]::GetEnvironmentVariable($key)
        [Environment]::SetEnvironmentVariable($key,$vars[$key])
    }
    cargo build --locked -p move-motion --release --example wasm_tracker --target wasm32-wasip1
    if ($LASTEXITCODE) {throw 'WASM comparison build failed.'}
} finally {
    foreach ($key in $previous.Keys) { [Environment]::SetEnvironmentVariable($key,$previous[$key]) }
    Pop-Location
}
