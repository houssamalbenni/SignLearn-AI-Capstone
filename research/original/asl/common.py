"""Shared paths, constants and the run log (plan Section 5: "Log every run")."""
from __future__ import annotations

import csv
import datetime as dt
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
CONFIGS = ROOT / "configs"
REPORTS = ROOT / "reports"
RUNS = ROOT / "runs" / "detect"
ARSL_YAML = ROOT / "arsl.yaml"
RUN_LOG = REPORTS / "runs_log.csv"

IMG_EXTS = {".jpg", ".jpeg", ".png", ".bmp", ".webp"}

# Model keys -> (ultralytics class name, weights).  Order follows plan Section 3.
MODELS = {
    "v8n": ("YOLO", "yolov8n.pt"),
    "v8s": ("YOLO", "yolov8s.pt"),
    "v8m": ("YOLO", "yolov8m.pt"),
    "v11s": ("YOLO", "yolo11s.pt"),
    "v26s": ("YOLO", "yolo26s.pt"),
    "rtdetr": ("RTDETR", "rtdetr-l.pt"),
}

LOG_FIELDS = ["date", "name", "model", "data_version", "seed", "epochs", "imgsz",
              "split", "map50", "map50_95", "precision", "recall", "note"]


def load_model(key_or_weights: str):
    """Load a model by plan key (e.g. 'v8s') or by path to a weights file."""
    from ultralytics import RTDETR, YOLO

    if key_or_weights in MODELS:
        kind, weights = MODELS[key_or_weights]
    else:
        weights = key_or_weights
        kind = "RTDETR" if "rtdetr" in Path(weights).name.lower() else "YOLO"
    return (RTDETR if kind == "RTDETR" else YOLO)(weights)


def log_run(**fields) -> None:
    """Append one row to reports/runs_log.csv (created with a header if missing)."""
    REPORTS.mkdir(parents=True, exist_ok=True)
    row = {k: "" for k in LOG_FIELDS}
    row["date"] = dt.datetime.now().isoformat(timespec="seconds")
    unknown = set(fields) - set(LOG_FIELDS)
    if unknown:
        raise KeyError(f"unknown log fields: {sorted(unknown)}")
    row.update(fields)
    new = not RUN_LOG.exists()
    with RUN_LOG.open("a", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=LOG_FIELDS)
        if new:
            w.writeheader()
        w.writerow(row)


def data_version() -> str:
    """Short fingerprint of the prepared dataset (from prepare_report.json)."""
    import hashlib
    import json

    p = REPORTS / "prepare_report.json"
    if not p.exists():
        return "unprepared"
    rep = json.loads(p.read_text())
    blob = json.dumps(rep.get("counts", {}), sort_keys=True).encode()
    return hashlib.sha1(blob).hexdigest()[:8]
