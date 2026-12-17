"""Real localhost HTTP/parity benchmark. Historical annotated images are not an accuracy set."""
from concurrent.futures import ThreadPoolExecutor
import datetime
import json
import statistics
import time
from pathlib import Path
import sys

ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT))
import httpx
import numpy as np
import psutil
from backend.app.core.config import Settings
from backend.app.modules.recognition.adapters.yolo import YoloAdapter
from backend.app.modules.recognition.images import decode_image
from backend.app.modules.recognition.schemas import Prediction
from backend.app.modules.recognition.registry import SPECS


def stats(values):
    return {'medianMs':statistics.median(values),'p95Ms':float(np.percentile(values,95)),
            'meanMs':statistics.mean(values),'sequentialFps':1000/statistics.mean(values),'rawMs':values}


def run(base_url,iterations=60,minimum_http_seconds=0,output_dir=None,model_id='arabic-yolo11s-main',image_size=416):
    output=Path(output_dir) if output_dir else ROOT/'.runtime/test-evidence/http'/f'http-{model_id}-{image_size}'
    output.mkdir(parents=True,exist_ok=True)
    settings=Settings(_env_file=None)
    paths=sorted((ROOT/'tests/fixtures/private').glob('*.jpg'))
    assert len(paths)>=10,'Extract the Phase 1 historical report samples first'
    inputs=[(p.name,p.read_bytes()) for p in paths]
    report={'requestEvidence':[], 'runUtc':datetime.datetime.now(datetime.timezone.utc).isoformat(),
            'baseUrl':base_url,'modelId':model_id,'imageSize':image_size,'iterations':iterations,'warmup':10,'accuracyAssessed':False,'endpoints':{}}
    with httpx.Client(base_url=base_url,timeout=20) as client:
        for path in ('/health','/ready','/api/v1/health','/api/v1/ready','/api/v1/models','/api/v1/classes','/docs','/openapi.json'):
            response=client.get(path)
            if response.status_code!=200:
                evidence={'endpoint':path,'status':response.status_code,'code':'unexpected_response','requestId':response.headers.get('X-Request-Id'),'durationMs':response.elapsed.total_seconds()*1000}
                report['requestEvidence'].append(evidence)
                (output/'http_validation.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
                raise AssertionError(evidence)
            report['endpoints'][path]=response.status_code
        report['classes']=client.get('/api/v1/classes').json()
        def predict(item):
            started=time.perf_counter()
            try:
                response=client.post('/api/v1/predict',files={'file':(item[0],item[1],'image/jpeg')},data={'language':'ar','modelId':model_id,'imageSize':image_size})
                record={'status':response.status_code,'code':None,'requestId':response.headers.get('X-Request-Id'),'durationMs':(time.perf_counter()-started)*1000}
                if response.status_code!=200:
                    try:
                        code=response.json().get('error',{}).get('code','unclassified_error')
                        record['code']=code if isinstance(code,str) and code.replace('_','').isalpha() and len(code)<=64 else 'unclassified_error'
                    except ValueError:record['code']='unparseable_error'
                report['requestEvidence'].append(record)
                if response.status_code!=200:(output/'http_validation.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
                return response
            except httpx.RequestError as error:
                report['requestEvidence'].append({'status':None,'code':type(error).__name__,'requestId':None,'durationMs':(time.perf_counter()-started)*1000})
                (output/'http_validation.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
                raise
        direct=YoloAdapter(settings,SPECS[model_id])
        direct.load()
        parity=[]
        rgbs=[]
        for item in inputs:
            response=predict(item)
            assert response.status_code==200,report['requestEvidence'][-1]
            parsed=Prediction.model_validate(response.json())
            rgb=decode_image(item[1],settings)
            rgbs.append(rgb)
            expected=direct.predict(rgb,image_size)
            assert len(expected)==len(parsed.detections)
            for a,b in zip(expected,parsed.detections):
                assert a.classId==b.classId and a.className==b.className
                assert abs(a.confidence-b.confidence)<1e-5
                assert np.allclose(a.boundingBox,b.boundingBox,atol=1e-3)
            parity.append({'input':item[0],'matches':True,'response':response.json()})
        report['parity']=parity
        (output/'response_example.json').write_text(json.dumps(parity[0]['response'],indent=2))
        for i in range(10):
            direct.predict(rgbs[i%len(rgbs)],image_size)
            assert predict(inputs[i%len(inputs)]).status_code==200
        direct_ms=[]
        for i in range(iterations):
            start=time.perf_counter()
            direct.predict(rgbs[i%len(rgbs)],image_size)
            direct_ms.append((time.perf_counter()-start)*1000)
        api_ms=[]
        inference_ms=[]
        server_ms=[]
        decode_ms=[]
        api_started=time.perf_counter()
        i=0
        while i<iterations or time.perf_counter()-api_started<minimum_http_seconds:
            start=time.perf_counter()
            response=predict(inputs[i%len(inputs)])
            api_ms.append((time.perf_counter()-start)*1000)
            assert response.status_code==200,report['requestEvidence'][-1]
            timing=response.json()['timingMs']
            inference_ms.append(timing['inference'])
            server_ms.append(timing['total'])
            decode_ms.append(timing['decode'])
            i+=1
        report['httpRequests']=len(api_ms)
        report['httpDurationSeconds']=time.perf_counter()-api_started
        report['httpThroughput']=len(api_ms)/report['httpDurationSeconds']
        report.update(directModel=stats(direct_ms),http=stats(api_ms),
                      apiModelCall=stats(inference_ms),serverJob=stats(server_ms),decode=stats(decode_ms))
        def concurrent_call(index):
            with httpx.Client(base_url=base_url,timeout=20) as concurrent_client:
                began=time.perf_counter()
                response=concurrent_client.post('/api/v1/predict',files={'file':(inputs[index%10][0],inputs[index%10][1],'image/jpeg')})
                code=None
                if response.status_code!=200:
                    try:code=response.json().get('error',{}).get('code','unclassified_error')
                    except ValueError:code='unparseable_error'
                return {'status':response.status_code,'code':code,'requestId':response.headers.get('X-Request-Id'),'durationMs':(time.perf_counter()-began)*1000}
        start=time.perf_counter()
        with ThreadPoolExecutor(max_workers=8) as pool:
            report['concurrent']=list(pool.map(concurrent_call,range(8)))
        report['concurrentWallMs']=(time.perf_counter()-start)*1000
        # Preserve evidence before assertions; 504 is a documented bounded deadline outcome.
        (output/'http_validation.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
        assert all(item['status'] in (200,429,504) for item in report['concurrent']), report['concurrent']
        # Inspect only listeners for our declared localhost port; access may be denied on some Windows configurations.
        try:
            port=int(base_url.rsplit(':',1)[1])
            pids={c.pid for c in psutil.net_connections(kind='tcp') if c.laddr and c.laddr.port==port and c.status=='LISTEN' and c.pid}
            report['serverMemory']=[{'pid':pid,'rssBytes':psutil.Process(pid).memory_info().rss} for pid in pids]
        except (psutil.Error,PermissionError) as error:
            report['memoryUnavailable']=type(error).__name__
        direct.close()
    (output/'http_validation.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
    print(json.dumps({key:({k:v for k,v in value.items() if k!='rawMs'} if isinstance(value,dict) else value)
        for key,value in report.items() if key not in ('parity','classes','concurrent')},indent=2))


if __name__=='__main__':
    import argparse
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--base-url',default='http://127.0.0.1:8000')
    parser.add_argument('--model-id',choices=list(SPECS),default='arabic-yolo11s-main')
    parser.add_argument('--image-size',type=int,choices=[416,640],default=416)
    parser.add_argument('--iterations',type=int,default=60)
    parser.add_argument('--minimum-http-seconds',type=float,default=0)
    parser.add_argument('--output-dir',type=Path,help='Separate evidence directory to preserve historical runs')
    args=parser.parse_args()
    if not args.base_url.startswith('http://127.0.0.1:'):
        parser.error('Validation is restricted to localhost')
    if args.iterations<1:
        parser.error('iterations must be positive')
    run(args.base_url,args.iterations,args.minimum_http_seconds,args.output_dir,args.model_id,args.image_size)
