#!/bin/bash
# Read-only package test. No GUI, listener, USB, Bluetooth or camera.
set -euo pipefail
app="${1:?Path to Move Studio.app}"
edition="${2:?standard or private-eye}"
files="$app/Contents"
info="$files/Info.plist"
plutil -lint "$info"
[[ "$(plutil -extract CFBundleIdentifier raw "$info")" == dev.cobanov.movestudio ]]
[[ "$(plutil -extract CFBundleExecutable raw "$info")" == move-studio ]]
plutil -extract NSBluetoothAlwaysUsageDescription raw "$info" >/dev/null
[[ -s "$files/Resources/ThirdParty-Notices.txt" && -f "$files/Frameworks/libpsmoveapi.dylib" ]]
[[ -x "$files/MacOS/move-studio" ]]
case "$edition" in
    standard) [[ ! -e "$files/MacOS/eye_stream" && ! -e "$files/Frameworks/libusb-1.0.0.dylib" ]] ;;
    private-eye)
        [[ -x "$files/MacOS/eye_stream" && -s "$files/Frameworks/libusb-1.0.0.dylib" ]]
        plutil -extract NSCameraUsageDescription raw "$info" >/dev/null
        otool -l "$files/MacOS/eye_stream" | grep -F '@executable_path/../Frameworks' >/dev/null
        ;;
    *) exit 2 ;;
esac
for binary in "$files"/MacOS/* "$files"/Frameworks/*.dylib; do
    lipo "$binary" -verify_arch arm64
    xcrun vtool -show-build "$binary" | awk '$1=="minos" { count++; if ($2+0>13.0) exit 1 } END { if (!count) exit 1 }'
    codesign --verify --strict "$binary"
    # Permit platform dependencies and only the two packaged libraries.
    otool -L "$binary" | tail -n +2 | awk '{print $1}' | while read -r path; do
        case "$path" in
            /System/Library/*|/usr/lib/*) ;;
            @rpath/libpsmoveapi.dylib|@rpath/libusb-1.0.0.dylib)
                [[ -f "$files/Frameworks/${path##*/}" ]] ;;
            *) echo "Unexpected load path: $path" >&2; exit 1 ;;
        esac
    done
done
codesign --verify --deep --strict "$app"
"$files/MacOS/move-studio" --check-package
echo "Verified $edition Apple Silicon bundle and SDK exports."
