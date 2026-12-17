"""Phase 2 check: "50 random images per dataset drawn with boxes look right".

    python -m asl.sample_check            # data/arsl/{train,val,aasl} -> reports/audit_*.jpg
"""
from __future__ import annotations

import argparse
import random

import cv2
import numpy as np
import yaml

from .common import ARSL_YAML, DATA, REPORTS
from .datasets import list_images


def tile(img_path, label_path, names, size=224):
    img = cv2.imread(str(img_path))
    if img is None:
        return np.zeros((size, size, 3), np.uint8)
    h, w = img.shape[:2]
    if label_path.exists():
        for ln in label_path.read_text().splitlines():
            c, cx, cy, bw, bh = ln.split()
            x1, y1 = int((float(cx) - float(bw) / 2) * w), int((float(cy) - float(bh) / 2) * h)
            x2, y2 = int((float(cx) + float(bw) / 2) * w), int((float(cy) + float(bh) / 2) * h)
            cv2.rectangle(img, (x1, y1), (x2, y2), (0, 255, 0), max(2, w // 200))
            cv2.putText(img, names[int(c)], (x1, max(15, y1 - 5)), cv2.FONT_HERSHEY_SIMPLEX,
                        max(0.6, w / 800), (0, 255, 255), 2)
    return cv2.resize(img, (size, size))


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--n", type=int, default=50)
    ap.add_argument("--seed", type=int, default=0)
    a = ap.parse_args()
    names = yaml.safe_load(ARSL_YAML.read_text())["names"]
    rng = random.Random(a.seed)
    for split in ("train", "val", "aasl"):
        d = DATA / "arsl" / split
        imgs = list_images(d / "images")
        if not imgs:
            print(f"(no images in {d})"); continue
        pick = rng.sample(imgs, min(a.n, len(imgs)))
        tiles = [tile(p, d / "labels" / (p.stem + ".txt"), names) for p in pick]
        cols = 10
        while len(tiles) % cols:
            tiles.append(np.zeros_like(tiles[0]))
        grid = np.vstack([np.hstack(tiles[i:i + cols]) for i in range(0, len(tiles), cols)])
        out = REPORTS / f"audit_{split}.jpg"
        cv2.imwrite(str(out), grid)
        print("wrote", out)


if __name__ == "__main__":
    main()
