"""Real local API checks; fixture images are development-only, not accuracy evidence."""
import argparse,json,time,hashlib
from pathlib import Path
import httpx
ROOT=Path(__file__).resolve().parents[1]

def run(base_url,fixtures):
 evidence={'base_url':base_url,'accuracy_assessed':False,'checks':[],'predictions':[]}
 expected={r['id']:r for r in json.loads((ROOT/'models/manifest.json').read_text())}
 with httpx.Client(base_url=base_url,timeout=40) as client:
  for route in ['/health','/ready','/api/v1/models','/openapi.json']:
   response=client.get(route);response.raise_for_status();evidence['checks'].append({'path':route,'status':response.status_code})
  for model,language,size,name,count in [('arabic-yolov8n','ar',416,'correct_1.jpg',32),('arabic-yolo11s-main','ar',416,'correct_1.jpg',32),('english-asl-yolov8n','en',320,'english-f.jpg',24)]:
   classes=client.get('/api/v1/classes',params={'modelId':model});classes.raise_for_status();assert len(classes.json()['classes'])==count
   image=(fixtures/name).read_bytes();start=time.perf_counter();response=client.post('/api/v1/predict',files={'file':(name,image,'image/jpeg')},data={'modelId':model,'language':language,'imageSize':str(size),'purpose':'upload'});response.raise_for_status();data=response.json();assert data['modelId']==model and data['modelVersion']=='sha256:'+expected[model]['sha256'];assert data['detectionStatus'] in ['detected','no_detection'];assert data['requestId']==response.headers['x-request-id'];evidence['predictions'].append({'fixture':name,'fixture_sha256':hashlib.sha256(image).hexdigest(),'http_ms':(time.perf_counter()-start)*1000,'response':data})
  for old,new in [('arabic-sama-yolov8n','arabic-yolov8n'),('arabic-sama-yolo11s','arabic-yolo11s-main')]:
   response=client.get('/api/v1/classes',params={'modelId':old});response.raise_for_status();assert response.json()['modelId']==new;evidence['checks'].append({'legacy_alias':old,'canonical':new,'status':response.status_code})
 return evidence
if __name__=='__main__':
 p=argparse.ArgumentParser(description=__doc__);p.add_argument('--base-url',default='http://127.0.0.1:8000');p.add_argument('--fixtures',type=Path,default=ROOT/'tests/fixtures/private');p.add_argument('--output',type=Path,required=True);a=p.parse_args();report=run(a.base_url,a.fixtures);a.output.parent.mkdir(parents=True,exist_ok=True);a.output.write_text(json.dumps(report,indent=2));print(json.dumps({'passed':True,'models':len(report['predictions'])}))
