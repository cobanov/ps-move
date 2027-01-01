#!/bin/bash
# Build native arm64 dependencies locally. No HID access or system installation.
set -euo pipefail
cd "$(dirname "$0")"
[[ $(uname -sm) == 'Darwin arm64' ]] || { echo 'Apple Silicon Mac required' >&2; exit 1; }
export MACOSX_DEPLOYMENT_TARGET=13.0
vendor="$PWD/vendor/macos"
src="$vendor/src"
mkdir -p "$vendor" src-tauri/resources
if [[ ! -d "$src/.git" ]]; then
    git clone --quiet --depth 1 --branch 4.0.12 https://github.com/thp/psmoveapi.git "$src"
fi
pin() { [[ $(git -C "$1" rev-parse HEAD) == "$2" ]] || { echo "Unexpected source revision in $1" >&2; exit 1; }; }
pin "$src" d972109440d44c76d356ba3bd1c48d3924d65c83
deps=(external/hidapi)
case "${1:-}" in
    --private-eye) deps+=(external/PS3EYEDriver) ;;
    "") ;;
    *) echo "Usage: bash Prepare-macOS.sh [--private-eye]" >&2; exit 2 ;;
esac
git -C "$src" -c url."https://github.com/".insteadOf=git://github.com/ submodule update --init --depth 1 -- "${deps[@]}"
hid="$src/external/hidapi"
pin "$hid" 38681c734965636c9fd710dc3898d90aaf923bb9
# The old fork opens HID devices exclusively. Restrict the change to the build copy.
# Recreate this source from the pinned object on each build, without touching the checkout.
mkdir -p "$vendor/build"
git -C "$hid" show HEAD:mac/hid.c | sed 's/kIOHIDOptionsTypeSeizeDevice/kIOHIDOptionsTypeNone/g' > "$vendor/build/hid-shared.c"
grep -q 'IOHIDDeviceOpen(os_dev, kIOHIDOptionsTypeNone)' "$vendor/build/hid-shared.c"
# Run the original configuration from a disposable source copy so relative includes stay intact.
copy="$vendor/source"
mkdir -p "$copy"
git -C "$src" archive HEAD | tar -x -C "$copy"
# 4.0.12 overrides the architecture even when passed on the CMake command line.
sed -i '' 's/set(CMAKE_OSX_ARCHITECTURES "x86_64")/set(CMAKE_OSX_ARCHITECTURES "arm64")/' "$copy/cmake/common.cmake"
mkdir -p "$copy/external/hidapi"
git -C "$hid" archive HEAD | tar -x -C "$copy/external/hidapi"
cp "$vendor/build/hid-shared.c" "$copy/external/hidapi/mac/hid.c"
cmake -S "$copy" -B "$vendor/build" -DCMAKE_POLICY_VERSION_MINIMUM=3.5 \
    -DPSMOVE_BUILD_TRACKER=OFF -DPSMOVE_USE_SIXPAIR=OFF -DCMAKE_BUILD_TYPE=Release \
    -DCMAKE_OSX_ARCHITECTURES=arm64 -DCMAKE_OSX_DEPLOYMENT_TARGET=13.0
cmake --build "$vendor/build" --target psmoveapi --parallel 2
lib="$vendor/libpsmoveapi.dylib"
cp "$vendor/build/libpsmoveapi.dylib" "$lib"
lipo -verify_arch arm64 "$lib"
codesign --force --sign - --timestamp=none "$lib"
cp "$src/COPYING" src-tauri/resources/PSMoveAPI-LICENSE.txt
cp "$hid/LICENSE-bsd.txt" src-tauri/resources/HIDAPI-LICENSE.txt
cp crates/move-motion/vendor/vqf/LICENSE.txt src-tauri/resources/VQF-LICENSE.txt
cp ../LICENSE src-tauri/resources/Move-Studio-LICENSE.txt
cp ../ui/THREE-LICENSE.txt ../games/neon-hat/SHADER-LICENSE.txt ../website/public/fonts/geist-LICENSE.txt src-tauri/resources/
for name in react react-dom scheduler; do
    cp "frontend/node_modules/$name/LICENSE" "src-tauri/resources/$name-LICENSE.txt"
done
if [[ ${1:-} == --private-eye ]]; then
    eye="$src/external/PS3EYEDriver"
    pin "$eye" b31402953d7d7b0c24b05c79b9c5933fce2b4773
    # The installed Homebrew bottle can target a newer OS than the application.
    usb="$vendor/libusb-1.0.30"
    archive="$usb.tar.bz2"
    if [[ ! -f "$archive" ]]; then
        curl -fsSL --retry 2 https://github.com/libusb/libusb/releases/download/v1.0.30/libusb-1.0.30.tar.bz2 -o "$archive.part"
        mv "$archive.part" "$archive"
    fi
    echo "fea36f34f9156400209595e300840767ab1a385ede1dc7ee893015aea9c6dbaf  $archive" | shasum -a 256 -c -
    tar -xjf "$archive" -C "$vendor"
    (cd "$usb" && ./configure --disable-static --enable-shared --prefix="$vendor/usb" && make -C libusb -j2)
    dylib=libusb-1.0.0.dylib
    cp "$usb/libusb/.libs/$dylib" "$vendor/$dylib"
    chmod u+w "$vendor/$dylib"
    install_name_tool -id "@rpath/$dylib" "$vendor/$dylib"
    codesign --force --sign - --timestamp=none "$vendor/$dylib"
    clang++ -arch arm64 -std=c++17 -O2 -I"$eye/src" -I"$usb/libusb" \
        ../native/ps-eye/eye_stream.cpp "$eye/src/ps3eye.cpp" "$vendor/$dylib" \
        -Wl,-rpath,@executable_path/../Frameworks -o "$vendor/eye_stream"
    codesign --force --sign - --timestamp=none "$vendor/eye_stream"
fi
shasum -a 256 "$lib"
