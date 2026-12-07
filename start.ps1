# Run from any working directory. setup.ps1 installs both SWI and Pyperplan.
param([ValidateSet('web','text')][string]$Mode = 'web')
$ErrorActionPreference = 'Stop'
$entry = if ($Mode -eq 'text') { 'src/play_zh.pl' } else { 'src/web_server.pl' }
$goal = if ($Mode -eq 'text') { 'play_zh:play' } else { 'web_server:serve' }
Push-Location -LiteralPath $PSScriptRoot
try {
    if ($env:CONDA_DEFAULT_ENV -eq 'abyss-archive' -and (Get-Command swipl -ErrorAction SilentlyContinue)) {
        & swipl -q -s $entry -g $goal -t halt
    } else {
        & conda run --no-capture-output -n abyss-archive swipl -q -s $entry -g $goal -t halt
    }
    $result = $LASTEXITCODE
} finally {
    Pop-Location
}
exit $result
