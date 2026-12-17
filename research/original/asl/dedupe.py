"""Perceptual-hash near-duplicate detection (plan Section 4.1)."""
from __future__ import annotations

from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np


def _phash(path: str) -> int:
    import imagehash
    from PIL import Image

    with Image.open(path) as im:
        return int(str(imagehash.phash(im.convert("RGB"))), 16)


def hash_images(paths: list[Path], workers: int = 8) -> np.ndarray:
    if not paths:
        return np.zeros(0, dtype=np.uint64)
    with ProcessPoolExecutor(max_workers=workers) as ex:
        return np.array(list(ex.map(_phash, map(str, paths), chunksize=64)), dtype=np.uint64)


def near_matches(a: np.ndarray, b: np.ndarray, max_dist: int = 4, chunk: int = 512) -> np.ndarray:
    """Boolean mask over `a`: True where some hash in `b` is within `max_dist` bits."""
    hit = np.zeros(len(a), dtype=bool)
    if len(b) == 0:
        return hit
    for i in range(0, len(a), chunk):
        x = a[i:i + chunk, None] ^ b[None, :]
        hit[i:i + chunk] = (np.bitwise_count(x) <= max_dist).any(axis=1)
    return hit
