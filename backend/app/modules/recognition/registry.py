"""Approved model catalog. Paths are server-owned, never request parameters."""
import json
from dataclasses import dataclass
from ...core.config import ROOT,CHECKPOINT_SHA256
from ...core.errors import AppError
MODEL_ID='arabic-yolo11s-main'
CLASS_NAMES=json.loads((ROOT/'backend/resources/classes.json').read_text(encoding='utf-8'))
CLASSES=dict(enumerate(CLASS_NAMES))
ENGLISH_CLASSES=dict(enumerate('ABCDEFGHIKLMNOPQRSTUVWXY'))
ENGLISH_SELECTION=json.loads((ROOT/'backend/resources/english-model.json').read_text(encoding='utf-8'))
if ENGLISH_SELECTION['checkpoint'] not in {'models/english/yolov8n-medium.pt'}:
    raise ValueError('Unapproved English checkpoint location')
@dataclass(frozen=True)
class ModelSpec:
    id:str
    path:str
    sha256:str
    architecture:str
    language:str='ar'
SPECS={
 'arabic-yolo11s-main':ModelSpec('arabic-yolo11s-main','models/arabic/yolo11s.pt','c4c91e1b8a82254a96667dfb8ff71c6678e89e44c4185c8d21a6422f53eb2ce4','yolo11s'),
 'arabic-yolov8n':ModelSpec('arabic-yolov8n','models/arabic/yolov8n.pt','5029239fc91b46bf012a97f6dbfef032b561b1d8d559a40da38b15c1341b2898','yolov8n'),
 'arabic-original-yolo11s':ModelSpec('arabic-original-yolo11s','models/arabic/original-yolo11s.pt',CHECKPOINT_SHA256,'yolo11s'),
 'english-asl-yolov8n':ModelSpec('english-asl-yolov8n',ENGLISH_SELECTION['checkpoint'],ENGLISH_SELECTION['sha256'],'yolov8n','en')}

def class_names(model_id):
    return ENGLISH_CLASSES if SPECS[model_id].language=='en' else CLASSES

def image_sizes(model_id):
    return [320] if SPECS[model_id].language=='en' else [416,640]
def metadata(ready,model_id=MODEL_ID,enabled=True):
    spec=SPECS[model_id]
    return {'id':spec.id,'modelVersion':'sha256:'+spec.sha256,'adapter':'yolo','languages':[spec.language],'inputModality':'image','classCount':len(class_names(model_id)),'ready':ready,'enabled':enabled,'educationalReady':False,'unavailableReason':None if ready else 'model_not_ready' if enabled else 'model_disabled','capabilities':{'rawDetection':True,'handPresence':False,'educationalGrading':False,'motion':False}}
class ModelRegistry:
    def __init__(self,settings,adapter=None):
        self.settings=settings
        self.adapters={};self.available={key:False for key in SPECS}
        if adapter is not None:
            self.adapters[settings.default_upload_model]=adapter
        else:
            from .adapters.yolo import YoloAdapter
            for key in settings.enabled_models:
                options=settings.model_options[key].model_dump(exclude_none=True) if key in settings.model_options else {}
                if SPECS[key].language=='en':options['image_size']=320
                self.adapters[key]=YoloAdapter(settings.model_copy(update=options),SPECS[key])
    def resolve(self,key):
        from ...core.model_ids import canonical_model_id
        key=canonical_model_id(key)
        if key not in SPECS:raise AppError(404,'unknown_model','Unknown model identifier.')
        if key not in self.settings.enabled_models:raise AppError(409,'model_disabled','The selected model is inactive.')
        if not self.available[key]:raise AppError(503,'model_not_ready','The selected model is unavailable.',True)
        return key,self.adapters[key]
    def models(self):
        rows=[]
        for key in SPECS:
            row=metadata(self.available[key],key,key in self.settings.enabled_models)
            adapter=self.adapters.get(key)
            config=getattr(adapter,'settings',self.settings)
            row['configuration']={'imageSize':320 if SPECS[key].language=='en' else config.image_size,'supportedImageSizes':image_sizes(key),'confidence':config.confidence,'iou':config.iou}
            rows.append(row)
        return rows
