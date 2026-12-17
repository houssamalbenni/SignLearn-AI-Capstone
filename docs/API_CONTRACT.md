# REST API contract

Local base URL `http://127.0.0.1:8000`; Swagger `/docs`, OpenAPI `/openapi.json`.

| Method | Path | Result |
|---|---|---|
| GET | /api/v1/health | Liveness; `/health` alias |
| GET | /api/v1/ready | Startup identity/class/warm-up readiness; optional modelId; `/ready` alias |
| GET | /api/v1/models | Catalog, enabled/ready/capabilities and purpose defaults |
| GET | /api/v1/classes?modelId=... | Selected raw class IDs/names |
| POST | /api/v1/predict | Memory-only multipart image inference |

Canonical active IDs: `arabic-yolov8n` (webcam default), `arabic-yolo11s-main` (upload default), `english-asl-yolov8n` (explicit English). Original Arabic backup is normally disabled. Legacy aliases remain compatible; see MODEL_SETUP.md. Display names omit team branding, while provenance is retained.

Multipart fields: `file` required JPEG/PNG; `modelId` optional; `purpose=upload|webcam`; `language=ar|en`; `imageSize` optional approved long-edge size; `frameId` optional nonnegative integer. Arabic supports 416/640, English 320. Use matching model/language; explicit unsupported selections never fall back silently. Unknown/duplicate fields are rejected. Clients cannot choose model paths, confidence, IoU or device.

```powershell
curl.exe -X POST http://127.0.0.1:8000/api/v1/predict -F "file=@<local-image.jpg>" -F "modelId=english-asl-yolov8n" -F "language=en" -F "imageSize=320"
```

Response fields: `requestId`, optional `frameId`, `detectionStatus` (`detected` or `no_detection`), actual `modelId`, `modelVersion=sha256:<digest>`, `language`, `image:{width,height}`, `detections:[{classId,className,confidence,boundingBox}]`, `timingMs:{decode,inference,total}`. All boxes are floating-point `[x1,y1,x2,y2]` in EXIF-oriented original-image pixels, top-left origin, not normalized/letterboxed. Multiple detections and empty arrays are valid. Confidence is not calibrated signing correctness. No `no_hand` status exists: a missed detection does not establish physical absence of a hand.

Inference timing includes adapter preprocessing/model/NMS/extraction. Server total excludes multipart acquisition and response transmission; client HTTP latency is a different measure. No correctness grades are returned. English has IDs 0-23 following `ABCDEFGHIKLMNOPQRSTUVWXY`; J/Z motion assessment is unavailable. Arabic retains all 32 raw classes, including distinctions not silently collapsed into 28 educational letters.

Default file limit 2,097,152 bytes; body adds at most 65,536 bytes; dimensions at most 4096x4096 and 4,000,000 pixels. Actual content is decoded/verified, not trusted from extension. Animated, corrupt, unsupported and oversized files are rejected. Upload timeout is 10 seconds. Configure trusted limits through server environment only.

Errors have `{error:{code,message,requestId,retryable}}`, sanitized without paths/tracebacks/input. Typical statuses: 400 invalid_image, 404 unknown_model, 408 upload_timeout, 409 capability_unavailable/model_disabled, 413 upload_too_large, 415 unsupported_format/media_type, 422 missing_file/invalid_fields/image_dimensions, 429 capacity_exhausted, 503 model_not_ready, 504 inference_timeout. Responses include X-Request-Id and no-store; 429 includes Retry-After.

One running inference plus bounded pending admissions per worker; cancellation/timeouts do not free an executing Torch slot prematurely. CPU work is offloaded and model access locked. Bind localhost; use one worker for the documented laptop setup. Restricted explicit CORS origins, no credentials. Never persist/log image contents.

Postman: import both files under `postman/`, select SignLearn Local, choose an authorized image in the multipart file picker. `imagePath` is deliberately empty to avoid committing machine paths. Assertions verify raw geometry/status/identity; they do not measure accuracy.

## Structured experimental correction tips

`POST /api/v1/corrections`, JSON <=4096 bytes. Required `target_id` matching `letter.(arabic|english).slug`, `language=ar|en`, and `differences` (maximum five): `{kind:extend|bend|thumb-position|spacing|orientation, finger?:thumb|index|middle|ring|pinky, measured:number, reference:number}`. Unknown fields, including image/video fields, are forbidden. Finite measurements are bounded to [-360,360].

Response: `{tips:string[], source:rule-based|local-llm, fallback_reason:not-configured|no-differences|provider-unavailable|busy|null}`. Rules are the default. Optional backend-configured loopback Ollama may only select approved wording for supplied differences; it never decides correctness. No image, confidence or identity is sent. The deployed local submission has no Ollama installation/model and returns rule-based tips. Provider failures fall back to rules. See MENTOR_REQUIREMENTS_IMPLEMENTATION.md for setup and limitations.
