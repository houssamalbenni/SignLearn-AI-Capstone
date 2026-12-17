"""Phase 6: guided live webcam test.  Logs one CSV row per letter attempt.

    python -m asl.live_test --model best.onnx --person P01 --lighting bright \
        --hand right --distance 1m --background plain --skin "type IV"

For each letter (x repeats) the screen shows the target; press SPACE to start the attempt,
the volunteer signs, and the attempt succeeds when the target letter holds for
`hold_frames` frames in a row before the timeout.  Keys: SPACE start, n skip, q quit.
Written consent from volunteers is required (plan Section 7); use anonymous IDs.
"""
from __future__ import annotations

import argparse
import csv
import datetime as dt
import hashlib
import time

import cv2
import yaml

from .common import CONFIGS, REPORTS
from .glyphs import draw_text, glyph_for
from .label_map import load_classes
from .tracking import HoldTracker

FIELDS = ["date", "protocol", "person", "lighting", "hand", "distance", "background", "skin", "letter",
          "repeat", "success", "frames_to_hold", "seconds", "predicted"]


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--model", required=True)
    ap.add_argument("--person", required=True, help="anonymous ID, e.g. P01")
    ap.add_argument("--lighting", required=True)
    ap.add_argument("--hand", default="right")
    ap.add_argument("--distance", default="1m")
    ap.add_argument("--background", default="plain")
    ap.add_argument("--skin", default="", help="free text, e.g. Fitzpatrick type")
    ap.add_argument("--source", default="0")
    ap.add_argument("--device", default=None)
    a = ap.parse_args()

    proto_file = CONFIGS / "live_protocol.yaml"
    proto = yaml.safe_load(proto_file.read_text())
    proto_hash = hashlib.sha1(proto_file.read_bytes()).hexdigest()[:8]
    classes = load_classes()

    from ultralytics import YOLO

    model = YOLO(a.model, task="detect")
    cap = cv2.VideoCapture(int(a.source) if a.source.isdigit() else a.source)
    REPORTS.mkdir(exist_ok=True)
    out = REPORTS / "live_test.csv"
    new = not out.exists()
    f = out.open("a", newline="", encoding="utf-8")
    w = csv.DictWriter(f, fieldnames=FIELDS)
    if new:
        w.writeheader()

    def attempt(letter: str, rep: int) -> tuple[str, dict]:
        """Run one letter.  Returns (outcome, row-fields); outcome is done | skip | quit."""
        tracker = HoldTracker(proto["hold_frames"])
        started, t0, seen, frames, held = False, 0.0, {}, 0, False
        while True:
            ok, frame = cap.read()
            if not ok:
                return "quit", {}
            label = None
            if started:
                r = model.predict(frame, conf=proto["conf"], device=a.device, verbose=False)[0]
                if len(r.boxes):
                    label = r.names[int(r.boxes.cls[int(r.boxes.conf.argmax())])]
                    seen[label] = seen.get(label, 0) + 1
                frames += 1
                held = tracker.update(label) == letter
                if held or time.time() - t0 > proto["timeout_s"]:
                    return "done", {"success": int(held), "frames_to_hold": frames if held else "",
                                    "seconds": round(time.time() - t0, 2),
                                    "predicted": max(seen, key=seen.get) if seen else ""}
            draw_text(frame, f"{glyph_for(letter) or ''}  {letter}  (round {rep})", (10, 10), 56, (0, 255, 255))
            draw_text(frame, f"seen: {label}" if started else "SPACE=start  n=skip  q=quit", (10, 90), 28)
            cv2.imshow("live test", frame)
            key = cv2.waitKey(1) & 0xFF
            if key == ord("q"):
                return "quit", {}
            if not started and key == ord("n"):
                return "skip", {}
            if not started and key == ord(" "):
                started, t0 = True, time.time()

    done = False
    for rep in range(1, proto["repeats"] + 1):
        for letter in classes:
            outcome, res = attempt(letter, rep)
            if outcome == "quit":
                done = True
                break
            if outcome == "skip":
                continue
            w.writerow({"date": dt.datetime.now().isoformat(timespec="seconds"), "protocol": proto_hash,
                        "person": a.person, "lighting": a.lighting, "hand": a.hand, "distance": a.distance,
                        "background": a.background, "skin": a.skin, "letter": letter, "repeat": rep, **res})
            f.flush()
        if done:
            break
    f.close()
    cap.release()
    cv2.destroyAllWindows()
    print("saved", out)


if __name__ == "__main__":
    main()
