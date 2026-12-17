import hashlib
import os
import threading
import numpy as np
from ....core.config import ROOT, CHECKPOINT_SHA256, Settings
from ..registry import CLASSES, SPECS, class_names
from ..schemas import Detection


class YoloAdapter:
    def __init__(self, settings: Settings, spec=None):
        self.settings = settings
        self.spec = spec or SPECS["arabic-original-yolo11s"]
        from pathlib import Path
        self.path = settings.model_directory/Path(self.spec.path).relative_to('models') if spec else settings.checkpoint
        self.names = dict(class_names(self.spec.id))
        self.model = None
        self.lock = threading.Lock()

    def load(self):
        path = self.path.resolve(strict=True)
        with path.open('rb') as stream:
            if hashlib.file_digest(stream, 'sha256').hexdigest() != self.spec.sha256:
                raise ValueError('Checkpoint identity mismatch')
        os.environ['YOLO_CONFIG_DIR'] = str(ROOT/'.runtime/backend/ultralytics')
        os.environ['MPLCONFIGDIR'] = str(ROOT/'.runtime/backend/matplotlib')
        os.environ['YOLO_AUTOINSTALL'] = 'false'
        os.environ['YOLO_OFFLINE'] = 'true'
        os.environ['OTEL_SDK_DISABLED'] = 'true'
        import torch
        from ultralytics import YOLO, settings
        settings.update({'sync': False, 'datasets_dir': str(ROOT/'.runtime/backend/datasets'),
                         'weights_dir': str(ROOT/'.runtime/backend/weights'),
                         'runs_dir': str(ROOT/'.runtime/backend/runs'),
                         **{k: False for k in ('clearml','comet','dvc','mlflow','raytune','tensorboard','wandb')}})
        model = YOLO(str(path), task='detect')
        if model.names != self.names or model.model.model[-1].nc != len(self.names):
            raise ValueError('Class taxonomy mismatch')
        if self.spec.architecture == 'yolo11s' and (model.model.yaml.get('scale') != 's' or model.model.yaml.get('yaml_file') != 'yolo11s.yaml'):
            raise ValueError('Architecture mismatch')
        if self.spec.architecture == 'yolov8n' and (model.model.yaml.get('depth_multiple') != .33 or model.model.yaml.get('width_multiple') != .25 or sum(p.numel() for p in model.model.parameters()) != (3143592 if self.spec.language=='en' else 3145536)):
            raise ValueError('Architecture mismatch')
        torch.set_num_threads(self.settings.torch_threads)
        self.model = model
        self.predict(np.zeros((self.settings.image_size,self.settings.image_size,3),dtype=np.uint8))
        torch.set_num_threads(self.settings.torch_threads)

    def predict(self, rgb, image_size=None):
        if self.model is None:
            raise RuntimeError('Model not loaded')
        with self.lock:
            result = self.model.predict(rgb[:,:,::-1].copy(), imgsz=image_size or self.settings.image_size,
                conf=self.settings.confidence, iou=self.settings.iou, device=self.settings.device,
                max_det=self.settings.max_detections, save=False, verbose=False)[0]
            detections = []
            for box in result.boxes:
                cid = int(box.cls[0])
                detections.append(Detection(classId=cid, className=self.names[cid],
                    confidence=float(box.conf[0]), boundingBox=box.xyxy[0].cpu().tolist()))
            return detections

    def close(self):
        self.model = None
