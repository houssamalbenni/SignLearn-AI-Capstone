# Architecture

```mermaid
flowchart TD
  Browser[Arabic RTL / English LTR browser] --> Features[Learning / visual quizzes / dashboard / practice]
  Features --> SignRepo[Async sign-learning repository]
  Features --> Legacy[Async preferences / progress repositories]
  SignRepo --> Lock[Web Locks: serialized same-origin writes]
  Lock --> Storage[Versioned local guest storage]
  Features --> Content[Typed static content + allowlisted hand drawings]
  Features --> Recognition[REST client: one current frame / cancellation]
  Recognition --> FastAPI[FastAPI routes / Pydantic contracts]
  FastAPI --> Service[Bounded thread-offloaded inference service]
  Service --> Adapters[Model adapters / per-model locking]
  Adapters --> Models[Hash-checked server-owned checkpoints]
```

The frontend uses feature modules and dependency-injected asynchronous repositories. Static JSON supplies content; user state is separate. The backend is a modular monolith: HTTP decoding/validation, application service, model registry and replaceable adapters. No database or authentication is implemented. Future API-backed educational repositories can replace local implementations.

Three active models load once per worker, verify identity and classes, and warm up. CPU is the default. Existing confidence, stabilization and camera sampling configuration is preserved. Concurrency is bounded; old camera frames are not queued. Raw detections are not educational grades. Camera requests begin only after explicit consent; no uploaded images or frames are persisted.

Gamification uses genuine repository transitions and explicit qualifying activity completion. No reward is triggered by a raw prediction. UI themes are global tokens; hand drawings retain their original orientation in RTL. Black hand outlines use pale illustration surfaces in both themes.

Historical research, raw datasets and old deliverables are recoverable outside the active project. Current model binaries remain local under `models/` and are excluded from Git. See MODEL_SETUP.md and RESEARCH_PROVENANCE.md. Optional original-model regression tests use an unchanged local backup.
