import asyncio
from concurrent.futures import ThreadPoolExecutor
import logging
import time
from ...core.config import CHECKPOINT_SHA256
from ...core.errors import AppError
from .images import decode_image
from .registry import MODEL_ID, ModelRegistry, SPECS
from .schemas import Prediction, ImageSize, Timing

logger = logging.getLogger('signlearn')


class Lease:
    def __init__(self, service):
        self.service, self.transferred = service, False
    def release(self):
        if not self.transferred:
            self.service.active -= 1
            self.transferred = True


class RecognitionService:
    def __init__(self, adapter, settings):
        self.adapter, self.settings = adapter, settings
        self.registry=ModelRegistry(settings,adapter)
        self.ready = False
        self.active = 0
        self.executor = ThreadPoolExecutor(max_workers=1, thread_name_prefix='signlearn-inference')

    async def start(self):
        for key,adapter in self.registry.adapters.items():
            try:
                await asyncio.get_running_loop().run_in_executor(self.executor,adapter.load)
                self.registry.available[key]=True
                logger.info('model_ready id=%s',key)
            except Exception as error:
                adapter.close()
                logger.error('model_startup_failed id=%s type=%s',key,type(error).__name__)
        self.ready=any(self.registry.available.values())

    async def close(self):
        self.ready = False
        await asyncio.to_thread(self.executor.shutdown, wait=True)
        for adapter in self.registry.adapters.values():
            adapter.close()

    def acquire(self):
        # Called only on the application event loop, with no await between check and increment.
        if not self.ready:
            raise AppError(503,'model_not_ready','Recognition is unavailable.',True)
        if self.active >= 1+self.settings.queue_capacity:
            raise AppError(429,'capacity_exhausted','Recognition is busy. Retry later.',True)
        self.active += 1
        return Lease(self)

    async def predict(self, content, fields, request_id, lease):
        model_id,adapter=self.registry.resolve(fields.get("modelId") or self.settings.default_upload_model)
        started = time.perf_counter()
        def work():
            t=time.perf_counter()
            rgb=decode_image(content,self.settings)
            decoded=time.perf_counter()
            detections=adapter.predict(rgb,image_size=fields.get("imageSize"))
            finished=time.perf_counter()
            return Prediction(requestId=request_id, frameId=fields.get('frameId'),
                detectionStatus='detected' if detections else 'no_detection',
                modelId=model_id, modelVersion='sha256:'+SPECS[model_id].sha256,language=fields.get('language','ar'),
                image=ImageSize(width=rgb.shape[1],height=rgb.shape[0]), detections=detections,
                timingMs=Timing(decode=(decoded-t)*1000,inference=(finished-decoded)*1000,
                                total=(finished-started)*1000))
        loop=asyncio.get_running_loop()
        future=loop.run_in_executor(self.executor,work)
        lease.transferred=True
        # Cancellation/timeout must not release model capacity while Torch is still running.
        def completed(done):
            self.active -= 1
            if not done.cancelled():
                done.exception()  # consume exceptions even if client already timed out
        future.add_done_callback(completed)
        try:
            return await asyncio.wait_for(asyncio.shield(future), self.settings.inference_timeout)
        except TimeoutError:
            raise AppError(504,'inference_timeout','Recognition timed out.',True) from None
