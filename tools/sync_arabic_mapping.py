"""Regenerate the mentor CSV and educational lexical links from the central mapping.

Does not approve educational content or modify checkpoints/research.
"""
import csv,json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
source=ROOT/'frontend/src/content/mappings/arabic-classes.json'
rows=json.loads(source.read_text(encoding='utf-8-sig'))['classes']
assert [r['modelClassId'] for r in rows]==list(range(32))
assert len({r['educationalLetterId'] for r in rows if r['supported']})==28
catalog_path=ROOT/'frontend/src/content/mappings/arabic-model-mapping.json'
catalog=json.loads(catalog_path.read_text(encoding='utf-8'))
for mapping in catalog['mappings']:
    row=next(r for r in rows if r['educationalLetterId']==mapping['letterId'])
    assert mapping['status']!='verified','Do not overwrite future reviewed approvals'
    mapping.update(classes=[{'classId':row['modelClassId'],'className':row['originalClassName']}],status='proposed',evidenceSource=row['evidence'],recognitionAvailable=False)
catalog_path.write_text(json.dumps(catalog,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
with (ROOT/'docs/ARABIC_CLASS_MAPPING.csv').open('w',newline='',encoding='utf-8-sig') as stream:
    writer=csv.DictWriter(stream,fieldnames=rows[0].keys());writer.writeheader();writer.writerows(rows)
print('Synchronized 32 taxonomy rows and 56 unapproved lexical associations.')
