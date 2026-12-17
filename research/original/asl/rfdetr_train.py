"""RF-DETR comparison (plan Section 3/4.2).  Needs `pip install rfdetr` (separate package,
Apache-2.0 for Nano..Large; ~30M+ parameters, GPU recommended).

    python -m asl.rfdetr_train --size small --epochs 100 --batch 4 --grad-accum 4

* converts the YOLO split written by asl.prepare_data to COCO (data/arsl_coco/)
* trains on train, validates on val (RF-DETR's own protocol)
* scores the AASL test split once with supervision's mAP and saves reports/rfdetr_<size>_test.json
  in the same shape as asl.evaluate, so make_report / select_model pick it up.

Settings are matched to the YOLO runs where the API allows (same data, seed, epochs).  RF-DETR's
mAP comes from supervision rather than Ultralytics, so expect small metric-implementation
differences; say so in the report.
"""
from __future__ import annotations

import argparse
import json
import random
from collections import Counter
from pathlib import Path

import yaml
from PIL import Image

from .common import ARSL_YAML, DATA, REPORTS, data_version, log_run
from .datasets import find_label, list_images

COCO = DATA / "arsl_coco"


def yolo_to_coco(img_dir: Path, out_dir: Path, names: list[str]) -> int:
    """Copy images + write _annotations.coco.json (category ids 1..N, 0 reserved)."""
    import shutil

    out_dir.mkdir(parents=True, exist_ok=True)
    images, anns = [], []
    for i, img in enumerate(list_images(img_dir)):
        with Image.open(img) as im:
            W, H = im.size
        shutil.copy2(img, out_dir / img.name)
        images.append({"id": i, "file_name": img.name, "width": W, "height": H})
        lab = find_label(img)
        for ln in (lab.read_text().splitlines() if lab else []):
            c, cx, cy, w, h = ln.split()
            bw, bh = float(w) * W, float(h) * H
            anns.append({"id": len(anns), "image_id": i, "category_id": int(c) + 1, "iscrowd": 0,
                         "bbox": [float(cx) * W - bw / 2, float(cy) * H - bh / 2, bw, bh], "area": bw * bh})
    cats = [{"id": i + 1, "name": n} for i, n in enumerate(names)]
    (out_dir / "_annotations.coco.json").write_text(json.dumps({"images": images, "annotations": anns,
                                                                 "categories": cats}))
    return len(images)


def subset_coco(src: Path, dst: Path, n: int, seed: int) -> int:
    """Stratified (by the first box's class) random subset of a COCO split, images copied to dst."""
    import shutil

    d = json.loads((src / "_annotations.coco.json").read_text())
    first: dict[int, int] = {}
    for a in d["annotations"]:
        first.setdefault(a["image_id"], a["category_id"])
    by_cls: dict[int, list] = {}
    for im in d["images"]:
        by_cls.setdefault(first.get(im["id"], 0), []).append(im)
    rng = random.Random(seed)
    for v in by_cls.values():
        rng.shuffle(v)
    keep, i = [], 0
    while len(keep) < min(n, len(d["images"])):          # round-robin over classes
        for v in by_cls.values():
            if i < len(v) and len(keep) < n:
                keep.append(v[i])
        i += 1
    ids = {im["id"] for im in keep}
    dst.mkdir(parents=True, exist_ok=True)
    for im in keep:
        shutil.copy2(src / im["file_name"], dst / im["file_name"])
    (dst / "_annotations.coco.json").write_text(json.dumps(
        {"images": keep, "annotations": [a for a in d["annotations"] if a["image_id"] in ids],
         "categories": d["categories"]}))
    return len(keep)


def score_split(model, split_dir: Path, img_dir: Path, names: list[str], conf: float, limit: int = 0) -> dict:
    """Score one split with supervision's metrics.  mAP uses boxes down to confidence 0.001 (top 100 per
    image); precision / recall / F1 / letter accuracy use the operating point `conf`."""
    import resource
    import time

    import numpy as np
    import supervision as sv
    from supervision.metrics import F1Score, MeanAveragePrecision, Precision, Recall

    imgs = list_images(split_dir)[: limit or None]
    n = len(names)
    preds, preds_conf, targets = [], [], []
    cm = np.zeros((n, n + 1), dtype=int)                    # rows: true letter, cols: predicted letter or none
    per_tot: Counter = Counter(); per_ok: Counter = Counter(); conf_pairs: Counter = Counter()
    correct = total = nboxes = 0
    t0 = time.time()
    for k, img in enumerate(imgs):
        if k % 500 == 0:
            print(f"scoring {split_dir.name} {k}/{len(imgs)}  {time.time() - t0:.0f}s  maxrss "
                  f"{resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1e6:.2f} GB", flush=True)
        with Image.open(img) as im:
            rgb = im.convert("RGB"); W, H = rgb.size
        det_all = model.predict(rgb, threshold=0.001)
        # keep only the top 100 boxes (COCO maxDets) as a compact object: memory grows per image otherwise
        top = np.argsort(-det_all.confidence)[:100]
        det_all = sv.Detections(xyxy=det_all.xyxy[top].copy(), confidence=det_all.confidence[top].copy(),
                                class_id=det_all.class_id[top].copy())
        det = det_all[det_all.confidence >= conf]
        lab = find_label(img_dir / img.name)
        gt = [ln.split() for ln in (lab.read_text().splitlines() if lab else []) if ln.strip()]
        xyxy = np.array([[(float(cx) - float(w) / 2) * W, (float(cy) - float(h) / 2) * H,
                          (float(cx) + float(w) / 2) * W, (float(cy) + float(h) / 2) * H]
                         for _, cx, cy, w, h in gt]).reshape(-1, 4)
        preds.append(det_all); preds_conf.append(det)
        targets.append(sv.Detections(xyxy=xyxy, class_id=np.array([int(g[0]) for g in gt], dtype=int)))
        nboxes += len(gt)
        gts = {int(g[0]) for g in gt}
        if not gts:
            continue
        pred = int(det.class_id[det.confidence.argmax()]) if len(det) else None
        for g in gts:
            per_tot[g] += 1
        total += 1
        ok = pred in gts
        if ok:
            correct += 1; per_ok[pred] += 1
        else:
            conf_pairs[(names[min(gts)], "no detection" if pred is None else names[pred])] += 1
        cm[pred if ok else min(gts), n if pred is None else pred] += 1
    print(f"computing metrics for {split_dir.name} ...", flush=True)
    m = MeanAveragePrecision().update(preds, targets).compute()
    p = Precision().update(preds_conf, targets).compute()
    r = Recall().update(preds_conf, targets).compute()
    f = F1Score().update(preds_conf, targets).compute()

    def at50(res, field, fallback_list=None):
        v = getattr(res, field, None)
        return float(v) if v is not None else float("nan")

    ap = np.asarray(m.ap_per_class)                        # (classes present, IoU thresholds)
    classes = [int(c) for c in m.matched_classes]
    pc = lambda arr: {names[c]: float(v) for c, v in zip(classes, np.asarray(arr)[:, 0])}
    out = {"split": split_dir.name, "images_scored": total, "boxes": nboxes,
           "map50": float(m.map50), "map50_95": float(m.map50_95), "map75": float(m.map75),
           "precision": at50(p, "precision_at_50"), "recall": at50(r, "recall_at_50"), "f1": at50(f, "f1_50"),
           "letter_accuracy": correct / total if total else None,
           "per_class_ap50": {names[c]: float(v) for c, v in zip(classes, ap[:, 0])},
           "per_class_map": {names[c]: float(v) for c, v in zip(classes, ap.mean(axis=1))},
           "per_class_precision": pc(p.precision_per_class), "per_class_recall": pc(r.recall_per_class),
           "per_class_f1": pc(f.f1_per_class),
           "per_class_accuracy": {names[c]: per_ok[c] / v for c, v in sorted(per_tot.items())},
           "top_confusions": [{"true": t, "predicted": q, "count": c} for (t, q), c in conf_pairs.most_common(10)],
           "confusion_matrix": {"labels_true": names, "labels_pred": names + ["no detection"], "counts": cm.tolist()},
           "seconds_per_image_incl_io": round((time.time() - t0) / max(len(imgs), 1), 4)}
    return out


def time_model(model, split_dir: Path, device: str, frames: int = 60) -> dict:
    """Median latency of model.predict (preprocess + inference + postprocess), batch 1, after warm-up."""
    import statistics
    import time

    imgs = [Image.open(i).convert("RGB") for i in list_images(split_dir)[:frames + 5]]
    for im in imgs[:5]:
        model.predict(im, threshold=0.25)
    ts = []
    for im in imgs[5:]:
        t = time.perf_counter(); model.predict(im, threshold=0.25); ts.append((time.perf_counter() - t) * 1000)
    med = statistics.median(ts)
    return {"device": device, "frames": len(ts), "median_ms": round(med, 2), "fps": round(1000 / med, 1)}


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--size", default="small", choices=["nano", "small", "medium", "large"])
    ap.add_argument("--epochs", type=int, default=100)
    ap.add_argument("--batch", type=int, default=4)
    ap.add_argument("--grad-accum", type=int, default=4)
    ap.add_argument("--seed", type=int, default=0)
    ap.add_argument("--conf", type=float, default=0.25, help="threshold for letter accuracy / precision / recall / F1")
    ap.add_argument("--accelerator", default="auto", help="auto | cpu | gpu")
    ap.add_argument("--num-workers", type=int, default=2)
    ap.add_argument("--train-subset", type=int, default=0, help="train on a stratified subset of this many images (0 = all)")
    ap.add_argument("--val-subset", type=int, default=0, help="validate on a stratified subset (0 = all)")
    ap.add_argument("--weights", default=None, help="local COCO-pretrained .pth (skips the download)")
    ap.add_argument("--skip-train", action="store_true", help="do not train")
    ap.add_argument("--skip-score", action="store_true", help="do not score (train only)")
    ap.add_argument("--splits", default="valid,test", help="splits to score with supervision: valid and/or test")
    ap.add_argument("--limit", type=int, default=0, help="score only the first N images (smoke test; not logged)")
    ap.add_argument("--speed-only", metavar="DEVICE", default=None,
                    help="only time inference and save reports/<name>_speed_<DEVICE>.json (label: cpu | gpu)")
    ap.add_argument("--train-minutes", type=float, default=None, help="record training minutes for a run trained earlier")
    a = ap.parse_args()

    import numpy as np
    import rfdetr
    import torch

    cfg = yaml.safe_load(ARSL_YAML.read_text())
    names = [cfg["names"][i] for i in sorted(cfg["names"])]
    root = Path(cfg["path"])
    name = f"rfdetr_{a.size}"
    ds_dir = COCO
    if not ds_dir.exists():
        for split, src in (("train", "train"), ("valid", "val"), ("test", "aasl")):
            n = yolo_to_coco(root / src / "images", ds_dir / split, names)
            print(f"COCO {split}: {n} images")
    random.seed(a.seed); np.random.seed(a.seed)
    cls = {"nano": rfdetr.RFDETRNano, "small": rfdetr.RFDETRSmall, "medium": rfdetr.RFDETRMedium,
           "large": rfdetr.RFDETRLarge}[a.size]
    train_dir = ds_dir
    if a.train_subset or a.val_subset:                      # reduced-budget run
        train_dir = DATA / f"arsl_coco_sub_{a.train_subset}_{a.val_subset}_s{a.seed}"
        if not train_dir.exists():
            for split, n in (("train", a.train_subset), ("valid", a.val_subset)):
                src = ds_dir / split
                print(f"subset {split}: {subset_coco(src, train_dir / split, n, a.seed) if n else 0} images")
                if not n:
                    (train_dir / split).symlink_to(src.resolve())
    out_dir = Path(f"runs/rfdetr/{name}")
    ckpt = out_dir / "checkpoint_best_total.pth"
    REPORTS.mkdir(exist_ok=True)
    gpu = torch.cuda.is_available() and a.accelerator != "cpu"
    info_path = REPORTS / f"{name}_train.json"

    if not a.skip_train and a.speed_only is None:
        import time
        kw = {"pretrain_weights": a.weights} if a.weights else {}
        t0 = time.time()
        cls(num_classes=len(names), **kw).train(dataset_dir=str(train_dir), epochs=a.epochs, batch_size=a.batch,
                                                grad_accum_steps=a.grad_accum, output_dir=str(out_dir),
                                                seed=a.seed, num_workers=a.num_workers, accelerator=a.accelerator)
        a.train_minutes = round((time.time() - t0) / 60, 1)
    if a.train_minutes is not None and a.speed_only is None:
        tc = json.loads((out_dir / "training_config.json").read_text()) if (out_dir / "training_config.json").exists() else {}
        info_path.write_text(json.dumps({
            "model": name, "train_minutes": a.train_minutes, "epochs": a.epochs, "batch": a.batch,
            "grad_accum": a.grad_accum, "effective_batch": a.batch * a.grad_accum,
            "train_images": len(json.loads((train_dir / "train" / "_annotations.coco.json").read_text())["images"]),
            "val_images": len(json.loads((train_dir / "valid" / "_annotations.coco.json").read_text())["images"]),
            "resolution": tc.get("resolution"), "lr": tc.get("lr"), "seed": a.seed,
            "device": torch.cuda.get_device_name(0) if gpu else "CPU", "peak_vram_gb": round(torch.cuda.max_memory_allocated() / 1e9, 2) if gpu else None},
            indent=2))
    if a.skip_score and a.speed_only is None:
        return
    model = cls(pretrain_weights=str(ckpt), num_classes=len(names)) if ckpt.exists() else cls()
    net = getattr(model.model, "model", None)
    params_m = round(sum(p.numel() for p in net.parameters()) / 1e6, 2) if net is not None else None
    size_mb = round(ckpt.stat().st_size / 1e6, 2) if ckpt.exists() else None

    if a.speed_only is not None:
        res = {"model": name, **time_model(model, ds_dir / "test", a.speed_only), "imgsz": None, "size_mb": size_mb,
               "params_m": params_m, "note": "RF-DETR predict(): preprocess + inference + postprocess, batch 1"}
        (REPORTS / f"{name}_speed_{a.speed_only}.json").write_text(json.dumps(res, indent=2))
        print(res)
        return

    src = {"valid": root / "val" / "images", "test": root / "aasl" / "images"}
    for split in a.splits.split(","):
        out = score_split(model, ds_dir / split, src[split], names, a.conf, a.limit)
        tag = "val" if split == "valid" else "test"
        out.update({"model": name, "weights": str(ckpt), "imgsz": None, "size_mb": size_mb, "params_m": params_m,
                    "data_version": data_version(), "correct_examples": [], "wrong_examples": [],
                    "note": f"mAP from supervision (conf>=0.001, top 100), not Ultralytics; precision/recall/F1/accuracy at "
                            f"conf>={a.conf}, IoU 0.5; trained on {a.train_subset or 'all'} train images, {a.epochs} epochs"})
        if a.limit:
            print("smoke test only, not saved:", {k: out[k] for k in ("map50", "map50_95", "map75", "precision", "recall", "f1", "letter_accuracy")})
            continue
        (REPORTS / f"{name}_{tag}.json").write_text(json.dumps(out, indent=2))
        log_run(name=name, model=f"rfdetr-{a.size}", data_version=out["data_version"], seed=a.seed, epochs=a.epochs,
                split=tag, map50=round(out["map50"], 4), map50_95=round(out["map50_95"], 4),
                precision=round(out["precision"], 4), recall=round(out["recall"], 4), note="supervision mAP")
        print({k: out[k] for k in ("map50", "map50_95", "map75", "precision", "recall", "f1", "letter_accuracy")}, flush=True)


if __name__ == "__main__":
    main()
