from pathlib import Path
from typing import Literal
import re
from pydantic import BaseModel, ConfigDict, Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT = Path(__file__).resolve().parents[3]
CHECKPOINT_SHA256 = '0cf299d1eca0a6be53e0c2caa85545b492d998add7314a28699c19da405bf314'

class ModelOptions(BaseModel):
    model_config=ConfigDict(extra='forbid')
    confidence: float | None=Field(default=None,gt=0,le=1)
    iou: float | None=Field(default=None,gt=0,le=1)
    image_size: Literal[320,416,640] | None=None


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix='SIGNLEARN_', env_file=ROOT/'backend/.env', extra='forbid')
    correction_provider: Literal['rules','ollama'] = 'rules'
    correction_ollama_url: str = 'http://127.0.0.1:11434'
    correction_ollama_model: str = Field(default='',pattern=r'^[a-zA-Z0-9_.:/-]{0,100}$')
    correction_timeout: float = Field(default=3,gt=0,le=10)

    @field_validator('correction_ollama_url')
    @classmethod
    def local_correction_url(cls,value):
        from urllib.parse import urlsplit
        url=urlsplit(value)
        _=url.port  # Reject malformed/out-of-range ports during configuration validation.
        if url.scheme!='http' or url.hostname not in ('127.0.0.1','localhost','::1') or url.username or url.password or url.query or url.fragment or url.path not in ('','/'):
            raise ValueError('Correction provider must be a local HTTP service')
        return value.rstrip('/')

    checkpoint: Path = ROOT/'models/arabic/original-yolo11s.pt'
    model_directory: Path = ROOT/'models'
    enabled_models: list[str] = ['arabic-yolo11s-main', 'arabic-yolov8n', 'english-asl-yolov8n']
    default_webcam_model: str = 'arabic-yolov8n'
    default_upload_model: str = 'arabic-yolo11s-main'
    model_options: dict[str,ModelOptions] = {}
    device: str = 'cpu'
    confidence: float = Field(default=.25, gt=0, le=1)
    iou: float = Field(default=.7, gt=0, le=1)
    image_size: int = Field(default=416, ge=32, le=1280, multiple_of=32)
    torch_threads: int = Field(default=4, ge=1, le=12)
    max_detections: int = Field(default=100, ge=1, le=300)
    max_upload_bytes: int = Field(default=2097152, ge=64, le=10485760)
    max_width: int = Field(default=4096, ge=1, le=8192)
    max_height: int = Field(default=4096, ge=1, le=8192)
    max_pixels: int = Field(default=4000000, ge=1, le=16000000)
    queue_capacity: int = Field(default=2, ge=0, le=8)
    inference_timeout: float = Field(default=2, gt=0, le=30)
    upload_timeout: float = Field(default=10, gt=0, le=60)
    cors_origins: list[str] = ['http://localhost:5173', 'http://127.0.0.1:5173']

    @field_validator('device')
    @classmethod
    def device_valid(cls, value):
        if not re.fullmatch(r'cpu|(?:cuda:)?[0-9]+', value):
            raise ValueError('Device must be cpu or a CUDA device index')
        return value

    @field_validator('enabled_models',mode='before')
    @classmethod
    def models_valid(cls, value):
        from .model_ids import canonical_model_id
        value=[canonical_model_id(v) for v in value]
        approved={'arabic-yolo11s-main','arabic-yolov8n','arabic-original-yolo11s','english-asl-yolov8n'}
        if not value or len(set(value))!=len(value) or not set(value)<=approved:
            raise ValueError('Only approved unique model identifiers may be enabled')
        return value

    @field_validator('default_webcam_model','default_upload_model',mode='before')
    @classmethod
    def canonical_default(cls,value):
        from .model_ids import canonical_model_id
        return canonical_model_id(value)

    @field_validator('model_options',mode='before')
    @classmethod
    def canonical_options(cls,value):
        from .model_ids import canonical_model_id
        result={canonical_model_id(k):v for k,v in value.items()}
        if len(result)!=len(value):raise ValueError('Duplicate model aliases')
        return result

    def model_post_init(self, context):
        if self.default_webcam_model not in self.enabled_models or self.default_upload_model not in self.enabled_models:
            raise ValueError('Default models must be explicitly enabled')
        if not set(self.model_options)<=set(self.enabled_models):
            raise ValueError('Model options require enabled approved models')

    @field_validator('checkpoint','model_directory')
    @classmethod
    def checkpoint_absolute(cls, value):
        return (ROOT/value).resolve() if not value.is_absolute() else value.resolve()

    @field_validator('cors_origins')
    @classmethod
    def restricted_origins(cls, values):
        if any(not re.fullmatch(r'https?://(?:localhost|127\.0\.0\.1)(?::\d+)?', v) for v in values):
            raise ValueError('Only explicit localhost origins are supported in this phase')
        return values
