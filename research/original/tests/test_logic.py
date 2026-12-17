import numpy as np
import pytest

from asl import datasets, label_map
from asl.dedupe import near_matches
from asl.select_model import choose
from asl.tracking import HoldTracker


def test_hold_tracker_needs_consecutive_frames():
    t = HoldTracker(3)
    assert [t.update(x) for x in ["a", "a", "b", "b", "b", "b"]] == [None, None, None, None, "b", "b"]
    t.update(None)
    assert t.update("b") is None  # a gap resets the count


def test_near_matches_hamming():
    a = np.array([0b0000, 0b1111, 0xFFFFFFFFFFFFFFFF], dtype=np.uint64)
    b = np.array([0b0001], dtype=np.uint64)
    assert near_matches(a, b, max_dist=1).tolist() == [True, False, False]
    assert near_matches(a, np.zeros(0, np.uint64)).tolist() == [False] * 3


def test_voc_and_yolo_and_polygon(tmp_path):
    (tmp_path / "images").mkdir(); (tmp_path / "labels").mkdir()
    img = tmp_path / "images" / "a.jpg"; img.write_bytes(b"x")
    (tmp_path / "labels" / "a.xml").write_text(
        "<annotation><size><width>100</width><height>50</height></size><object><name>ain</name>"
        "<bndbox><xmin>10</xmin><ymin>5</ymin><xmax>30</xmax><ymax>25</ymax></bndbox></object></annotation>")
    lab = datasets.find_label(img)
    assert lab.suffix == ".xml"
    (name, cx, cy, w, h), = datasets.read_boxes(lab, None, img)
    assert (name, round(cx, 3), round(cy, 3), round(w, 3), round(h, 3)) == ("ain", 0.2, 0.3, 0.2, 0.4)

    txt = tmp_path / "labels" / "b.txt"
    txt.write_text("1 0.5 0.5 0.2 0.2\n2 0.1 0.1 0.3 0.1 0.2 0.3\n")
    boxes = datasets.read_boxes(txt, {1: "x", 2: "y"})
    assert boxes[0][0] == "x" and boxes[1][0] == "y"
    assert boxes[1][3] == pytest.approx(0.2) and boxes[1][4] == pytest.approx(0.2)


def test_split_detection_and_class_names(tmp_path):
    for s in ("train", "valid"):
        (tmp_path / s / "images").mkdir(parents=True)
        (tmp_path / s / "images" / "i.jpg").write_bytes(b"x")
    (tmp_path / "data.yaml").write_text("names: [alef, beh]\n")
    imgs = datasets.list_images(tmp_path)
    assert sorted(datasets.split_of(i, tmp_path) for i in imgs) == ["train", "val"]
    assert datasets.read_class_names(tmp_path) == {0: "alef", 1: "beh"}


def test_label_map_validation():
    classes = ["alef", "beh"]
    ok = {"confirmed": True, "map": {"A": "alef", "B": None}}
    assert label_map.validate(ok, classes) == []
    bad = {"confirmed": False, "map": {"A": "TODO", "B": "zzz", "C": "alef", "D": "alef"}}
    msgs = " | ".join(label_map.validate(bad, classes))
    assert "confirmed" in msgs and "TODO" in msgs and "zzz" in msgs and "same target" in msgs


def test_selection_rule():
    c = {"big": {"map50_95": 0.80, "size_mb": 50, "fps": 30},
         "small": {"map50_95": 0.795, "size_mb": 10, "fps": 40},
         "tiny_bad": {"map50_95": 0.70, "size_mb": 5, "fps": 60},
         "slow": {"map50_95": 0.80, "size_mb": 1, "fps": 5}}
    assert choose(c, 15)[0] == "small"
    assert choose({"x": {"map50_95": 0.8, "size_mb": 1, "fps": None}}, 15)[0] is None


def test_signer_split_keeps_people_apart(tmp_path):
    from pathlib import Path

    from asl.prepare_data import Item, assign_arsl_splits

    items = [Item(Path(f"{sid}_30_F_ain_{k}.jpg"), "arsl", [(0, .5, .5, .1, .1)], "all")
             for sid in range(1001, 1011) for k in range(5)]
    out = assign_arsl_splits(items, 0.3, seed=0)
    train = {i.img.name.split("_")[0] for i in out if i.split == "train"}
    val = {i.img.name.split("_")[0] for i in out if i.split == "val"}
    assert train and val and not (train & val)
    assert len(val) == 3


def test_guard_pause_rules():
    from asl import safety

    assert safety.reasons_to_pause(60, 70, True, 8, paused=False) == []
    assert safety.reasons_to_pause(safety.GPU_MAX, 70, True, 8, paused=False)
    # hysteresis: once paused, stay paused until well below the limit
    assert safety.reasons_to_pause(safety.GPU_MAX - 5, 70, True, 8, paused=True)
    assert safety.reasons_to_pause(60, 70, False, 8, paused=False) == ["on battery"]
    assert safety.reasons_to_pause(None, None, True, 0.5, paused=False)
