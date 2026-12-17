"""Arabic letter display for the demo.

OpenCV cannot draw Arabic, so text is shaped with arabic_reshaper + python-bidi and drawn
with Pillow and a system Arabic font.  The class-name -> letter table below follows the
ArSL21L/AASL naming (ta = ت, taa = ط, dha = ظ, dhad = ض ...).  It is NOT verified: check
it against your class list and override entries in configs/glyphs.yaml.  Unknown classes
are shown by their class name.
"""
from __future__ import annotations

import re
import subprocess
from functools import lru_cache

import numpy as np
import yaml

from .common import CONFIGS

DEFAULT_GLYPHS = {
    "ain": "ع", "al": "ال", "aleff": "ا", "alef": "ا", "bb": "ب", "dal": "د", "dha": "ظ", "dhad": "ض",
    "fa": "ف", "gaaf": "ق", "ghain": "غ", "ha": "ه", "haa": "ح", "jeem": "ج", "kaaf": "ك", "khaa": "خ",
    "la": "لا", "laam": "ل", "meem": "م", "nun": "ن", "ra": "ر", "saad": "ص", "seen": "س", "sheen": "ش",
    "ta": "ت", "taa": "ط", "thaa": "ث", "thal": "ذ", "toot": "ة", "waw": "و", "ya": "ي", "yaa": "ي",
    "zay": "ز",
}


def _norm(s: str) -> str:
    return re.sub(r"[^a-z0-9]", "", s.lower())


@lru_cache(maxsize=1)
def glyph_table() -> dict[str, str]:
    table = dict(DEFAULT_GLYPHS)
    p = CONFIGS / "glyphs.yaml"
    if p.exists():
        table.update({_norm(k): v for k, v in (yaml.safe_load(p.read_text(encoding="utf-8")) or {}).items()})
    return table


def glyph_for(class_name: str) -> str | None:
    return glyph_table().get(_norm(class_name))


@lru_cache(maxsize=1)
def find_arabic_font() -> str | None:
    try:
        out = subprocess.run(["fc-list", ":lang=ar", "file"], capture_output=True, text=True, timeout=5).stdout
        files = [ln.split(":")[0].strip() for ln in out.splitlines() if ln.strip()]
        # DejaVuSans.ttf first: it has both Arabic and Latin glyphs, so mixed labels render
        for pref in ("/DejaVuSans.ttf", "NotoNaskhArabic-Regular", "NotoSansArabic", "Amiri"):
            for f in files:
                if pref.lower() in f.lower():
                    return f
        return files[0] if files else None
    except Exception:
        return None


def shape(text: str) -> str:
    import arabic_reshaper
    from bidi.algorithm import get_display

    return get_display(arabic_reshaper.reshape(text))


def draw_text(frame: np.ndarray, text: str, xy: tuple[int, int], size: int = 48,
              color=(255, 255, 255)) -> np.ndarray:
    """Draw (possibly Arabic) text on a BGR frame; falls back to cv2 for plain ASCII."""
    import cv2

    font_path = find_arabic_font()
    if font_path is None or text.isascii():
        cv2.putText(frame, text, (xy[0], xy[1] + size), cv2.FONT_HERSHEY_SIMPLEX, size / 30, color, 2)
        return frame
    from PIL import Image, ImageDraw, ImageFont

    img = Image.fromarray(cv2.cvtColor(frame, cv2.COLOR_BGR2RGB))
    ImageDraw.Draw(img).text(xy, shape(text), font=ImageFont.truetype(font_path, size),
                             fill=(color[2], color[1], color[0]))
    frame[:] = cv2.cvtColor(np.array(img), cv2.COLOR_RGB2BGR)
    return frame
