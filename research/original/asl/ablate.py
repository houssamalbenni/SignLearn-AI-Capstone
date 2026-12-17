"""Phase 4: the three ablations from the plan, on the baseline model only.

    python -m asl.ablate [--base v8s]

fliplr 0.0 vs 0.5 (a mirrored right hand is a left hand), imgsz 416 vs 640, mosaic on vs off.
The baseline run (fliplr=0, imgsz=640, mosaic=1) is the reference and must already exist.
Choose settings by the val numbers, not the AASL ones.
"""
from __future__ import annotations

import argparse

from .train import train_one

ABLATIONS = {
    "fliplr0.5": {"fliplr": 0.5},
    "imgsz416": {"imgsz": 416},
    "nomosaic": {"mosaic": 0.0},
}


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--base", default="v8s")
    ap.add_argument("--only", nargs="*", choices=sorted(ABLATIONS))
    ap.add_argument("--epochs", type=int, default=100)
    ap.add_argument("--batch", type=int, default=16)
    ap.add_argument("--seed", type=int, default=0)
    ap.add_argument("--device", default=None)
    a = ap.parse_args()
    for tag in a.only or ABLATIONS:
        kw = {"epochs": a.epochs, "batch": a.batch, "seed": a.seed, "device": a.device}
        kw.update(ABLATIONS[tag])
        train_one(a.base, f"{a.base}_{tag}", note=f"ablation {tag}", **kw)


if __name__ == "__main__":
    main()
