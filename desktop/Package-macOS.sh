#!/bin/bash
# Default and --private-eye builds stay local. Only --notarize contacts Apple.
set -euo pipefail
cd "$(dirname "$0")"
export CARGO_BUILD_JOBS="${CARGO_BUILD_JOBS:-2}" MACOSX_DEPLOYMENT_TARGET=13.0
[[ $# -le 1 ]] || { echo "Choose one packaging mode" >&2; exit 2; }
mode=${1:-}
if [[ "$mode" == --notarize ]]; then
    : "${MOVE_MAC_IDENTITY:?Set the Developer ID Application certificate fingerprint}"
    : "${MOVE_NOTARY_PROFILE:?Set the notarytool Keychain profile name}"
    [[ "$MOVE_MAC_IDENTITY" =~ ^[0-9A-Fa-f]{40}$ ]] || exit 2
    security find-identity -v -p codesigning | grep -iF "$MOVE_MAC_IDENTITY" | grep -F '"Developer ID Application:' >/dev/null ||
        { echo 'A valid Developer ID Application identity is required' >&2; exit 1; }
    xcrun --find notarytool >/dev/null
    xcrun --find stapler >/dev/null
    bash ./Prepare-macOS.sh
    # The bridge embeds this exact file's digest during compilation.
    codesign --force --timestamp --sign "$MOVE_MAC_IDENTITY" vendor/macos/libpsmoveapi.dylib
else
    bash ./Prepare-macOS.sh "$@"
fi
# The offline license inventory also reads crates outside the release build.
cargo fetch --locked --target aarch64-apple-darwin
./frontend/node_modules/.bin/tauri build --bundles app --ci --no-sign -- --locked
base="target/release/bundle/macos/Move Studio.app"
version=$(plutil -extract CFBundleShortVersionString raw "$base/Contents/Info.plist")
vendor="$PWD/vendor/macos"
mkdir -p ../artifacts/macos-arm64
out=$(mktemp -d "$PWD/../artifacts/macos-arm64/$version.XXXXXX")
node macos-notices.mjs "$base/Contents/Resources"
notarize() {
    local upload="$1" target="$2" receipt="$3"
    xcrun notarytool submit "$upload" --keychain-profile "$MOVE_NOTARY_PROFILE" \
        --wait --output-format json > "$receipt"
    if [[ $(plutil -extract status raw "$receipt") != Accepted ]]; then
        echo "Notarization rejected. Inspect $receipt" >&2
        exit 1
    fi
    xcrun stapler staple "$target"
    xcrun stapler validate "$target"
}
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
    if [[ "$mode" == --notarize ]]; then
        [[ "$edition" == standard ]] || exit 2
        codesign --force --sign "$MOVE_MAC_IDENTITY" --options runtime --timestamp "$app"
    else
        codesign --force --sign - --timestamp=none "$app"
    fi
    bash ../scripts/validation/macos_package.sh "$app" "$edition"
    if [[ "$mode" == --notarize ]]; then
        mkdir -p "$out/receipts"
        ditto -c -k --sequesterRsrc --keepParent "$app" "$out/receipts/submit.zip"
        notarize "$out/receipts/submit.zip" "$app" "$out/receipts/app.json"
        spctl --assess --type execute "$app"
    fi
    ditto -c -k --sequesterRsrc --keepParent "$app" "$out/$name.zip"
    hdiutil create -quiet -format UDZO -volname "Move Studio $version" -srcfolder "$dir" "$out/$name.dmg"
    if [[ "$mode" == --notarize ]]; then
        codesign --force --timestamp --sign "$MOVE_MAC_IDENTITY" "$out/$name.dmg"
        notarize "$out/$name.dmg" "$out/$name.dmg" "$out/receipts/dmg.json"
        codesign --verify --strict "$out/$name.dmg"
        spctl --assess --type open --context context:primary-signature "$out/$name.dmg"
    fi
    hdiutil verify "$out/$name.dmg" >/dev/null
    (cd "$out" && shasum -a 256 "$name.zip" "$name.dmg" >> SHA256SUMS.txt)
}
bundle standard
if [[ ${1:-} == --private-eye ]]; then bundle private-eye; fi
(cd "$out" && shasum -a 256 -c SHA256SUMS.txt)
echo "Artifacts: $out"
