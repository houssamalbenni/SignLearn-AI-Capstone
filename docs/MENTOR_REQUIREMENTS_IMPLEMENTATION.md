# Mentor requirements implementation

**Submission status: working experimental prototype with explicit limitations.** No physical webcam was activated, no model was trained or modified, and no final held-out dataset was accessed. Local application: **http://127.0.0.1:5173/**; Swagger: **http://127.0.0.1:8000/docs**.

## Mentor requirements and evidence

| Original mentor comment | Implemented solution | Exact source references | Verification evidence | Remaining limitations | Demonstration URL |
|---|---|---|---|---|---|
| Map dataset classes to the 28 chosen Arabic letters. | Central 32-class mapping: 28 lexical identities, four explicit exclusions; strict model/class/name resolver used by recognition and practice. | [mapping JSON](../frontend/src/content/mappings/arabic-classes.json), [resolver](../frontend/src/features/recognition/arabicMapping.ts), [32-row CSV](ARABIC_CLASS_MAPPING.csv) | Mapping unit tests and actual Arabic inference; original class IDs/names preserved. | Lexical mapping is not educational approval or Arabic handshape validation. | http://127.0.0.1:5173/practice/arabic/baa |
| Integrate real-time MediaPipe hand/finger tracking. | One existing webcam stream; local worker; 21 landmarks, skeleton toggle, extension, joint angles, normalized distances and orientation; one frame in flight. | [worker](../frontend/public/mediapipe/hand-worker.js), [hook](../frontend/src/features/hand-geometry/useHandGeometry.tsx), [measurements](../frontend/src/features/hand-geometry/geometry.ts), [aligned overlay](../frontend/src/features/camera/CameraFrameOverlay.tsx) | Real SDK + real YOLO controlled-browser tests checked 21 points/21 edges, mirror alignment, pause/resume and cleanup. | Monocular inference can infer hidden joints; handedness confidence is not landmark visibility. | http://127.0.0.1:5173/practice/english/c |
| Test deliberately incorrect attempts; false correct feedback misleads learners. | Conservative TRUE / FALSE / TRY AGAIN, freshness, confidence, stability, single-hand and region checks; eligible handshape required for TRUE; measured bilingual tips and retry. | [decision engine](../frontend/src/features/practice/feedback.ts), [feedback UI](../frontend/src/features/practice/MentorFeedback.tsx), [templates](../frontend/src/features/hand-geometry/templates.ts), [attempt matrix](INCORRECT_ATTEMPT_TEST_MATRIX.csv) | 26/26 policy checks; real C target match, real F against C mismatch, no-hand and two-hand uncertainty; synthetic/injected evidence labeled separately. | No independent real malformed-gesture validation, physical accuracy or FAR/FRR claim. No verified mastery awarded. | http://127.0.0.1:5173/practice/english/c |
| Specify how motion letters J/Z will be recognized. | Pinky/index trajectories, handshape gate, movement start/end, smoothing, normalization, discontinuity rejection, reset and reference-gated ordered DTW. | [temporal implementation](../frontend/src/features/hand-geometry/motion.ts), [motion tests](../frontend/src/features/hand-geometry/motion.test.ts), [segmentation tests](../frontend/src/features/hand-geometry/segmentation.test.ts) | Real landmark trajectory visualization using controlled translated stills; synthetic ordered-path/segmentation tests. Filmed-reference investigation found insufficient reliable evidence. | **J/Z semantic classification is disabled.** No calibrated reviewed temporal reference set; translated stills are not real J/Z demonstrations. | http://127.0.0.1:5173/practice/english/j and /practice/english/z |
| Use an LLM to turn measured differences into short Arabic/English tips. | Working deterministic bilingual rules plus optional loopback-only Ollama service; strict structured inputs, bounded calls, constrained phrases and fallback. Never decides correctness or receives images. | [provider](../backend/app/modules/corrections/provider.py), [route](../backend/app/modules/corrections/api.py), [client](../frontend/src/features/practice/corrections.ts), [configuration](../backend/.env.example) | Actual English/Arabic rule responses HTTP 200. Local-LLM transport, malformed output, cloud rejection, timeout/busy and cancellation paths are **mock-tested**. | **Actual GenAI NOT activated:** no Ollama executable, process, cached model or reachable port 11434 found on this machine. | http://127.0.0.1:8000/docs#/ and practice correction button |

## Supported targets and mapping

Eligible **right-hand English** development templates: **A, B, C, D, F, K, L, V, W, Y**. Existing B/C/F/L/V use six development references each. Added A/D/K/W/Y use 26 each (20 frozen eligible training + six development). The four remaining development observations per new letter supplied 20 descriptor checks: 20/20 compatible. Observed other-source-label comparisons: 0/1,055 compatible; some also informed the calibration gate, so this is **not independent accuracy or a false-acceptance rate**.

Unsupported static English targets: **E, G, H, I, M, N, O, P, Q, R, S, T, U, X**. J/Z require temporal evidence. All **28 Arabic** targets and **all left-hand** targets lack eligible correctness templates. Unsupported agreement remains TRY AGAIN/basic model agreement. Individual target/hand status: [108-row support inventory](HANDSHAPE_SUPPORT.csv).

The calibration audit inspected 776 distinct authorized training/development/reference images; 739 yielded usable single-hand geometry, all categorized Right. Arabic references provide at most two usable examples per letter, below the existing minimum. Missing Arabic training data and overlap/occlusion prevented broader support; thresholds were not relaxed. No right-hand anatomy was blindly mirrored.

Arabic distinctions include `ha` -> ه, `haa` -> ح, `ta` -> ت, `taa` -> ط; `yaa` -> ي. Excluded: `al` (article), `la` (ligature), `toot` (ة variant), `ya` (distinct dataset variant without a verified selected counterpart). The centralized CSV records reasons and original identities.

TRUE requires eight matching YOLO observations, feedback confidence >=0.70, fresh reliable single-hand geometry, compatible same-hand template and overlapping detection region. Geometry expires at 700 ms; YOLO at 1,200 ms; maximum evidence separation 900 ms; minimum region IoU 0.15. Three fresh agreeing geometry observations precede green/red display. FALSE requires a stable confident different mapped letter or established measured mismatch. All ambiguous, stale, unsupported or low-confidence evidence remains TRY AGAIN. Existing YOLO inference thresholds and sampling defaults are preserved.

## Executed verification

Completed Phase 12 verification was reused rather than repeated unnecessarily. Raw logs and private authorized screenshots remain locally under ignored `.runtime/phase12/` and `docs/mentor-evidence/`; these private images are intentionally absent from GitHub.

| Evidence | Actual result |
|---|---|
| Frontend | 374 tests / 27 files passed; repeated for submission after replacing public per-image landmark fixtures with explicitly synthetic coordinates and aggregate descriptors. |
| Backend / original research | 80 / 8 tests passed in completed Phase 12 verification. |
| Controlled actual-browser scenarios | 16/16: 14 feedback scenarios and two trajectory scenarios; actual MediaPipe and model inference. |
| Incorrect-attempt matrix | 26/26 policy checks; real, synthetic and injected categories recorded individually. |
| Actual controlled model outputs | English C -> TRUE, 98.0%; F against C -> FALSE, 89.5%; Arabic Alif against Baa -> FALSE, 96.5%; no-hand/two-hand -> TRY AGAIN. K/W actual TRUE; A 44.8%, source D predicted T 53.2%, and ambiguous Y -> TRY AGAIN. |
| Bilingual correction HTTP | Submission check: English and Arabic HTTP 200, `source=rule-based`, `fallback_reason=not-configured`; forbidden image field previously 422. |
| TypeScript / lint / production build | Passed in completed Phase 12; submission results are recorded below. |
| Preservation | Four checkpoint hashes and three frozen manifests unchanged in completed Phase 12. No weights, thresholds, storage or model selection were changed during submission. |
| Services | Submission checks: frontend / backend health / readiness HTTP 200. |

The deliberately injected 99.9% expected-letter prediction combined with an incompatible real F handshape was rejected; it is a robustness test, not an observed false-recognition rate. Missing extension/thumb/partial/fist/random cases use explicitly synthetic/replayed measurements where no independently labeled real malformed examples exist. Public unit tests use synthetic coordinates; private per-image geometry and fixture photographs are excluded.

### Combined performance and low-risk improvements already verified

Each before/after language run used five seconds warm-up then at least 60 seconds, identical fixtures/checkpoints/preprocessing and original caps. The worker completion-driven schedule and memoized static UI improved measured latency without weakening validation. No further speculative performance changes were made for submission.

| Language | YOLO successful FPS before -> after | MediaPipe FPS before -> after | Preview after | HTTP median / P95 after | Capture-to-result median / P95 after |
|---|---:|---:|---:|---:|---:|
| English | 3.76 -> 3.71 | 4.14 -> 6.73 | 29.81 FPS | 38.52 / 67.69 ms | 76.40 / 140.70 ms |
| Arabic | 5.78 -> 7.49 | 3.82 -> 6.43 | 30.01 FPS | 51.66 / 76.98 ms | 89.30 / 140.90 ms |

Caps remain English YOLO 4 Hz, Arabic 10 Hz, MediaPipe 8 Hz. MediaPipe median/P95 processing: English 112.7/154.1 ms; Arabic 120.1/151.7 ms. After-change whole-machine median CPU: 46.65% / 49.60%; backend peak RSS: 486.6 / 492.7 MiB; summed browser process RSS peak: 882.5 / 906.5 MiB (shared pages may be counted repeatedly). One media stream and one active YOLO request; zero failed/429 responses; stopped tracks, detached video and zero workers after cleanup. Background load was not fully controlled; these short development runs do not establish leak-free operation. **15 successful inference FPS was not achieved.**

## Optional Ollama setup: not activated

Submission inspection: command not found; usual per-user/Program Files installations absent; no Ollama process or model manifest directory; loopback `/api/tags` unavailable. **No real LLM response was obtained and no model downloaded.** The real English/Arabic responses were deterministic rules, not GenAI.

Future owner-operated setup (not executed): install the official [Windows Ollama application](https://docs.ollama.com/windows); choose a local model after reviewing its size/license and Arabic capability. [Ollama quickstart](https://docs.ollama.com/quickstart) describes local operation. No cloud model/API key is needed. Commands after an authorized local model has been installed:

```powershell
ollama list
# If the background service is not running, in a separate terminal:
ollama serve
# Replace this value with an exact installed LOCAL tag from ollama list.
$localModel = 'EXACT_INSTALLED_LOCAL_TAG'
ollama show $localModel
ollama run $localModel 'Reply with OK.'
# Set in backend/.env (never frontend):
# SIGNLEARN_CORRECTION_PROVIDER=ollama
# SIGNLEARN_CORRECTION_OLLAMA_URL=http://127.0.0.1:11434
# SIGNLEARN_CORRECTION_OLLAMA_MODEL=EXACT_INSTALLED_LOCAL_TAG
# SIGNLEARN_CORRECTION_TIMEOUT=3
```

Restart the backend after configuring it. Call `POST /api/v1/corrections` with `target_id`, `language` (`en` or `ar`) and measured differences only; for example:

```json
{"target_id":"letter.english.c","language":"en","differences":[{"kind":"bend","finger":"ring","measured":0.9,"reference":0.5}]}
```

Repeat with `language=ar`. Actual activation is proven only by a genuine HTTP response with `source=local-llm`; a `rule-based` response is fallback. Cold starts, unavailable models or invalid/unmeasured wording fall back safely. The adapter accepts only approved equivalent phrases, so it is deliberately constrained and does not freely invent coaching. Keep `SIGNLEARN_CORRECTION_PROVIDER=rules` to disable it. No client supplies a URL/model, and cloud-backed model metadata is rejected.

## Demonstration and installation

1. Open English C, K or W practice using the links above. Start camera **manually**; compare target, prediction, confidence and experimental status. Toggle skeleton and inspect measurements.
2. Try another valid letter, then remove your hand or show two hands. Expect conservative FALSE or TRY AGAIN. These physical outcomes still require manual evaluation.
3. Inspect measured English/Arabic tips; optional phrasing cannot change the decision. This machine uses rules.
4. Arabic Baa shows lexical recognition/mismatch; matching Arabic cannot receive handshape-validated TRUE.
5. Open J/Z and observe the trail, movement phase and reset. No semantic success or mastery is awarded.
6. Pause/resume, then Stop; tracks and worker must be released. Changing target/retry requires a fresh manual start.

The public repository omits private weights, photos, per-image landmark observations and the Google landmark model binary. Follow README model setup, then provision the pinned local SDK/model explicitly:

```powershell
npm --prefix frontend ci
.\.venv\Scripts\python.exe -B tools/setup_mediapipe.py --download-model
.\.venv\Scripts\python.exe -B tools/setup_mediapipe.py --verify-only
npm --prefix frontend run dev
# Separate terminal:
.\.venv\Scripts\python.exe -B -m uvicorn backend.app.main:create_app --factory --host 127.0.0.1 --port 8000 --workers 1 --no-access-log
```

The setup utility verifies the official 7.8 MB model SHA-256 and pinned SDK identities; `--model-source <authorized-local-file>` supports offline provisioning. No model training occurs. Runtime URLs are local and camera images stay off the LLM path.

Final limitations: experimental guidance, ten right-hand English templates only; no Arabic/left-hand correctness validation; no complete J/Z classification; no independent physical recognition accuracy; no actual GenAI activation; no 15 FPS claim. Database/authentication remain deferred. Both local servers are kept running and the physical camera remains stopped.

## Final submission checks

Submission work began **2026-12-17 17:49:46 UTC**. Clean publication checkout verification: pinned npm installation succeeded; **374 frontend tests passed**, lint passed, TypeScript/production build passed, and backend application imports succeeded. **80 backend tests** were rerun successfully. Three fresh actual-website virtual-camera scenarios passed (C TRUE, F-vs-C FALSE, no-hand TRY AGAIN), with skeleton controls and cleanup checks. The earlier full 16-scenario evidence remains separately recorded.

Both live Arabic model class catalogs were compared field-for-field against all 32 mapping entries. Four excluded display entries had question-mark placeholders: documented article/ligature/Teh Marbuta glyphs were repaired; the uncertain `ya` glyph is explicitly empty, with exclusion unchanged. Both taxonomies match; all ten eligible right-hand template identities were checked. All four checkpoint identities and 128 original research file hashes were rechecked unchanged.

Publication excludes the MediaPipe model binary, generated SDK bundles/WASM, raw per-image landmark fixtures, private screenshots, datasets, YOLO weights and environment secrets. The hash-checked setup tool provisions runtime assets separately. Secret and machine-path scan of proposed Git contents found no matches; this pattern scan is not a security guarantee. No unrelated remote changes were present at synchronization. Publishing uses the existing main branch without force-push.
