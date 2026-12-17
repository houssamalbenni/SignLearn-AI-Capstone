from io import BytesIO
import numpy as np
from fastapi.testclient import TestClient
import pytest
from backend.app.core.config import ROOT, Settings
from backend.app.main import create_app
from backend.app.modules.recognition.adapters.yolo import YoloAdapter
from backend.app.modules.recognition.images import decode_image


@pytest.mark.real_model
def test_actual_checkpoint_startup_classes_predictions_and_parity():
    settings=Settings(_env_file=None,enabled_models=['arabic-original-yolo11s'],default_upload_model='arabic-original-yolo11s',default_webcam_model='arabic-original-yolo11s')
    adapter=YoloAdapter(settings)
    with TestClient(create_app(settings,adapter)) as client:
        assert client.get('/ready').status_code==200
        assert len(adapter.names)==32
        for path in sorted((ROOT/'tests/fixtures/private').glob('*.jpg')):
            content=path.read_bytes()
            response=client.post('/api/v1/predict',files={'file':(path.name,content,'image/jpeg')})
            assert response.status_code==200
            rgb=decode_image(content,settings)
            direct=adapter.model.predict(rgb[:,:,::-1].copy(),imgsz=416,conf=.25,iou=.7,
                device='cpu',max_det=100,save=False,verbose=False)[0]
            detections=response.json()['detections']
            assert len(detections)==len(direct.boxes)
            for value,box in zip(detections,direct.boxes):
                assert value['classId']==int(box.cls[0])
                assert value['confidence']==pytest.approx(float(box.conf[0]),abs=1e-5)
                assert np.allclose(value['boundingBox'],box.xyxy[0].cpu().numpy(),atol=1e-3)


@pytest.mark.real_model
def test_missing_and_mismatched_checkpoint_fail_closed(tmp_path):
    for path in (tmp_path/'missing.pt',ROOT/'models/manifest.json'):
        adapter=YoloAdapter(Settings(_env_file=None,checkpoint=path))
        with pytest.raises((FileNotFoundError,ValueError)):
            adapter.load()
