"""Materialize frozen train/validation manifests only; never resamples or reads final tests."""
import argparse,csv,json,hashlib,shutil
from pathlib import Path
STATIC='ABCDEFGHIKLMNOPQRSTUVWXY'
def sha(p):
 with p.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
def prepare(source,annotations,out,manifests):
 out.mkdir(parents=True,exist_ok=False)
 for split in ['train','val']:
  with (manifests/(split+'.csv')).open(encoding='utf-8-sig') as f:rows=list(csv.DictReader(f))
  labels={r['id']:r for r in map(json.loads,(annotations/(split+'.jsonl')).read_text().splitlines())}
  for r in rows:
   if r['partition'] not in ['train','val'] or r['participant_id'] in ['P9','P10']:raise ValueError('Final split excluded')
   annotation=labels[r['id']];flags=set(annotation['flags']);allowed={'padded_box_hits_image_edge'} if split=='val' else set()
   if len(annotation['boxes'])!=1 or not flags<=allowed:raise ValueError('Annotation eligibility changed')
   original=(source/r['path']).resolve()
   if not original.is_relative_to(source.resolve()) or sha(original)!=r['sha256']:raise ValueError('Source identity mismatch')
   stem=hashlib.sha256(r['id'].encode()).hexdigest()[:24];image=out/'images'/split/(stem+'.jpg');label=out/'labels'/split/(stem+'.txt');image.parent.mkdir(parents=True,exist_ok=True);label.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(original,image);label.write_text(str(r['class_id'])+' '+' '.join(map(str,annotation['boxes'][0]['yolo_xywh']))+'\n')
 (out/'data.yaml').write_text('path: '+out.resolve().as_posix()+'\ntrain: images/train\nval: images/val\nnames:\n'+''.join(f'  {i}: {c}\n' for i,c in enumerate(STATIC)))
if __name__=='__main__':
 p=argparse.ArgumentParser(description=__doc__);p.add_argument('--source-root',required=True,type=Path);p.add_argument('--annotations',required=True,type=Path);p.add_argument('--output',required=True,type=Path);p.add_argument('--manifests',type=Path,default=Path(__file__).parent.parent/'manifests');a=p.parse_args();prepare(a.source_root,a.annotations,a.output,a.manifests)
