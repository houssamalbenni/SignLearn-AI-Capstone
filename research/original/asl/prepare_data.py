"""Phase 2: remap labels, de-duplicate, split and write arsl.yaml.

    python -m asl.prepare_data --arsl data/arsl21l --aasl data/aasl_yolo [--extra aslad=data/aslad]

* ArSL21L   -> train / val  (its own split if it has one, else a seeded split by signer id)
* AASL      -> test only    (every split merged, remapped to the unified classes)
* --extra   -> extra training data (needs its own confirmed label map)
* training images that near-duplicate an AASL test image are removed from training
* test images whose boxes are all in classes the two datasets do not share are dropped

Originals are never modified: remapped labels are written to data/arsl/.
"""
from __future__ import annotations

import argparse
import csv
import json
import os
import random
import re
import shutil
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
from dataclasses import dataclass, field
from pathlib import Path

import cv2
import yaml

from .common import ARSL_YAML, DATA, REPORTS
from .datasets import (find_label, format_yolo_line, list_images, read_boxes, source_class_names,
                       split_of)
from .dedupe import hash_images, near_matches
from .label_map import load_classes, load_map

OUT = DATA / "arsl"
MARKER = OUT / ".prepared_by_asl"


@dataclass
class Item:
    img: Path
    tag: str
    boxes: list  # (class_id, cx, cy, w, h)
    split: str = ""
    src_classes: list = field(default_factory=list)


def collect(root: Path, tag: str, mapping: dict, classes: list[str]) -> tuple[list[Item], dict]:
    """Read every labelled image of a dataset and remap its boxes to unified class ids."""
    names = source_class_names(root)
    cid = {c: i for i, c in enumerate(classes)}
    items: list[Item] = []
    stats = Counter()
    dropped_boxes: Counter = Counter()
    for img in list_images(root):
        lab = find_label(img)
        if lab is None:
            stats["no_label_file"] += 1
            continue
        boxes = []
        for name, cx, cy, w, h in read_boxes(lab, names, img):
            if name not in mapping:
                raise SystemExit(f"{tag}: class '{name}' in {lab} is not in the label map")
            tgt = mapping[name]
            if tgt is None:
                dropped_boxes[name] += 1
                continue
            boxes.append((cid[tgt], cx, cy, w, h))
        if not boxes:
            stats["no_usable_boxes"] += 1
            continue
        items.append(Item(img, tag, boxes, split_of(img, root)))
    stats["kept"] = len(items)
    return items, {"stats": dict(stats), "dropped_boxes": dict(dropped_boxes)}


def assign_arsl_splits(items: list[Item], val_frac: float, seed: int, split_by: str = "signer",
                       group_regex: str = r"^(\d+)_") -> list[Item]:
    by = {s: [i for i in items if i.split == s] for s in ("train", "val", "test", "all")}
    if by["test"]:
        print(f"note: ArSL21L has a 'test' split ({len(by['test'])} images); it is not used (AASL is the test set)")
    if by["train"] and by["val"]:
        return by["train"] + by["val"]
    pool = by["all"] + by["train"] + by["val"]
    rng = random.Random(seed)
    if split_by == "signer":
        # ArSL21L file names start with a signer id (1001_46_F_ain_0.jpg): keep each signer on one side
        groups: dict[str, list[Item]] = {}
        for it in pool:
            m = re.match(group_regex, it.img.name)
            groups.setdefault(m.group(1) if m else it.img.stem, []).append(it)
        keys = sorted(groups)
        rng.shuffle(keys)
        val_ids, n_val = set(), 0
        for k in keys:
            if n_val >= val_frac * len(pool):
                break
            val_ids.add(k)
            n_val += len(groups[k])
        for k, its in groups.items():
            for it in its:
                it.split = "val" if k in val_ids else "train"
        print(f"note: no train/val split found; signer-disjoint split: {len(val_ids)} of {len(groups)} "
              f"signers in val ({n_val} images), seed {seed}")
        return pool
    rng.shuffle(pool)
    n_val = int(len(pool) * val_frac)
    for k, it in enumerate(pool):
        it.split = "val" if k < n_val else "train"
    print(f"note: random {1 - val_frac:.0%}/{val_frac:.0%} split (seed {seed}). "
          "Random splits leak near-duplicate frames, so val is optimistic: AASL is the honest number.")
    return pool


def place(src: Path, dst: Path) -> None:
    dst.parent.mkdir(parents=True, exist_ok=True)
    try:
        os.link(src, dst)
    except OSError:
        shutil.copy2(src, dst)


def _write_image(job: tuple[str, str, int]) -> None:
    """Link/copy an image, shrinking it first if its longer side exceeds max_side.  Labels are
    normalised, so they stay valid.  cv2 applies EXIF rotation, as Ultralytics does."""
    src, dst, max_side = job
    if max_side:
        from PIL import Image

        with Image.open(src) as im:
            big = max(im.size) > max_side
        if big:
            img = cv2.imread(src)
            if img is None:
                raise RuntimeError(f"cannot read {src}")
            k = max_side / max(img.shape[:2])
            img = cv2.resize(img, None, fx=k, fy=k, interpolation=cv2.INTER_AREA)
            cv2.imwrite(dst, img, [cv2.IMWRITE_JPEG_QUALITY, 95])
            return
    place(Path(src), Path(dst))


def write_items(items: list[Item], out_dir: Path, max_side: int = 640, workers: int = 4) -> None:
    (out_dir / "images").mkdir(parents=True, exist_ok=True)
    (out_dir / "labels").mkdir(parents=True, exist_ok=True)
    jobs = []
    for it in items:
        name = f"{it.tag}_{it.img.name}"
        jobs.append((str(it.img), str(out_dir / "images" / name), max_side))
        lab = out_dir / "labels" / (Path(name).stem + ".txt")
        lab.write_text("\n".join(format_yolo_line(*b) for b in it.boxes) + "\n")
    with ProcessPoolExecutor(max_workers=workers) as ex:
        list(ex.map(_write_image, jobs, chunksize=16))


def class_counts(items_by_split: dict[str, list[Item]], classes: list[str]) -> list[dict]:
    rows = []
    for i, c in enumerate(classes):
        row = {"id": i, "class": c}
        for s, items in items_by_split.items():
            row[s] = sum(1 for it in items for b in it.boxes if b[0] == i)
        rows.append(row)
    return rows


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--arsl", type=Path, required=True, help="ArSL21L folder")
    ap.add_argument("--aasl", type=Path, required=True, help="AASL YOLOv8 folder (un-augmented version)")
    ap.add_argument("--extra", action="append", default=[], metavar="NAME=DIR",
                    help="extra training dataset with configs/label_map_NAME.yaml")
    ap.add_argument("--val-frac", type=float, default=0.3)
    ap.add_argument("--split-by", choices=["signer", "random"], default="signer",
                    help="how to make train/val when ArSL21L has no split (signer = no person in both)")
    ap.add_argument("--seed", type=int, default=0)
    ap.add_argument("--hash-dist", type=int, default=4, help="max pHash Hamming distance for a near duplicate")
    ap.add_argument("--workers", type=int, default=4)
    ap.add_argument("--max-side", type=int, default=640, help="shrink larger images to this (0 = keep)")
    a = ap.parse_args()

    classes = load_classes()
    if OUT.exists():
        if not MARKER.exists():
            raise SystemExit(f"{OUT} exists and was not created by this tool; move it away first")
        shutil.rmtree(OUT)

    report: dict = {"classes": classes, "sources": {}}
    arsl, rep = collect(a.arsl, "arsl", load_map("arsl21l", classes), classes)
    report["sources"]["arsl21l"] = rep
    arsl = assign_arsl_splits(arsl, a.val_frac, a.seed, a.split_by)
    train = [i for i in arsl if i.split == "train"]
    val = [i for i in arsl if i.split == "val"]

    for spec in a.extra:
        name, _, d = spec.partition("=")
        extra, rep = collect(Path(d), name, load_map(name, classes), classes)
        report["sources"][name] = rep
        train += extra

    test, rep = collect(a.aasl, "aasl", load_map("aasl", classes), classes)
    report["sources"]["aasl"] = rep

    # near-duplicates between training and the AASL test set -> remove from training
    print(f"hashing {len(train)} train + {len(test)} test images ...")
    h_train = hash_images([i.img for i in train], a.workers)
    h_test = hash_images([i.img for i in test], a.workers)
    dup = near_matches(h_train, h_test, a.hash_dist)
    removed = [t for t, d in zip(train, dup) if d]
    train = [t for t, d in zip(train, dup) if not d]
    # train-vs-val overlap is reported, not removed (the plan only requires train/test separation)
    h_val = hash_images([i.img for i in val], a.workers)
    tv = int(near_matches(h_val, hash_images([i.img for i in train], a.workers), a.hash_dist).sum())

    for split, items in (("train", train), ("val", val)):
        write_items(items, OUT / split, a.max_side, a.workers)
    write_items(test, OUT / "aasl", a.max_side, a.workers)
    MARKER.write_text("generated by asl.prepare_data\n")

    rows = class_counts({"train": train, "val": val, "test": test}, classes)
    REPORTS.mkdir(exist_ok=True)
    with (REPORTS / "class_counts.csv").open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=["id", "class", "train", "val", "test"])
        w.writeheader()
        w.writerows(rows)
    excluded = [r["class"] for r in rows if r["test"] == 0]
    report.update({
        "counts": {"train": len(train), "val": len(val), "test": len(test)},
        "train_removed_as_duplicates_of_test": len(removed),
        "val_images_near_duplicating_train": tv,
        "hash_dist": a.hash_dist,
        "max_side": a.max_side,
        "split_by": a.split_by,
        "letters_not_scored_on_test": excluded,
        "seed": a.seed,
    })
    (REPORTS / "prepare_report.json").write_text(json.dumps(report, indent=2, ensure_ascii=False))

    ARSL_YAML.write_text(
        "# generated by asl.prepare_data - do not edit by hand\n" +
        yaml.safe_dump({"path": str(OUT), "train": "train/images", "val": "val/images",
                        "test": "aasl/images", "names": dict(enumerate(classes))},
                       allow_unicode=True, sort_keys=False))
    print(json.dumps(report["counts"]), f"| removed from train as test duplicates: {len(removed)}",
          f"| val~train near-dups: {tv}")
    print("letters with no test images (excluded from AASL scoring):", excluded or "none")
    print("wrote", ARSL_YAML, "and reports/class_counts.csv, reports/prepare_report.json")


if __name__ == "__main__":
    main()
