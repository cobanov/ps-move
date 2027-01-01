# Build an isolated Windows x64 preview without installing it or opening hardware.
[CmdletBinding()]
param([switch]$WithLocalEye, [string]$CertificateThumbprint, [uri]$TimestampUrl)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
Push-Location $PSScriptRoot
try {
    if ($TimestampUrl -and !$CertificateThumbprint) {throw 'A timestamp URL requires a code signing identity.'}
    if ($CertificateThumbprint) {
        if ($WithLocalEye) {throw 'The private camera helper is excluded from signing.'}
        if ($CertificateThumbprint -notmatch '^[a-fA-F0-9]{40}$' -or !$TimestampUrl -or !$TimestampUrl.IsAbsoluteUri -or
            $TimestampUrl.Scheme -ne 'https' -or $TimestampUrl.UserInfo) {
            throw 'Provide a signing thumbprint and an HTTPS timestamp URL without credentials.'
        }
        $cert = Get-ChildItem Cert:\CurrentUser\My -CodeSigningCert |
            Where-Object {$_.Thumbprint -eq $CertificateThumbprint -and $_.HasPrivateKey -and
                $_.NotBefore -le (Get-Date) -and $_.NotAfter -gt (Get-Date)}
        if (!$cert) {throw 'A current code signing certificate with an accessible key is required.'}
    }
    $version = (Get-Content src-tauri/tauri.conf.json -Raw | ConvertFrom-Json).version
    $edition = if ($WithLocalEye) { 'private-eye' } else { 'standard' }
    $out = Join-Path (Split-Path $PSScriptRoot) "artifacts/windows-x64/$version-$edition"
    $portable = Join-Path $out 'Move Studio'
    $assets = Join-Path $PSScriptRoot 'src-tauri/resources'
    & ./Prepare.ps1 -WithLocalEye:$WithLocalEye
    $names = @('PSMoveAPI-LICENSE.txt','VQF-LICENSE.txt','THREE-LICENSE.txt','geist-LICENSE.txt','SHADER-LICENSE.txt','psmoveapi.dll')
    if ($WithLocalEye) { $names += @('eye_stream.exe','libusb-1.0.dll') }
    $names += @('ThirdParty-Notices.txt','React-LICENSE.txt','ReactDOM-LICENSE.txt','Scheduler-LICENSE.txt','Dependencies.json','Move-Studio-LICENSE.txt')
    Copy-Item -LiteralPath '../LICENSE' -Destination "$assets/Move-Studio-LICENSE.txt"
    Copy-Item -LiteralPath 'frontend/node_modules/react/LICENSE' -Destination "$assets/React-LICENSE.txt"
    Copy-Item -LiteralPath 'frontend/node_modules/react-dom/LICENSE' -Destination "$assets/ReactDOM-LICENSE.txt"
    Copy-Item -LiteralPath 'frontend/node_modules/scheduler/LICENSE' -Destination "$assets/Scheduler-LICENSE.txt"
    $manifest = cargo metadata --format-version 1 --locked --filter-platform x86_64-pc-windows-msvc
    if ($LASTEXITCODE) {throw 'Could not read locked Cargo metadata.'}
    $packages = ($manifest | ConvertFrom-Json -Depth 100 -AsHashtable).packages
    & ./Write-Notices.ps1 -Packages $packages -Destination "$assets/ThirdParty-Notices.txt" -WithLocalEye:$WithLocalEye
    $crates = $packages |
        ForEach-Object { [ordered]@{name=$_.name;version=$_.version;license=$_.license} } |
        Sort-Object {$_['name']}, {$_['version']}
    $js = foreach ($dep in @('react','react-dom','scheduler')) {
        $pkg = Get-Content "frontend/node_modules/$dep/package.json" -Raw | ConvertFrom-Json
        [ordered]@{name=$pkg.name;version=$pkg.version;license=$pkg.license}
    }
    $files = foreach ($name in $names | Where-Object {$_ -match '\.(exe|dll)$'}) {
        [ordered]@{name=$name;sha256=(Get-FileHash -LiteralPath "$assets/$name").Hash}
    }
    [ordered]@{app=$version;target='x86_64-pc-windows-msvc';edition=$edition;native=$files;cargoGraph=$crates;frontend=$js;threeJSRevision=188;vqf="2.1.2";psMoveAPI="4.0.12";webview="WebView2"} |
        ConvertTo-Json -Depth 6 | Set-Content "$assets/Dependencies.json" -Encoding utf8NoBOM
    foreach ($file in Get-ChildItem -LiteralPath $assets -Force) {
        if ($file.PSIsContainer -or $file.Name -notin $names){ throw "Unexpected resource $($file.Name)" }
    }
    $buildArgs = @('build','--bundles','msi')
    if ($CertificateThumbprint) {
        $sign = @{bundle=@{windows=@{certificateThumbprint=$CertificateThumbprint;digestAlgorithm='sha256';timestampUrl=$TimestampUrl.AbsoluteUri;tsp=$true}}}
        $signConfig = Join-Path $env:TEMP ("move-sign-"+[guid]::NewGuid()+'.json')
        $sign | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath $signConfig -Encoding utf8NoBOM
        $buildArgs += @('--config',$signConfig)
    }
    try {
        & ./frontend/node_modules/.bin/tauri.cmd @buildArgs -- --locked
        if ($LASTEXITCODE) {throw 'Tauri build failed.'}
    } finally {
        if ($CertificateThumbprint) {Remove-Item -LiteralPath $signConfig}
    }
    $msi = Get-Item -LiteralPath "target/release/bundle/msi/Move Studio_${version}_x64_en-US.msi"
    # Release the MSI database even when two editions are built by the same host.
    $installer = New-Object -ComObject WindowsInstaller.Installer
    $db = $view = $null
    try {
        $db = $installer.OpenDatabase($msi.FullName,0)
        $view = $db.OpenView('SELECT `FileName` FROM `File`')
        $view.Execute()
        $entries = while ($record = $view.Fetch()) {
            try { $record.StringData(1).Split('|')[-1] }
            finally { [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($record) }
        }
        $view.Close()
    } finally {
        foreach ($object in @($view,$db,$installer)) {
            if ($null -ne $object) { [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($object) }
        }
    }
    foreach ($name in $names) { if ($name -notin $entries) { throw "MSI missing $name" } }
    foreach ($file in $entries) {
        if ($file -notin $names -and $file -notin @('move-studio.exe','Move Studio.exe','MicrosoftEdgeWebview2Setup.exe')) {
            throw "Unexpected MSI entry $file"
        }
    }
    if (!($entries -match '^move[ -]studio\.exe$')) {throw 'MSI missing executable.'}
    New-Item -ItemType Directory -Path $portable -Force | Out-Null
    $exe = "$portable/Move Studio.exe"
    $bundle = "$out/Move-Studio-$version-$edition.msi"
    Copy-Item -LiteralPath 'target/release/move-studio.exe' -Destination $exe -Force
    foreach ($name in $names) { Copy-Item -LiteralPath "$assets/$name" -Destination $portable -Force }
    foreach ($file in Get-ChildItem -LiteralPath $portable -Force) {
        if ($file.PSIsContainer -or ($file.Name -ne 'Move Studio.exe' -and $file.Name -notin $names)){throw 'Unexpected portable file.'}
    }
    Copy-Item -LiteralPath $msi.FullName -Destination $bundle -Force
    if ($CertificateThumbprint) {
        foreach ($file in @($exe,$bundle)) {
            $signature = Get-AuthenticodeSignature -LiteralPath $file
            if ($signature.Status -ne 'Valid' -or !$signature.TimeStamperCertificate -or
                $signature.SignerCertificate.Thumbprint -ne $CertificateThumbprint) {
                throw "Unexpected signer, missing timestamp or invalid signature for $file."
            }
        }
    }
    $process = Start-Process -FilePath $exe -ArgumentList '--check-package' -WindowStyle Hidden -PassThru -Wait
    if ($process.ExitCode -ne 0) {throw 'Offline package check failed.'}
    $archive = "$out/Move-Studio-$version-$edition.zip"
    Compress-Archive -LiteralPath $portable -DestinationPath $archive -Force
    @($bundle,$archive,$exe) | ForEach-Object {
        $hash = (Get-FileHash -LiteralPath $_).Hash.ToLowerInvariant()
        "$hash  "+[System.IO.Path]::GetRelativePath($out,$_).Replace('\','/')
    } | Set-Content -LiteralPath "$out/SHA256SUMS.txt" -Encoding ascii
    Write-Output "Verified offline package. MSI has $($entries.Count) files. Output $out"
} finally { Pop-Location }
