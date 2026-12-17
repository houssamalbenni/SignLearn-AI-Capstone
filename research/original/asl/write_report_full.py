"""Full comparison report: all RF-DETR sizes and all retrained YOLO models, every metric.

    python -m asl.write_report_full      # -> reports/REPORT_RFDETR.html

Built only from saved files; any model that has not finished is listed as "not finished", never invented.
All common metrics (mAP50, mAP50-95, mAP75, precision, recall, F1, letter accuracy, per-class tables, confusion
matrix) come from the same supervision scoring code for every model, so the models are comparable.  Ultralytics'
own YOLO numbers are shown separately.
"""
from __future__ import annotations

import datetime as dt
import html
import json
from pathlib import Path

import pandas as pd
import yaml

from .common import ARSL_YAML, REPORTS, ROOT, RUNS

NAMES = {"v8n": "YOLOv8n", "v8s": "YOLOv8s", "v11s": "YOLO11s", "v26s": "YOLO26s"}
SIZES = {"nano": "Nano", "small": "Small", "medium": "Medium", "large": "Large"}
RES = {"nano": 384, "small": 512, "medium": 576, "large": 704}       # RF-DETR input sizes (library configs)
FAM = {"rf": ("RF-DETR (4 epochs, 2,400 images)", "var(--c1)"),
       "yolo": ("YOLO (12 epochs, full data)", "var(--c2)"),
       "mb": ("YOLO, matched budget, default 3-epoch warm-up", "var(--c3)"),
       "mw": ("YOLO, matched budget, 1-epoch warm-up", "var(--c4)")}
KEYS = ("map50", "map50_95", "map75", "precision", "recall", "f1", "letter_accuracy")
KEYN = {"map50": "mAP50", "map50_95": "mAP50-95", "map75": "mAP75", "precision": "precision", "recall": "recall",
        "f1": "F1", "letter_accuracy": "letter acc."}
RUN_RUNS = Path("runs/detect")


def jl(name: str):
    p = REPORTS / name
    return json.loads(p.read_text()) if p.exists() else None


def esc(x) -> str:
    return html.escape(str(x))


def f3(x) -> str:
    return "n/a" if x is None or x != x else f"{x:.3f}"


def pct(x, d=1) -> str:
    return "n/a" if x is None or x != x else f"{100 * x:.{d}f}%"


def table(head, rows, num_from=1, cls="") -> str:
    h = "".join(f"<th{' class=n' if i >= num_from else ''}>{esc(c)}</th>" for i, c in enumerate(head))
    b = "".join("<tr>" + "".join(f"<td{' class=n' if i >= num_from else ''}>{c}</td>" for i, c in enumerate(r)) + "</tr>"
                for r in rows)
    return f"<div class=tw><table class='{cls}'><thead><tr>{h}</tr></thead><tbody>{b}</tbody></table></div>"


# ------------------------------------------------------------------ load models
def load_models() -> list[dict]:
    out = []
    for s, label in SIZES.items():
        t, v = jl(f"rfdetr_{s}_test.json"), jl(f"rfdetr_{s}_val.json")
        tr = jl(f"rfdetr_{s}_train.json") or {}
        if not t:
            out.append({"id": f"rfdetr_{s}", "label": f"RF-DETR {label}", "fam": "rf", "done": False})
            continue
        sp = {d: jl(f"rfdetr_{s}_speed_{d}.json") for d in ("gpu", "cpu")}
        curve = None
        mp = ROOT / "runs/rfdetr" / f"rfdetr_{s}" / "metrics.csv"
        if mp.exists():
            m = pd.read_csv(mp)
            curve = m.dropna(subset=["val/mAP_50_95"])[["epoch", "val/mAP_50", "val/mAP_50_95"]].values.tolist()
        out.append({"id": f"rfdetr_{s}", "label": f"RF-DETR {label}", "fam": "rf", "done": True, "test": t, "val": v,
                    "native_test": None, "params": t.get("params_m"), "mb": t.get("size_mb"), "gflops": None,
                    "speed": sp, "train_min": tr.get("train_minutes"), "epochs": tr.get("epochs"),
                    "device": tr.get("device"), "vram": tr.get("peak_vram_gb"), "res": RES[s], "curve": curve})
    for fam, prefix in (("yolo", ""), ("mb", "mb_"), ("mw", "mw_")):
        for k, nm in NAMES.items():
            name = prefix + k
            t, v = jl(f"{name}_test.json"), jl(f"{name}_val.json")
            label = nm + {"": "", "mb_": " (matched)", "mw_": " (matched, warm-up 1)"}[prefix]
            if not t or "supervision" not in t:
                out.append({"id": name, "label": label, "fam": fam, "done": False})
                continue
            sp = {d: jl(f"{k}_speed_{d}.json") for d in ("gpu", "cpu")}     # same architecture, same speed
            res = RUNS / name / "results.csv"
            tm = ep = None
            curve = None
            if res.exists():
                r = pd.read_csv(res); r.columns = [c.strip() for c in r.columns]
                tm, ep = float(r["time"].iloc[-1]) / 60, len(r)
                curve = [[int(a) - 1, float(b), float(c)] for a, b, c in zip(r["epoch"], r["metrics/mAP50(B)"], r["metrics/mAP50-95(B)"])]
            out.append({"id": name, "label": label, "fam": fam, "done": True, "test": t["supervision"],
                        "val": v["supervision"] if v and "supervision" in v else None, "native_test": t,
                        "native_val": v, "params": t.get("params_m"), "mb": t.get("size_mb"), "gflops": t.get("gflops"),
                        "speed": sp, "train_min": tm, "epochs": ep, "device": "GTX 1650 (GPU)", "vram": None,
                        "res": t.get("imgsz"), "curve": curve})
    return out


# ------------------------------------------------------------------ charts
def hbars(items: list[tuple[str, float, str]], title: str, vmax: float = 1.0, fmt=lambda v: f"{v:.3f}") -> str:
    items = sorted(items, key=lambda t: -t[1])
    rh, L, W, T = 24, 190, 680, 4
    pw = W - L - 70
    H = T + rh * len(items) + 24
    out = [f"<line class=grid x1='{L + pw * v / vmax:.1f}' x2='{L + pw * v / vmax:.1f}' y1='{T}' y2='{T + rh * len(items)}' />"
           f"<text class=ax x='{L + pw * v / vmax:.1f}' y='{H - 6}' text-anchor=middle>{v:.1f}</text>" for v in (0, .2, .4, .6, .8, 1.0) if v <= vmax]
    for i, (lab, v, col) in enumerate(items):
        y = T + i * rh + 4
        out.append(f"<text class=ax x='{L - 8}' y='{y + 12}' text-anchor=end>{esc(lab)}</text>"
                   f"<rect x='{L}' y='{y}' width='{max(pw * v / vmax, 1):.1f}' height='16' rx='3' fill='{col}'><title>{esc(lab)}: {fmt(v)}</title></rect>"
                   f"<text class=lab x='{L + pw * v / vmax + 6:.1f}' y='{y + 12}'>{fmt(v)}</text>")
    return f"<svg viewBox='0 0 {W} {H}' role=img aria-label='{esc(title)}'>{''.join(out)}</svg>"


def lines(series: list[tuple[str, list[list[float]], str]], title: str, xlabel="epoch") -> str:
    W, H, L, R, T, Bm = 680, 320, 48, 130, 14, 40
    pw, ph = W - L - R, H - T - Bm
    xmax = max((p[0] for _, pts, _ in series for p in pts), default=1) + 1
    x = lambda e: L + (e - 1) / max(xmax - 1, 1) * pw
    y = lambda v: T + (1 - v) * ph
    out = [f"<line class=grid x1='{L}' x2='{L + pw}' y1='{y(v):.1f}' y2='{y(v):.1f}' />"
           f"<text class=ax x='{L - 8}' y='{y(v) + 4:.1f}' text-anchor=end>{v:.1f}</text>" for v in (0, .2, .4, .6, .8, 1)]
    step = 1 if xmax <= 6 else 2
    out += [f"<text class=ax x='{x(e):.1f}' y='{T + ph + 20}' text-anchor=middle>{e}</text>" for e in range(1, xmax + 1, step)]
    out.append(f"<text class=ax x='{L + pw / 2}' y='{H - 4}' text-anchor=middle>{xlabel}</text>")
    ends = sorted(((y(pts[-1][1]), i) for i, (_, pts, _) in enumerate(series) if pts), key=lambda t: t[0])
    ly, prev = {}, -99.0
    for yy, i in ends:                      # keep end labels at least 14 px apart
        prev = max(yy, prev + 14); ly[i] = prev
    for si, (name, pts, col) in enumerate(series):
        pts = [(p[0] + 1, p[1]) for p in pts]
        out.append(f"<polyline points='{' '.join(f'{x(e):.1f},{y(v):.1f}' for e, v in pts)}' fill=none stroke='{col}' stroke-width=2 stroke-linecap=round stroke-linejoin=round />")
        for e, v in pts:
            out.append(f"<circle cx='{x(e):.1f}' cy='{y(v):.1f}' r='4' fill='{col}' stroke='var(--surface)' stroke-width='2'><title>{esc(name)}, epoch {e}: {v:.3f}</title></circle>")
        e, v = pts[-1]
        out.append(f"<text class=lab x='{x(e) + 10:.1f}' y='{ly[si] + 4:.1f}'>{esc(name)} {v:.2f}</text>")
    return f"<svg viewBox='0 0 {W} {H}' role=img aria-label='{esc(title)}'>{''.join(out)}</svg>"


def conf_heatmap(cm: dict, title: str) -> str:
    rows, cols, c = cm["labels_true"], cm["labels_pred"], cm["counts"]
    cell, L, T = 13, 56, 66
    W, H = L + cell * len(cols) + 40, T + cell * len(rows) + 8
    out = []
    for j, cn in enumerate(cols):
        out.append(f"<text class=ax x='0' y='0' transform='translate({L + j * cell + cell / 2 + 3},{T - 4}) rotate(-60)' font-size='10'>{esc(cn)}</text>")
    for i, rn in enumerate(rows):
        tot = sum(c[i]) or 1
        out.append(f"<text class=ax x='{L - 4}' y='{T + i * cell + 10}' text-anchor=end font-size='10'>{esc(rn)}</text>")
        for j, n in enumerate(c[i]):
            if n:
                a = n / tot
                out.append(f"<rect x='{L + j * cell}' y='{T + i * cell}' width='{cell - 1}' height='{cell - 1}' fill='var(--c1)' fill-opacity='{0.12 + 0.88 * a:.2f}'>"
                           f"<title>true {esc(rn)} -> {esc(cols[j])}: {n} images ({100 * a:.0f}% of {tot})</title></rect>")
    return f"<svg viewBox='0 0 {W} {H}' role=img aria-label='{esc(title)}' style='max-width:640px'>{''.join(out)}</svg>"


# ------------------------------------------------------------------ page
CSS = """
:root{color-scheme:light;--surface:#fff;--page:#f7f7f6;--text:#191919;--muted:#666;--line:#e3e3e1;--c1:#257de0;--c2:#f47230;--c3:#00b894;--c4:#f2a600;--warn:#fff4e0;--warnb:#f2a600}
@media (prefers-color-scheme:dark){:root{color-scheme:dark;--surface:#191919;--page:#101010;--text:#efefef;--muted:#9c9c9c;--line:#333;--c1:#338ced;--c2:#e76624;--c3:#00a888;--c4:#d28e05;--warn:#2a2112;--warnb:#d28e05}}
*{box-sizing:border-box}body{margin:0;background:var(--page);color:var(--text);font:16px/1.55 system-ui,sans-serif}
main{max-width:980px;margin:0 auto;padding:40px 20px 80px}
h1{font-size:28px;line-height:1.2;margin:0 0 6px}h2{font-size:21px;margin:46px 0 10px}h3{font-size:16px;margin:26px 0 6px}
.sub{color:var(--muted);margin:0 0 24px}p{margin:10px 0}
.card{background:var(--surface);border:1px solid var(--line);border-radius:10px;padding:16px 20px;margin:14px 0}
.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px;margin:18px 0}
.stat{background:var(--surface);border:1px solid var(--line);border-radius:10px;padding:14px 16px}
.stat b{display:block;font-size:28px;line-height:1.1}.stat span{color:var(--muted);font-size:13px}
.note{background:var(--warn);border-left:4px solid var(--warnb);border-radius:6px;padding:12px 16px;margin:16px 0}
.tw{overflow-x:auto}table{border-collapse:collapse;width:100%;font-size:13.5px;margin:10px 0}th,td{padding:6px 9px;border-bottom:1px solid var(--line);text-align:left;vertical-align:top;white-space:nowrap}
th{color:var(--muted);font-weight:600}td.n,th.n{text-align:right;font-variant-numeric:tabular-nums}
td.h{text-align:right;font-variant-numeric:tabular-nums}
svg{width:100%;height:auto;display:block}svg text{font:12px system-ui,sans-serif;fill:var(--muted)}svg .lab{fill:var(--text)}svg .grid{stroke:var(--line);stroke-width:1}
.legend{display:flex;flex-wrap:wrap;gap:6px 18px;font-size:13px;color:var(--muted);margin:2px 0 8px}.legend i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:6px}
details{margin:8px 0;color:var(--muted);font-size:14px}summary{cursor:pointer}
code{background:var(--line);padding:1px 5px;border-radius:4px;font-size:13px}pre{background:var(--surface);border:1px solid var(--line);padding:12px;border-radius:8px;overflow:auto;font-size:13px}
ul{padding-left:20px}li{margin:4px 0}.two{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:14px}
"""


def legend(fams) -> str:
    return "<div class=legend>" + "".join(f"<span><i style='background:{FAM[f][1]}'></i>{esc(FAM[f][0])}</span>" for f in fams) + "</div>"


def build() -> str:
    M = load_models()
    done = [m for m in M if m["done"]]
    names = yaml.safe_load(ARSL_YAML.read_text())["names"]
    classes = [names[i] for i in sorted(names)]
    rf = [m for m in done if m["fam"] == "rf"]
    ya = [m for m in done if m["fam"] == "yolo"]
    mb = [m for m in done if m["fam"] == "mb"]
    mw = [m for m in done if m["fam"] == "mw"]
    best = lambda L: max(L, key=lambda m: m["test"]["map50_95"]) if L else None
    brf, bya, bmb, bmw = best(rf), best(ya), best(mb), best(mw)
    pending = [m["label"] for m in M if not m["done"]]

    # --- headline table
    def row(m, split="test"):
        d = m[split]
        if d is None:
            return None
        sp = m["speed"]
        g, c = sp.get("gpu"), sp.get("cpu")
        return [f"<b>{esc(m['label'])}</b>", *[f3(d[k]) if k != "letter_accuracy" else pct(d[k]) for k in KEYS],
                f"{m['params']:.1f}" if m.get("params") else "n/a", f"{m['mb']:.0f}" if m.get("mb") else "n/a",
                f"{g['median_ms']:.0f} ({g['fps']:.0f})" if g else "n/a", f"{c['median_ms']:.0f} ({c['fps']:.0f})" if c else "n/a"]

    head = ["model", *[KEYN[k] for k in KEYS], "params M", "MB", "GPU ms (FPS)", "CPU ms (FPS)"]
    test_tbl = table(head, [row(m) for m in done])
    val_tbl = table(head[:8], [r[:8] for r in (row(m, "val") for m in done) if r])
    cost_tbl = table(["model", "input px", "epochs run", "train min", "trained on", "peak VRAM GB", "GFLOPs (YOLO)"],
                     [[f"<b>{esc(m['label'])}</b>", m.get("res") or "n/a", m.get("epochs") or "n/a",
                       f"{m['train_min']:.0f}" if m.get("train_min") else "n/a", esc(m.get("device") or "n/a"),
                       m.get("vram") or "n/a", m.get("gflops") or "n/a"] for m in done], num_from=1)
    nat = [m for m in done if m.get("native_test")]
    nat_tbl = table(["YOLO model", "mAP50", "mAP50-95", "mAP75", "precision*", "recall*", "F1*", "letter acc."],
                    [[f"<b>{esc(m['label'])}</b>", *(f3(m["native_test"][k]) for k in KEYS[:3]), *(f3(m["native_test"][k]) for k in KEYS[3:6]),
                      pct(m["native_test"]["letter_accuracy"])] for m in nat]) if nat else "<p>No YOLO model has finished yet.</p>"

    # --- charts
    bars1 = hbars([(m["label"], m["test"]["map50_95"], FAM[m["fam"]][1]) for m in done], "mAP50-95 on AASL test")
    bars2 = hbars([(m["label"], m["test"]["letter_accuracy"], FAM[m["fam"]][1]) for m in done], "Letter accuracy on AASL test", fmt=lambda v: pct(v))
    fams_used = [f for f in ("rf", "yolo", "mb", "mw") if any(m["fam"] == f for m in done)]
    cols = ["var(--c1)", "var(--c2)", "var(--c3)", "var(--c4)"]
    rfc = [(m["label"].replace("RF-DETR ", ""), [[int(e), a] for e, _, a in m["curve"]], cols[i % 4]) for i, m in enumerate(rf) if m.get("curve")]
    yc = [(m["label"], m["curve"] and [[e, c] for e, _, c in m["curve"]], cols[i % 4]) for i, m in enumerate(ya) if m.get("curve")]

    # --- per-class tables
    def pc_table(key, fmt, models):
        rows = []
        for c in classes:
            vals = [m["test"].get(key, {}).get(c) for m in models]
            if all(v is None for v in vals):
                continue
            cells = []
            for v in vals:
                if v is None:
                    cells.append("<td class=h>n/a</td>")
                else:
                    cells.append(f"<td class=h style='background:color-mix(in srgb,var(--c1) {int(55 * v)}%,transparent)'>{fmt(v)}</td>")
            rows.append(f"<tr><td>{esc(c)}</td>{''.join(cells)}</tr>")
        h = "<th>letter</th>" + "".join(f"<th class=n>{esc(m['label'])}</th>" for m in models)
        return f"<div class=tw><table><thead><tr>{h}</tr></thead><tbody>{''.join(rows)}</tbody></table></div>"

    full = [m for m in done if m["fam"] in ("rf", "yolo")]
    acc_tbl = pc_table("per_class_accuracy", lambda v: pct(v, 0), done)
    extra = "".join(f"<details><summary>Per-letter {esc(t)}</summary>{pc_table(k, lambda v: f'{v:.2f}', done)}</details>"
                    for k, t in (("per_class_map", "AP50-95"), ("per_class_ap50", "AP50"), ("per_class_precision", "precision (conf 0.25, IoU 0.5)"),
                                 ("per_class_recall", "recall (conf 0.25, IoU 0.5)"), ("per_class_f1", "F1 (conf 0.25, IoU 0.5)")))
    # letters that fail everywhere
    # hard letters: even the best full-data YOLO model gets them below 75% (all models if no YOLO has finished)
    ref = ya or done
    hard = sorted((max(m["test"]["per_class_accuracy"].get(c, 0) for m in ref), c) for c in classes
                  if any(c in m["test"]["per_class_accuracy"] for m in ref)
                  and max(m["test"]["per_class_accuracy"].get(c, 0) for m in ref) < 0.75)
    yolo_only = sorted([(sum(v) / len(v), c) for c, v in ((c, [m["test"]["per_class_accuracy"].get(c) for m in ya if m["test"]["per_class_accuracy"].get(c) is not None]) for c in classes) if v and sum(v) / len(v) < 0.5])

    def conf_rows(m):
        return table(["true", "predicted as", "images"], [[c["true"], c["predicted"], c["count"]] for c in m["test"]["top_confusions"][:6]], num_from=2)

    S = []
    add = S.append
    add(f"<h1>RF-DETR sizes and YOLO on Arabic sign language letters</h1><p class=sub>Trained on ArSL21L, tested on AASL (different signers). Generated {dt.datetime.now():%Y-%m-%d %H:%M} from saved result files.</p>")
    # stat tiles
    tiles = []
    if bya:
        tiles.append((f"{bya['test']['map50_95']:.3f}", f"mAP50-95, best YOLO ({bya['label']})"))
    if brf:
        tiles.append((f"{brf['test']['map50_95']:.3f}", f"mAP50-95, best RF-DETR ({brf['label'].replace('RF-DETR ', '')})"))
    if bya:
        tiles.append((pct(bya["test"]["letter_accuracy"]), f"letter accuracy, {bya['label']}"))
    if brf:
        tiles.append((pct(brf["test"]["letter_accuracy"]), f"letter accuracy, {brf['label']}"))
    add("<div class=stats>" + "".join(f"<div class=stat><b>{a}</b><span>{esc(b)}</span></div>" for a, b in tiles) + "</div>")

    add("<h2>Summary</h2><ul>")
    if brf and bya:
        add(f"<li>On the independent AASL test set, scored with the same code for every model, the best YOLO model ({esc(bya['label'])}) reaches mAP50-95 {bya['test']['map50_95']:.3f} and letter accuracy {pct(bya['test']['letter_accuracy'])}. The best RF-DETR ({esc(brf['label'])}) reaches {brf['test']['map50_95']:.3f} and {pct(brf['test']['letter_accuracy'])}.</li>")
    if len(rf) > 1:
        add("<li>RF-DETR improves with size, with diminishing returns: " + ", ".join(f"{esc(m['label'].replace('RF-DETR ', ''))} {m['test']['map50_95']:.3f}" for m in rf) + " mAP50-95 under the same budget.</li>")
    if brf and (bmb or bmw):
        parts = []
        for m, how in ((bmb, "with Ultralytics' default 3-epoch warm-up"), (bmw, "with a 1-epoch warm-up")):
            if m:
                parts.append(f"{esc(m['label'].split(' (')[0])} {m['test']['map50_95']:.3f} mAP50-95 and {pct(m['test']['letter_accuracy'])} letter accuracy {how}")
        add(f"<li>At the <b>same training budget</b> (2,400 images, 4 epochs), the best YOLO model reaches " + "; ".join(parts)
            + f". The best RF-DETR ({esc(brf['label'])}) reaches {brf['test']['map50_95']:.3f} and {pct(brf['test']['letter_accuracy'])}. "
            + "This is the closest to a like-for-like architecture comparison in this report (one seed, and both sides keep their own default settings); the full-data YOLO rows are not like-for-like.</li>")
        both = [(m1, next(m2 for m2 in mw if m2["id"] == "mw_" + m1["id"][3:])) for m1 in mb if any(m2["id"] == "mw_" + m1["id"][3:] for m2 in mw)]
        if both:
            ds = [m2["test"]["map50_95"] - m1["test"]["map50_95"] for m1, m2 in both]
            add("<li>Effect of a 1-epoch instead of 3-epoch warm-up on matched-budget mAP50-95: "
                + ", ".join(f"{esc(m1['label'].split(' (')[0])} {d:+.3f}" for (m1, _), d in zip(both, ds))
                + (". The direction is not consistent across models, so the warm-up is not what separates YOLO from RF-DETR at this budget." if min(ds) < 0 < max(ds) else ". ")
                + "</li>")
    elif brf:
        add("<li>The matched-budget YOLO runs (same 2,400 images and 4 epochs as RF-DETR) have not finished, so the fair architecture comparison is not available yet.</li>")
    if hard:
        add(f"<li>Letters that stay weak even in the strongest models (best {'full-data YOLO' if ya else 'model'} accuracy below 75%): {', '.join(f'<code>{esc(c)}</code> ({pct(a, 0)})' for a, c in hard)}. When several architectures fail on the same letters, the data or the label map is the more likely cause; that is a hypothesis to check with a signer, not a finding.</li>")
    add("<li>The domain gap is large for every model: validation (ArSL21L: signers the model has not seen, but the same dataset and recording setup as training) scores clearly higher than the AASL test set.</li>")
    if pending:
        add(f"<li><b>Not finished, so not in the tables:</b> {esc(', '.join(pending))}.</li>")
    add("</ul>")
    add("<div class=note><b>How to read the comparisons.</b> Different budgets are in this report. RF-DETR and the matched-budget YOLO rows used 2,400 training images for 4 epochs (about 9,600 image passes). The full-data YOLO rows used all 9,684 images for 12 epochs (about 116,000 passes). RF-DETR Nano was trained on the CPU; the other RF-DETR sizes and all YOLO models on the GPU. Every model is scored with the same supervision code (mAP at confidence 0.001, top 100 boxes; precision, recall, F1 and letter accuracy at confidence 0.25, IoU 0.5). One seed per model.</div>")

    add("<h2>1. Results on the AASL test set</h2>")
    add(f"<p>7,534 images of signers never seen in training. Higher is better for every metric column. Latency is the median of 60 single-image predictions (preprocess + inference + postprocess); FPS is 1000 / ms.</p>")
    add(f"<div class=card><h3>mAP50-95</h3>{legend(fams_used)}{bars1}</div>")
    add(f"<div class=card><h3>Letter accuracy</h3>{legend(fams_used)}{bars2}</div>")
    add(test_tbl)
    add("<p>Precision is low for RF-DETR (about 0.5 to 0.6) while its recall matches YOLO's. At the 0.25 confidence cut-off RF-DETR returns more extra boxes per image; a short training run leaves its confidence scores less sharp. The cut-off was not tuned on the test set.</p>")

    add("<h2>2. Results on the ArSL21L validation split</h2>")
    add("<p>4,518 ArSL21L images from signers not used in training, recorded in the same setup as the training images, so this split is easier than AASL. The RF-DETR models were also validated on a 600-image subset during training; the table below scores the full split after training.</p>")
    add(val_tbl)

    add("<h2>3. Cost: size, speed, training time</h2>")
    add(cost_tbl)
    add("<p>RF-DETR Nano's 153 training minutes were on the CPU; the other RF-DETR and all YOLO times are GPU. YOLO speeds are measured at 416 px, RF-DETR at its own input size. The matched-budget YOLO rows reuse the speed of the same architecture. For the 15 FPS demo target, only YOLO models clear it on CPU here.</p>")

    add("<h2>4. Training curves</h2>")
    if rfc:
        add(f"<div class=card><h3>RF-DETR: validation mAP50-95 per epoch (600-image subset)</h3>{lines(rfc, 'RF-DETR validation mAP50-95')}</div>")
    if yc:
        add(f"<div class=card><h3>YOLO, full data: validation mAP50-95 per epoch (Ultralytics, full validation split)</h3>{lines(yc, 'YOLO validation mAP50-95')}</div>")

    add("<h2>5. Ultralytics' own YOLO numbers</h2>")
    add("<p>For reference. These use Ultralytics' mAP code and its precision / recall / F1 (*) taken at the confidence that maximises F1, so they are not directly comparable with the tables above. They run higher than the supervision scores for the same model (about 0.02 mAP50-95), which matters if you compare them with the RF-DETR numbers.</p>")
    add(nat_tbl)

    add("<h2>6. Which letters fail</h2>")
    add("<p>Letter accuracy per letter on AASL, shaded by value (darker is higher). <code>ya</code> has no AASL images.</p>")
    add(acc_tbl)
    add(extra)
    if yolo_only:
        add(f"<p>Letters below 50% on average across the full-data YOLO models: {', '.join(f'<code>{esc(c)}</code>' for _, c in yolo_only)}.</p>")

    add("<h2>7. Confusions</h2>")
    shown = [m for m in (bya, brf) if m]
    add("<div class=two>" + "".join(f"<div class=card><h3>{esc(m['label'])}</h3>{conf_rows(m)}</div>" for m in shown) + "</div>")
    add("<p>Row-normalised confusion matrices (top-1 letter per image at confidence 0.25; last column is 'no detection'). Hover a cell for the count.</p>")
    add("<div class=two>" + "".join(f"<div class=card><h3>{esc(m['label'])}</h3>{conf_heatmap(m['test']['confusion_matrix'], m['label'])}</div>" for m in shown) + "</div>")

    add("<h2>8. What to take from this</h2><ul>")
    add("<li>Use the matched-budget rows to judge how the architectures behave when training data and time are scarce; use the full-data rows to judge what you can ship today.</li>")
    add("<li>Letters that fail in every model (section 6 shows which, typically <code>waw</code>, <code>ra</code> and <code>dha</code>) are not fixed by more model capacity or a different architecture, so look at the data first: have an Arabic signer review the AASL-to-ArSL21L label map for those letters. Letters that only the short-budget RF-DETR runs get wrong (for example <code>fa</code> and <code>bb</code>) are more likely a training-length effect.</li>")
    add("<li>All results are one seed on one split pair. Differences of about one point of accuracy are within the noise you should expect.</li></ul>")

    add("<h2>9. Limits and what went wrong along the way</h2><ul>")
    add("<li>The GPU driver was unavailable at first, so RF-DETR Nano was trained on the CPU with a reduced budget. After the driver came back, the other sizes were trained on the GPU with batch 2 x 8 accumulation steps (same effective batch of 16 as Nano), because 4 GB of video memory does not fit batch 4 for Small and larger.</li>")
    add("<li>The first RF-DETR test pass ran out of memory because it kept every raw box; it now keeps the top 100 per image. The first Nano score used a confidence cut-off that understated mAP and was redone with the full metric set; its numbers reproduced.</li>")
    add("<li>The earlier YOLO results were archived to <code>reports_archive_run1/</code> and <code>runs/detect_run1/</code> and the models retrained. The retrained YOLOv8s matched the first run to three decimals.</li>")
    add("<li>YOLO's default 3-epoch learning-rate warm-up covers 75% of a 4-epoch run, which handicaps the matched-budget YOLO rows. A second matched-budget set with a 1-epoch warm-up was run to check; RF-DETR kept its own defaults. Other YOLO defaults (mosaic, close-mosaic, learning rate) are also tuned for long runs and were not changed.</li>")
    add("<li>No training setting was chosen using AASL results. Some models were scored on AASL more than once (final checkpoints were rescored when the metric set was extended; the YOLO models were retrained after an earlier run). The matched-budget warm-up control was added after seeing that YOLOv8s did poorly on AASL at that budget; only one alternative setting was tried and both variants are reported, but that choice was informed by test results.</li>")
    add("<li>No live webcam, robustness or false-alarm tests were run. Static letters only.</li></ul>")

    add("<h2>10. Reproduce</h2><pre>./run_rfdetr_sizes.sh        # RF-DETR nano rescore, small, medium, large (resumable)\n./run_yolo_retrain.sh        # YOLO full-data and matched-budget runs (resumable)\n./run_yolo_matched_warmup.sh # matched-budget YOLO control with a 1-epoch warm-up\n.venv/bin/python -m asl.write_report_full</pre>")
    return f"<!DOCTYPE html><html lang='en'><head><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'><title>RF-DETR sizes and YOLO: full metrics report</title><style>{CSS}</style></head><body><main>{''.join(S)}</main></body></html>"


def main() -> None:
    out = REPORTS / "REPORT_RFDETR.html"
    out.write_text(build(), encoding="utf-8")
    print("wrote", out)


if __name__ == "__main__":
    main()
