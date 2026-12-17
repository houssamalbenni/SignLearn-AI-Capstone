"""'Prediction holds for 8 frames in a row' (plan Section 5, live webcam test)."""
from __future__ import annotations


class HoldTracker:
    def __init__(self, hold: int = 8):
        self.hold = hold
        self.label: str | None = None
        self.count = 0

    def update(self, label: str | None) -> str | None:
        """Feed one frame's prediction (None = nothing detected).  Returns the label once it
        has been seen `hold` frames in a row, else None."""
        if label is None or label != self.label:
            self.label, self.count = label, (1 if label is not None else 0)
        else:
            self.count += 1
        return self.label if self.label is not None and self.count >= self.hold else None

    def reset(self) -> None:
        self.label, self.count = None, 0
