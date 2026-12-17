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

## Experimental hand geometry and correction modules

The existing consented video element supplies two independent bounded consumers: YOLO HTTP sampling and a local MediaPipe worker. Neither opens another stream or queues historical frames. The worker transfers/closes ImageBitmaps and terminates on pause/stop; overlays use the video's actual contained rectangle and one mirror transform.

Hand geometry is compared only to eligible same-hand development templates. The feedback engine combines fresh stable model identities, single-hand geometry and supported measured differences. TRUE is experimental agreement, never verified mastery. J/Z motion tracking captures ordered trajectories but has no installed reviewed temporal classifier reference set.

The optional corrections module accepts only bounded target/language/numerical differences. Rules are the default; a loopback-only Ollama adapter can select constrained wording with safe fallback. It receives no images or user identity and cannot change correctness decisions. Actual LLM activation is unavailable on the submission machine. See MENTOR_REQUIREMENTS_IMPLEMENTATION.md and the README architecture diagram.
