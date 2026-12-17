"""Phase 5: apply the plan's selection rule.

    python -m asl.select_model [--device cpu] [--min-fps 15]

Rule: pick the smallest model whose mAP50-95 on the AASL test set is within 1 point (0.01)
of the best, provided it runs at >= 15 FPS on the demo machine.  Needs reports/<name>_test.json
and reports/<name>_speed_<cpu|gpu>.json.  Runs named <model>_seedN are averaged;
other runs with an underscore in the name (ablations) are not architecture candidates.
"""
from __future__ import annotations

import argparse
import json
import re
import statistics

from .common import REPORTS


def load_candidates(device: str) -> dict[str, dict]:
    groups: dict[str, list[dict]] = {}
    for f in sorted(REPORTS.glob("*_test.json")):
        d = json.loads(f.read_text())
        base = re.sub(r"_seed\d+$", "", d["model"])
        if "_" in base:
            continue  # ablation
        groups.setdefault(base, []).append(d)
    out = {}
    for base, runs in groups.items():
        maps = [r["map50_95"] for r in runs]
        sp = REPORTS / f"{base}_speed_{device}.json"
        if not sp.exists():  # speed measured on a seed run
            sp = next(iter(sorted(REPORTS.glob(f"{base}_seed*_speed_{device}.json"))), sp)
        speed = json.loads(sp.read_text()) if sp.exists() else {}
        out[base] = {"map50_95": statistics.mean(maps), "std": statistics.pstdev(maps) if len(maps) > 1 else 0.0,
                     "seeds": len(maps), "size_mb": runs[0].get("size_mb"), "fps": speed.get("fps"),
                     "weights": runs[0]["weights"]}
    return out


def choose(cands: dict[str, dict], min_fps: float, margin: float = 0.01) -> tuple[str | None, str]:
    if not cands:
        return None, "no *_test.json files found: run asl.evaluate first"
    best = max(c["map50_95"] for c in cands.values())
    missing = [n for n, c in cands.items() if c["fps"] is None]
    ok = {n: c for n, c in cands.items() if c["fps"] is not None and c["fps"] >= min_fps
          and c["map50_95"] >= best - margin}
    if not ok:
        msg = f"no model is within {margin:.2f} of the best ({best:.3f}) AND >= {min_fps} FPS"
        if missing:
            msg += f"; speed missing for {missing} (run asl.benchmark)"
        return None, msg
    name = min(ok, key=lambda n: (ok[n]["size_mb"] or 1e9, -ok[n]["map50_95"]))
    return name, (f"{name}: mAP50-95 {ok[name]['map50_95']:.3f} (best {best:.3f}), "
                  f"{ok[name]['fps']} FPS, {ok[name]['size_mb']} MB")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--device", default="cpu", choices=["cpu", "gpu"])
    ap.add_argument("--min-fps", type=float, default=15)
    a = ap.parse_args()
    cands = load_candidates(a.device)
    for n, c in sorted(cands.items(), key=lambda kv: -kv[1]["map50_95"]):
        print(f"{n:8s} mAP50-95={c['map50_95']:.3f} (+-{c['std']:.3f}, {c['seeds']} run) "
              f"size={c['size_mb']}MB fps={c['fps']}")
    name, why = choose(cands, a.min_fps)
    print("\nSELECTED:" if name else "\nNO SELECTION:", why)
    if name:
        (REPORTS / "selected_model.json").write_text(json.dumps({"model": name, **cands[name], "reason": why}, indent=2))
        top2 = sorted(cands, key=lambda n: -cands[n]["map50_95"])[:2]
        print("phase 5 asks for 3 seeds on the top two; e.g.:")
        for n in top2:
            for s in (1, 2):
                print(f"  python -m asl.train --models {n} --seed {s} --suffix _seed{s}")


if __name__ == "__main__":
    main()
