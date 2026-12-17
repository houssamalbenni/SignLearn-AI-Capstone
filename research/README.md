# Research utilities and reproducibility

This directory preserves reusable code and exact frozen identities. It does not contain raw datasets, environments, checkpoints or historical bulky outputs. Those are recoverable from the owner-held external archive; redistribution permissions still apply.

- `original/`: byte-identical Python/config/dependency files copied from the original team_package/code. Original code retains historical defaults; some scripts require the restored research layout and datasets. The 8 original tests run without datasets. `original-research-sha256.json` records all 128 protected original files.
- `manifests/`: unchanged Phase 11.3B train (5,902), validation (480) and development (240) manifests, source-group selection evidence, training summary and per-letter records. No final test images are included. Relative historical dataset paths are deliberate provenance, resolved against a restored archive root.
- `english/selection.py`: preserved source-diversity selection function; not executed during cleanup and never resamples the approved frozen manifests.
- `english/prepare.py`: reusable materializer of the exact frozen train/validation lists. Requires restored `train.jsonl`/`val.jsonl` pseudo-annotations and original source files; validates source hashes, single-hand eligibility and allowed boundary warnings. It rejects final participants P9/P10 and does not change quarantine rules. Use a new empty output.
- `english/train.py`, `medium.json`: explicit opt-in wrapper with the actual Medium hyperparameters. It is a maintained clean entry point, not a claim of bitwise-identical historical execution. Full exact original training harness (including its AMP handling), provenance, interruption/recovery evidence and args/results remain archived.
- `english/evaluate.py`: explicit provisional validation utility, requires a trusted model SHA-256 and new output directory. Not a final-test accuracy utility.
- `requirements-cuda.lock`: historical GPU environment freeze for reproducibility, separate from the active CPU backend lock. No CUDA/driver installation or training is part of setup.

Example preparation only (requires authorized restored data):

```powershell
.\.venv\Scripts\python.exe -B research/english/prepare.py --source-root <restored-archive-root> --annotations <restored-annotations-directory> --output <new-local-dataset>
```

Training requires separate authorization. Importing modules or omitting `--execute` never starts training. Do not remove final-split restrictions to make a command run. The old datasets/annotations are not required by the website; only verified runtime checkpoints are. Source-group diversity does not prove signer independence. Provisional boxes/source labels, class V shortage, potential leakage and unreviewed signing correctness remain documented research limitations. No photographs from prediction screenshots are promoted to clean ground truth.
