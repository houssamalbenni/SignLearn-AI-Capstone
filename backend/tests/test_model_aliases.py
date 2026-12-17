from fastapi.testclient import TestClient
from backend.app.core.config import Settings
from backend.app.core.model_ids import canonical_model_id
from backend.app.main import create_app
from backend.tests.test_api import FakeAdapter

def test_legacy_names_normalize_without_changing_original_backup_alias():
 settings=Settings(_env_file=None,enabled_models=['arabic-sama-yolo11s'],default_webcam_model='arabic-sama-yolo11s',default_upload_model='arabic-sama-yolo11s')
 assert settings.enabled_models==['arabic-yolo11s-main']
 assert canonical_model_id('arabic-yolo11s')=='arabic-original-yolo11s'
 with TestClient(create_app(settings,FakeAdapter())) as client:
  result=client.get('/api/v1/classes',params={'modelId':'arabic-sama-yolo11s'})
  assert result.status_code==200 and result.json()['modelId']=='arabic-yolo11s-main'
  assert len(result.json()['classes'])==32

def test_conflicting_alias_configuration_is_rejected():
 import pytest
 from pydantic import ValidationError
 with pytest.raises(ValidationError):Settings(_env_file=None,enabled_models=['arabic-sama-yolo11s','arabic-yolo11s-main'])
