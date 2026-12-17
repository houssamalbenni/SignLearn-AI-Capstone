"""Phase 6: false detections per 100 frames on footage with no signing hand.

    python -m asl.false_alarms --model best.onnx --source empty_room.mp4 --label no_hand
    python -m asl.false_alarms --model best.onnx --source 0 --seconds 300 --label hand_not_signing
"""
from __future__ import annotations

import argparse
import json
import time

import cv2

from .common import REPORTS


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--model", required=True)
    ap.add_argument("--source", required=True)
    ap.add_argument("--label", required=True, help="e.g. no_hand or hand_not_signing")
    ap.add_argument("--conf", type=float, default=0.4)
    ap.add_argument("--seconds", type=float, default=0, help="stop after this long (live sources)")
    ap.add_argument("--device", default=None)
    a = ap.parse_args()

    from ultralytics import YOLO

    model = YOLO(a.model, task="detect")
    cap = cv2.VideoCapture(int(a.source) if a.source.isdigit() else a.source)
    frames = hits = 0
    t0 = time.time()
    while cap.isOpened():
        ok, frame = cap.read()
        if not ok or (a.seconds and time.time() - t0 > a.seconds):
            break
        frames += 1
        hits += int(len(model.predict(frame, conf=a.conf, device=a.device, verbose=False)[0].boxes) > 0)
    out = {"label": a.label, "conf": a.conf, "frames": frames, "frames_with_detection": hits,
           "false_per_100_frames": round(100 * hits / frames, 2) if frames else None}
    (REPORTS / f"false_alarms_{a.label}.json").write_text(json.dumps(out, indent=2))
    print(out)


if __name__ == "__main__":
    main()
