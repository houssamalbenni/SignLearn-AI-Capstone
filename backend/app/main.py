from contextlib import asynccontextmanager
import logging
import time
import uuid
import traceback
from pathlib import Path
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from starlette.exceptions import HTTPException
from starlette.middleware.cors import CORSMiddleware
from starlette.responses import JSONResponse
from .core.config import Settings
from .core.errors import AppError
from .core.logging import NonBlockingEventHandler
from .modules.recognition.api import router
from .modules.recognition.service import RecognitionService

logger=logging.getLogger('signlearn')


def error_response(error, request_id):
    return JSONResponse({'error':{'code':error.code,'message':error.message,
        'requestId':request_id,'retryable':error.retryable}},status_code=error.status,
        headers={'Retry-After':'1'} if error.status==429 else None)


class RequestContext:
    def __init__(self, app):
        self.app=app
    async def __call__(self, scope, receive, send):
        if scope['type']!='http':
            return await self.app(scope,receive,send)
        request_id=str(uuid.uuid4())
        scope.setdefault('state',{})['request_id']=request_id
        started=time.perf_counter()
        sent=False
        async def wrapped(message):
            nonlocal sent
            if message['type']=='http.response.start':
                sent=True
                message.setdefault('headers',[]).extend([(b'cache-control',b'no-store'),(b'x-request-id',request_id.encode())])
                logger.info('request_complete request_id=%s status=%s ms=%.2f',request_id,message['status'],(time.perf_counter()-started)*1000)
            await send(message)
        try:
            await self.app(scope,receive,wrapped)
        except Exception as error:
            # Function/line diagnostics only: never record request bytes or locals.
            frames=[(Path(f.filename).name,f.lineno,f.name) for f in traceback.extract_tb(error.__traceback__)]
            logger.error('request_failed request_id=%s type=%s module=%s frames=%s',request_id,type(error).__name__,getattr(error,'name',None),frames)
            if not sent:
                await error_response(AppError(500,'internal_error','An internal error occurred.'),request_id)(scope,receive,wrapped)


def create_app(settings=None, adapter=None):
    logger.setLevel(logging.INFO)
    if not logger.handlers:
        handler=NonBlockingEventHandler()
        handler.setFormatter(logging.Formatter('%(asctime)s %(levelname)s %(message)s'))
        logger.addHandler(handler)
    settings=settings or Settings()
    service=RecognitionService(adapter,settings)
    @asynccontextmanager
    async def lifespan(app):
        await service.start()
        try:
            yield
        finally:
            await service.close()
    app=FastAPI(title='SignLearn Raw Recognition API',version='1.1.0',lifespan=lifespan,
                description='Raw Arabic and experimental English ASL static detections. No grading or no-hand inference. English J/Z motion recognition unavailable.')
    from .modules.corrections.provider import CorrectionService
    from .modules.corrections.api import router as correction_router
    app.state.corrections=CorrectionService(settings.correction_provider,settings.correction_ollama_url,settings.correction_ollama_model,settings.correction_timeout)
    app.include_router(correction_router)
    app.state.recognition=service
    @app.exception_handler(AppError)
    async def app_error(request: Request,error):
        return error_response(error,request.state.request_id)
    @app.exception_handler(RequestValidationError)
    async def validation_error(request: Request,error):
        return error_response(AppError(422,'invalid_request','Request validation failed.'),request.state.request_id)
    @app.exception_handler(HTTPException)
    async def http_error(request: Request,error):
        return error_response(AppError(error.status_code,'http_error','The requested operation is unavailable.'),request.state.request_id)
    @app.get('/api/v1/health')
    async def health():
        return {'status':'ok'}
    @app.get('/api/v1/ready')
    async def ready(modelId: str | None = None):
        if modelId is not None:
            service.registry.resolve(modelId)
        elif not all(service.registry.available[key] for key in settings.enabled_models if key in service.registry.adapters):
            raise AppError(503,'model_not_ready','Recognition is unavailable.',True)
        if not service.ready:
            raise AppError(503,'model_not_ready','Recognition is unavailable.',True)
        return {'status':'ready','device':settings.device,'models':service.registry.models(),'defaults':{'webcam':settings.default_webcam_model,'upload':settings.default_upload_model}}
    app.add_api_route('/health',health,methods=['GET'],include_in_schema=False)
    app.add_api_route('/ready',ready,methods=['GET'],include_in_schema=False)
    app.include_router(router)
    app.add_middleware(RequestContext)
    app.add_middleware(CORSMiddleware,allow_origins=settings.cors_origins,
                       allow_methods=['GET','POST'],allow_headers=['Content-Type'],
                       expose_headers=['Retry-After','X-Request-Id'],allow_credentials=False)
    return app
