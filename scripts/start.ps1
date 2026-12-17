param([ValidateSet('frontend','backend')][string]$Service='frontend')
$ProjectRoot=Split-Path -Parent $PSScriptRoot
Push-Location $ProjectRoot
try {
 if($Service -eq 'frontend'){npm --prefix frontend run dev}
 else {& "$ProjectRoot/.venv/Scripts/python.exe" -B -m uvicorn backend.app.main:create_app --factory --host 127.0.0.1 --port 8000 --workers 1 --no-access-log}
} finally {Pop-Location}
