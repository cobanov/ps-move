# Gather notices from the exact locked Windows dependency graph, including build tools.
[CmdletBinding()]
param(
    [Parameter(Mandatory)][object[]]$Packages,
    [Parameter(Mandatory)][string]$Destination,
    [switch]$WithLocalEye
)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
$bundled = Join-Path $PSScriptRoot 'notices'
$shared = @{
    'include_dir' = 'include_dir'
    'include_dir_macros' = 'include_dir'
    'alloc-stdlib' = 'alloc-stdlib'
    'tauri-plugin' = 'tauri-plugin'
    'webview2-com' = 'webview2-com'
    'webview2-com-macros' = 'webview2-com'
    'webview2-com-sys' = 'webview2-com'
}
$mpl = $Packages | Where-Object {$_['name'] -eq 'cssparser'} | Select-Object -First 1
$texts = [Collections.Generic.List[string]]::new()
$ids = [Collections.Generic.Dictionary[string,int]]::new([StringComparer]::Ordinal)
$index = [Collections.Generic.List[string]]::new()
function Register-MoveNotice([string]$Path) {
    $text = [IO.File]::ReadAllText($Path).Replace("`r","").TrimEnd()
    if (!$text -or $text.Contains([char]0)) { throw "Unreadable notice $Path" }
    if (!$ids.ContainsKey($text)) {
        $texts.Add($text)
        $ids.Add($text,$texts.Count)
    }
    return $ids[$text]
}
foreach ($dep in ($Packages | Sort-Object {$_['name']},{$_['version']})) {
    $name = $dep['name']
    $version = $dep['version']
    $license = $dep['license']
    if (!$license) { throw "Missing license metadata for $name" }
    if (!$dep['source']) { continue }  # Workspace crates use Move-Studio-LICENSE.txt
    if ($dep['source'] -notlike 'registry+*') {throw "Review non-registry crate $name"}
    $dir = Split-Path $dep['manifest_path']
    $files = @(Get-ChildItem -LiteralPath $dir -File | Where-Object {
        $_.Name -match '^(NOTICE|LICENSE|COPYING|LICENCE|UNLICENSE)'
    } | Sort-Object Name | Select-Object -ExpandProperty FullName)
    if (!$files.Count -and $shared.ContainsKey($name)) {
        $files = @(Join-Path $bundled ($shared[$name] + '.txt'))
    }
    if (!$files.Count -and $name -eq 'selectors' -and $license -eq 'MPL-2.0') {
        $files = @(Join-Path (Split-Path $mpl['manifest_path']) 'LICENSE')
    }
    if (!$files.Count) {throw "Supply a notice for $name $version"}
    $refs = foreach ($path in $files) { Register-MoveNotice $path }
    $index.Add("$name $version ($license) [$($refs -join ', ')] https://crates.io/crates/$name/$version")
}
$index.Add('PS Move API 4.0.12 includes HIDAPI from thp/hidapi 38681c7. BSD option selected.')
foreach ($name in @('hid-info','hid-bsd')) {
    $id = Register-MoveNotice "$bundled/$name.txt"
    $index.Add("HIDAPI $name [$id]")
}
if ($WithLocalEye) {
    foreach ($name in @('eye','libusb')) {
        $id = Register-MoveNotice "$bundled/$name.txt"
        $index.Add("Private local camera component $name [$id]")
    }
}
@(
    'Move Studio for Windows x64'
    'This software is based in part on the work of the Independent JPEG Group.'
    'The Windows Cargo graph includes build tools. Links identify the source version of each external crate.'
    'For components under the Mozilla Public License, the corresponding unmodified source is available at those links.'
    'See the adjacent notices for the SDK, VQF, user interface and application.'
    ''
    $index
    for ($i = 0; $i -lt $texts.Count; $i++) {
        ''
        "----- [$($i+1)] -----"
        $texts[$i]
    }
) | Set-Content -LiteralPath $Destination -Encoding utf8NoBOM
Write-Output "Collected $($texts.Count) distinct notice texts for $($Packages.Count) Cargo graph entries and native dependencies."
