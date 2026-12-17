# Local MediaPipe runtime

Pinned SDK: `@mediapipe/tasks-vision` **0.10.32**, Google MediaPipe, Apache-2.0 (`LICENSE.apache-2.0.txt`). `vision_bundle.js` is an unchanged local copy of the package's CommonJS bundle; WASM loaders/binaries are unchanged package assets. The authored `hand-worker.js` runs the CPU task off the UI thread. No runtime CDN is required.

Official hand model: https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task

SHA-256: `fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1` (7,819,105 bytes).

Model overview and upstream terms: https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker

The model is a Google pretrained landmark detector, not a new sign-language classifier. Local availability does not constitute curriculum approval or independent accuracy validation. Do not republish binary assets without reviewing their applicable upstream terms. Runtime identities are in `runtime-manifest.json`.

## Local provisioning

The public source distribution intentionally omits generated SDK bundles/WASM and the landmark model binary. After `npm --prefix frontend ci`, run `python tools/setup_mediapipe.py --download-model` to copy the pinned Apache-2.0 npm SDK assets and explicitly retrieve the official Google model. Use `--model-source <authorized-local-file>` for offline setup. All executable/model identities are verified against the manifest; no camera is opened. The model's applicable upstream terms must be reviewed before redistribution.
