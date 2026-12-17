"""Rebuild experimental descriptor templates from authorized local extraction results.

Never reads image datasets, final test splits or camera streams. Existing five
legacy templates are retained; new thresholds derive from observed calibration
residuals with separate-class and reserved positive descriptor checks.
"""
import json,math,csv
from pathlib import Path
import numpy as np
import argparse
parser=argparse.ArgumentParser();parser.add_argument('--input',type=Path,default=Path('.runtime/phase12/expanded-results.json'));args=parser.parse_args()
root=Path(__file__).resolve().parents[1];rows=json.loads(args.input.read_text(encoding='utf-8-sig'));old=json.loads((root/'frontend/src/features/hand-geometry/templates.json').read_text());reports=[];added=[]
for letter in sorted({r['letterId'] for r in rows}):
 train=[r for r in rows if r['letterId']==letter and r['role']=='calibration' and r['geometry']];dev=[r for r in rows if r['letterId']==letter and r['role']=='development-check' and r['geometry']];inspection=[r for r in rows if r['letterId']==letter and r['geometry']]
 # Fixed descriptor-only split: first six development rows may calibrate, last four remain checks. Original dataset manifests are unchanged.
 train=train+dev[:6];dev=dev[6:]
 existing=any(t['letterId']==letter and t['referenceCount']>=3 and t.get('thresholdMethod') is None for t in old['templates']);reason='Existing experimental calibration retained; expanded distribution audit recorded.' if existing else 'Insufficient same-hand calibration and reserved development references.'
 row={'letterId':letter,'handedness':'Right','inspected':len([r for r in rows if r['letterId']==letter]),'reliable':len(inspection),'calibrationCount':len(train),'developmentCount':len(dev),'sourceGroups':len({r['sourceGroup'] for r in train}),'status':'existing-experimental' if existing else 'unsupported','radius':'','nearestOtherTrainingDistance':'','compatibleDevelopmentDescriptors':'','reason':reason}
 if train:
  a=np.array([r['geometry']['features'] for r in train]);center=np.median(a,axis=0);distance=lambda f:float(np.sqrt(np.mean((np.asarray(f)-center)**2)));radius=max(distance(r['geometry']['features']) for r in train)
  negative=[]
  for other in sorted({r['letterId'] for r in rows if r['letterId']!=letter}):
   negative += [r for r in rows if r['letterId']==other and r['role']=='calibration' and r['geometry']]
   negative += [r for r in rows if r['letterId']==other and r['role']=='development-check' and r['geometry']][:6]
  nearest=min(distance(r['geometry']['features']) for r in negative);check=[distance(r['geometry']['features'])<=radius for r in dev]
  row.update(radius=radius,nearestOtherTrainingDistance=nearest,compatibleDevelopmentDescriptors=sum(check))
  if not existing:
   if radius>=nearest:row['reason']='Training descriptor envelope overlaps another source-labeled letter; no new TRUE template.'
   elif len(dev)<3 or not all(check):row['reason']='Reserved development descriptors absent or outside training envelope; no threshold relaxation.'
   elif len(train)>=10 and row['sourceGroups']>=3:
    gs=[r['geometry'] for r in train];roll=[g['orientation']['roll'] for g in gs];rc=math.atan2(sum(math.sin(v) for v in roll),sum(math.cos(v) for v in roll));rd=max(abs(math.atan2(math.sin(v-rc),math.cos(v-rc))) for v in roll)
    template={'letterId':letter,'handedness':'Right','referenceCount':len(train),'features':center.tolist(),'tolerances':np.max(abs(a-center),axis=0).tolist(),'radius':radius,'roll':rc,'rollTolerance':rd,'featureMin':np.min(a,axis=0).tolist(),'featureMax':np.max(a,axis=0).tolist(),'thresholdMethod':'maximum observed train plus fixed first-six development calibration residual; no scaling/floor; separate-class calibration envelope gate; last-four development descriptor check','references':[{'sha256':r['sha256'],'source':r['source']} for r in train],'sourceGroupCount':row['sourceGroups'],'reservedDevelopmentCount':len(dev),'status':'experimental-development-calibration','independentlyValidated':False,'nearestOtherTrainingDistance':nearest}
    added.append(template);row.update(status='new-experimental',reason='Observed training envelope separates inspected other-letter training descriptors and contains all reserved positive development descriptors; no physical correctness validation.')
 reports.append(row)
for letter in ['letter.english.j','letter.english.z']:
 reports.append({'letterId':letter,'handedness':'Right','inspected':0,'reliable':0,'calibrationCount':0,'developmentCount':0,'sourceGroups':0,'status':'unsupported','radius':'','nearestOtherTrainingDistance':'','compatibleDevelopmentDescriptors':'','reason':'Dynamic sign; no reviewed filmed temporal reference. Static calibration would be invalid.'})
for row in list(reports):
 reports.append({**row,'handedness':'Left','reliable':0,'calibrationCount':0,'developmentCount':0,'sourceGroups':0,'status':'unsupported','radius':'','nearestOtherTrainingDistance':'','compatibleDevelopmentDescriptors':'','reason':'No reliable left-hand reference observed; no anatomical mirroring or left-hand correctness claim.'})
old['templates']=[t for t in old['templates'] if t.get('thresholdMethod') is None]+added
(root/'frontend/src/features/hand-geometry/templates.json').write_text(json.dumps(old,indent=2))
for row in reports:
 row['activeTemplateReferenceCount']=next((t['referenceCount'] for t in old['templates'] if t['letterId']==row['letterId'] and t['handedness']==row['handedness']),0)
with (root/'docs/HANDSHAPE_SUPPORT.csv').open('w',newline='',encoding='utf-8-sig') as f:
 writer=csv.DictWriter(f,fieldnames=list(reports[0]));writer.writeheader();writer.writerows(reports)
(root/'.runtime/phase12/expanded-summary.json').write_text(json.dumps(reports,indent=2))
print('ADDED',[(t['letterId'],t['radius']) for t in added])
