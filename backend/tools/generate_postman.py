"""Refresh Postman metadata/examples from a running local backend; no uploaded images."""
import argparse,json,copy
from pathlib import Path
import httpx
ROOT=Path(__file__).resolve().parents[2]

def generate(base_url):
 collection_path=ROOT/'postman/SignLearn_Backend.postman_collection.json'
 collection=json.loads(collection_path.read_text(encoding='utf-8'))
 with httpx.Client(base_url=base_url,timeout=10) as client:
  for item in collection['item']:
   request=item['request'];url=request['url'].replace('{{baseUrl}}','')
   if request['method']!='GET':continue
   response=client.get(url);response.raise_for_status()
   item['response']=[{'name':'Actual local metadata response','originalRequest':copy.deepcopy(request),'status':'OK','code':200,'header':[{'key':'Content-Type','value':'application/json'}],'body':json.dumps(response.json(),indent=2)}]
 collection['info']['description']='Local raw multi-model inference APIs. Select an authorized local image. Model predictions are not educational grades.'
 collection_path.write_text(json.dumps(collection,indent=2),encoding='utf-8')
 environment={'name':'SignLearn Local','_postman_variable_scope':'environment','values':[{'key':k,'value':v,'enabled':True} for k,v in [('baseUrl',base_url),('modelId','arabic-yolo11s-main'),('imageSize','416'),('imagePath','')]]}
 (ROOT/'postman/SignLearn_Local.postman_environment.json').write_text(json.dumps(environment,indent=2),encoding='utf-8')
 print('Refreshed metadata examples; choose a local file manually for POST requests.')
if __name__=='__main__':
 parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--base-url',default='http://127.0.0.1:8000');args=parser.parse_args();generate(args.base_url)
