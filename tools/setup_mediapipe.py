"""Provision pinned local MediaPipe SDK assets and an explicitly requested official model.
No camera, sign checkpoint, training data or production configuration is changed.
"""
import argparse
import hashlib
import json
from pathlib import Path
import shutil
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
DEST = ROOT / 'frontend/public/mediapipe'
URL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task'
SHA = 'fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1'
SIZE = 7819105

def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--download-model', action='store_true', help='Explicitly download the Google hand landmark model (7.8 MB).')
    parser.add_argument('--model-source', type=Path, help='Alternatively copy an authorized local model with the expected identity.')
    parser.add_argument('--verify-only', action='store_true')
    args = parser.parse_args()
    manifest = json.loads((DEST / 'runtime-manifest.json').read_text(encoding='utf-8-sig'))
    if not args.verify_only:
        sdk = ROOT / 'frontend/node_modules/@mediapipe/tasks-vision'
        package = json.loads((sdk / 'package.json').read_text(encoding='utf-8-sig'))
        if package['version'] != manifest['version']:
            raise SystemExit('SDK version mismatch; run npm --prefix frontend ci.')
        (DEST / 'wasm').mkdir(parents=True, exist_ok=True)
        for item in manifest['files']:
            name = item['path']
            if name == 'vision_bundle.js':
                source = sdk / 'vision_bundle.cjs'
            elif name.startswith('wasm/'):
                source = sdk / name
            else:
                continue
            if digest(source) != item['sha256']:
                raise SystemExit('SDK identity mismatch: ' + name)
            shutil.copy2(source, DEST / name)
        target = DEST / 'hand_landmarker.task'
        if args.model_source:
            if args.model_source.stat().st_size != SIZE or digest(args.model_source) != SHA:
                raise SystemExit('Local model identity mismatch.')
            if args.model_source.resolve() != target.resolve():
                shutil.copy2(args.model_source, target)
        elif args.download_model and not target.exists():
            with urllib.request.urlopen(URL, timeout=60) as response:
                data = response.read(SIZE + 1)
            if len(data) != SIZE or hashlib.sha256(data).hexdigest() != SHA:
                raise SystemExit('Official model identity mismatch; nothing saved.')
            target.write_bytes(data)
    for item in manifest['files']:
        # Documentation can evolve; verify executable SDK, worker and model identities.
        if item['path'] in ['README.md', 'LICENSE.apache-2.0.txt']:
            continue
        path = DEST / item['path']
        if not path.exists():
            raise SystemExit('Missing ' + item['path'] + '. Run npm ci, then this tool with --download-model or --model-source.')
        if digest(path) != item['sha256']:
            raise SystemExit('Runtime identity mismatch: ' + item['path'])
    print('MediaPipe worker, pinned SDK and hand model identities verified. No camera activated.')

if __name__ == '__main__':
    main()
