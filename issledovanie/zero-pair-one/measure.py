"""Измерения для второго опыта. Python 3, Pillow. Чтение без изменения снимка."""
from collections import Counter
from pathlib import Path
from PIL import Image
import json

here = Path(__file__).parent
screen = Image.open(here / 'reference.png').convert('RGB')
names = ['plain160','void160','erase160','both160','corners160']
fields = [Image.open(here / 'frames' / (name+'.png')).convert('RGB') for name in names]
field = fields[3]
palette = {'21627e','e1f2ec','d44e4e','ffe184','000000'}
visible, matched = Counter(), Counter()
for y in range(511):
    for x in range(screen.width-347):
        pixel = screen.getpixel((347+x,32+y))
        key = bytes(pixel).hex()
        if key in palette:
            visible[key] += 1
            if pixel == field.getpixel((x,y)):
                matched[key] += 1
baseline = fields[0].tobytes()
gold = bytes.fromhex('ffe184')
changes = {}
for name, sample in zip(names, fields):
    b = sample.tobytes()
    diff = [(baseline[i:i+3], b[i:i+3]) for i in range(0,len(b),3) if baseline[i:i+3]!=b[i:i+3]]
    changes[name] = dict(colours=len(diff), gold=sum((a==gold)!=(c==gold) for a,c in diff))
report = dict(offset=[347,32],visible=visible,matched=matched,changes=changes)
(here/'measurement.json').write_text(json.dumps(report,indent=2)+'\n',encoding='utf8')
print(report)
