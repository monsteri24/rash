$ErrorActionPreference = 'Stop'
$key = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\Rash'
$dir = Join-Path $env:LOCALAPPDATA 'Programs\Rash'
$menu = Join-Path ([Environment]::GetFolderPath('Programs')) 'Rash'
if (!( [Environment]::Is64BitProcess ) -or (Test-Path $key) -or (Test-Path $dir) -or (Test-Path $menu)) {
    throw 'Use 64-bit PowerShell on a clean Windows test account.'
}
function Invoke-SetupTest($path) {
    $result = Start-Process -FilePath $path -ArgumentList '/S' -Wait -PassThru
    if ($result.ExitCode -ne 0) { throw "Exit code $($result.ExitCode)" }
}
Invoke-SetupTest "$PSScriptRoot\Rash-Setup.exe"
$app = Get-ItemProperty $key
if ($app.DisplayName -ne 'Rash' -or $app.UninstallString -ne ('"' + $dir + '\Uninstall.exe"')) { throw 'Registration failed' }
foreach ($file in @("$dir\Rash.exe","$dir\WebView2Loader.dll","$dir\Companion\node.exe","$menu\Rash.lnk")) {
    if (!(Test-Path $file)) { throw "Missing $file" }
}
Invoke-SetupTest "$dir\Uninstall.exe"
if ((Test-Path $key) -or (Test-Path "$dir\Rash.exe") -or (Test-Path "$menu\Rash.lnk")) { throw 'Uninstall failed' }
Write-Output 'Rash registration and uninstall passed.'
