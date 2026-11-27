$ErrorActionPreference = "Stop"
Push-Location (Join-Path $PSScriptRoot "..")
try {
    uv sync --project backend --python 3.12 --group package --locked
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    npm ci
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
} finally {
    Pop-Location
}
