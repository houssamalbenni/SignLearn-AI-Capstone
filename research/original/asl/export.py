"""Phase 7: export the chosen model to ONNX.

    python -m asl.export --weights runs/detect/v8s/weights/best.pt [--imgsz 640]
        (defaults to the model in reports/selected_model.json)
"""
from __future__ import annotations

import argparse
import json

from .common import REPORTS, load_model


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--weights")
    ap.add_argument("--imgsz", type=int, default=640)
    a = ap.parse_args()
    weights = a.weights
    if not weights:
        sel = REPORTS / "selected_model.json"
        if not sel.exists():
            raise SystemExit("pass --weights or run `python -m asl.select_model` first")
        weights = json.loads(sel.read_text())["weights"]
    print("exported:", load_model(weights).export(format="onnx", imgsz=a.imgsz))


if __name__ == "__main__":
    main()
