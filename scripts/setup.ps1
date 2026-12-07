# Install the SWI-Prolog runtime inside the active project environment.
$ErrorActionPreference = 'Stop'
$envName = 'abyss-archive'
$swiplVersion = '11.0.1'
$build = 'swipl-11.0.1-2.x64.exe'
$sha256 = '6db556361b0cc8fea06c019c635785801409fa9cf12b3c2d2dc6a4cf0d8b72cb'

function Confirm-Exit([string] $Step) {
    if ($LASTEXITCODE -ne 0) { throw "$Step failed with exit code $LASTEXITCODE." }
}

if ($env:OS -ne 'Windows_NT' -or -not [Environment]::Is64BitOperatingSystem) {
    throw 'This setup script requires Windows x64 and Conda.'
}
if (-not $env:CONDA_PREFIX -or (Split-Path -Leaf $env:CONDA_PREFIX) -ne $envName) {
    throw 'Activate abyss-archive first. On a fresh checkout, run conda env create --file environment.yml, then conda activate abyss-archive.'
}
$envPath = $env:CONDA_PREFIX
$pythonExe = Join-Path $envPath 'python.exe'
$extractor = Join-Path $envPath 'bin/7z.exe'
if (-not (Test-Path -LiteralPath $pythonExe) -or -not (Test-Path -LiteralPath $extractor)) {
    throw 'Missing Conda dependencies. From the project directory, run conda env update --file environment.yml.'
}
& $pythonExe -I -c 'import pyperplan'
Confirm-Exit 'Checking the planner installed by environment.yml'

$dist = Join-Path $envPath 'Library/swipl'
$marker = Join-Path $dist '.abyss-distribution'
$swipl = Join-Path $dist 'bin/swipl.exe'
$installed = (Test-Path -LiteralPath $swipl) -and (Test-Path -LiteralPath $marker) -and
    ((Get-Content -LiteralPath $marker -Raw).Trim() -eq $sha256)
if (-not $installed) {
    $download = New-TemporaryFile
    try {
        $ProgressPreference = 'SilentlyContinue'
        Invoke-WebRequest -UseBasicParsing -Uri "https://www.swi-prolog.org/download/stable/bin/$build" -OutFile $download.FullName
        if ((Get-FileHash -Algorithm SHA256 -LiteralPath $download.FullName).Hash -ne $sha256) {
            throw 'SWI-Prolog distribution checksum mismatch.'
        }
        & $extractor x -tNsis $download.FullName "-o$dist" -y | Out-Null
        Confirm-Exit 'Extracting SWI-Prolog'
        & $swipl -q -g 'use_module(library(process)),use_module(library(plunit))' -t halt
        Confirm-Exit 'Checking Prolog libraries'
        Set-Content -LiteralPath $marker -Value $sha256 -Encoding ASCII
    } finally {
        Remove-Item -LiteralPath $download.FullName
    }
}

# Scripts is on PATH only when Conda activates this environment.
$launcher = Join-Path $envPath 'Scripts/swipl.cmd'
Set-Content -LiteralPath $launcher -Encoding ASCII -Value @(
    '@echo off'
    '"%~dp0..\Library\swipl\bin\swipl.exe" %*'
    'exit /b %errorlevel%'
)
$version = & $swipl --version
Confirm-Exit 'Checking SWI-Prolog version'
if ($version -notlike "* $swiplVersion *") { throw "Unexpected SWI-Prolog build: $version" }
Write-Output "$version | $envPath"
Write-Output 'Start the server from the project directory, then open http://127.0.0.1:8042/'
Write-Output 'swipl -q -s src/web_server.pl -g web_server:serve -t halt'
