"""Recursive file inventory. Junction targets are reported separately and never followed by default."""
import argparse,os,json,csv,subprocess
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
def inventory(output,follow_junctions=False):
 rows=[];links=[];roots={}
 tracked=set(subprocess.check_output(['git','ls-files','-z'],cwd=ROOT).decode().split('\0'))
 for base,dirs,names in os.walk(ROOT,followlinks=False):
  kept=[]
  for name in dirs:
   p=Path(base)/name
   if p.is_symlink() or p.is_junction():
    links.append({'path':p.relative_to(ROOT).as_posix(),'target':str(p.resolve())})
    if not follow_junctions:continue
   kept.append(name)
  dirs[:]=kept
  for name in names:
   p=Path(base)/name
   try:size=p.stat().st_size
   except OSError:continue
   rel=p.relative_to(ROOT).as_posix();parts=set(p.relative_to(ROOT).parts);top=rel.split('/')[0]
   runtime=rel.startswith(('frontend/src/','backend/app/','backend/resources/','assets/','content_candidates/','models/'))
   testing=bool({'tests','e2e'}&parts);research=top=='research';generated=bool({'.venv','.tools','node_modules','__pycache__','.pytest_cache','.git','dist','test-results','results'}&parts) or p.suffix in {'.pyc','.log'}
   purpose='Active dependency/interpreter or generated output' if generated else 'Protected historical evidence pending external move' if top=='validation' else 'Research reproducibility' if research else 'Application runtime' if runtime else 'Testing' if testing else 'Documentation' if top=='docs' else 'Development/configuration'
   row={'path':rel,'bytes':size,'purpose':purpose,'runtime_dependency':runtime,'build_dependency':top=='frontend','test_dependency':testing,'research_reproducibility':research,'git_status':'tracked' if rel in tracked else 'untracked_or_ignored','cleanup_recommendation':'Retain active installed dependencies; ignore in Git' if generated else 'Pending external archive move' if top=='validation' or rel.startswith('scripts/maintenance/') else 'Keep'};rows.append(row)
   group=roots.setdefault(top,{'files':0,'bytes':0});group['files']+=1;group['bytes']+=size
 paths='\0'.join(r['path'] for r in rows)+'\0';ignored=set(subprocess.run(['git','check-ignore','--stdin','-z'],cwd=ROOT,input=paths.encode(),capture_output=True).stdout.decode().split('\0'))
 for r in rows:
  if r['path'] in ignored:r['git_status']='ignored'
 output.mkdir(parents=True,exist_ok=True)
 with (output/'inventory-after.csv').open('w',encoding='utf-8-sig',newline='') as f:
  writer=csv.DictWriter(f,fieldnames=list(rows[0]));writer.writeheader();writer.writerows(rows)
 summary={'files':len(rows),'bytes':sum(r['bytes'] for r in rows),'roots':roots,'junctions':links,'junction_targets_followed':follow_junctions,'largest':sorted(rows,key=lambda r:r['bytes'],reverse=True)[:15]};(output/'inventory-after.json').write_text(json.dumps(summary,indent=2));print(json.dumps({'files':summary['files'],'bytes':summary['bytes'],'junctions':len(links)}))
if __name__=='__main__':
 p=argparse.ArgumentParser(description=__doc__);p.add_argument('--output',type=Path,required=True);p.add_argument('--include-junction-targets',action='store_true');a=p.parse_args();inventory(a.output,a.include_junction_targets)
