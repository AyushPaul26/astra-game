# Re-export the saved editable source. Without -Publish this only compares against the existing runtime.
param([string]$Blender, [switch]$Publish)
$ErrorActionPreference = 'Stop'
if (-not $Blender) {
    $App = Get-Command blender -ErrorAction SilentlyContinue
    if ($App) { $Blender = $App.Source }
    else { $Blender = 'C:\Program Files\Blender Foundation\Blender 5.3\blender.exe' }
}
if (-not (Test-Path -LiteralPath $Blender)) { throw 'Use -Blender with a local Blender executable.' }
Push-Location (Join-Path $PSScriptRoot '../..')
try {
    & $Blender -b --factory-startup art/source/strait/Strait.blend -t 4 --python-exit-code 1 -P art/source/strait/export.py
    if ($LASTEXITCODE) { throw 'Source export failed.' }
    if ($Publish) { node dev/characters/pack.cjs --write }
    else { node dev/characters/pack.cjs --compare-export }
    if ($LASTEXITCODE) { throw 'Validation or comparison failed.' }
} finally {
    Pop-Location
}
