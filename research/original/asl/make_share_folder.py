"""Build team_package/: everything a teammate needs to read the results, reuse the models and rerun the work.

    python -m asl.make_share_folder              # with trained weights (about 0.5 GB)
    python -m asl.make_share_folder --no-weights # without models/ (a few MB, easy to email)

Rebuilds the folder from scratch each time, from saved files only.  Absolute paths of this machine are
stripped from every copied text file.  Datasets are not copied (licences and size): DATASETS.md says where to get them.
"""
from __future__ import annotations

import argparse
import csv
import datetime as dt
import json
import shutil
from importlib.metadata import PackageNotFoundError, version
from pathlib import Path

from .common import ARSL_YAML, REPORTS, ROOT, RUNS
from .write_report_full import KEYN, KEYS, NAMES, build, load_models

OUT = ROOT / "team_package"
MARK = ".team_package"
ABS = str(ROOT)
FAMILY = {"rf": "RF-DETR, 4 epochs, 2,400 images", "yolo": "YOLO, 12 epochs, full data",
          "mb": "YOLO, 4 epochs, 2,400 images, default warm-up", "mw": "YOLO, 4 epochs, 2,400 images, 1-epoch warm-up"}


def clean(text: str) -> str:
    return text.replace(ABS + "/", "").replace(ABS, ".")


def copy_text(src: Path, dst: Path) -> None:
    dst.parent.mkdir(parents=True, exist_ok=True)
    dst.write_text(clean(src.read_text(encoding="utf-8")), encoding="utf-8")


def pct(x) -> str:
    return "n/a" if x is None else f"{100 * x:.1f}%"


def summary_rows(M: list[dict]) -> list[dict]:
    rows = []
    for m in M:
        if not m["done"]:
            continue
        r = {"model": m["label"], "family": FAMILY[m["fam"]]}
        for split in ("test", "val"):
            d = m.get(split)
            for k in KEYS:
                r[f"{split}_{k}"] = None if not d else round(d[k], 4)
        sp = m["speed"]
        r.update({"params_m": m.get("params"), "checkpoint_mb": m.get("mb"), "gflops": m.get("gflops"),
                  "input_px": m.get("res"), "epochs_run": m.get("epochs"),
                  "train_minutes": None if m.get("train_min") is None else round(m["train_min"], 1),
                  "trained_on": m.get("device"),
                  "gpu_ms": sp.get("gpu") and sp["gpu"]["median_ms"], "gpu_fps": sp.get("gpu") and sp["gpu"]["fps"],
                  "cpu_ms": sp.get("cpu") and sp["cpu"]["median_ms"], "cpu_fps": sp.get("cpu") and sp["cpu"]["fps"]})
        rows.append(r)
    return rows


def write_csv(path: Path, rows: list[dict]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0]))
        w.writeheader(); w.writerows(rows)


def readme(M: list[dict], weights: bool) -> str:
    done = [m for m in M if m["done"]]
    full = sorted((m for m in done if m["fam"] in ("rf", "yolo")), key=lambda m: -m["test"]["map50_95"])
    matched = sorted((m for m in done if m["fam"] in ("mb", "mw")), key=lambda m: -m["test"]["map50_95"])
    rf = [m for m in done if m["fam"] == "rf"]
    pend = [m["label"] for m in M if not m["done"] and m["fam"] in ("rf", "yolo")]

    def tr(m):
        t, sp = m["test"], m["speed"]
        cpu = sp.get("cpu")
        return (f"| {m['label']} | {t['map50_95']:.3f} | {t['map50']:.3f} | {pct(t['letter_accuracy'])} | {t['precision']:.2f} | {t['recall']:.2f} "
                f"| {m['params']:.1f} | {cpu['fps']:.0f} |" if cpu else f"| {m['label']} | {t['map50_95']:.3f} | {t['map50']:.3f} | {pct(t['letter_accuracy'])} | {t['precision']:.2f} | {t['recall']:.2f} | {m['params']:.1f} | n/a |")

    head = "| model | mAP50-95 | mAP50 | letter acc. | precision | recall | params (M) | CPU FPS |\n|---|---|---|---|---|---|---|---|\n"
    best_y = max((m for m in done if m["fam"] == "yolo"), key=lambda m: m["test"]["map50_95"], default=None)
    best_r = max(rf, key=lambda m: m["test"]["map50_95"], default=None)
    best_mb = max((m for m in matched), key=lambda m: m["test"]["map50_95"], default=None)
    pkgs = {}
    for p in ("torch", "torchvision", "ultralytics", "rfdetr", "supervision", "pytorch-lightning", "numpy", "pandas", "pillow", "pyyaml", "opencv-python", "onnx", "onnxruntime"):
        try:
            pkgs[p] = version(p)
        except PackageNotFoundError:
            pass
    return f"""# Arabic sign language letter detection: RF-DETR sizes vs YOLO

Package built {dt.datetime.now():%Y-%m-%d %H:%M}. Start with **`report/REPORT_RFDETR.html`** (open it in a browser; it is one self-contained file, with a dark mode).

Static Arabic **letters** only. This is a letter-recognition comparison, not a sign-language interpreter.

## What was done

* Trained on **ArSL21L** (train 9,684 images, validation 4,518, split by signer) and tested on **AASL**, a different dataset with different signers (7,534 images, 31 letters).
* **RF-DETR** Nano, Small and Medium{', Large' if any(m['id'] == 'rfdetr_large' and m['done'] for m in M) else ''}, and **YOLO** v8n, v8s, v11s, v26s, all from COCO-pretrained weights.
* Every model is scored on the validation split and on AASL **by the same code** (supervision: mAP at confidence 0.001 with the top 100 boxes; precision, recall, F1 and letter accuracy at confidence 0.25, IoU 0.5), plus per-letter tables and confusion matrices.
* Three budgets, so read the tables carefully:
  1. **RF-DETR**: 2,400 training images, 4 epochs (effective batch 16, seed 0).
  2. **YOLO full data**: all 9,684 images, 12 epochs, 416 px.
  3. **YOLO matched budget**: the same 2,400 images and 4 epochs as RF-DETR, once with Ultralytics' default 3-epoch warm-up and once with a 1-epoch warm-up.
* Hardware: laptop with a 4 GB GTX 1650. RF-DETR Nano was trained on the CPU (the GPU driver was down at that point); everything else on the GPU.

## Headline results (AASL test set)

Full-budget comparison (RF-DETR got far less training than YOLO here):

{head}{chr(10).join(tr(m) for m in full)}

Same budget (2,400 images, 4 epochs), best first:

{head}{chr(10).join(tr(m) for m in matched[:6])}

What stands out:

* With full data and 12 epochs, YOLO wins clearly{f" ({best_y['label']} {best_y['test']['map50_95']:.3f} against {best_r['label']} {best_r['test']['map50_95']:.3f} mAP50-95)" if best_y and best_r else ''}.
* At the same small budget the order flips: every RF-DETR size beats every YOLO model{f" (best YOLO {best_mb['label'].split(' (')[0]} {best_mb['test']['map50_95']:.3f})" if best_mb else ''}. A 1-epoch instead of 3-epoch warm-up helped some YOLO models and hurt others, so it does not explain the gap.
* Bigger RF-DETR helps with diminishing returns ({', '.join(f"{m['label'].replace('RF-DETR ', '')} {m['test']['map50_95']:.3f}" for m in rf)}).
* Only YOLO models reach the 15 FPS demo target on this laptop's CPU. RF-DETR needs a GPU for that.
* `waw`, `ra` and `dha` fail in every model, including the strongest ones. That points at the data or the AASL-to-ArSL21L label map, which **has not been reviewed by an Arabic signer**. Treat this as a hypothesis to check, not a finding.
{('* Not finished when this package was built: ' + ', '.join(pend) + '.') if pend else ''}

## What is in this folder

| path | what |
|---|---|
| `report/REPORT_RFDETR.html` | the full report: every metric, charts, per-letter tables, confusion matrices, caveats |
| `results/summary_metrics.csv` | one row per model: test and validation metrics, size, speed, training time |
| `results/per_class_metrics.csv` | per letter and model: accuracy, AP50-95, AP50, precision, recall, F1 (AASL test) |
| `results/models/*.json` | raw result file per model and split (includes confusion matrices) |
| `results/curves/` | validation mAP per epoch for every run |
| `results/runs_log.csv` | append-only log of every evaluation |
| `code/` | the `asl` package, configs, run scripts, tests, tested package versions |
| `models/` | trained weights{'' if weights else ' (not included in this copy; rebuild with the weights option)'} |
| `archive/` | the first YOLO report (earlier run, superseded) |

Not included: the datasets (see `code/DATASETS.md`; ArSL21L and AASL are CC BY 4.0), the virtual environment, MLflow logs.

## Using the models
{'''
YOLO (Ultralytics):
```python
from ultralytics import YOLO
m = YOLO("models/yolo_v11s_best.pt"); m.predict("hand.jpg", imgsz=416, conf=0.25)
```
RF-DETR (class ids are 0-based and follow `code/configs/classes.yaml`):
```python
import rfdetr
m = rfdetr.RFDETRSmall(pretrain_weights="models/rfdetr_small_best.pth", num_classes=32)
det = m.predict(pil_image, threshold=0.25)   # supervision.Detections
```
''' if weights else 'Weights were left out of this copy. They live in `runs/detect/<model>/weights/best.pt` (YOLO) and `runs/rfdetr/rfdetr_<size>/checkpoint_best_total.pth` (RF-DETR) on the training machine.'}

## Reproducing

Tested with Python 3.14 and the versions in `code/requirements-tested.txt`. Put the datasets under `data/` as described in `code/PROJECT_README.md`, then (from `code/`):

```
python -m asl.prepare_data --arsl data/arsl21l --aasl data/aasl_yolo   # needs the confirmed label map
./run_rfdetr_sizes.sh          # RF-DETR nano rescore, small, medium, large (resumable; Small about 3 h and Medium about 4 h on a GTX 1650 for the 2,400-image budget)
./run_yolo_retrain.sh          # YOLO full data (about 75 min per model) and matched budget (about 15 min per model)
./run_yolo_matched_warmup.sh   # matched-budget control with a 1-epoch warm-up
python -m asl.write_report_full
```
The shell scripts expect the repository layout of the training machine (virtual environment at `.venv`, systemd user services for the unattended runs); adjust paths if yours differs.

## Caveats to keep in mind

* One seed per model; differences of about one point of accuracy or 0.01 mAP are within noise.
* Ultralytics' own mAP runs about 0.017 higher than the supervision score for the same YOLO model. The report uses supervision numbers for all models and lists Ultralytics' native numbers separately.
* RF-DETR precision is low (0.5 to 0.6) at the 0.25 confidence cut-off while recall matches YOLO. The cut-off was not tuned on the test set.
* No training setting was chosen using AASL results, but some models were scored on AASL more than once (the same final checkpoints were rescored when the metric set was extended, and the YOLO models were retrained after an earlier run).
* The matched-budget warm-up control was added after seeing that YOLOv8s did poorly on AASL at that budget. Only one alternative setting (1-epoch warm-up) was tried and both variants are reported, but treat that choice as informed by test results.
* No live webcam, robustness or false-alarm testing was done.
* Licences: Ultralytics code and weights are AGPL-3.0 (check before commercial use). The RF-DETR Nano to Large models are Apache-2.0 per the project notes. Cite ArSL21L and AASL.

## Tested package versions

{', '.join(f'{k} {v}' for k, v in pkgs.items())}
"""


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--no-weights", action="store_true")
    a = ap.parse_args()
    weights = not a.no_weights

    if OUT.exists():
        if not (OUT / MARK).exists():
            raise SystemExit(f"{OUT} exists and was not made by this script; move it first")
        shutil.rmtree(OUT)
    OUT.mkdir()
    (OUT / MARK).write_text("made by asl.make_share_folder\n")

    # report: rebuild first so it is current
    (REPORTS / "REPORT_RFDETR.html").write_text(build(), encoding="utf-8")
    copy_text(REPORTS / "REPORT_RFDETR.html", OUT / "report" / "REPORT_RFDETR.html")

    M = load_models()
    done = [m for m in M if m["done"]]
    # results
    write_csv(OUT / "results" / "summary_metrics.csv", summary_rows(M))
    long = []
    for m in done:
        t = m["test"]
        for c in sorted(t.get("per_class_accuracy", {})):
            long.append({"model": m["label"], "letter": c, "accuracy": round(t["per_class_accuracy"][c], 4),
                         **{k: (round(t[key][c], 4) if c in t.get(key, {}) else None)
                            for k, key in (("ap50_95", "per_class_map"), ("ap50", "per_class_ap50"), ("precision", "per_class_precision"),
                                           ("recall", "per_class_recall"), ("f1", "per_class_f1"))}})
    write_csv(OUT / "results" / "per_class_metrics.csv", long)
    for f in sorted(REPORTS.glob("*.json")):
        if f.name.endswith(("_test.json", "_val.json", "_train.json")) or "_speed_" in f.name:
            if f.name.startswith(("rfdetr_", "v8", "v11", "v26", "mb_", "mw_")):
                copy_text(f, OUT / "results" / "models" / f.name)
    for f in ("runs_log.csv", "class_counts.csv", "prepare_report.json"):
        if (REPORTS / f).exists():
            copy_text(REPORTS / f, OUT / "results" / f)
    for m in done:
        if m.get("curve"):
            rows = [{"epoch": int(c[0]) + 1, "val_mAP50": round(c[1], 4), "val_mAP50_95": round(c[2], 4)} for c in m["curve"]]
            write_csv(OUT / "results" / "curves" / f"{m['id']}.csv", rows)

    # code
    code = OUT / "code"
    shutil.copytree(ROOT / "asl", code / "asl", ignore=shutil.ignore_patterns("__pycache__", "*.pyc"))
    shutil.copytree(ROOT / "configs", code / "configs", ignore=shutil.ignore_patterns("__pycache__"))
    shutil.copytree(ROOT / "tests", code / "tests", ignore=shutil.ignore_patterns("__pycache__", "*.pyc"))
    for f in ("run_overnight.sh", "run_rfdetr_sizes.sh", "run_yolo_retrain.sh", "run_yolo_matched_warmup.sh"):
        if (ROOT / f).exists():
            shutil.copy2(ROOT / f, code / f)
    for f, dst in (("requirements.txt", "requirements.txt"), ("DATASETS.md", "DATASETS.md"), ("README.md", "PROJECT_README.md")):
        copy_text(ROOT / f, code / dst)
    copy_text(ARSL_YAML, code / "arsl.yaml")
    if (ROOT / "data" / "arsl_matched.yaml").exists():
        copy_text(ROOT / "data" / "arsl_matched.yaml", code / "configs" / "arsl_matched.yaml")
    pk = []
    for p in ("torch", "torchvision", "ultralytics", "rfdetr", "supervision", "pytorch-lightning", "numpy", "pandas", "pillow", "pyyaml", "opencv-python", "onnx", "onnxruntime", "imagehash", "tabulate", "matplotlib"):
        try:
            pk.append(f"{p}=={version(p)}")
        except PackageNotFoundError:
            pass
    (code / "requirements-tested.txt").write_text("# versions used for these results (Python 3.14)\n" + "\n".join(pk) + "\n")

    # archive: the first YOLO report
    old = ROOT / "reports_archive_run1" / "REPORT.html"
    if old.exists():
        copy_text(old, OUT / "archive" / "REPORT_first_yolo_run.html")
        (OUT / "archive" / "README.txt").write_text("The first YOLO-only report (before the YOLO models were retrained with the extended metrics). "
                                                    "Superseded by report/REPORT_RFDETR.html; kept for the record.\n")

    # models
    if weights:
        mdir = OUT / "models"; mdir.mkdir()
        for k in NAMES:
            src = RUNS / k / "weights" / "best.pt"
            if src.exists():
                shutil.copy2(src, mdir / f"yolo_{k}_best.pt")
        for s in ("nano", "small", "medium", "large"):
            src = ROOT / "runs/rfdetr" / f"rfdetr_{s}" / "checkpoint_best_total.pth"
            if src.exists() and (REPORTS / f"rfdetr_{s}_test.json").exists():
                shutil.copy2(src, mdir / f"rfdetr_{s}_best.pth")

    (OUT / "README.md").write_text(readme(M, weights), encoding="utf-8")
    size = sum(f.stat().st_size for f in OUT.rglob("*") if f.is_file())
    print(f"wrote {OUT}  ({size / 1e6:.0f} MB, {sum(1 for f in OUT.rglob('*') if f.is_file())} files)")


if __name__ == "__main__":
    main()
