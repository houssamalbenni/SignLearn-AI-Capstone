# Model setup

Use Python 3.12.10 and the pinned CPU lockfile. Do not install arbitrary checkpoint files: PyTorch serialization is a trust boundary. Provenance and SHA-256 identity are checked before model loading.

```powershell
.\.venv\Scripts\python.exe -B tools/setup_models.py --bundle <authorized-offline-bundle>
.\.venv\Scripts\python.exe -B tools/verify_integrity.py
```

The bundle mirrors the project-relative paths in `models/manifest.json` and `content_candidates/private-assets.json`. The setup tool never downloads or deserializes weights, rejects unsafe paths/hash mismatches, and never overwrites a differing existing file. Three active checkpoints and one optional original-model test backup are retained. Original filenames, hashes, class order and authorship are recorded in manifests; no weights were trained or modified in this phase.

| Canonical identifier | File | Classes |
|---|---|---:|
| arabic-yolov8n | models/arabic/yolov8n.pt | 32 |
| arabic-yolo11s-main | models/arabic/yolo11s.pt | 32 |
| english-asl-yolov8n | models/english/yolov8n-medium.pt | 24 static |
| arabic-original-yolo11s | models/arabic/original-yolo11s.pt | 32, optional test backup |

Legacy `arabic-sama-yolov8n` and `arabic-sama-yolo11s` remain aliases to current models; the older `arabic-yolo11s` alias retains its original-backup meaning. The new `-main` identifier deliberately avoids a breaking reassignment. Persisted frontend selections normalize through the same compatibility decision.

The server owns the model registry. Clients cannot supply filesystem paths. `MODEL_DIRECTORY` permits an owner-configured directory; API clients cannot change it. Default upload is Arabic YOLO11s; default Arabic webcam is YOLOv8n; English uses the 5,902-image YOLOv8n Medium. J/Z are not supported by the static English model. Educational mappings remain separately reviewed metadata.

No public weights URL or redistribution license is invented. Keep binary files out of Git until the owner verifies rights. Git LFS is deliberately not enabled: it does not resolve licensing. An authorized offline bundle is required for a complete local demonstration and private fixture tests. Missing models/assets produce an actionable setup error. See API_CONTRACT.md for request fields.
