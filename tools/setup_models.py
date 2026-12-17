"""Verify/provision private runtime files. Never downloads or deserializes checkpoints."""
import argparse,hashlib,json,shutil
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
def digest(path):
 with path.open('rb') as stream:return hashlib.file_digest(stream,'sha256').hexdigest()
def setup(bundle=None):
 models=json.loads((ROOT/'models/manifest.json').read_text(encoding='utf-8'))
 files=models+json.loads((ROOT/'content_candidates/private-assets.json').read_text(encoding='utf-8'))
 for row in files:
  rel=Path(row['path']);target=(ROOT/rel).resolve()
  if not target.is_relative_to(ROOT) or rel.is_absolute():raise ValueError('Unsafe runtime path')
  if not target.exists():
   if bundle is None:raise FileNotFoundError(f"Missing {rel}. Supply an authorized offline bundle with --bundle.")
   source=(bundle/rel).resolve()
   if not source.is_relative_to(bundle) or digest(source)!=row['sha256']:raise ValueError('Bundle integrity mismatch: '+str(rel))
   target.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(source,target)
  if digest(target)!=row['sha256']:raise ValueError('Runtime identity mismatch: '+str(rel))
 return len(files)
if __name__=='__main__':
 p=argparse.ArgumentParser(description=__doc__);p.add_argument('--bundle',type=Path);args=p.parse_args();print(json.dumps({'verified_files':setup(args.bundle.resolve() if args.bundle else None)}))
