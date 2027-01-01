# Read the final archives without installing anything. Requires PowerShell 7 and 7-Zip.
[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$Directory,
    [string]$SevenZip = "$env:ProgramFiles\7-Zip\7z.exe"
)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
$root = (Resolve-Path -LiteralPath $Directory).Path
$portable = Join-Path $root 'Move Studio'
$msi = @(Get-ChildItem -LiteralPath $root -Filter '*.msi' -File)
$zip = @(Get-ChildItem -LiteralPath $root -Filter '*.zip' -File)
if ($msi.Count -ne 1 -or $zip.Count -ne 1) {throw 'Expected one MSI and one ZIP.'}
$checksums = Get-Content -LiteralPath "$root/SHA256SUMS.txt"
foreach ($file in @($msi[0].Name,$zip[0].Name,'Move Studio/Move Studio.exe')) {
    $digest = (Get-FileHash -LiteralPath "$root/$file").Hash
    if ("$digest  $file" -notin $checksums) {throw "Missing or incorrect digest for $file"}
}
$expected = @{}
foreach ($file in Get-ChildItem -LiteralPath $portable -File -Force) {
    $expected["Move Studio/$($file.Name)"] = (Get-FileHash -LiteralPath $file.FullName).Hash
}
$archive = [IO.Compression.ZipFile]::OpenRead($zip[0].FullName)
try {
    $remaining = $expected.Clone()
    foreach ($entry in $archive.Entries) {
        $name = $entry.FullName.Replace('\','/')
        $stream = $entry.Open()
        try {
            if ((Get-FileHash -InputStream $stream).Hash -ne $remaining[$name]) {throw "Unexpected ZIP entry $name"}
            $remaining.Remove($name)
        } finally { $stream.Dispose() }
    }
    if ($remaining.Count) {throw 'Incomplete ZIP.'}
} finally { $archive.Dispose() }

# WiX stores files under component IDs. Compare all payload digests including duplicates.
$folder = New-Item -ItemType Directory -Path (Join-Path ([IO.Path]::GetTempPath()) ([guid]::NewGuid().ToString()))
try {
    & $SevenZip e -y "-o$($folder.FullName)" $msi[0].FullName | Out-Null
    if ($LASTEXITCODE) {throw 'Could not read MSI cabinet.'}
    $files = @(Get-ChildItem -LiteralPath $folder.FullName -Force -File)
    # Tauri marks the unsigned executable with its bundle type for the installer,
    # then restores the portable copy. Compare in memory, keeping both files intact.
    $binary = [IO.File]::ReadAllBytes("$portable/Move Studio.exe")
    $marker = '__TAURI_BUNDLE_TYPE_VAR_UNK'
    $text = [Text.Encoding]::ASCII.GetString($binary)
    $index = $text.IndexOf($marker,[StringComparison]::Ordinal)
    if ($index -lt 0 -or $index -ne $text.LastIndexOf($marker,[StringComparison]::Ordinal)) {
        throw 'Expected one portable bundle type marker in this unsigned preview.'
    }
    [Text.Encoding]::ASCII.GetBytes('MSI').CopyTo($binary,$index+$marker.Length-3)
    $expected['Move Studio/Move Studio.exe'] = [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($binary))
    $actual = @($files | Get-FileHash | Select-Object -ExpandProperty Hash | Sort-Object)
    if ($files.Count -ne $expected.Count -or (Compare-Object @($expected.Values | Sort-Object) $actual)) {
        throw 'The MSI contains a different payload.'
    }
    Write-Output "$($msi[0].Name) matches its ZIP and portable folder after the Tauri marker check ($($files.Count) files)."
} finally {
    Get-ChildItem -LiteralPath $folder.FullName -Force -File | ForEach-Object {Remove-Item -LiteralPath $_.FullName -Force}
    Remove-Item -LiteralPath $folder.FullName
}
