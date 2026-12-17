import logging
import threading
import time
from backend.app.core.logging import NonBlockingEventHandler


def test_blocked_sink_does_not_block_producer_and_queue_is_bounded():
    released=threading.Event()
    class Sink:
        def write(self,message):released.wait(3)
        def flush(self):pass
    handler=NonBlockingEventHandler(Sink(),capacity=8)
    record=logging.LogRecord('unit',logging.INFO,'',0,'sanitized event',(),None)
    try:
        began=time.perf_counter()
        for _ in range(1000):handler.handle(record)
        assert time.perf_counter()-began<.5
        assert handler.messages.qsize()<=8
        assert handler.dropped>0
    finally:
        released.set();handler.close()
