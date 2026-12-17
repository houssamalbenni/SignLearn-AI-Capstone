"""Phases 3-5: smoke test, baseline and architecture comparison with identical settings.

    python -m asl.train --smoke                         # YOLOv8n, 10 epochs, no test eval
    python -m asl.train --models v8s                    # baseline, 100 epochs
    python -m asl.train --models v11s v26s rtdetr       # same data/seed/epochs, only model= changes
    python -m asl.train --models v8s --seed 1 --suffix _seed1   # seed repeats (phase 5)
    python -m asl.train --models v8n --imgsz 416 --epochs 50    # low-GPU-time round (plan Section 7)

After training each model is evaluated once on val and once on the AASL test split.
Tuning decisions must use val only.
"""
from __future__ import annotations

import argparse
import shutil
from pathlib import Path

from .common import ARSL_YAML, MODELS, RUNS, load_model
from .evaluate import evaluate
from .safety import attach


def _finished(last: Path) -> bool:
    """Ultralytics strips the optimizer and sets epoch=-1 once training completes."""
    import torch

    return torch.load(last, map_location="cpu", weights_only=False).get("epoch", -1) == -1


def train_one(key: str, name: str, *, epochs: int = 100, imgsz: int = 640, batch: int = 16, seed: int = 0,
              patience: int = 20, fliplr: float = 0.0, mosaic: float = 1.0, device=None, workers: int = 2,
              do_test: bool = True, note: str = "", resume: bool = False, data: Path = ARSL_YAML,
              warmup_epochs: float | None = None) -> Path:
    """Train, then evaluate.  With resume=True the run folder is runs/detect/<name> exactly:
    a finished run is only (re-)evaluated, an interrupted one continues from last.pt."""
    if not ARSL_YAML.exists():
        raise SystemExit("arsl.yaml missing: run `python -m asl.prepare_data` first")
    run = RUNS / name
    last = run / "weights" / "last.pt"
    if resume and last.exists() and _finished(last):
        best = run / "weights" / "best.pt"
    elif resume and last.exists():
        model = load_model(str(last))
        attach(model)
        print(f"resuming {name} from {last}", flush=True)
        model.train(resume=True, batch=batch, workers=workers)
        best = Path(model.trainer.save_dir) / "weights" / "best.pt"
    else:
        if resume and run.exists():
            shutil.rmtree(run)  # died before the first checkpoint: nothing to keep
        model = load_model(key)
        attach(model)
        model.train(data=str(data), epochs=epochs, imgsz=imgsz, batch=batch, seed=seed, fliplr=fliplr,
                    mosaic=mosaic, patience=patience, name=name, project=str(RUNS), device=device,
                    workers=workers, cache=False, save_period=10, exist_ok=resume,
                    close_mosaic=min(10, epochs // 4),
                    **({} if warmup_epochs is None else {"warmup_epochs": warmup_epochs}))  # default 10 would switch mosaic off for most of a short run
        best = Path(model.trainer.save_dir) / "weights" / "best.pt"
    evaluate(str(best), name, "val", imgsz=imgsz, device=device, seed=seed, epochs=epochs, note=note)
    if do_test:
        evaluate(str(best), name, "test", imgsz=imgsz, device=device, seed=seed, epochs=epochs, note=note)
    return best


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--models", nargs="+", default=["v8s"], choices=sorted(MODELS))
    ap.add_argument("--smoke", action="store_true")
    ap.add_argument("--epochs", type=int, default=100)
    ap.add_argument("--imgsz", type=int, default=640)
    ap.add_argument("--batch", type=int, default=16)
    ap.add_argument("--rtdetr-batch", type=int, default=4, help="RT-DETR-L is heavy; 4 fits a 4 GB GPU at 640")
    ap.add_argument("--seed", type=int, default=0)
    ap.add_argument("--patience", type=int, default=20)
    ap.add_argument("--fliplr", type=float, default=0.0)
    ap.add_argument("--device", default=None)
    ap.add_argument("--workers", type=int, default=2, help="data loader processes; high values exhaust RAM")
    ap.add_argument("--suffix", default="", help="appended to the run name, e.g. _seed1")
    ap.add_argument("--warmup-epochs", type=float, default=None, help="Ultralytics warm-up epochs (default: its own, 3)")
    ap.add_argument("--prefix", default="", help="prepended to the run name, e.g. mb_")
    ap.add_argument("--data", default=None, help="training data yaml (default arsl.yaml); validation after training "
                    "always scores the full val and AASL test splits from arsl.yaml")
    ap.add_argument("--no-test", action="store_true", help="skip the AASL test evaluation")
    a = ap.parse_args()

    if a.smoke:
        train_one("v8n", "smoke", epochs=10, imgsz=a.imgsz, batch=a.batch, seed=a.seed, patience=a.patience,
                  fliplr=a.fliplr, device=a.device, workers=a.workers, do_test=False, note="smoke test")
        return
    for key in a.models:
        batch = a.rtdetr_batch if key == "rtdetr" else a.batch
        train_one(key, a.prefix + key + a.suffix, data=Path(a.data) if a.data else ARSL_YAML, warmup_epochs=a.warmup_epochs, epochs=a.epochs, imgsz=a.imgsz, batch=batch, seed=a.seed,
                  patience=a.patience, fliplr=a.fliplr, device=a.device, workers=a.workers, do_test=not a.no_test)


if __name__ == "__main__":
    main()
