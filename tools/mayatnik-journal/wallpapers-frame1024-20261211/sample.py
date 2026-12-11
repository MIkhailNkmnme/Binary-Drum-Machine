"""One exact recolouring of ordinary frame 1024, before the full batch."""
from pathlib import Path
import json
import hashlib
import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
OUT = ROOT.parent / 'archive/renders/wallpapers-frame1024-20261211'
source = OUT / 'native-frame-1024.png'
palette = json.loads((HERE.parent / 'wallpapers-frame2048-20261211/results/recipes/pendulum-2048-001.json').read_text(encoding='utf8'))
palette['palette'].append({'source':'#ffe184','target':'#ffd159'})
native = np.array(Image.open(source).convert('RGBA'))
def rgb(color):
    return [int(color[i:i+2],16) for i in (1,3,5)]
mapped = native.copy()
covered = np.zeros(native.shape[:2], dtype=bool)
for color in palette['palette']:
    mask = np.all(native[:,:,:3] == rgb(color['source']), axis=2)
    color['count'] = int(mask.sum())
    mapped[mask,:3] = rgb(color['target'])
    covered |= mask
assert covered.all() and np.all(native[:,:,3] == 255)
expanded = np.repeat(np.repeat(mapped,4,axis=0),4,axis=1)
rgba = np.empty((2160,4096,4),dtype=np.uint8)
rgba[:] = rgb(palette['background'])+[255]
rgba[56:2104,2:4094] = expanded
target = OUT/'pendulum-1024-001.png'
if target.exists(): raise FileExistsError(target)
Image.fromarray(rgba).save(target)
decoded = np.array(Image.open(target).convert('RGBA'))
assert np.array_equal(rgba,decoded)
proof = {'frame':1024,'name':palette['name'],'size':[4096,2160],'scale':4,
    'padding':[2,56,2,56],'palette':palette['palette'],'file':target.name,
    'sha256':hashlib.sha256(target.read_bytes()).hexdigest(),'decodedEveryPixelExact':True,
    'sourcePngSha256':hashlib.sha256(source.read_bytes()).hexdigest()}
(HERE/'results/sample.json').write_text(json.dumps(proof,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
print(json.dumps(proof,ensure_ascii=False))
