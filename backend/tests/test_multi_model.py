from io import BytesIO
from concurrent.futures import ThreadPoolExecutor
from fastapi.testclient import TestClient
from PIL import Image
import pytest
from pydantic import ValidationError
from backend.app.main import create_app
from backend.app.core.config import Settings,ROOT
from backend.app.modules.recognition.registry import SPECS,CLASSES
from backend.tests.test_api import FakeAdapter

def payload():
    out=BytesIO();Image.new('RGB',(8,8)).save(out,format='PNG');return out.getvalue()
def post(client,model=None,**extra):
    return client.post('/api/v1/predict',files={'file':('image.png',payload(),'image/png')},data={**({'modelId':model} if model is not None else {}),**extra})
def fake_app(failed=False):
    standard=FakeAdapter();fast=FakeAdapter(fail_load=failed,delay=.03)
    app=create_app(Settings(_env_file=None),standard)
    app.state.recognition.registry.adapters['arabic-yolov8n']=fast
    return app,standard,fast

def test_registry_defaults_explicit_identity_inactive_backup_and_no_reload():
    app,a,b=fake_app()
    with TestClient(app) as c:
        models=c.get('/api/v1/models').json()
        assert models['defaults']=={'webcam':'arabic-yolov8n','upload':'arabic-yolo11s-main'}
        assert len(models['models'])==4 and models['models'][2]['enabled'] is False
        assert models['models'][3]['languages']==['en'] and models['models'][3]['classCount']==24
        assert post(c).json()['modelId']=='arabic-yolo11s-main'
        assert post(c,purpose='webcam').json()['modelId']=='arabic-yolov8n'
        for key in list(SPECS)[:2]:
            for _ in range(4):
                response=post(c,key);assert response.status_code==200
                assert response.json()['modelVersion']=='sha256:'+SPECS[key].sha256
            assert len(c.get('/api/v1/classes',params={'modelId':key}).json()['classes'])==32
        assert a.loads==b.loads==1
        assert post(c,'arabic-original-yolo11s').status_code==409
        assert post(c,'arabic-yolo11s').status_code==409
        assert post(c,'../weights.pt').status_code==404
        assert post(c,'').status_code==404
        assert post(c,imageSize='512').status_code==422
        assert post(c,purpose='other').status_code==422

def test_individual_loading_failure_never_falls_back():
    app,a,b=fake_app(True)
    with TestClient(app) as c:
        assert c.get('/api/v1/ready').status_code==503
        assert c.get('/api/v1/ready',params={'modelId':'arabic-yolo11s-main'}).status_code==200
        assert post(c,'arabic-yolov8n').status_code==503
        assert post(c,'arabic-yolo11s-main').status_code==200
        assert b.closed

def test_models_share_global_bounded_executor():
    app,a,b=fake_app()
    with TestClient(app) as c:
        with ThreadPoolExecutor(max_workers=5) as pool:
            statuses=list(pool.map(lambda i:post(c,'arabic-yolov8n' if i%2 else 'arabic-yolo11s-main').status_code,range(15)))
        assert set(statuses)<={200,429} and 200 in statuses
        assert max(a.maximum,b.maximum)==1
        assert app.state.recognition.active==0

@pytest.mark.parametrize('values',[{'enabled_models':['invalid']},{'enabled_models':['arabic-original-yolo11s']},{'model_options':{'bad':{}}},{'model_options':{'arabic-yolov8n':{'confidence':2}}}])
def test_invalid_model_configuration(values):
    with pytest.raises((ValidationError,ValueError)):Settings(_env_file=None,**values)

@pytest.mark.real_model
def test_explicit_original_rollback_is_hash_bound_and_normal_defaults_are_unchanged():
    settings=Settings(_env_file=None,enabled_models=['arabic-original-yolo11s'],default_webcam_model='arabic-original-yolo11s',default_upload_model='arabic-original-yolo11s')
    with TestClient(create_app(settings)) as c:
        assert c.get('/api/v1/ready').status_code==200
        result=post(c)
        assert result.status_code==200 and result.json()['modelId']=='arabic-original-yolo11s'
        assert result.json()['modelVersion']=='sha256:'+SPECS['arabic-original-yolo11s'].sha256
        assert post(c,'arabic-yolov8n').status_code==409
    assert Settings(_env_file=None).default_webcam_model=='arabic-yolov8n'

@pytest.mark.parametrize('key',['arabic-yolov8n','arabic-yolo11s-main'])
def test_wrong_artifact_is_rejected_before_checkpoint_deserialization(key):
    from dataclasses import replace
    from backend.app.modules.recognition.adapters.yolo import YoloAdapter
    adapter=YoloAdapter(Settings(_env_file=None),replace(SPECS[key],path='models/manifest.json'))
    with pytest.raises(ValueError,match='identity mismatch'):adapter.load()
    assert adapter.model is None

@pytest.mark.real_model
def test_both_actual_models_and_resolutions_with_direct_parity():
    with TestClient(create_app(Settings(_env_file=None))) as c:
        service=c.app.state.recognition
        assert c.get('/api/v1/ready').status_code==200
        for key in list(SPECS)[:2]:
            adapter=service.registry.adapters[key]
            assert adapter.names==CLASSES
            for size in [416,640]:
                path=ROOT/'tests/fixtures/private/correct_1.jpg'
                response=c.post('/api/v1/predict',files={'file':(path.name,path.read_bytes(),'image/jpeg')},data={'modelId':key,'imageSize':size})
                assert response.status_code==200
                from backend.app.modules.recognition.images import decode_image
                direct=adapter.predict(decode_image(path.read_bytes(),service.settings),size)
                assert response.json()['detections']==[d.model_dump(mode='json') for d in direct]
                assert response.json()['modelId']==key
        assert service.registry.adapters.get('arabic-original-yolo11s') is None
