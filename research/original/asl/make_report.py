"""Phase 8: build every table and figure from saved results (nothing is retyped).

    python -m asl.make_report

Reads reports/*.json, reports/live_test.csv, runs/detect/*/results.csv and writes into
reports/: results_table.md, val_curves.png, per_class_ap.png, confusion_matrix.png and PR curves
(copied from the best model's *_aasl run), examples/, and REPORT_TABLES.md that stitches the
tables together for drafting the text.
"""
from __future__ import annotations

import json
import re
import shutil
import statistics

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import pandas as pd

from .common import REPORTS, RUNS

SEED_RE = re.compile(r"_seed\d+$")


def _load(pattern: str) -> list[dict]:
    return [json.loads(f.read_text()) for f in sorted(REPORTS.glob(pattern))]


def md(df: pd.DataFrame) -> str:
    return df.to_markdown(index=False)


def results_table(tests: list[dict]) -> pd.DataFrame:
    rows = []
    for d in tests:
        speed = {k: json.loads(p.read_text()).get("fps") for k in ("cpu", "gpu")
                 if (p := REPORTS / f"{d['model']}_speed_{k}.json").exists()}
        rows.append({"model": d["model"], "mAP50": d["map50"], "mAP50-95": d["map50_95"],
                     "precision": d["precision"], "recall": d["recall"],
                     "letter acc": d.get("letter_accuracy"), "size MB": d.get("size_mb"),
                     "FPS cpu": speed.get("cpu"), "FPS gpu": speed.get("gpu")})
    return pd.DataFrame(rows).sort_values("mAP50-95", ascending=False).round(3)


def seeds_table(tests: list[dict]) -> pd.DataFrame | None:
    groups: dict[str, list[float]] = {}
    for d in tests:
        if SEED_RE.search(d["model"]) or any(SEED_RE.sub("", t["model"]) == d["model"] and t is not d
                                              for t in tests):
            groups.setdefault(SEED_RE.sub("", d["model"]), []).append(d["map50_95"])
    rows = [{"model": m, "runs": len(v), "mAP50-95 mean": statistics.mean(v),
             "std": statistics.pstdev(v)} for m, v in groups.items() if len(v) > 1]
    return pd.DataFrame(rows).round(4) if rows else None


def ablation_table(tests: list[dict], vals: list[dict]) -> pd.DataFrame | None:
    by_t = {d["model"]: d for d in tests}
    by_v = {d["model"]: d for d in vals}
    rows = []
    for name, d in sorted(by_t.items()):
        base = name.split("_")[0]
        if "_" in name and not SEED_RE.search(name) and base in by_t:
            rows.append({"run": name, "val mAP50-95": by_v.get(name, {}).get("map50_95"),
                         "AASL mAP50-95": d["map50_95"],
                         "delta vs baseline (AASL)": d["map50_95"] - by_t[base]["map50_95"]})
    return pd.DataFrame(rows).round(3) if rows else None


def val_curves() -> None:
    fig, ax = plt.subplots(figsize=(7, 4))
    for run in sorted(RUNS.iterdir()) if RUNS.exists() else []:
        csv = run / "results.csv"
        if csv.exists() and not run.name.endswith(("_aasl", "_val")) and run.name != "smoke":
            d = pd.read_csv(csv)
            d.columns = d.columns.str.strip()
            ax.plot(d["epoch"], d["metrics/mAP50-95(B)"], label=run.name)
    ax.set_xlabel("epoch"); ax.set_ylabel("validation mAP50-95"); ax.legend()
    fig.savefig(REPORTS / "val_curves.png", dpi=150, bbox_inches="tight")
    plt.close(fig)


def per_class_plot(best: dict) -> None:
    s = pd.Series(best["per_class_map"]).sort_values()
    fig, ax = plt.subplots(figsize=(6, max(4, len(s) * 0.25)))
    s.plot.barh(ax=ax)
    ax.set_xlabel(f"AASL mAP50-95 ({best['model']})")
    fig.savefig(REPORTS / "per_class_ap.png", dpi=150, bbox_inches="tight")
    plt.close(fig)


def copy_run_plots(best_name: str) -> None:
    src = RUNS / f"{best_name}_aasl"
    for f in ("confusion_matrix.png", "confusion_matrix_normalized.png", "BoxPR_curve.png", "BoxF1_curve.png"):
        if (src / f).exists():
            shutil.copy(src / f, REPORTS / f)


def examples(best: dict) -> None:
    from ultralytics import YOLO

    out = REPORTS / "examples"
    out.mkdir(exist_ok=True)
    model = YOLO(best["weights"])
    for kind in ("correct", "wrong"):
        for i, p in enumerate(best.get(f"{kind}_examples", []), 1):
            res = model.predict(p, conf=0.25, verbose=False)[0]
            res.save(str(out / f"{kind}_{i}.jpg"))


def live_tables() -> list[str]:
    f = REPORTS / "live_test.csv"
    if not f.exists():
        return []
    d = pd.read_csv(f)
    parts = []
    per_person = d.groupby("person").agg(attempts=("success", "size"), success=("success", "mean"),
                                         frames_to_hold=("frames_to_hold", "mean")).round(3).reset_index()
    per_person["meets 80%"] = per_person["success"] >= 0.8
    parts += ["### Live test: per person", md(per_person)]
    for col in ("lighting", "hand", "distance", "background", "skin"):
        if col in d and d[col].nunique() > 1:
            t = d.groupby(col)["success"].mean().round(3).reset_index()
            best = t["success"].max()
            t["points below best"] = ((best - t["success"]) * 100).round(1)
            t["within 15 points"] = t["points below best"] <= 15
            parts += [f"### Live test: by {col}", md(t)]
    per_letter = d.groupby("letter")["success"].mean().round(3).sort_values().reset_index()
    parts += ["### Live test: per letter (worst first)", md(per_letter.head(10))]
    return parts


def main() -> None:
    REPORTS.mkdir(exist_ok=True)
    tests, vals = _load("*_test.json"), _load("*_val.json")
    if not tests:
        raise SystemExit("no reports/*_test.json yet: run asl.train / asl.evaluate first")
    table = results_table(tests)
    (REPORTS / "results_table.md").write_text(md(table) + "\n")
    parts = ["## Comparison on the AASL test set (new signers)", md(table)]
    if (s := seeds_table(tests)) is not None:
        parts += ["## Seed repeats", md(s)]
    if (a := ablation_table(tests, vals)) is not None:
        parts += ["## Ablations (baseline only; choose by val)", md(a)]
    if vals:
        parts += ["## In-domain: ArSL21L validation",
                  md(pd.DataFrame([{"model": d["model"], "mAP50": d["map50"], "mAP50-95": d["map50_95"],
                                    "letter acc": d.get("letter_accuracy")} for d in vals]).round(3))]

    cand = [d for d in tests if "_" not in d["model"]] or tests
    best = max(cand, key=lambda d: d["map50_95"])
    sel = REPORTS / "selected_model.json"
    chosen = json.loads(sel.read_text())["model"] if sel.exists() else best["model"]
    chosen_d = next((d for d in tests if d["model"] == chosen), best)
    parts += [f"## Model: {chosen_d['model']}", "### Ten most confused letter pairs (AASL)",
              md(pd.DataFrame(chosen_d.get("top_confusions", [])))]
    val_curves()
    per_class_plot(chosen_d)
    copy_run_plots(chosen_d["model"])
    examples(chosen_d)
    parts += live_tables()
    for f in sorted(REPORTS.glob("false_alarms_*.json")):
        d = json.loads(f.read_text())
        parts += [f"### False alarms ({d['label']}): {d['false_per_100_frames']} per 100 frames (target < 2)"]
    (REPORTS / "REPORT_TABLES.md").write_text("\n\n".join(parts) + "\n")
    print(md(table))
    print("\nwrote reports/REPORT_TABLES.md, results_table.md, val_curves.png, per_class_ap.png, examples/")


if __name__ == "__main__":
    main()
