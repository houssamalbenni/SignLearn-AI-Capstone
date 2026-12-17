"""Evaluate one finished model and save everything the report needs.

    python -m asl.evaluate --weights runs/detect/v8s/weights/best.pt --name v8s --split test

Runs Ultralytics validation (mAP, precision, recall, confusion matrix, PR curves), then a
prediction pass that measures letter accuracy (top-confidence box per image) and the
most confused letter pairs.  Saves reports/<name>_<split>.json; the test split is the
AASL set, to be run once per finished model (plan Section 5).
"""
from __future__ import annotations

import argparse
import json
from collections import Counter
from pathlib import Path

import yaml

from .common import ARSL_YAML, REPORTS, RUNS, data_version, load_model, log_run
from .datasets import find_label, list_images
from .safety import Guard, attach


WORKERS = 2


def _gt_classes(img: Path) -> list[int]:
    lab = find_label(img)
    if lab is None:
        return []
    return [int(float(ln.split()[0])) for ln in lab.read_text().splitlines() if ln.strip()]


def letter_accuracy(model, data_yaml: Path, split: str, imgsz: int, conf: float, device,
                    max_examples: int = 5) -> dict:
    """Image-level accuracy: the highest-confidence box must carry a ground-truth class."""
    cfg = yaml.safe_load(Path(data_yaml).read_text())
    imgs = list_images(Path(cfg["path"]) / cfg[split])
    names = {int(k): v for k, v in cfg["names"].items()}
    per_total: Counter = Counter()
    per_ok: Counter = Counter()
    confusions: Counter = Counter()
    correct, wrong = [], []
    guard = Guard()
    for img in imgs:
        # one image per call: passing a list makes Ultralytics load every image into RAM at once
        guard.check()
        res = model.predict(str(img), imgsz=imgsz, conf=conf, device=device, verbose=False)[0]
        gt = _gt_classes(img)
        if not gt:
            continue
        boxes = res.boxes
        pred = int(boxes.cls[boxes.conf.argmax()]) if len(boxes) else None
        ok = pred in gt
        for g in set(gt):
            per_total[g] += 1
        if ok:
            per_ok[pred] += 1
            if len(correct) < max_examples:
                correct.append(str(img))
        else:
            confusions[(names[gt[0]], "no detection" if pred is None else names[pred])] += 1
            if len(wrong) < max_examples:
                wrong.append(str(img))
    total = sum(per_total.values())
    return {
        "letter_accuracy": sum(per_ok.values()) / total if total else None,
        "images_scored": total,
        "per_class_accuracy": {names[c]: per_ok[c] / n for c, n in sorted(per_total.items())},
        "top_confusions": [{"true": t, "predicted": p, "count": n}
                           for (t, p), n in confusions.most_common(10)],
        "correct_examples": correct, "wrong_examples": wrong,
    }


def extra_metrics(r, model, imgsz: int) -> dict:
    """More of what Ultralytics already computed: mAP75, F1, per-class AP50 / P / R / F1, size of the model.
    Note: Ultralytics' precision / recall / F1 are taken at the confidence that maximises F1, not at 0.25."""
    import numpy as np

    b = r.box
    idx = [int(c) for c in b.ap_class_index]
    nm = lambda arr: {r.names[c]: float(v) for c, v in zip(idx, np.asarray(arr))}
    n_params = sum(p.numel() for p in model.model.parameters())
    try:
        from ultralytics.utils.torch_utils import get_flops

        gflops = get_flops(model.model, imgsz)
    except Exception:
        gflops = None
    return {"map75": float(b.map75), "f1": float(np.mean(b.f1)),
            "per_class_ap50": nm(b.ap50), "per_class_precision": nm(b.p), "per_class_recall": nm(b.r),
            "per_class_f1": nm(b.f1), "params_m": round(n_params / 1e6, 2),
            "gflops": None if gflops is None else round(float(gflops), 2),
            "pr_note": "precision / recall / F1 at the confidence that maximises F1 (Ultralytics)"}


class _YoloAsSv:
    """Adapter so the supervision scorer used for RF-DETR can score a YOLO model identically."""

    def __init__(self, model, imgsz, device):
        self.model, self.imgsz, self.device = model, imgsz, device

    def predict(self, rgb, threshold=0.001):
        import supervision as sv

        res = self.model.predict(rgb, conf=threshold, imgsz=self.imgsz, device=self.device, verbose=False, max_det=100)[0]
        return sv.Detections.from_ultralytics(res)


def supervision_block(model, data: Path, split: str, imgsz: int, conf: float, device, limit: int = 0) -> dict:
    """Score with the same supervision pipeline as asl.rfdetr_train (mAP at conf>=0.001, top 100 boxes;
    precision / recall / F1 / letter accuracy at conf>=`conf`, IoU 0.5), so YOLO and RF-DETR are comparable."""
    import yaml

    from .rfdetr_train import score_split

    cfg = yaml.safe_load(Path(data).read_text())
    names = [cfg["names"][i] for i in sorted(cfg["names"])]
    img_dir = Path(cfg["path"]) / cfg["val" if split == "val" else "test"]
    out = score_split(_YoloAsSv(model, imgsz, device), img_dir, img_dir, names, conf, limit)
    out["split"] = split
    return out


def evaluate(weights: str, name: str, split: str = "test", data: Path = ARSL_YAML, imgsz: int = 640,
             device=None, conf: float = 0.25, seed: int | None = None, epochs: int | None = None,
             note: str = "") -> dict:
    model = load_model(weights)
    attach(model)
    tag = "aasl" if split == "test" else split
    r = model.val(data=str(data), split=split, imgsz=imgsz, plots=True, device=device,
                  project=str(RUNS), name=f"{name}_{tag}", exist_ok=True, verbose=False, batch=8, workers=WORKERS)
    b = r.box
    per_class = {r.names[int(c)]: float(b.maps[int(c)]) for c in b.ap_class_index}
    out = {
        "model": name, "split": split, "weights": str(weights), "imgsz": imgsz,
        "map50": float(b.map50), "map50_95": float(b.map),
        "precision": float(b.mp), "recall": float(b.mr),
        "per_class_map": per_class,
        "size_mb": round(Path(weights).stat().st_size / 1e6, 2) if Path(weights).exists() else None,
        "data_version": data_version(),
    }
    out.update(letter_accuracy(model, data, split, imgsz, conf, device))
    out.update(extra_metrics(r, model, imgsz))
    out["supervision"] = supervision_block(model, data, split, imgsz, conf, device)
    REPORTS.mkdir(exist_ok=True)
    (REPORTS / f"{name}_{split}.json").write_text(json.dumps(out, indent=2, ensure_ascii=False))
    log_run(name=name, model=str(weights), data_version=out["data_version"], seed="" if seed is None else seed,
            epochs="" if epochs is None else epochs, imgsz=imgsz, split=split, map50=round(out["map50"], 4),
            map50_95=round(out["map50_95"], 4), precision=round(out["precision"], 4),
            recall=round(out["recall"], 4), note=note)
    print(f"[{name}/{split}] mAP50={out['map50']:.3f} mAP50-95={out['map50_95']:.3f} "
          f"letter_acc={out['letter_accuracy']}")
    return out


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--weights", required=True)
    ap.add_argument("--name", required=True)
    ap.add_argument("--split", default="test", choices=["val", "test"])
    ap.add_argument("--imgsz", type=int, default=640)
    ap.add_argument("--conf", type=float, default=0.25)
    ap.add_argument("--device", default=None)
    a = ap.parse_args()
    evaluate(a.weights, a.name, a.split, imgsz=a.imgsz, device=a.device, conf=a.conf)


if __name__ == "__main__":
    main()
