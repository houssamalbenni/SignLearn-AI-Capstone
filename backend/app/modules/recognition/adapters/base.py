from typing import Protocol
import numpy as np
from ..schemas import Detection


class ModelAdapter(Protocol):
    """Image adapters consume RGB uint8. Temporal adapters need a future distinct input contract."""
    names: dict[int, str]
    def load(self) -> None: ...
    def predict(self, rgb: np.ndarray, image_size: int | None = None) -> list[Detection]: ...
    def close(self) -> None: ...
