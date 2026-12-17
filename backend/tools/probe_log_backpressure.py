"""Controlled localhost-only unread-log-pipe experiment. Same checkpoint; no image retention."""
import json
import subprocess
import threading
import time
from pathlib import Path
import httpx
import psutil

ROOT=Path(__file__).resolve().parents[2]
out=ROOT/'.runtime/test-evidence/backpressure'
label=__import__('sys').argv[1] if len(__import__('sys').argv)>1 else 'before'
port=8001
if any(c.status=='LISTEN' and c.laddr.port==port for c in psutil.net_connections(kind='tcp')):
    raise RuntimeError('Temporary audit port is occupied; refusing to disturb its owner')
process=subprocess.Popen([str(ROOT/'.venv/Scripts/python.exe'),'-m','uvicorn','backend.app.main:create_app','--factory','--host','127.0.0.1','--port',str(port),'--workers','1','--no-access-log'],cwd=ROOT,stdout=subprocess.DEVNULL,stderr=subprocess.PIPE)
report={'label':label,'unreadSink':True,'requests':[],'bytesDrained':0}
content=(ROOT/'tests/fixtures/private/correct_1.jpg').read_bytes()
try:
    with httpx.Client(base_url=f'http://127.0.0.1:{port}',timeout=1) as client:
        end=time.monotonic()+40
        while time.monotonic()<end:
            try:
                if client.get('/api/v1/ready').status_code==200:break
            except httpx.RequestError:pass
            time.sleep(.2)
        for index in range(160):
            started=time.perf_counter()
            try:
                response=client.post('/api/v1/predict',files={'file':('authorized.jpg',content,'image/jpeg')})
                report['requests'].append({'status':response.status_code,'requestId':response.headers.get('X-Request-Id'),'durationMs':(time.perf_counter()-started)*1000})
            except httpx.RequestError as error:
                report['requests'].append({'status':None,'code':type(error).__name__,'requestId':None,'durationMs':(time.perf_counter()-started)*1000})
                break
        started=time.perf_counter()
        try:report['healthBeforeDrain']={'status':client.get('/api/v1/health').status_code,'durationMs':(time.perf_counter()-started)*1000}
        except httpx.RequestError as error:report['healthBeforeDrain']={'status':None,'code':type(error).__name__,'durationMs':(time.perf_counter()-started)*1000}
        def drain():
            for line in process.stderr:report['bytesDrained']+=len(line)
        threading.Thread(target=drain,daemon=True).start()
        time.sleep(.2)
        started=time.perf_counter()
        try:report['healthAfterDrain']={'status':client.get('/api/v1/health',timeout=5).status_code,'durationMs':(time.perf_counter()-started)*1000}
        except httpx.RequestError as error:report['healthAfterDrain']={'status':None,'code':type(error).__name__,'durationMs':(time.perf_counter()-started)*1000}
finally:
    for connection in psutil.net_connections(kind='tcp'):
        if connection.status=='LISTEN' and connection.laddr.port==port and connection.pid:
            owner=psutil.Process(connection.pid)
            if 'backend.app.main:create_app' not in owner.cmdline() or process.pid not in {owner.pid,*[p.pid for p in owner.parents()]}:raise RuntimeError('Refusing unknown process')
            owner.terminate()
    try:process.wait(timeout=5)
    except subprocess.TimeoutExpired:process.terminate()
    (out/f'log-backpressure-{label}.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
print(json.dumps({key:value for key,value in report.items() if key!='requests'},indent=2))
print('Requests',len(report['requests']),'last',report['requests'][-1] if report['requests'] else None)
