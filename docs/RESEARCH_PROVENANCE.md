# Research provenance

No model was trained, replaced or altered in Phase 11.7. All copies are SHA-256 verified against recorded evidence before use. See models/manifest.json for exact identities, original relative paths and authorship. Product display names omit research-team branding; attribution does not.

- Original Arabic YOLO11s: original team_package research checkpoint, retained as optional backup. All 128 original files have a preserved SHA-256 manifest and external recoverable copy.
- Arabic YOLOv8n and YOLO11s: external Sama research contribution. These are distinct checkpoints from the original team model. Weights and raw class ordering remain unchanged.
- English YOLOv8n Medium: SignLearn Phase 11.3B, 5,902 training images, 480 validation images, 24 static ASL classes. Phase 11.4/11.5 comparative artifacts are preserved in the external archive; active Medium checkpoint is explicitly identified by hash. No final-test dataset was opened during this UI/repository phase.

Reported Arabic mAP values, historical validation plots, pseudo-box English development source-label agreement and runtime tests are different evidence categories. mAP50 is not classification accuracy. Runtime success does not establish educational correctness. No new independent accuracy claim is made here.

Reusable source, exact frozen manifests, source-label/class order, selection algorithm, configuration and dependency specifications are under research/. Full original scripts, logs, checkpoints, curves, confusion matrices and data-cleaning/quarantine/annotation evidence remain in the external archive. Historical datasets and model distributions require their own rights; no blanket license is asserted.

Dataset references: ArSL21L (Mendeley f63xhm286w/1), historical AASL sources recorded in the archived original reports, and the English ASL hand-gesture dataset with participant-based source grouping in the frozen manifest. Source labels and pseudo-boxes are provisional. Preserve signer/split/quarantine decisions; do not resample or use final-test sets for development.
