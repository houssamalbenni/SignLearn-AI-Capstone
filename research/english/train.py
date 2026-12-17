"""Explicit opt-in research entry point; importing this module never trains a model."""
import argparse,hashlib,json
from pathlib import Path
def main():
 p=argparse.ArgumentParser(description=__doc__);p.add_argument('--config',type=Path,default=Path(__file__).with_name('medium.json'));p.add_argument('--data',type=Path,required=True);p.add_argument('--checkpoint',type=Path,required=True);p.add_argument('--sha256',required=True);p.add_argument('--output',type=Path,required=True);p.add_argument('--execute',action='store_true');a=p.parse_args();config=json.loads(a.config.read_text());print(json.dumps({'configuration':config,'executing':a.execute}))
 if not a.execute:return
 if a.output.exists():raise ValueError('Never overwrite a research run')
 with a.checkpoint.open('rb') as f:
  if hashlib.file_digest(f,'sha256').hexdigest()!=a.sha256:raise ValueError('Initialization provenance mismatch')
 from ultralytics import YOLO
 YOLO(str(a.checkpoint)).train(data=str(a.data),project=str(a.output.parent),name=a.output.name,exist_ok=False,**config)
if __name__=='__main__':main()
