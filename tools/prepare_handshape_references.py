"""Select hash-verified reference images from frozen train/development manifests only.

Does not alter dataset splits, labels, annotations or quarantine decisions.
"""
import csv,json,hashlib,collections,argparse
from pathlib import Path
parser=argparse.ArgumentParser();parser.add_argument('--archive-payload',type=Path,required=True);args=parser.parse_args()
root=Path(__file__).resolve().parents[1];archive=args.archive_payload.resolve()
(root/'.runtime/phase12').mkdir(parents=True,exist_ok=True)
rows=[]
for filename,role,limit in [('train.csv','calibration',20),('development240.csv','development-check',10)]:
 data=list(csv.DictReader((root/'research/manifests'/filename).open(encoding='utf-8-sig')))
 for label in 'ABCDEFGHIKLMNOPQRSTUVWXY':
  groups=collections.defaultdict(list)
  for r in data:
   if r['label']==label and not r.get('excluded_reason') and r.get('corrupted')!='True':groups[r.get('participant_id') or r.get('origin_group')].append(r)
  selected=[]
  while len(selected)<limit and any(groups.values()):
   for key in sorted(groups):
    if groups[key] and len(selected)<limit:selected.append(groups[key].pop(0))
  for r in selected:
   p=archive/r['path']; digest=hashlib.sha256(p.read_bytes()).hexdigest()
   assert digest==r['sha256'],str(p)
   rows.append({'letterId':'letter.english.'+label.lower(),'path':str(p),'source':r['path'],'sha256':digest,'role':role,'sourceGroup':r.get('participant_id'),'manifest':filename})
for p in sorted((archive/'content_candidates/phase10-2/arabic').glob('*-source.jpg')):
 slug=p.name.rsplit('-',2)[0]
 # Catalog IDs use the same slugs as the reference collection except final haa.
 rows.append({'letterId':'letter.arabic.'+slug,'path':str(p),'source':str(p.relative_to(archive)),'sha256':hashlib.sha256(p.read_bytes()).hexdigest(),'role':'arabic-inspection','sourceGroup':'ArSL21L-reference-collection','manifest':'existing educational reference inventory'})
(root/'.runtime/phase12/expanded-inputs.json').write_text(json.dumps(rows,indent=2))

print('Prepared',len(rows),'hash-verified authorized references')
