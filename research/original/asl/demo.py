"""Phase 7: webcam demo that draws the box and the Arabic letter.

    python -m asl.demo --model runs/detect/v8s/weights/best.onnx          # webcam 0
    python -m asl.demo --model best.onnx --source clip.mp4 --max-frames 300 --no-window

Keys: q quit.  Shows live FPS (the plan needs >= 15 on your machine) and the letter that
has held for N frames in a row.  Only the highest-confidence hand is labelled.
"""
from __future__ import annotations

import argparse
import time

import cv2

from .glyphs import draw_text, glyph_for
from .tracking import HoldTracker


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--model", required=True)
    ap.add_argument("--source", default="0")
    ap.add_argument("--conf", type=float, default=0.4)
    ap.add_argument("--imgsz", type=int, default=640)
    ap.add_argument("--hold", type=int, default=8)
    ap.add_argument("--device", default=None)
    ap.add_argument("--max-frames", type=int, default=0)
    ap.add_argument("--no-window", action="store_true")
    a = ap.parse_args()

    from ultralytics import YOLO

    model = YOLO(a.model, task="detect")
    cap = cv2.VideoCapture(int(a.source) if a.source.isdigit() else a.source)
    if not cap.isOpened():
        raise SystemExit(f"cannot open source {a.source}")
    tracker = HoldTracker(a.hold)
    fps, t_prev, n = 0.0, time.time(), 0
    while True:
        ok, frame = cap.read()
        if not ok:
            break
        r = model.predict(frame, imgsz=a.imgsz, conf=a.conf, device=a.device, verbose=False)[0]
        label = None
        if len(r.boxes):
            i = int(r.boxes.conf.argmax())
            label = r.names[int(r.boxes.cls[i])]
            x1, y1, x2, y2 = map(int, r.boxes.xyxy[i].tolist())
            cv2.rectangle(frame, (x1, y1), (x2, y2), (0, 255, 0), 2)
            g = glyph_for(label) or label
            draw_text(frame, f"{g}  {label} {float(r.boxes.conf[i]):.2f}", (x1, max(0, y1 - 56)), 40, (0, 255, 255))
        stable = tracker.update(label)
        now = time.time()
        fps = 0.9 * fps + 0.1 / max(now - t_prev, 1e-6) if n else 1 / max(now - t_prev, 1e-6)
        t_prev, n = now, n + 1
        cv2.putText(frame, f"{fps:.1f} FPS", (10, 28), cv2.FONT_HERSHEY_SIMPLEX, 0.8, (0, 255, 0), 2)
        if stable:
            draw_text(frame, f"{glyph_for(stable) or stable}", (10, 50), 90, (0, 200, 255))
        if not a.no_window:
            cv2.imshow("Arabic sign letters", frame)
            if cv2.waitKey(1) & 0xFF == ord("q"):
                break
        if a.max_frames and n >= a.max_frames:
            break
    cap.release()
    cv2.destroyAllWindows()
    print(f"{n} frames, average {fps:.1f} FPS (smoothed)")


if __name__ == "__main__":
    main()
