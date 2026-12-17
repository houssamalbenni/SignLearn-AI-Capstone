"""Find images, labels and class names in a downloaded dataset, whatever its layout.

Supported layouts: <split>/images + <split>/labels (Roboflow), images/<split> +
labels/<split> (Ultralytics), or labels next to the images.  Supported label
formats: YOLO txt (boxes or polygons) and Pascal VOC xml.
"""
from __future__ import annotations

import xml.etree.ElementTree as ET
from collections import Counter
from pathlib import Path

import yaml

from .common import IMG_EXTS

SPLIT_ALIASES = {"train": "train", "training": "train", "val": "val", "valid": "val",
                 "validation": "val", "test": "test", "testing": "test"}

Box = tuple  # (class_name, cx, cy, w, h), coordinates normalised to 0-1


def list_images(root: Path) -> list[Path]:
    return sorted(p for p in Path(root).rglob("*") if p.is_file() and p.suffix.lower() in IMG_EXTS)


def split_of(path: Path, root: Path) -> str:
    """Split name from the folders between root and the file; 'all' if none."""
    for part in reversed(path.relative_to(root).parts[:-1]):
        s = SPLIT_ALIASES.get(part.lower())
        if s:
            return s
    return "all"


def find_label(img: Path) -> Path | None:
    parts = list(img.parts)
    cands: list[Path] = []
    if "images" in parts:
        i = len(parts) - 1 - parts[::-1].index("images")
        swapped = Path(*parts[:i], "labels", *parts[i + 1:])
        cands += [swapped.with_suffix(".txt"), swapped.with_suffix(".xml")]
    cands += [img.with_suffix(".txt"), img.with_suffix(".xml")]
    return next((c for c in cands if c.exists()), None)


def read_class_names(root: Path) -> dict[int, str] | None:
    """Class names from a data.yaml, else classes.txt / obj.names; None if absent."""
    for y in sorted(Path(root).rglob("*.yaml")):
        try:
            d = yaml.safe_load(y.read_text(encoding="utf-8"))
        except Exception:
            continue
        if isinstance(d, dict) and "names" in d:
            n = d["names"]
            if isinstance(n, list):
                return {i: str(v) for i, v in enumerate(n)}
            if isinstance(n, dict):
                return {int(k): str(v) for k, v in n.items()}
    for fname in ("classes.txt", "labels.txt", "obj.names"):
        for f in sorted(Path(root).rglob(fname)):
            lines = [ln.strip() for ln in f.read_text(encoding="utf-8").splitlines() if ln.strip()]
            return dict(enumerate(lines))
    return None


def _image_size(img: Path) -> tuple[int, int]:
    from PIL import Image

    with Image.open(img) as im:
        return im.size


def read_boxes(label: Path, names: dict[int, str] | None, img: Path | None = None) -> list[Box]:
    """Return [(class_name, cx, cy, w, h)] normalised.  Polygons become their bounding box."""
    out: list[Box] = []
    if label.suffix.lower() == ".txt":
        for line in label.read_text(encoding="utf-8").splitlines():
            parts = line.split()
            if len(parts) < 5:
                continue
            cid = int(float(parts[0]))
            name = names[cid] if names and cid in names else str(cid)
            v = [float(x) for x in parts[1:]]
            if len(v) == 4:
                cx, cy, w, h = v
            else:  # polygon: x1 y1 x2 y2 ...
                xs, ys = v[0::2], v[1::2]
                cx, cy = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2
                w, h = max(xs) - min(xs), max(ys) - min(ys)
            out.append((name, cx, cy, w, h))
    elif label.suffix.lower() == ".xml":
        root = ET.parse(label).getroot()
        W = int(float(root.findtext("size/width") or 0))
        H = int(float(root.findtext("size/height") or 0))
        if (not W or not H) and img is not None:
            W, H = _image_size(img)
        for obj in root.iter("object"):
            bb = obj.find("bndbox")
            if bb is None:
                continue
            x1, y1, x2, y2 = (float(bb.findtext(k)) for k in ("xmin", "ymin", "xmax", "ymax"))
            out.append((obj.findtext("name", "").strip(), (x1 + x2) / 2 / W, (y1 + y2) / 2 / H,
                        (x2 - x1) / W, (y2 - y1) / H))
    return out


def format_yolo_line(cls_id: int, cx: float, cy: float, w: float, h: float) -> str:
    return f"{cls_id} {cx:.6f} {cy:.6f} {w:.6f} {h:.6f}"


def source_class_names(root: Path) -> dict[int, str]:
    """Names from yaml/txt, or (for VOC xml datasets) the sorted set of names in the xml files."""
    names = read_class_names(root)
    if names:
        return names
    found = sorted({o.findtext("name", "").strip()
                    for x in Path(root).rglob("*.xml") for o in ET.parse(x).getroot().iter("object")})
    return dict(enumerate(found))


def scan(root: Path) -> dict:
    """Audit one dataset folder: counts per split, label formats, class histogram."""
    root = Path(root)
    names = source_class_names(root)
    imgs = list_images(root)
    per_split: Counter = Counter()
    labelled: Counter = Counter()
    formats: Counter = Counter()
    classes: Counter = Counter()
    missing = empty = 0
    for img in imgs:
        s = split_of(img, root)
        per_split[s] += 1
        lab = find_label(img)
        if lab is None:
            missing += 1
            continue
        formats[lab.suffix.lower()] += 1
        boxes = read_boxes(lab, names, img)
        if not boxes:
            empty += 1
        else:
            labelled[s] += 1
            classes.update(b[0] for b in boxes)
    size = sum(p.stat().st_size for p in root.rglob("*") if p.is_file())
    return {"root": str(root), "images": len(imgs), "per_split": dict(per_split),
            "labelled_per_split": dict(labelled), "label_formats": dict(formats),
            "missing_labels": missing, "empty_labels": empty, "size_mb": round(size / 1e6, 1),
            "class_names": names, "box_counts": dict(classes)}
