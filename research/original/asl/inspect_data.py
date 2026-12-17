"""Phase 1 check: "Every dataset opens and its class list is printed".

    python -m asl.inspect_data data/arsl21l data/aasl_yolo [--md --licence "CC BY 4.0" ...]

Prints counts per split, label formats and the class list; with --md also appends a
row to DATASETS.md (size, licence, date) as the plan asks.
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
from pathlib import Path

from .common import ROOT, REPORTS
from .datasets import scan


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("roots", nargs="+", type=Path)
    ap.add_argument("--md", action="store_true", help="append a row per dataset to DATASETS.md")
    ap.add_argument("--licence", nargs="*", default=[], help="one licence string per root, in order")
    a = ap.parse_args()

    REPORTS.mkdir(exist_ok=True)
    for i, root in enumerate(a.roots):
        if not root.exists():
            print(f"!! {root} does not exist"); continue
        s = scan(root)
        print(f"\n== {root}  ({s['size_mb']} MB)")
        print(f"images: {s['images']}  per split: {s['per_split']}  labelled: {s['labelled_per_split']}")
        print(f"label formats: {s['label_formats']}  missing: {s['missing_labels']}  empty: {s['empty_labels']}")
        names = s["class_names"]
        print(f"{len(names)} classes: " + ", ".join(f"{k}={v}" for k, v in sorted(names.items())))
        (REPORTS / f"inspect_{root.name}.json").write_text(json.dumps(s, indent=2, ensure_ascii=False))
        if s["missing_labels"]:
            print(f"!! {s['missing_labels']} images have no label file - check the layout/format")
        if a.md:
            md = ROOT / "DATASETS.md"
            lic = a.licence[i] if i < len(a.licence) else "CHECK PAGE"
            row = (f"| {root.name} | {s['images']} | {s['size_mb']} MB | {len(names)} | {lic} | "
                   f"{dt.date.today()} |\n")
            if not md.exists() or "| Dataset |" not in md.read_text():
                with md.open("a") as f:
                    f.write("\n| Dataset | Images | Size | Classes | Licence | Checked |\n|---|---|---|---|---|---|\n")
            with md.open("a") as f:
                f.write(row)


if __name__ == "__main__":
    main()
