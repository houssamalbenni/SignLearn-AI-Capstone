"""Speed test (plan Section 5): milliseconds per frame, frames per second, model size.

    python -m asl.benchmark --weights runs/detect/v8s/weights/best.pt --name v8s --device cpu
    python -m asl.benchmark --weights ... --name v8s --device 0        # GPU

Times preprocess + inference + postprocess on real test images (webcam capture and
drawing are not included, so leave some headroom).  Saves reports/<name>_speed_<cpu|gpu>.json.
"""
from __future__ import annotations

import argparse
import json
import statistics
from pathlib import Path

import yaml

from .common import ARSL_YAML, REPORTS, load_model
from .datasets import list_images


def benchmark(weights: str, name: str, device: str, imgsz: int = 640, n: int = 100, warmup: int = 10) -> dict:
    cfg = yaml.safe_load(ARSL_YAML.read_text())
    imgs = list_images(Path(cfg["path"]) / cfg["test"])[: n + warmup]
    if len(imgs) <= warmup:
        raise SystemExit("not enough test images to benchmark")
    model = load_model(weights)
    ms = []
    for i, img in enumerate(imgs):
        r = model.predict(str(img), imgsz=imgsz, device=device, verbose=False)[0]
        if i >= warmup:
            ms.append(sum(r.speed.values()))
    med = statistics.median(ms)
    kind = "cpu" if str(device) == "cpu" else "gpu"
    out = {"model": name, "device": kind, "imgsz": imgsz, "frames": len(ms), "median_ms": round(med, 2),
           "fps": round(1000 / med, 1), "size_mb": round(Path(weights).stat().st_size / 1e6, 2)}
    (REPORTS / f"{name}_speed_{kind}.json").write_text(json.dumps(out, indent=2))
    print(out)
    return out


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--weights", required=True)
    ap.add_argument("--name", required=True)
    ap.add_argument("--device", default="cpu")
    ap.add_argument("--imgsz", type=int, default=640)
    ap.add_argument("--n", type=int, default=100)
    a = ap.parse_args()
    benchmark(a.weights, a.name, a.device, a.imgsz, a.n)


if __name__ == "__main__":
    main()
