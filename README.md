# SignLearn AI

**Samsung Innovation Campus – AI Capstone Project**

SignLearn AI is a bilingual, local-first sign language learning platform combining illustrated Arabic and American Sign Language (ASL) alphabets, interactive lessons, visual quizzes and experimental YOLO recognition.

## Problem and objectives

Written letters alone cannot communicate hand position or movement. SignLearn helps beginners explore visual sign references, practise through short activities and track their learning locally. Arabic RTL and English LTR interfaces support either alphabet. The project aims to make visual learning accessible while keeping AI predictions separate from educational proficiency.

## Main features

- Arabic and English alphabet libraries, enlarged hand illustrations and flashcards.
- Fourteen interactive lessons with recall, visual selection, optional camera practice and revision.
- Visual quizzes, mistake review and difficult-sign repetition.
- Image-upload recognition and consent-based live camera practice with confidence, boxes and stabilization.
- Local progress dashboard, XP, activity levels, daily goals, streaks and achievements.
- Persistent light/dark/system themes, reduced motion and optional sound.
- Versioned LocalStorage repositories, migration and progress export/import.
- FastAPI REST API with bounded inference concurrency, upload validation and sanitized errors.

No account or database is required. The backend does not persist camera frames or uploaded images.

## Technology stack

React, TypeScript, Vite, Tailwind CSS, i18next, TanStack Query and Lucide; Python 3.12, FastAPI, Pydantic, PyTorch and Ultralytics. Tests use Vitest, Pytest, Playwright and axe.

## AI models and datasets

| Use | Model | Classes |
|---|---|---|
| Arabic camera practice | YOLOv8n | 32 original detector classes |
| Arabic image recognition | YOLO11s | 32 original detector classes |
| English recognition | YOLOv8n Medium | 24 static ASL letters |

English J/Z require movement and are excluded from static recognition. The English Medium experiment used 5,902 training images, 480 validation images and a separate 240-image development comparison with provisional annotations. Dataset references, frozen manifests, research authorship and limitations are in [research](research/README.md) and [provenance](docs/RESEARCH_PROVENANCE.md). Arabic reconstruction references include [ArSL21L](https://data.mendeley.com/datasets/f63xhm286w/1).

**No independently verified recognition accuracy is claimed.** Checkpoints, datasets and private fixtures are excluded from this repository. Their hashes and local setup procedure are preserved.

## System architecture

```mermaid
flowchart TD
  Webcam[Single consented webcam stream] --> Frames[Fresh frames only]
  Frames --> YOLO[FastAPI bounded YOLO adapters]
  Frames --> MediaPipe[Local MediaPipe worker: 21 landmarks]
  YOLO --> Mapping[Original classes and verified lexical mapping]
  Mapping --> Feedback[Experimental feedback engine]
  MediaPipe --> Handshape[Right-hand English handshape validation]
  MediaPipe --> Motion[J/Z trajectory capture and gated DTW prototype]
  Handshape --> Feedback
  Motion --> Preview[Trajectory visualization: no J/Z classification]
  Feedback --> States[TRUE / FALSE / TRY AGAIN: no verified mastery]
  Handshape --> Differences[Structured measured differences]
  Differences --> Rules[Arabic / English rule-based tips]
  Differences -. optional .-> Ollama[Backend loopback-only Ollama adapter]
  Ollama --> Phrasing[Constrained wording only; no correctness decision]
  Phrasing --> Rules
  React[React educational pages] --> Repositories[Async repository interfaces]
  Repositories --> Local[Static content and local browser progress]
```

The frontend uses feature-based architecture; the backend is a modular monolith. Recognition adapters and asynchronous content repositories support future models and API storage without rewriting pages. See [architecture](docs/ARCHITECTURE.md).

## Project structure

```text
frontend/            React application, content, tests and npm lockfile
backend/             FastAPI routes, services, adapters, schemas and tests
assets/signs/        Redistributable hand illustrations
content_candidates/  Source, licensing and approval metadata
models/manifest.json Checkpoint identities; no model binaries
research/            Preparation, training and evaluation code; frozen manifests
tools/               Model setup, integrity and publication checks
scripts/             Local startup and testing commands
postman/             API collection and local environment template
docs/                Essential architecture, setup and source documentation
```

## Installation

Verified development versions: **Python 3.12.10**, **Node.js 22.19.0**, npm 10+. Commands below use Windows PowerShell, from the repository root.

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install --extra-index-url https://download.pytorch.org/whl/cpu -r backend/requirements.lock
npm --prefix frontend ci
# Provision the pinned SDK and official 7.8 MB landmark model; requires internet once.
.\.venv\Scripts\python.exe -B tools/setup_mediapipe.py --download-model
Copy-Item backend/.env.example backend/.env
Copy-Item frontend/.env.example frontend/.env
```

The pinned backend profile uses CPU; setup does not install CUDA or change drivers. Real `.env` files, environments and dependencies are ignored by Git.

### Model and private-asset setup

Obtain the authorized offline runtime bundle from the project team, then run:

```powershell
.\.venv\Scripts\python.exe -B tools/setup_models.py --bundle <authorized-runtime-bundle>
.\.venv\Scripts\python.exe -B tools/verify_integrity.py
```

The script verifies SHA-256 identities and refuses mismatched files. There is no unrestricted public weights download. See [model setup](docs/MODEL_SETUP.md).

The public repository includes **27 Arabic reconstructions and 26 English illustrations**. The uncleared chart-based Sheen reference and its alternatives are excluded, preserved locally and available only through authorized private setup. Missing private references are skipped by the local preview loader. Full recognition requires the private checkpoints; full private-fixture integration tests additionally require their authorized fixtures. Frontend source and build do not require model binaries.

### Start the application

Run in separate terminals:

```powershell
./scripts/start.ps1 frontend
./scripts/start.ps1 backend
```

Website: http://127.0.0.1:5173/ · Backend: http://127.0.0.1:8000/

The camera starts only after the learner presses Start and grants permission. Development serves available illustrations locally. Production retains educational approval gates; building the application does not approve the curriculum.

## API documentation

Swagger: http://127.0.0.1:8000/docs

Endpoints: `GET /health`, `GET /ready`, `GET /api/v1/models`, `GET /api/v1/classes`, `POST /api/v1/predict`.

See [API contract](docs/API_CONTRACT.md) and [Postman collection](postman/SignLearn_Backend.postman_collection.json). Predictions contain original class identities, confidence, image dimensions, pixel bounding boxes and timing. `no_detection` does not prove that no hand is present.

## Experimental mentor features

See [mentor implementation and evidence](docs/MENTOR_REQUIREMENTS_IMPLEMENTATION.md) for source references, supported letters, demonstrations and limitations. Right-hand English A, B, C, D, F, K, L, V, W and Y have development-calibrated experimental templates. Arabic and left-hand handshape correctness remain unsupported. J/Z provide temporal capture and visualization, with semantic classification disabled.

`POST /api/v1/corrections` accepts only a target ID, language and bounded numerical differences. Deterministic bilingual rules work without a model or key. Optional local Ollama is not activated by installation; it can only select approved wording, never grade a sign. No camera images are sent to an LLM.

## Tests and production build

```powershell
npm --prefix frontend test
npm --prefix frontend run typecheck
npm --prefix frontend run lint
npm --prefix frontend run build
.\.venv\Scripts\python.exe -B -m pytest backend/tests -q -p no:cacheprovider
# Running local services and authorized private fixtures are required:
npm --prefix frontend run test:browser
npm --prefix frontend run test:camera
```

See [testing](docs/TESTING.md) and [executed results](docs/TEST_RESULTS.md). Automatic camera tests use explicit virtual devices. Mocked tests are not AI accuracy evidence. Training utilities are opt-in and never run during installation.

## Current limitations

- Arabic signing conventions and reconstructed illustrations require qualified educational review; Lebanese equivalence is unverified.
- Static English recognition excludes J/Z; their temporal prototype does not classify signs. Confidence, experimental TRUE and visual quiz scores are not certified signing proficiency.
- Clean-label independent accuracy evaluation remains outstanding. Historical pseudo-box metrics are provisional.
- Inference deadlines can occur under CPU contention. Camera performance depends on hardware and load.
- Full local recognition requires privately provisioned weights; one Arabic reference is intentionally omitted from public distribution.
- Progress is stored on this browser/device. Database, accounts and authentication are deferred.
- Independent fresh dependency installation succeeded; full clean-clone application verification remains incomplete.

## Screenshots

![SignLearn home](docs/images/home-desktop.webp)
![English sign library](docs/images/english-library.webp)
![Local student dashboard](docs/images/dashboard.webp)

Dashboard activity was produced through an isolated automated learning session, not fabricated user history.

## Acknowledgements and licenses

Developed for Samsung Innovation Campus. Original research authorship, including the external Sama contribution, is retained in [research provenance](docs/RESEARCH_PROVENANCE.md). Product model names do not change attribution.

English illustrations are recorded as public-domain WPClipart/Wikimedia works. Arabic reconstructions are adaptations with recorded ArSL21L CC BY 4.0 attribution; modifications and per-item sources are documented in [asset sources](docs/ASSET_SOURCES.md). The user-supplied chart has unresolved redistribution rights and is **not included**. Approval metadata remains unchanged.

No project-wide software license has been selected; no new license grant is implied. Third-party components, including Ultralytics, retain their own upstream licenses. Private trained checkpoints and the Google landmark model binary are not vendored. The pinned MediaPipe SDK is installed through npm; its Apache-2.0 notice is retained. A hash-checked setup utility provisions local runtime files separately. Obtain appropriate permissions before redistributing restricted material or deploying a derivative system.
