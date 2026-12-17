import asyncio
from concurrent.futures import ThreadPoolExecutor
from io import BytesIO
import threading
import time
import tempfile
from unittest.mock import patch
import httpx
from PIL import Image
import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError
from backend.app.core.config import Settings
from backend.app.main import create_app
from backend.app.modules.recognition.registry import CLASSES
from backend.app.modules.recognition.schemas import Detection, Prediction


def image_bytes(size=(8,8), fmt='PNG'):
    stream=BytesIO()
    Image.new('RGB',size,'white').save(stream,format=fmt)
    return stream.getvalue()


class FakeAdapter:
    """TEST ONLY: deliberately deterministic; never registered by the production factory."""
    names=CLASSES
    def __init__(self, empty=False, fail_load=False, fail_predict=False, delay=0):
        self.loads=0
        self.closed=False
        self.empty, self.fail_load, self.fail_predict, self.delay=empty,fail_load,fail_predict,delay
        self.running=0
        self.maximum=0
        self.entered=threading.Event()
    def load(self):
        self.loads+=1
        if self.fail_load:
            raise RuntimeError('secret local checkpoint path')
    def close(self):
        self.closed=True
    def predict(self,rgb,image_size=None):
        self.running+=1
        self.maximum=max(self.maximum,self.running)
        self.entered.set()
        time.sleep(self.delay)
        self.running-=1
        if self.fail_predict:
            raise RuntimeError('private input and local path')
        return [] if self.empty else [Detection(classId=i,className=CLASSES[i],confidence=.8,
            boundingBox=[0,0,3,3]) for i in (0,11)]


def client_for(adapter=None, **settings):
    return TestClient(create_app(Settings(_env_file=None,**settings),adapter or FakeAdapter()))


def post(client, data=None, content=None):
    return client.post('/api/v1/predict',files={'file':('hand.png',content if content is not None else image_bytes(),'image/png')},data=data)


def test_startup_metadata_health_classes_and_close():
    fake=FakeAdapter()
    with client_for(fake) as c:
        for path in ('/health','/ready','/api/v1/health','/api/v1/ready'):
            assert c.get(path).status_code==200
        assert c.get('/api/v1/models').json()['models'][0]['educationalReady'] is False
        classes=c.get('/api/v1/classes').json()['classes']
        assert classes==[{'classId':i,'className':name} for i,name in CLASSES.items()]
        assert len(classes)==32 and fake.loads==1
        assert c.get('/docs').status_code==200
        spec=c.get('/openapi.json').json()
        assert 'multipart/form-data' in spec['paths']['/api/v1/predict']['post']['requestBody']['content']
    assert fake.closed


def test_success_response_schema_multiple_boxes_and_memory_only():
    with client_for() as c, patch.object(tempfile,'SpooledTemporaryFile',side_effect=AssertionError('Disk spooling forbidden')):
        response=post(c,data={'frameId':'12'})
        assert response.status_code==200
        value=Prediction.model_validate(response.json())
        assert value.frameId==12 and len(value.detections)==2
        assert value.image.width==8 and value.detectionStatus=='detected'
        assert response.headers['cache-control']=='no-store'
        assert value.requestId==response.headers['x-request-id']
        assert not ({'feedback','predictedLetterId','mappingVerified'} & response.json().keys())


def test_empty_not_no_hand():
    with client_for(FakeAdapter(empty=True)) as c:
        result=post(c).json()
        assert result['detectionStatus']=='no_detection' and result['detections']==[]


@pytest.mark.parametrize('payload,status,code',[(b'not an image',400,'invalid_image'),
    (b'\x89PNG\r\n\x1a\ncorrupted',400,'invalid_image'),(image_bytes(fmt='GIF'),415,'unsupported_format')])
def test_invalid_content(payload,status,code):
    with client_for() as c:
        result=post(c,content=payload)
        assert result.status_code==status and result.json()['error']['code']==code


@pytest.mark.parametrize('settings,size',[({'max_width':7},(8,5)),({'max_height':7},(5,8)),({'max_pixels':20},(5,5))])
def test_dimensions(settings,size):
    with client_for(**settings) as c:
        response=post(c,content=image_bytes(size))
        assert response.status_code==422 and response.json()['error']['code']=='image_dimensions'


def test_file_size_and_chunked_body_limits():
    with client_for(max_upload_bytes=64) as c:
        assert post(c,content=b'x'*65).status_code==413
        request=httpx.Request('POST','http://testserver/api/v1/predict',files={'file':('x.png',b'x'*70000)})
        body=request.read()
        result=c.post('/api/v1/predict',content=iter([body[:100],body[100:]]),headers={'Content-Type':request.headers['Content-Type']})
        assert result.status_code==413


def test_missing_file_multipart_validation_and_model_allowlist():
    with client_for() as c:
        assert c.post('/api/v1/predict',files={'language':(None,'ar')}).status_code==422
        assert c.post('/api/v1/predict',content=b'bad').status_code==415
        assert post(c,data={'frameId':'-1'}).status_code==422
        assert post(c,data={'targetLetterId':'ar-ba'}).status_code==422
        assert post(c,data={'modelId':'C:/arbitrary.pt'}).status_code==404
        assert post(c,data={'language':'en'}).status_code==409


def test_model_unavailable_is_sanitized():
    with client_for(FakeAdapter(fail_load=True)) as c:
        assert c.get('/health').status_code==200
        assert c.get('/ready').status_code==503
        assert not c.get('/api/v1/models').json()['models'][0]['ready']
        r=post(c)
        assert r.status_code==503 and 'secret' not in r.text


@pytest.mark.parametrize('settings',[{'confidence':0},{'iou':1.1},{'queue_capacity':-1},
    {'device':'auto'},{'image_size':415},{'cors_origins':['*']},{'inference_timeout':float('nan')}])
def test_invalid_configuration(settings):
    with pytest.raises(ValidationError):
        Settings(_env_file=None,**settings)


def test_cors_and_unexpected_error_sanitization():
    with client_for(FakeAdapter(fail_predict=True)) as c:
        result=post(c)
        assert result.status_code==500
        assert result.json()['error']['code']=='internal_error'
        assert 'private' not in result.text and 'Traceback' not in result.text
        good=c.options('/api/v1/predict',headers={'Origin':'http://localhost:5173','Access-Control-Request-Method':'POST'})
        assert good.headers['access-control-allow-origin']=='http://localhost:5173'
        bad=c.get('/health',headers={'Origin':'https://evil.example'})
        assert 'access-control-allow-origin' not in bad.headers
        readable=c.get('/health',headers={'Origin':'http://127.0.0.1:5173'})
        assert 'Retry-After' in readable.headers['access-control-expose-headers']
        assert 'X-Request-Id' in readable.headers['access-control-expose-headers']
        assert c.get('/does-not-exist').status_code==404


def test_concurrency_bounded_and_event_loop_live():
    fake=FakeAdapter(delay=.25)
    with client_for(fake,queue_capacity=1,inference_timeout=2) as c, ThreadPoolExecutor(max_workers=2) as pool:
        first=pool.submit(post,c)
        assert fake.entered.wait(2)
        second=pool.submit(post,c)
        deadline=time.monotonic()+2
        while c.app.state.recognition.active<2 and time.monotonic()<deadline:
            time.sleep(.005)
        assert c.app.state.recognition.active==2
        assert post(c).status_code==429
        assert c.get('/health').status_code==200
        assert first.result().status_code==second.result().status_code==200
        assert fake.maximum==1


def test_timeout_retains_capacity_until_worker_finishes():
    with client_for(FakeAdapter(delay=.15),queue_capacity=0,inference_timeout=.01) as c:
        assert post(c).status_code==504
        assert post(c).status_code==429
        time.sleep(.2)
        assert c.app.state.recognition.active==0


def test_response_schema_rejects_invalid_values():
    with pytest.raises(ValidationError):
        Detection(classId=0,className='ain',confidence=float('nan'),boundingBox=[0,0,1,1])


def test_duplicate_and_truncated_multipart_rejected():
    with client_for() as c:
        request=httpx.Request('POST','http://testserver/api/v1/predict',files=[
            ('file',('x.png',image_bytes(),'image/png')),('language',(None,'ar')),('language',(None,'en'))])
        body=request.read()
        headers={'Content-Type':request.headers['Content-Type']}
        assert c.post('/api/v1/predict',content=body,headers=headers).status_code==422
        assert c.post('/api/v1/predict',content=body[:len(body)//2],headers=headers).status_code==400


def test_actual_format_and_exif_orientation():
    stream=BytesIO()
    image=Image.new('RGB',(8,4),'white')
    exif=Image.Exif()
    exif[274]=6
    image.save(stream,format='JPEG',exif=exif)
    with client_for() as c:
        # Filename and MIME claim PNG, but actual JPEG bytes determine decoding.
        response=post(c,content=stream.getvalue())
        assert response.status_code==200
        assert response.json()['image']=={'width':4,'height':8}
