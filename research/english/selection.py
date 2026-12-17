"""Source-diversity sampler retained from the original English research code."""
import random,collections
STATIC="ABCDEFGHIKLMNOPQRSTUVWXY"
SEED=11302
def select(rows,target,excluded=()):
 selected=[];rng=random.Random(SEED)
 for letter in STATIC:
  candidates=sorted([r for r in rows if r['label']==letter and r['id'] not in excluded],key=lambda r:r['id'])
  rng.shuffle(candidates);buckets=collections.defaultdict(list)
  for row in candidates:buckets[row['participant_id']].append(row)
  chosen=[];seen=set()
  # Globally exhaust distinct measured near-components, then balance source tokens.
  while len(chosen)<min(target,len(candidates)):
   unseen=any(any(r['origin_group'] not in seen for r in group) for group in buckets.values())
   progressed=False
   for token,group in sorted(buckets.items()):
    idx=next((i for i,r in enumerate(group) if not unseen or r['origin_group'] not in seen),None)
    if idx is None:continue
    r=group.pop(idx);chosen.append(r);seen.add(r['origin_group']);progressed=True
    if len(chosen)==min(target,len(candidates)):break
   if not progressed:raise ValueError('Selection failed to progress')
  selected.extend(chosen)
 return selected
