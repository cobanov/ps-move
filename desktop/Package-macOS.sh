#!/bin/bash
# Local Apple Silicon previews. No Developer ID access or upload.
set -euo pipefail
cd "$(dirname "$0")"
export CARGO_BUILD_JOBS="${CARGO_BUILD_JOBS:-2}" MACOSX_DEPLOYMENT_TARGET=13.0
bash ./Prepare-macOS.sh "$@"
# The offline license inventory also reads crates outside the release build.
cargo fetch --locked --target aarch64-apple-darwin
./frontend/node_modules/.bin/tauri build --bundles app --ci --no-sign -- --locked
base="target/release/bundle/macos/Move Studio.app"
version=$(plutil -extract CFBundleShortVersionString raw "$base/Contents/Info.plist")
vendor="$PWD/vendor/macos"
mkdir -p ../artifacts/macos-arm64
out=$(mktemp -d "$PWD/../artifacts/macos-arm64/$version.XXXXXX")
node macos-notices.mjs "$base/Contents/Resources"
function bundle() {
    local edition="$1"
    local name="Move-Studio-$version-macos-arm64-$edition"
    local dir="$out/$edition"
    local app="$dir/Move Studio.app"
    local files="$app/Contents"
    mkdir -p "$dir"
    ditto "$base" "$app"
    mkdir -p "$files/Frameworks"
    cp "$vendor/libpsmoveapi.dylib" "$files/Frameworks/"
    if [[ "$edition" == private-eye ]]; then
        cp "$vendor/eye_stream" "$files/MacOS/"
        cp "$vendor/libusb-1.0.0.dylib" "$files/Frameworks/"
        cp "$vendor/src/external/PS3EYEDriver/LICENSE" "$files/Resources/PS3EYEDriver-LICENSE.txt"
        cp "$vendor/libusb-1.0.30/COPYING" "$files/Resources/libusb-LICENSE.txt"
        printf 'Local PS Eye helper, PS3EYEDriver b314029, libusb 1.0.30\n' >> "$files/Resources/ThirdParty-Notices.txt"
    fi
    codesign --force --sign - --timestamp=none "$app"
    bash ../scripts/validation/macos_package.sh "$app" "$edition"
    ditto -c -k --sequesterRsrc --keepParent "$app" "$out/$name.zip"
    hdiutil create -quiet -format UDZO -volname "Move Studio $version" -srcfolder "$dir" "$out/$name.dmg"
    hdiutil verify "$out/$name.dmg" >/dev/null
    (cd "$out" && shasum -a 256 "$name.zip" "$name.dmg" >> SHA256SUMS.txt)
}
bundle standard
if [[ ${1:-} == --private-eye ]]; then bundle private-eye; fi
(cd "$out" && shasum -a 256 -c SHA256SUMS.txt)
echo "Artifacts: $out"
