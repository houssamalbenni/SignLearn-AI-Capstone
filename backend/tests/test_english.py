"""Taxonomy/HTTP boundaries; test doubles here, real HTTP evidence separately."""
from dataclasses import replace
from fastapi.testclient import TestClient
import pytest
from backend.app.main import create_app
from backend.app.core.config import Settings
from backend.app.modules.recognition.registry import ENGLISH_CLASSES,SPECS
from backend.app.modules.recognition.schemas import Detection
from backend.tests.test_api import FakeAdapter,post
ID='english-asl-yolov8n'
class EnglishFake(FakeAdapter):
 names=ENGLISH_CLASSES
 def predict(self,rgb,image_size=None):
  return [Detection(classId=5,className='F',confidence=.8,boundingBox=[0,0,3,3])]
def english_client():
 return TestClient(create_app(Settings(_env_file=None,enabled_models=[ID],default_webcam_model=ID,default_upload_model=ID),EnglishFake()))
def test_english_class_ids_and_motion_exclusions():
 with english_client() as c:
  classes=c.get('/api/v1/classes',params={'modelId':ID}).json()['classes']
  assert classes==[{'classId':i,'className':v} for i,v in ENGLISH_CLASSES.items()]
  assert len(classes)==24 and not {'J','Z'}&{r['className'] for r in classes}
  model=next(r for r in c.get('/api/v1/models').json()['models'] if r['id']==ID)
  assert model['languages']==['en'] and model['configuration']['supportedImageSizes']==[320]
  assert not model['educationalReady'] and not model['capabilities']['educationalGrading']
def test_english_prediction_schema_and_model_identity():
 with english_client() as c:
  r=post(c,data={'modelId':ID,'language':'en','imageSize':320})
  assert r.status_code==200
  result=r.json();assert result['modelId']==ID and result['language']=='en'
  assert result['modelVersion']=='sha256:'+SPECS[ID].sha256 and result['detections'][0]['className']=='F'
@pytest.mark.parametrize('fields,status',[
 ({'modelId':ID,'language':'ar'},409),
 ({'modelId':ID,'language':'en','imageSize':416},422),
 ({'modelId':'../weights.pt','language':'en'},404),
 ({'modelId':ID,'language':'en','imageSize':640},422)])
def test_cross_alphabet_and_invalid_size_rejected(fields,status):
 with english_client() as c:assert post(c,data=fields).status_code==status
def test_english_wrong_hash_rejected_before_loading():
 from backend.app.modules.recognition.adapters.yolo import YoloAdapter
 adapter=YoloAdapter(Settings(_env_file=None),replace(SPECS[ID],path='models/manifest.json'))
 with pytest.raises(ValueError,match='identity mismatch'):adapter.load()
 assert adapter.model is None
