"""Explicit development/validation evaluation; pseudo-box metrics are not independent accuracy."""
import argparse,hashlib,json
from pathlib import Path
def main():
 p=argparse.ArgumentParser(description=__doc__);p.add_argument('--checkpoint',type=Path,required=True);p.add_argument('--sha256',required=True);p.add_argument('--data',type=Path,required=True);p.add_argument('--output',type=Path,required=True);a=p.parse_args()
 if a.output.exists():raise ValueError('Preserve earlier evaluation output')
 with a.checkpoint.open('rb') as f:
  if hashlib.file_digest(f,'sha256').hexdigest()!=a.sha256:raise ValueError('Model identity mismatch')
 from ultralytics import YOLO
 result=YOLO(str(a.checkpoint)).val(data=str(a.data),split='val',imgsz=320,conf=.25,iou=.7,device='cpu',project=str(a.output.parent),name=a.output.name,exist_ok=False)
 print(json.dumps({'scope':'provisional validation / pseudo annotations; not final-test accuracy','metrics':result.results_dict}))
if __name__=='__main__':main()
