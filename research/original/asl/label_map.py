"""Build and validate the unified label map (plan Section 4.1: "do not guess").

    python -m asl.label_map init --arsl data/arsl21l       # classes.yaml from ArSL21L + identity map
    python -m asl.label_map suggest aasl data/aasl_yolo    # writes configs/label_map_aasl.yaml
    python -m asl.label_map check aasl                     # validates a map

`suggest` only pre-fills classes whose names match exactly (ignoring case and punctuation).
Everything else is marked TODO.  A human must fill the TODOs and set `confirmed: true`;
prepare_data refuses to run on an unconfirmed map.  Use null to drop a class.
"""
from __future__ import annotations

import argparse
import re
from pathlib import Path

import yaml

from .common import CONFIGS
from .datasets import source_class_names

TODO = "TODO"


def norm(s: str) -> str:
    return re.sub(r"[^a-z0-9]", "", s.lower())


def classes_path() -> Path:
    return CONFIGS / "classes.yaml"


def load_classes() -> list[str]:
    p = classes_path()
    if not p.exists():
        raise SystemExit(f"{p} missing: run `python -m asl.label_map init --arsl <ArSL21L folder>` first")
    return yaml.safe_load(p.read_text(encoding="utf-8"))["names"]


def map_path(name: str) -> Path:
    return CONFIGS / f"label_map_{name}.yaml"


def load_map(name: str, classes: list[str]) -> dict[str, str | None]:
    """Source class name -> unified class name (or None = drop).  Raises if not ready."""
    p = map_path(name)
    if not p.exists():
        raise SystemExit(f"{p} missing: run `python -m asl.label_map suggest {name} <folder>`")
    d = yaml.safe_load(p.read_text(encoding="utf-8"))
    problems = validate(d, classes)
    if problems:
        raise SystemExit(f"label map '{name}' is not ready:\n  - " + "\n  - ".join(problems))
    return {str(k): v for k, v in d["map"].items()}


def validate(d: dict, classes: list[str]) -> list[str]:
    problems = []
    if not d.get("confirmed"):
        problems.append("`confirmed: true` not set (review the mapping first)")
    for src, tgt in d.get("map", {}).items():
        if tgt == TODO:
            problems.append(f"'{src}' is still TODO")
        elif tgt is not None and tgt not in classes:
            problems.append(f"'{src}' -> '{tgt}' is not in classes.yaml")
    targets = [t for t in d.get("map", {}).values() if t not in (None, TODO)]
    dup = sorted({t for t in targets if targets.count(t) > 1})
    if dup:
        problems.append(f"several source classes map to the same target: {dup}")
    return problems


def cmd_init(root: Path) -> None:
    names = source_class_names(root)
    ordered = [names[i] for i in sorted(names)]
    CONFIGS.mkdir(exist_ok=True)
    classes_path().write_text(yaml.safe_dump({"names": ordered}, allow_unicode=True, sort_keys=False))
    map_path("arsl21l").write_text(yaml.safe_dump(
        {"dataset": "arsl21l", "confirmed": True, "map": {n: n for n in ordered}},
        allow_unicode=True, sort_keys=False))
    print(f"{len(ordered)} unified classes written to {classes_path()}")
    if len(ordered) != 32:
        print(f"!! expected 32 letters, found {len(ordered)}: check the dataset folder")


def cmd_suggest(name: str, root: Path) -> None:
    classes = load_classes()
    by_norm = {norm(c): c for c in classes}
    src = source_class_names(root)
    mapping = {}
    for i in sorted(src):
        mapping[src[i]] = by_norm.get(norm(src[i]), TODO)
    p = map_path(name)
    p.write_text("# Fill every TODO with a class from classes.yaml (or null to drop it),\n"
                 "# have a signer confirm the pairs, then set confirmed: true.\n" +
                 yaml.safe_dump({"dataset": name, "confirmed": False, "map": mapping},
                                allow_unicode=True, sort_keys=False))
    todo = [k for k, v in mapping.items() if v == TODO]
    print(f"wrote {p}: {len(mapping) - len(todo)} exact matches, {len(todo)} TODO")
    if todo:
        print("TODO:", ", ".join(todo))
    print("unified classes:", ", ".join(classes))


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    i = sub.add_parser("init"); i.add_argument("--arsl", type=Path, required=True)
    s = sub.add_parser("suggest"); s.add_argument("name"); s.add_argument("root", type=Path)
    c = sub.add_parser("check"); c.add_argument("name")
    a = ap.parse_args()
    if a.cmd == "init":
        cmd_init(a.arsl)
    elif a.cmd == "suggest":
        cmd_suggest(a.name, a.root)
    else:
        load_map(a.name, load_classes())
        print(f"label map '{a.name}' OK")


if __name__ == "__main__":
    main()
