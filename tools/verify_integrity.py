"""Runtime/research identity checks without loading models or reading dataset images."""
import argparse,hashlib,json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
def sha(p):
 with p.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
def main():
 p=argparse.ArgumentParser();p.add_argument('--original-root',type=Path,help='Restored archive root containing team_package/');a=p.parse_args()
 rows=json.loads((ROOT/'models/manifest.json').read_text());report={'models':[{'path':r['path'],'unchanged':sha(ROOT/r['path'])==r['sha256']} for r in rows]}
 if a.original_root:
  original=json.loads((ROOT/'research/original-research-sha256.json').read_text());report['original']=[{'path':r['path'],'unchanged':sha(a.original_root/r['path'])==r['expected']} for r in original]
 assert all(r['unchanged'] for rows in report.values() for r in rows);print(json.dumps(report,indent=2))
if __name__=='__main__':main()
