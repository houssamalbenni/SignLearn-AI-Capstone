"""Phase 1: download what can be downloaded by script.

Mendeley datasets (ArSL21L, ASLAD-190K, ArSL2018) have no stable API: download
them from the web page ("Download All") and unzip into data/<name>/ yourself.

    python -m asl.download hf                       # AASL raw images -> data/aasl_hf
    python -m asl.download roboflow --version 1     # AASL detection copy -> data/aasl_yolo
        (needs ROBOFLOW_API_KEY in the environment)
"""
from __future__ import annotations

import argparse
import os

from .common import DATA


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="what", required=True)
    sub.add_parser("hf", help="AASL raw images from Hugging Face (CC BY-SA 4.0)")
    rf = sub.add_parser("roboflow", help="AASL detection copy in YOLOv8 format")
    rf.add_argument("--version", type=int, required=True, help="version number shown on the Roboflow page; "
                    "pick one WITHOUT augmentation (plan Section 2)")
    rf.add_argument("--workspace", default="arsl-ehb0a")
    rf.add_argument("--project", default="rgb-arabic-alphabet-sign-language-aasl-dataset-ncfcy")
    a = ap.parse_args()

    if a.what == "hf":
        from huggingface_hub import snapshot_download

        out = DATA / "aasl_hf"
        snapshot_download("pain/AASL", repo_type="dataset", local_dir=str(out))
        print("downloaded to", out)
    else:
        key = os.environ.get("ROBOFLOW_API_KEY")
        if not key:
            raise SystemExit("set ROBOFLOW_API_KEY first (Roboflow > Settings > API Keys)")
        from roboflow import Roboflow

        out = DATA / "aasl_yolo"
        proj = Roboflow(api_key=key).workspace(a.workspace).project(a.project)
        proj.version(a.version).download("yolov8", location=str(out))
        print("downloaded to", out)


if __name__ == "__main__":
    main()
