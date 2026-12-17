"""Unattended run: train the models one at a time, evaluate, select, export, report.

    ./run_overnight.sh [--hours 9] [--epochs 40]     (normal way: capped, survives VS Code closing)
    python -m asl.overnight --status                 (what has happened so far)

* each model trains in its own process, so one failure does not stop the rest
* safe to re-run after a crash or reboot: finished jobs are skipped, interrupted ones resume
* a job is only started if it is expected to finish inside the time budget
* the report is rebuilt after every model, so there is always a current one
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import subprocess
import sys
import time
import traceback

import pandas as pd

from .common import REPORTS, ROOT, RUNS

STATE = REPORTS / "overnight_state.json"

# name -> (model key, overrides), in priority order.  Ablations use the baseline model only.
JOBS = {
    "v8s": ("v8s", {}),
    "v8n": ("v8n", {}),
    "v11s": ("v11s", {}),
    "v26s": ("v26s", {}),
    "v8s_fliplr0.5": ("v8s", {"fliplr": 0.5}),
    "v8s_nomosaic": ("v8s", {"mosaic": 0.0}),
    "v8s_imgsz640": ("v8s", {"imgsz": 640}),
}
# rough cost relative to v8s at 416, used until a real timing exists
RELATIVE_COST = {"v8s": 1.0, "v11s": 1.05, "v26s": 1.1, "v8n": 0.55, "v8s_imgsz640": 2.2}
EVAL_MINUTES = 12  # validation + AASL evaluation + speed test per model (rough)


def load_state() -> dict:
    return json.loads(STATE.read_text()) if STATE.exists() else {"jobs": {}}


def save_state(state: dict) -> None:
    REPORTS.mkdir(exist_ok=True)
    tmp = STATE.with_suffix(".tmp")
    tmp.write_text(json.dumps(state, indent=2))
    tmp.replace(STATE)  # atomic: a crash never leaves half a file


def say(msg: str) -> None:
    print(f"[{dt.datetime.now():%H:%M:%S}] {msg}", flush=True)


def run_module(*args: str) -> bool:
    return subprocess.run([sys.executable, "-m", *args], cwd=ROOT).returncode == 0


def sec_per_epoch(run: str) -> float | None:
    f = RUNS / run / "results.csv"
    if not f.exists():
        return None
    t = pd.read_csv(f)["time"]
    d = t.diff().dropna()
    d = d[d > 0]  # a resumed run restarts the clock
    return float(d.median()) if len(d) else float(t.iloc[0])


def estimate_minutes(name: str, epochs: int, base_spe: float) -> float:
    return epochs * base_spe * RELATIVE_COST.get(name, 1.0) / 60 + EVAL_MINUTES


def run_job(name: str, a) -> None:
    """Child process: train + evaluate one job."""
    from .train import train_one

    key, over = JOBS[name]
    kw = dict(epochs=a.epochs, imgsz=a.imgsz, batch=a.batch, patience=a.patience, workers=a.workers,
              seed=0, resume=True, note="overnight")
    kw.update(over)
    if kw["imgsz"] > a.imgsz:
        kw["batch"] = max(2, a.batch // 2)  # keep 4 GB of GPU memory enough
    train_one(key, name, **kw)


def benchmark(name: str, imgsz: int) -> None:
    best = RUNS / name / "weights" / "best.pt"
    for device in ("0", "cpu"):
        run_module("asl.benchmark", "--weights", str(best), "--name", name, "--device", device,
                   "--imgsz", str(imgsz), "--n", "60")


def build_report() -> None:
    if any(REPORTS.glob("*_test.json")):
        run_module("asl.make_report")
    run_module("asl.write_report")


def finish(state: dict, a) -> None:
    """Select on CPU speed (stricter); fall back to GPU speed; then export to ONNX."""
    sel = REPORTS / "selected_model.json"
    sel.unlink(missing_ok=True)
    for device in ("cpu", "gpu"):
        run_module("asl.select_model", "--device", device)
        if sel.exists():
            state["select_device"] = device.upper()
            break
    save_state(state)
    if sel.exists():
        chosen = json.loads(sel.read_text())
        state["exported"] = run_module("asl.export", "--weights", chosen["weights"], "--imgsz", str(a.imgsz))
        save_state(state)


def status() -> None:
    s = load_state()
    for k, v in s["jobs"].items():
        print(f"{k:15s} {v.get('status'):9s} {v.get('minutes', '')} {v.get('note', '')}")
    print("finished:", s.get("finished", "not yet"))
    for name in JOBS:
        f = RUNS / name / "results.csv"
        if f.exists():
            d = pd.read_csv(f)
            print(f"  {name}: epoch {int(d['epoch'].iloc[-1])}, val mAP50 {d['metrics/mAP50(B)'].iloc[-1]:.3f}, "
                  f"mAP50-95 {d['metrics/mAP50-95(B)'].iloc[-1]:.3f}")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--hours", type=float, default=10.0)
    ap.add_argument("--epochs", type=int, default=12)
    ap.add_argument("--imgsz", type=int, default=416)
    ap.add_argument("--batch", type=int, default=16)
    ap.add_argument("--workers", type=int, default=2)
    ap.add_argument("--patience", type=int, default=8)
    ap.add_argument("--sec-per-epoch", type=float, default=660, help="v8s estimate until measured")
    ap.add_argument("--only", nargs="*", choices=list(JOBS))
    ap.add_argument("--job", choices=list(JOBS), help=argparse.SUPPRESS)
    ap.add_argument("--status", action="store_true")
    a = ap.parse_args()
    if a.status:
        return status()
    if a.job:
        return run_job(a.job, a)

    state = load_state()
    state.pop("finished", None)
    deadline = time.time() + a.hours * 3600
    state["settings"] = {k: getattr(a, k) for k in ("hours", "epochs", "imgsz", "batch", "workers", "patience")}
    say(f"budget {a.hours} h, deadline {dt.datetime.fromtimestamp(deadline):%a %H:%M}, settings {state['settings']}")
    try:
        for name in a.only or JOBS:
            job = state["jobs"].setdefault(name, {})
            if job.get("status") == "done" and (REPORTS / f"{name}_test.json").exists():
                say(f"{name}: already done, skipping")
                continue
            base = sec_per_epoch("v8s") or a.sec_per_epoch
            need, left = estimate_minutes(name, a.epochs, base), (deadline - time.time()) / 60
            started_before = (RUNS / name / "weights" / "last.pt").exists()
            if need > left and name != "v8s" and not started_before:
                job.update(status="skipped", note=f"needs ~{need:.0f} min, {left:.0f} min left")
                save_state(state)
                say(f"{name}: skipped ({job['note']})")
                continue
            say(f"{name}: starting (estimate {need:.0f} min, {left:.0f} min left)")
            job.update(status="running", started=dt.datetime.now().isoformat(timespec="seconds"), note="")
            save_state(state)
            t0, batch, ok = time.time(), a.batch, False
            for attempt in (1, 2):
                ok = run_module("asl.overnight", "--job", name, "--epochs", str(a.epochs), "--imgsz", str(a.imgsz),
                                "--batch", str(batch), "--workers", str(a.workers if attempt == 1 else 1),
                                "--patience", str(a.patience))
                if ok:
                    break
                batch = max(2, batch // 2)
                job["note"] = f"first attempt failed; retried with batch {batch}"
                say(f"{name}: failed, " + ("retrying in 60 s" if attempt == 1 else "giving up"))
                time.sleep(60)
            job.update(status="done" if ok else "failed", minutes=round((time.time() - t0) / 60, 1))
            save_state(state)
            if ok:
                benchmark(name, JOBS[name][1].get("imgsz", a.imgsz))
            say(f"{name}: {job['status']} after {job['minutes']} min")
            build_report()
    except Exception:
        traceback.print_exc()
    finally:
        try:
            finish(state, a)
        except Exception:
            traceback.print_exc()
        state["finished"] = dt.datetime.now().isoformat(timespec="seconds")
        save_state(state)
        build_report()
        say("ALL DONE: open reports/REPORT.html")


if __name__ == "__main__":
    main()
