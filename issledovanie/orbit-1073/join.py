import hashlib, json
from pathlib import Path
root = Path(__file__).resolve().parent
manifest = json.loads((root / 'manifest.json').read_text(encoding='utf8'))
for name in ('orbit-1.mp4','orbit-2.mp4','mobile-1.mp4','mobile-2.mp4'):
    movie = manifest[name]
    parts = movie['parts']
    paths = [root / f'{name}.part-{i+1:02}' for i in range(len(parts))]
    if not parts or not all(p.is_file() for p in paths) or (root / name).exists():
        print('Skip', name)
        continue
    total = hashlib.sha256()
    tmp = root / (name+'.joining')
    with tmp.open('xb') as out:
        for path, (_, expected) in zip(paths, parts):
            digest = hashlib.sha256()
            with path.open('rb') as src:
                while block := src.read(1024**2):
                    out.write(block)
                    digest.update(block)
                    total.update(block)
            if digest.hexdigest() != expected:
                raise ValueError(path.name)
    if total.hexdigest() != movie['sha256']:
        raise ValueError(name)
    tmp.rename(root / name)
    print('OK', name)
