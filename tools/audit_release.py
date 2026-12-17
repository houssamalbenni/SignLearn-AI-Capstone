"""Inventory and scan exact proposed Git contents. Does not stage, commit, push or rewrite history."""
import argparse,subprocess,json,hashlib,re,csv,os
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]

def git(*args):
 return subprocess.run(['git',*args],cwd=ROOT,capture_output=True,check=True).stdout

def main(out):
 out.mkdir(parents=True,exist_ok=True)
 files=sorted(set(p for p in git('ls-files','--cached','--others','--exclude-standard','-z').decode('utf-8').split('\0') if p))
 rules={'private_key':r'-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----','aws_key':r'\bAKIA[A-Z0-9]{16}\b','github_token':r'\bgh[pousr]_[A-Za-z0-9]{30,}\b','openai_token':r'\bsk-(?:proj-)?[A-Za-z0-9_-]{35,}\b','credential_literal':r'''(?i)(?:api[_-]?key|client[_-]?secret|password|access[_-]?token)\s*[:=]\s*["'][^"'\s<>]{12,}["']''','machine_path':r'(?i)(?:[A-Z]:[/\\]+Users[/\\]+[A-Za-z0-9_.-]+[/\\]|/Users/[A-Za-z0-9_.-]+/)'}
 findings=[];rows=[]
 for name in files:
  p=ROOT/name;raw=p.read_bytes();rows.append({'path':name,'bytes':len(raw),'sha256':hashlib.sha256(raw).hexdigest()})
  if b'\0' in raw[:8000]:continue
  text=raw.decode('utf-8-sig',errors='replace')
  for rule,pattern in rules.items():
   for match in re.finditer(pattern,text):
    # Scanner regex patterns are code, not actual credentials/machine paths.
    findings.append({'path':name,'rule':rule,'line':text[:match.start()].count('\n')+1})
 commits=git('rev-list','--all').decode().splitlines();history_findings=[]
 for commit in commits:
  text=git('show','--format=','--no-ext-diff',commit).decode(errors='replace')
  for rule,pattern in rules.items():
   if re.search(pattern,text):history_findings.append({'commit':commit,'rule':rule})
 report={'proposed_files':len(rows),'proposed_bytes':sum(r['bytes'] for r in rows),'largest':sorted(rows,key=lambda r:r['bytes'],reverse=True)[:15],'tracked_files':len([x for x in git('ls-files','-z').split(b'\0') if x]),'commits_scanned':len(commits),'findings':findings,'history_findings':history_findings,'scope':'Dedicated project repository. Ancestor repository/history untouched. Pattern scan is not a guarantee of absence.'}
 (out/'proposed-git-manifest.json').write_text(json.dumps(rows,indent=2));(out/'secret-scan.json').write_text(json.dumps(report,indent=2));(out/'git-status.txt').write_bytes(git('status','--short'));print(json.dumps(report,indent=2))
if __name__=='__main__':
 p=argparse.ArgumentParser(description=__doc__);p.add_argument('--output',type=Path,required=True);a=p.parse_args();main(a.output.resolve())
