"""Write the full project report (plan Section 6 outline) from saved files only.

    python -m asl.write_report          # -> reports/REPORT.md and reports/REPORT.html

Run `asl.make_report` first (the overnight run does both).  Anything that has not been done
(live test, signer review, a model that did not finish) is stated as not done.
"""
from __future__ import annotations

import base64
import csv
import datetime as dt
import json
import platform
import re
import subprocess
from importlib.metadata import PackageNotFoundError, version

import pandas as pd
import yaml

from .common import CONFIGS, REPORTS, ROOT, RUNS

NAMES = {"v8n": "YOLOv8n", "v8s": "YOLOv8s", "v8m": "YOLOv8m", "v11s": "YOLO11s", "v26s": "YOLO26s",
         "rtdetr": "RT-DETR-l"}


def _json(path):
    return json.loads(path.read_text()) if path.exists() else None


def _results(split: str) -> list[dict]:
    out = [json.loads(f.read_text()) for f in sorted(REPORTS.glob(f"*_{split}.json"))]
    return sorted(out, key=lambda d: -d["map50_95"])


def _table(rows: list[dict]) -> str:
    return pd.DataFrame(rows).to_markdown(index=False) if rows else "_none_"


def _pct(x) -> str:
    return "n/a" if x is None else f"{100 * x:.1f}%"


def _img(name: str, caption: str) -> str:
    return f"![{caption}]({name})\n\n*{caption}*" if (REPORTS / name).exists() else ""


def _epochs_done(run: str) -> int | None:
    f = RUNS / run / "results.csv"
    return len(pd.read_csv(f)) if f.exists() else None


def _args(run: str) -> dict:
    f = RUNS / run / "args.yaml"
    return yaml.safe_load(f.read_text()) if f.exists() else {}


def _gpu() -> str:
    try:
        return subprocess.run(["nvidia-smi", "--query-gpu=name,memory.total", "--format=csv,noheader"],
                              capture_output=True, text=True, timeout=10).stdout.strip()
    except Exception:
        return "unknown"


def _version(pkg: str) -> str:
    try:
        return version(pkg)
    except PackageNotFoundError:
        return "not installed"


def build() -> str:
    prep = _json(REPORTS / "prepare_report.json") or {}
    tests, vals = _results("test"), _results("val")
    sel = _json(REPORTS / "selected_model.json")
    state = _json(REPORTS / "overnight_state.json") or {}
    main = [d for d in tests if "_" not in d["model"]]
    chosen = next((d for d in tests if sel and d["model"] == sel["model"]), main[0] if main else None)
    chosen_val = next((d for d in vals if chosen and d["model"] == chosen["model"]), None)
    live = REPORTS / "live_test.csv"
    L: list[str] = []
    add = L.append

    add("# Arabic Sign Language letter detection: results report")
    add(f"Generated {dt.datetime.now():%Y-%m-%d %H:%M} from the files saved by the training runs.")

    add("## Summary")
    if chosen:
        add(f"- Models finished: {', '.join(NAMES.get(d['model'], d['model']) for d in main) or 'none'}.")
        add(f"- {'Selected' if sel else 'Best so far'}: **{NAMES.get(chosen['model'], chosen['model'])}**. "
            f"On AASL (different dataset) mAP50-95 is {chosen['map50_95']:.3f} and letter accuracy "
            f"{_pct(chosen.get('letter_accuracy'))} (planning target 75%).")
        if chosen_val:
            add(f"- On ArSL21L validation (signers not seen in training) mAP50-95 is "
                f"{chosen_val['map50_95']:.3f} and letter accuracy {_pct(chosen_val.get('letter_accuracy'))} "
                "(planning target 90%).")
        add("- The live webcam, robustness and false-alarm tests are "
            + ("reported in Section 6." if live.exists() else "**not done yet**: they need people and a camera."))
    else:
        add("No model has finished training yet.")

    add("## 1. Introduction and scope")
    add("The system detects a hand in a single image and names the Arabic letter it signs. It covers static "
        "letters only. It does not recognise words, sentences or movement, and it is **not an interpreter**.")

    add("## 2. Related work")
    add("- **ArSL21L**: 14,202 images of 32 letter signs with bounding boxes. Its authors report a COCO mAP "
        "of 0.83 with YOLOv5l. That figure uses their own split and settings, so it is not directly "
        "comparable with the numbers here.\n"
        "- **AASL**: an RGB Arabic alphabet set from over 200 signers (Al-Barham et al., arXiv:2301.11932), "
        "used here only as the independent test set.\n"
        "- **ArSL2018**: 54,049 grayscale 64x64 images, too small for hand detection and not used.\n"
        "- **Detectors**: YOLO models are convolutional one-stage detectors; RT-DETR and RF-DETR are "
        "transformer detectors with higher compute cost.")

    add("## 3. Data")
    add(_table([{"Dataset": "ArSL21L", "Role": "train and validation", "Licence": "CC BY 4.0",
                 "Source": "data.mendeley.com/datasets/8hrn3bvdvk"},
                {"Dataset": "AASL (Roboflow YOLOv8 export, version 1)", "Role": "independent test",
                 "Licence": "CC BY 4.0", "Source": "universe.roboflow.com (see DATASETS.md)"}]))
    c = prep.get("counts", {})
    add(f"- Images used: train {c.get('train')}, validation {c.get('val')}, test {c.get('test')}.\n"
        f"- Train/validation split: by {prep.get('split_by', 'signer')} (seed {prep.get('seed')}). ArSL21L "
        "ships without split files; splitting by signer keeps one person's near-identical frames out of both sides.\n"
        f"- Training images removed as near-duplicates of test images (perceptual hash, distance <= "
        f"{prep.get('hash_dist')}): {prep.get('train_removed_as_duplicates_of_test')}. Validation images "
        f"near-duplicating a training image: {prep.get('val_images_near_duplicating_train')}.\n"
        f"- Images larger than {prep.get('max_side')} px were shrunk to that size.\n"
        f"- Letters with no test images, so not scored on AASL: "
        f"{', '.join(prep.get('letters_not_scored_on_test', [])) or 'none'}.")
    mp = CONFIGS / "label_map_aasl.yaml"
    if mp.exists():
        m = yaml.safe_load(mp.read_text())["map"]
        add("**Label map (AASL name to ArSL21L class).** Checked by comparing hand crops for the ambiguous "
            "pairs; **not yet reviewed by an Arabic signer**.")
        add(", ".join(f"{k} = {v}" for k, v in m.items()))
    counts = REPORTS / "class_counts.csv"
    if counts.exists():
        add("**Boxes per class**")
        add(_table(list(csv.DictReader(counts.open(encoding="utf-8")))))
    add("No live-test volunteers have been recorded." if not live.exists()
        else "Live-test volunteers are identified by anonymous IDs; keep their written consent on file.")

    add("## 4. Method")
    rows = []
    for d in tests:
        a = _args(d["model"])
        rows.append({"run": d["model"], "weights": a.get("model", "").split("/")[-1], "imgsz": a.get("imgsz"),
                     "epochs set": a.get("epochs"), "epochs run": _epochs_done(d["model"]),
                     "batch": a.get("batch"), "patience": a.get("patience"), "fliplr": a.get("fliplr"),
                     "mosaic": a.get("mosaic"), "seed": a.get("seed")})
    add(_table(rows))
    short = [r["epochs set"] for r in rows if r["epochs set"] and r["epochs set"] < 100]
    if short:
        add(f"**Shorter training than planned.** The plan calls for 100 epochs; these runs used {min(short)} to "
            f"{max(short)} so that they would finish overnight on this GPU. Longer training may change the "
            "scores and the ranking. RT-DETR and RF-DETR were not trained.")
    add(f"All models start from COCO-pretrained weights and use the same data. Hardware: {_gpu()}, laptop. "
        f"Software: Python {platform.python_version()}, torch {_version('torch')}, ultralytics "
        f"{_version('ultralytics')}. Training ran with 2 data-loader workers and a temperature/charger guard.")
    add("**Metrics.** mAP50 and mAP50-95 are standard detection scores. *Letter accuracy* is the share of "
        "images where the highest-confidence box carries the correct letter (confidence threshold 0.25).")

    add("## 5. Results")
    tbl = REPORTS / "results_table.md"
    add("### Comparison on the AASL test set")
    add(tbl.read_text().strip() if tbl.exists() else "_not generated_")
    if vals:
        add("### ArSL21L validation (in-domain)")
        add(_table([{"run": d["model"], "mAP50": round(d["map50"], 3), "mAP50-95": round(d["map50_95"], 3),
                     "precision": round(d["precision"], 3), "recall": round(d["recall"], 3),
                     "letter acc": _pct(d.get("letter_accuracy"))} for d in vals]))
    add(_img("val_curves.png", "Validation mAP50-95 per epoch"))
    base = next((d for d in tests if d["model"] == "v8s"), None)
    abl = [d for d in tests if base and d["model"].startswith("v8s_") and "_seed" not in d["model"]]
    add("### Ablations (YOLOv8s only)")
    if abl:
        by_v = {d["model"]: d for d in vals}
        add(_table([{"run": d["model"],
                     "val mAP50-95": round(by_v[d["model"]]["map50_95"], 3) if d["model"] in by_v else None,
                     "AASL mAP50-95": round(d["map50_95"], 3),
                     "AASL change vs v8s": round(d["map50_95"] - base["map50_95"], 3)}
                    for d in [base] + abl]))
        add("Settings should be chosen from the validation column. Each is a single seed, so small "
            "differences may be noise.")
    else:
        add("No ablation run has finished.")
    add("### Model selection")
    if sel:
        add(f"Rule: smallest model within 0.01 of the best AASL mAP50-95 that runs at 15 FPS or more. "
            f"Result: {sel['reason']} (FPS measured on {state.get('select_device', 'this machine')}).")
        add("The plan also asks to repeat the top two with three seeds; "
            + ("seed repeats are in REPORT_TABLES.md." if any("_seed" in d["model"] for d in tests)
               else "this has **not** been done, so close results should be treated as a tie."))
    else:
        add("No model has been selected.")
    if chosen:
        add(f"### Detail for {NAMES.get(chosen['model'], chosen['model'])} on AASL")
        add(_img("confusion_matrix_normalized.png", "Confusion matrix (normalised)"))
        add(_img("per_class_ap.png", "mAP50-95 per letter"))
        add(_img("BoxPR_curve.png", "Precision-recall curves"))
        ex = [f"![{k} {i}](examples/{k}_{i}.jpg)" for k in ("correct", "wrong") for i in range(1, 6)
              if (REPORTS / "examples" / f"{k}_{i}.jpg").exists()]
        if ex:
            add("**Example predictions** (first five correct, then first five wrong)")
            add(" ".join(ex))

    add("## 6. Live and robustness tests")
    if live.exists():
        d = pd.read_csv(live)
        add(_table(d.groupby(["person", "lighting"])["success"].mean().round(3).reset_index().to_dict("records")))
    else:
        add("**Not done.** The plan asks for 5 or more new people signing all letters twice in two lighting "
            "conditions, plus robustness conditions. Run `python -m asl.live_test`, then rebuild the report.")
    fa = [json.loads(f.read_text()) for f in sorted(REPORTS.glob("false_alarms_*.json"))]
    add(_table(fa) if fa else "False-alarm test: **not done** (`python -m asl.false_alarms`).")
    speed = [json.loads(f.read_text()) for f in sorted(REPORTS.glob("*_speed_*.json"))]
    if speed:
        add("### Speed on this laptop (preprocess + inference + postprocess)")
        add(_table(speed))

    add("## 7. Discussion")
    if chosen:
        if chosen_val and chosen.get("letter_accuracy") is not None and chosen_val.get("letter_accuracy") is not None:
            gap = 100 * (chosen_val["letter_accuracy"] - chosen["letter_accuracy"])
            add(f"**Domain gap.** Letter accuracy differs by {gap:.1f} points between ArSL21L validation and "
                "AASL (positive means AASL is harder).")
        add("**Most confused letter pairs on AASL.** The plan asks for a cause for each pair, checked by a "
            "signer; that review is still to be done.")
        add(_table(chosen.get("top_confusions", [])))
        worst = sorted(chosen.get("per_class_accuracy", {}).items(), key=lambda kv: kv[1])[:5]
        add("**Weakest letters (AASL letter accuracy):** " + ", ".join(f"{k} {_pct(v)}" for k, v in worst) + ".")
    add("**Limits.** Static letters only. One training dataset. One seed per model unless stated. Sign forms "
        "vary between Arab countries. Skin tone, distance, left/right hand and cluttered backgrounds are "
        "untested until the live test is run.\n\n"
        "**Ethics and licences.** Describe this as a letter-recognition demo, not an interpreter. Get written "
        "consent from volunteers. Cite both datasets. Ultralytics code and weights are AGPL-3.0, so check "
        "the terms before any commercial use.")

    add("## 8. Reproducibility")
    add(f"Project folder: `{ROOT}`. Commands:\n\n"
        "```\npython -m asl.prepare_data --arsl data/arsl21l --aasl data/aasl_yolo\n"
        "./run_overnight.sh          # training, evaluation, selection, export, report\n```")
    add("Every evaluation is logged in `reports/runs_log.csv`; downloads are logged in `DATASETS.md`; "
        "each run's exact settings are in `runs/detect/<run>/args.yaml`.")
    if state.get("jobs"):
        add("### Run log of the overnight job")
        add(_table([{"job": k, **{x: v.get(x) for x in ("status", "minutes", "note")}}
                    for k, v in state["jobs"].items()]))
    saf = REPORTS / "safety_log.csv"
    if saf.exists():
        s = pd.read_csv(saf)
        add(f"Peak temperatures logged: GPU {s['gpu_c'].max():.0f} C, CPU {s['cpu_c'].max():.0f} C. "
            f"Guard pause entries: {int(s['paused_because'].notna().sum())}.")
    return "\n\n".join(x for x in L if x) + "\n"


def to_html(md_text: str) -> str:
    from markdown_it import MarkdownIt

    body = MarkdownIt("commonmark", {"html": False}).enable("table").render(md_text)

    def inline(m):
        p = REPORTS / m.group(1)
        if not p.exists():
            return m.group(0)
        mime = "image/png" if p.suffix == ".png" else "image/jpeg"
        return f'src="data:{mime};base64,{base64.b64encode(p.read_bytes()).decode()}"'

    body = re.sub(r'src="([^":]+)"', inline, body)
    css = ("body{font-family:system-ui,sans-serif;max-width:960px;margin:32px auto;padding:0 16px;"
           "line-height:1.55;color:#1c1c1c;background:#fff}table{border-collapse:collapse;display:block;"
           "overflow-x:auto;margin:12px 0;font-size:14px}th,td{border:1px solid #ccc;padding:4px 8px}"
           "th{background:#f2f2f2}img{max-width:100%}img[alt^=correct],img[alt^=wrong]{width:18%;margin:2px}"
           "code,pre{background:#f4f4f4;border-radius:4px}pre{padding:10px;overflow-x:auto}h2{margin-top:36px;"
           "border-bottom:1px solid #ddd}")
    return (f"<!DOCTYPE html><html lang='en'><meta charset='utf-8'><meta name='viewport' "
            f"content='width=device-width,initial-scale=1'><title>ArSL letter detection report</title>"
            f"<style>{css}</style><body>{body}</body></html>")


def main() -> None:
    REPORTS.mkdir(exist_ok=True)
    text = build()
    (REPORTS / "REPORT.md").write_text(text, encoding="utf-8")
    (REPORTS / "REPORT.html").write_text(to_html(text), encoding="utf-8")
    print("wrote", REPORTS / "REPORT.md", "and", REPORTS / "REPORT.html")


if __name__ == "__main__":
    main()
