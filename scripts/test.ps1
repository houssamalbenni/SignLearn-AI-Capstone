$ProjectRoot=Split-Path -Parent $PSScriptRoot
Push-Location $ProjectRoot
try {
 npm --prefix frontend test
 if($LASTEXITCODE -ne 0){throw 'Frontend tests failed'}
 npm --prefix frontend run typecheck
 if($LASTEXITCODE -ne 0){throw 'TypeScript failed'}
 npm --prefix frontend run lint
 if($LASTEXITCODE -ne 0){throw 'Lint failed'}
 npm --prefix frontend run build
 if($LASTEXITCODE -ne 0){throw 'Build failed'}
 & "$ProjectRoot/.venv/Scripts/python.exe" -B -m pytest backend/tests -q -p no:cacheprovider
 if($LASTEXITCODE -ne 0){throw 'Backend tests failed'}
} finally {Pop-Location}
