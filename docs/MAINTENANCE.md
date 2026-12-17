# Repository maintenance and recovery

The active tree contains application code, essential docs, selected illustrations and reusable research utilities. Historical datasets/runs/reports and old UI deliverables are archived outside Git, not destroyed. Active interpreters and installed dependencies stay in place for local servers but are ignored by Git.

Before any historical move, a source snapshot and a per-file SHA-256 checked ZIP are created outside the project. The external review directory records full before/after inventories, a cleanup manifest, move map, archive digest and original-research integrity results. Machine-specific archive paths intentionally remain outside the proposed public tree.

Recovery into a new empty folder:

```powershell
.\.venv\Scripts\python.exe -B tools/restore_archive.py --archive <archive-root>/historical-files.zip --manifest <archive-root>/review/cleanup-manifest.csv --destination <empty-recovery-folder>
.\.venv\Scripts\python.exe -B tools/verify_integrity.py --original-root <empty-recovery-folder>
```

The restoration tool validates every path, size and SHA-256 before writing; it rejects nonempty destinations and never overwrites active work. The external `payload/` is also a direct preserved tree, including inactive dependency environments not traversed by the ZIP backup. Those environments may contain absolute interpreter paths; reinstall dependencies rather than assuming relocated environments run unchanged. Do not follow or remove external junction targets.

The source-before ZIP is a separate snapshot of pre-redesign source/docs. Keep both archive manifests. Archive storage is not a substitute for an independent second backup.

Git preparation does not commit, push, deploy or rewrite history. Review the exact proposed-file manifest and secret scan before publication. Private model/chart/fixture files are excluded; the absence of a scanner finding is not proof no secret can exist. Dependency licenses, software licensing and curriculum permissions still require owner review.
