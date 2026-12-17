from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, FiniteFloat, model_validator


class StrictModel(BaseModel):
    model_config = ConfigDict(extra='forbid')


class Detection(StrictModel):
    classId: int = Field(ge=0)
    className: str
    confidence: FiniteFloat = Field(ge=0, le=1)
    boundingBox: tuple[FiniteFloat, FiniteFloat, FiniteFloat, FiniteFloat]


class ImageSize(StrictModel):
    width: int = Field(gt=0)
    height: int = Field(gt=0)


class Timing(StrictModel):
    decode: FiniteFloat = Field(ge=0)
    inference: FiniteFloat = Field(ge=0)
    total: FiniteFloat = Field(ge=0)


class Prediction(StrictModel):
    requestId: str
    frameId: int | None = None
    detectionStatus: Literal['detected', 'no_detection']
    modelId: str
    modelVersion: str
    language: str = 'ar'
    image: ImageSize
    detections: list[Detection]
    timingMs: Timing

    @model_validator(mode='after')
    def consistency(self):
        if (self.detectionStatus == 'detected') != bool(self.detections):
            raise ValueError('Detection status inconsistent')
        for detection in self.detections:
            x1, y1, x2, y2 = detection.boundingBox
            if not (0 <= x1 <= x2 <= self.image.width and 0 <= y1 <= y2 <= self.image.height):
                raise ValueError('Box outside image')
        return self
