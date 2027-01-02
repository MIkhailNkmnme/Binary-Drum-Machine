"""Reassemble either or both films next to manifest.json, validating each part."""
import json, hashlib
from pathlib import Path
root=Path(__file__).resolve().parent
for name,record in json.loads((root/'manifest.json').read_text(encoding='utf8')).items():
    assert name in ('Zerkalius-729-A-B.mp4','Zerkalius-729-XOR-AB.mp4')
    parts=record['parts']
    if not all((root/p['name']).is_file() for p in parts):
        print('Missing parts, skipped',name)
        continue
    target=root/name
    if target.exists():
        with target.open('rb') as f:
            assert hashlib.file_digest(f,'sha256').hexdigest()==record['sha256']
        print('Already complete',name)
        continue
    temp=root/(name+'.assembling')
    full=hashlib.sha256()
    with temp.open('xb') as out:
        for i,p in enumerate(parts,1):
            assert p['name']==f'{name}.{i:03}'
            data=(root/p['name']).read_bytes()
            assert len(data)==p['size'] and hashlib.sha256(data).hexdigest()==p['sha256']
            full.update(data)
            out.write(data)
    assert full.hexdigest()==record['sha256']
    temp.rename(target)
    print('Verified',name)
