"""Bounded nonblocking request-event logging; a blocked sink must not block HTTP."""
import logging
import queue
import sys
import threading


class NonBlockingEventHandler(logging.Handler):
    def __init__(self, stream=None, capacity=256):
        super().__init__()
        self.stream=stream if stream is not None else sys.stderr
        self.messages=queue.Queue(maxsize=capacity)
        self.dropped=0
        self.closing=threading.Event()
        self.counter_lock=threading.Lock()
        self.worker=threading.Thread(target=self._write,name='signlearn-event-writer',daemon=True)
        self.worker.start()

    def _drop(self):
        with self.counter_lock:
            self.dropped+=1

    def emit(self, record):
        try:
            # Existing events contain IDs/status/types/timing only, never image bodies.
            self.messages.put_nowait(self.format(record)[:2048])
        except (queue.Full,ValueError,TypeError):
            self._drop()  # Never fall back to a potentially blocked stderr error handler.

    def _write(self):
        while not self.closing.is_set() or not self.messages.empty():
            try:
                message=self.messages.get(timeout=.1)
            except queue.Empty:
                continue
            try:
                self.stream.write(message+'\n')
                self.stream.flush()
            except Exception:
                self._drop()
            finally:
                self.messages.task_done()

    def close(self):
        # Do not join a worker whose external sink may be blocked. It is process-scoped/daemon.
        self.closing.set()
        super().close()
