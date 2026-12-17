"""Restore a verified research archive into an empty directory, never over active work."""
import argparse,csv,hashlib,zipfile
from pathlib import Path,PurePosixPath

def restore(archive:Path,manifest:Path,destination:Path):
 destination=destination.resolve()
 if destination.exists() and any(destination.iterdir()):raise ValueError('Destination must be empty; active files are never overwritten')
 rows=list(csv.DictReader(manifest.open(encoding='utf-8-sig',newline='')))
 with zipfile.ZipFile(archive) as z:
  assert len({r['path'] for r in rows})==len(rows),'Duplicate manifest paths'
  for row in rows:
   rel=PurePosixPath(row['path']);target=(destination/rel).resolve()
   if rel.is_absolute() or '..' in rel.parts or not target.is_relative_to(destination) or '\\' in row['path'] or ':' in row['path']:raise ValueError('Unsafe archive path')
   info=z.getinfo(row['path'])
   if info.file_size!=int(row['bytes']):raise ValueError('Size mismatch')
   with z.open(info) as stream:
    if hashlib.file_digest(stream,'sha256').hexdigest()!=row['sha256']:raise ValueError('SHA-256 mismatch: '+row['path'])
  destination.mkdir(parents=True,exist_ok=True)
  for row in rows:
   target=destination/row['path'];target.parent.mkdir(parents=True,exist_ok=True)
   with z.open(row['path']) as source,target.open('xb') as output:
    import shutil
    shutil.copyfileobj(source,output)
 print(f"Restored and verified {len(rows)} files; no existing work overwritten")
if __name__=='__main__':
 parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--archive',type=Path,required=True);parser.add_argument('--manifest',type=Path,required=True);parser.add_argument('--destination',type=Path,required=True);a=parser.parse_args();restore(a.archive,a.manifest,a.destination)
