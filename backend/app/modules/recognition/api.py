import asyncio
from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, ConfigDict, Field, ValidationError
from ...core.errors import AppError
from .registry import CLASSES, MODEL_ID, metadata, class_names, image_sizes
from .schemas import Prediction
from .uploads import read_upload

router=APIRouter(prefix='/api/v1')


def get_service(request: Request):
    return request.app.state.recognition


class Fields(BaseModel):
    model_config=ConfigDict(extra='forbid')
    language: str='ar'
    modelId: str | None=None
    imageSize: int | None=Field(default=None)
    purpose: str='upload'
    frameId: int | None=Field(default=None, ge=0)


@router.get('/models')
async def models(service=Depends(get_service)):
    return {'models':service.registry.models(),'defaults':{'webcam':service.settings.default_webcam_model,'upload':service.settings.default_upload_model}}


@router.get('/classes')
async def classes(modelId: str | None=None, service=Depends(get_service)):
    key,_=service.registry.resolve(modelId if modelId is not None else service.settings.default_upload_model)
    return {'modelId':key,'ready':service.registry.available[key],'classes':[
        {'classId':cid,'className':name} for cid,name in class_names(key).items()]}


@router.post('/predict', response_model=Prediction, openapi_extra={'requestBody':{'required':True,
    'content':{'multipart/form-data':{'schema':{'type':'object','required':['file'],
        'properties':{'file':{'type':'string','format':'binary'},
                      'language':{'type':'string','default':'ar'},
                      'modelId':{'type':'string','description':'Approved ID; omission selects the configured purpose default'},
                      'purpose':{'type':'string','enum':['upload','webcam'],'default':'upload'},'imageSize':{'type':'integer','enum':[320,416,640]},'frameId':{'type':'integer','minimum':0}}}}}}})
async def predict(request: Request, service=Depends(get_service)):
    lease=service.acquire()
    try:
        try:
            content, raw_fields=await read_upload(request,service.settings)
        except TimeoutError:
            raise AppError(408,'upload_timeout','Upload timed out.',True) from None
        try:
            fields=Fields.model_validate(raw_fields)
        except ValidationError:
            raise AppError(422,'invalid_fields','Invalid prediction fields.') from None
        if fields.purpose not in ('webcam','upload') or fields.imageSize not in (None,320,416,640):
            raise AppError(422,'invalid_fields','Invalid recognition configuration.')
        selected=fields.modelId if fields.modelId is not None else (service.settings.default_webcam_model if fields.purpose=='webcam' else service.settings.default_upload_model)
        fields.modelId,_=service.registry.resolve(selected)
        if fields.imageSize is not None and fields.imageSize not in image_sizes(fields.modelId):
            raise AppError(422,'invalid_fields','Image size is unsupported by this model.')
        if fields.language not in metadata(service.registry.available[fields.modelId],fields.modelId)['languages']:
            raise AppError(409,'capability_unavailable','This recognition language is unavailable.')
        return await service.predict(content,fields.model_dump(),request.state.request_id,lease)
    finally:
        lease.release()
