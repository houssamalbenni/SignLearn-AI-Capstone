# Verification evidence

This file reports executed checks only. Full machine-readable logs are in ignored `.runtime/phase11_7-*.log`; historical evidence is outside the active repository.

| Check | Verified result |
|---|---|
| Frontend unit tests | 320 passed across 17 files |
| Backend tests | 53 passed, final rerun |
| Original research tests | 8 passed, final rerun |
| Core virtual camera | 13 passed, including explicit 30-second practice completion and cleanup |
| First full browser suite | 63/65 passed; contrast and async migration test race then corrected |
| Focused browser correction verification | Both formerly failing cases passed |
| Full browser rerun after cleanup | 63/65 passed; one HTTP 504 and one archived-fixture path failure. Both affected cases passed sequential reruns (2/2, 10.9 seconds) |
| Extended camera suites | Progress 2/2 and reference layout 4/4 passed. Practice 3/4 initially passed; a shared-load YOLOv8n rerun recorded one HTTP 504. Subsequent isolated YOLOv8n sustained run passed (1/1); all four practice cases have passing evidence across runs |
| TypeScript / lint / production build | Passed after combined-backup changes |
| Restoration utility | Empty-destination recovery passed; overwrite and traversal rejected |
| Runtime smoke | All three active real models respond; identity/classes and legacy aliases verified |
| Original file integrity | All 128 hashes unchanged in preserved payload |
| Model integrity | All four retained binary hashes unchanged |
| Dependency audit | No unresolved local TypeScript imports |
| Fresh outside installation | npm ci and pinned CPU pip install succeeded; full clean-source startup/features/build still pending |
| Public-file pattern scan | No findings after fixing a scanner-pattern false positive; no project commits available to scan |

The sustained camera test first reached its evidence-writing step after 120 seconds and failed because its new output subdirectory did not exist. The harness now creates that directory; this does not justify claiming that first sustained test passed. Earlier camera Arabic-mobile timing failure passed on rerun without changes to inference thresholds or sampling. Current core tests use explicit fake-device flags and authorized video fixtures; no physical camera was activated.

Known build warnings: large JavaScript chunk and an ineffective dynamic import of lesson paths also statically imported by another module. They do not fail the build. Automated axe checks do not replace manual assistive-technology/Deaf-user review.

No AI accuracy, proficiency or independent curriculum approval is inferred from these engineering checks. Test-created progress remains inside isolated automated browser contexts. Owner browser data is not reset. No final-test dataset or training was used.

Completion is blocked on external approval-review availability, not a missing owner authorization: the workspace credit failure prevents remaining external archive writes, the clean-source-copy verification and requested final outside PDF/ZIP packaging. Do not mark this phase fully complete while those remain pending.

## Sustained shared-load observation

YOLOv8n: 472 successful predictions / 123.492 seconds (3.822 FPS), one HTTP 504, no 429, HTTP median 104.95 ms / P95 345.79 ms. The failed request `0f7d34d8-c3c6-42d2-b447-ae3bc9b44334` completed server-side with status 504 after 2405.32 ms; later requests recovered. YOLO11s: 297 successes / 122.873 seconds (2.417 FPS), zero failed/429, HTTP median 212.20 ms / P95 643.84 ms. Both kept maximum one active request per camera and ended all tracks, detached video and cleared pending requests. These runs shared CPU/browser resources with regression testing; they are not isolated benchmarks. The single 504 remains a reliability limitation, not an accuracy finding.

Cleanup regression: the multiple-detection/EXIF browser case still referenced three moved generated fixtures. Exact archived bytes were restored into ignored `tests/fixtures/private/`, paths corrected, and all three identities added to the private asset manifest. The external runtime bundle must be refreshed after approval review is available. Original research remains unchanged.

## Isolated sustained rerun

Isolated YOLOv8n sustained rerun passed: 767 successful predictions in 122.194 seconds (6.277 FPS), 0 failed, 0 HTTP 429, maximum 1 active request. HTTP median 69.10 ms / P95 123.27 ms. All tracks ended, video detached and pending requests cleared. The earlier shared-load 504 remains documented; this pass does not establish zero timeout risk.

## Phase 12 mentor verification (17 December 2026)

Completed Phase 12 evidence: frontend 374/374, backend 80/80, original research 8/8; actual controlled browser scenarios 16/16 and incorrect-attempt policy checks 26/26. Synthetic, replayed and real-model evidence are distinguished in MENTOR_REQUIREMENTS_IMPLEMENTATION.md. Submission reran 374 frontend tests after replacing public per-image landmark observations with synthetic test coordinates plus aggregate descriptors. No fixture photographs are published.

Actual English and Arabic correction HTTP calls return rule-based tips, status 200. Ollama is not installed and no cached local model/API was found; actual GenAI is NOT activated. Its provider paths are mock-tested only. Arabic handshape correctness, left-hand correctness and J/Z semantic recognition are unavailable. No independent physical accuracy claim is made.

The earlier Phase 11.7 archive/review blockers above are historical. The initial clean source publication subsequently succeeded; the current update is restricted to safe Phase 12 source, tests, configuration and documentation. Private weights, datasets and camera evidence remain excluded.
