# Testing

Start the main local frontend/backend first. Install pinned dependencies and provision the authorized offline bundle as described in README.md.

```powershell
./scripts/test.ps1
npm --prefix frontend run test:browser
npm --prefix frontend run test:camera
$env:PYTHONPATH=(Join-Path $PWD 'research/original')
.\.venv\Scripts\python.exe -B -m pytest research/original/tests -q -p no:cacheprovider
Remove-Item Env:PYTHONPATH
.\.venv\Scripts\python.exe -B tools/verify_integrity.py
node tools/dependency_audit.mjs
```

Unit tests cover repository validation, unavailable/quota/corrupt storage, migration, imports, quiz logic, rewards, duplicate prevention and calendar behavior. Backend tests separate mocked service cases from real checkpoint inference. Original research tests exercise copied unchanged code; original file integrity is checked separately against the 128-file SHA-256 manifest.

Browser tests cover real upload inference, all active learning features, English/Arabic, mobile/desktop, themes, accessibility, real same-origin multi-tab writes and backups. Redesign tests traverse 22 routes in 8 locale/theme/viewport combinations. Optional screenshots use `SIGNLEARN_REVIEW_DIR` outside the project. Browser evidence defaults to ignored `.runtime/test-evidence/`.

Virtual-camera tests require the authorized `.runtime/camera/hand-loop.y4m` fixture; configuration fails closed if missing. Chrome receives explicit fake-device flags. **Do not remove those flags or substitute a physical device during automation.** Tests verify cancellation, stream cleanup, stabilized feedback and no prediction-only XP. Qualifying practice requires actual active-visible time and an explicit Finish action.

Mocks, historical annotated report images and provisional English development data do not establish independent recognition accuracy. No final test dataset or new training is used for UI/repository verification. Physical webcam testing remains manual: press Start, grant permission, inspect actual feedback, pause/resume and Stop; verify the browser camera indicator stops. Sound is optional and visual feedback remains complete with sound disabled.

Production build success is a packaging check, not content approval. Candidate illustration delivery is a local-development feature; production retains existing educational approval gates.

## Mentor prototype tests

Public unit tests use explicitly synthetic hand coordinates and aggregate template descriptors; they do not replace physical gesture validation. `tools/mentor_live_validation.mjs` requires owner-provided authorized Y4M fixtures in ignored `.runtime/phase12/inputs/` and fails rather than using a physical camera. Calibration and benchmarks similarly require private authorized data and are opt-in. See MENTOR_REQUIREMENTS_IMPLEMENTATION.md for exact evidence categories and limitations.

Before using the skeleton on a clean checkout, run `python tools/setup_mediapipe.py --download-model` after npm ci, or supply an authorized local model through `--model-source`. The setup utility never requests a camera.
