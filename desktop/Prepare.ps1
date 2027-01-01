# Prepare local assets for the native Windows build. No installs, pairing or driver changes.
[CmdletBinding()]
param([switch]$WithLocalEye)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$sdk = 'psmoveapi-4.0.12-windows-msvc2017-x64'
$vendor = Join-Path $root 'vendor'
$folder = Join-Path $vendor "$sdk\$sdk"
$dll = Join-Path $folder 'lib\psmoveapi.dll'
if (!(Test-Path -LiteralPath $dll)) {
    $archive = Join-Path $env:TEMP ("$sdk-" + [guid]::NewGuid() + '.zip')
    try {
        Invoke-WebRequest "https://github.com/thp/psmoveapi/releases/download/4.0.12/$sdk.zip" -OutFile $archive
        if ((Get-FileHash $archive).Hash -ne '78993822fe76a3f102ca24a66c19c51637e398549081ea6fecc9d6b2c3399236') {
            throw 'Unexpected SDK archive digest. Extraction cancelled.'
        }
        Expand-Archive -LiteralPath $archive -DestinationPath (Join-Path $vendor $sdk)
    } finally {
        if (Test-Path -LiteralPath $archive) { Remove-Item -LiteralPath $archive }
    }
}
if ((Get-FileHash $dll).Hash -ne 'b0cf9d566d35d7adf4cdd08829d1ba89b2a8462cf695e3a7456a56d90b2427b7') {
    throw 'Unexpected SDK DLL digest.'
}
$dest = Join-Path $PSScriptRoot 'src-tauri\resources'
New-Item -ItemType Directory -Force $dest | Out-Null
Copy-Item -LiteralPath $dll -Destination $dest
Copy-Item -LiteralPath "$folder\COPYING" -Destination "$dest\PSMoveAPI-LICENSE.txt"
Copy-Item -LiteralPath "$PSScriptRoot\crates\move-motion\vendor\vqf\LICENSE.txt" -Destination "$dest\VQF-LICENSE.txt"
Copy-Item -LiteralPath "$root\ui\THREE-LICENSE.txt","$root\website\public\fonts\geist-LICENSE.txt","$root\games\neon-hat\SHADER-LICENSE.txt" -Destination $dest
$expectedEye = @{
    'eye_stream.exe' = '974CE0397C12D016B18AE8A0E72A553EDFDB8F96D9A782947B80E126BB7AE275'
    'libusb-1.0.dll' = '7CBF37E76DAE9C840C7E8DBF7348EE8897DCC86C8BA45E46ADA60B89411569F7'
}
foreach ($item in @('eye_stream.exe','libusb-1.0.dll')) {
    $target = Join-Path $dest $item
    if ($WithLocalEye) {
        if ((Get-FileHash -LiteralPath "$vendor\PS3EYEDriver\$item").Hash -ne $expectedEye[$item]) {
            throw "Local PS Eye helper changed. Review before packaging."
        }
        Copy-Item -LiteralPath "$vendor\PS3EYEDriver\$item" -Destination $target
    } else {
        # WiX also discovers loose DLLs from earlier builds in target/release.
        # Only clear known copies in the two generated build locations.
        $releaseCopy = Join-Path $PSScriptRoot "target/release/$item"
        foreach ($generated in @($target,$releaseCopy)) {
            if (Test-Path -LiteralPath $generated -PathType Leaf) {
                if ((Get-FileHash -LiteralPath $generated).Hash -ne $expectedEye[$item]) {
                    throw "Unexpected file in build output. Review $generated before retrying."
                }
                Remove-Item -LiteralPath $generated
            }
        }
    }
}
Write-Output "Prepared Move Studio resources. Local PS Eye helper included = $WithLocalEye"
