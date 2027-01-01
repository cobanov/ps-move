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
foreach ($item in @('eye_stream.exe','libusb-1.0.dll')) {
    $target = Join-Path $dest $item
    if ($WithLocalEye) {
        Copy-Item -LiteralPath "$vendor\PS3EYEDriver\$item" -Destination $target
    } elseif (Test-Path -LiteralPath $target) {
        Remove-Item -LiteralPath $target
    }
}
Write-Output "Prepared Move Studio resources. Local PS Eye helper included = $WithLocalEye"
