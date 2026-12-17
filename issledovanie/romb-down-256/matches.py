from pathlib import Path
from PIL import Image
import numpy as np
from itertools import combinations
import json
root=Path(__file__).resolve().parent
for base in [root,root/'n512']:
    totals=[0,0,0,0]
    results=[]
    for i,file in enumerate(sorted((base/'shots').glob('*.png')),1):
        with Image.open(file) as im:
            a=np.asarray(im)
            blank=im.info['transparency']
        table=[]
        for j in range(16):
            x=(j//4)%2 + 2*(j%2)
            y=(j//8) + 2*((j%4)//2)
            sub=a[y::4,x::4]
            table.append((str(j//4+1)+'-'+str(j%4+1),sub,np.where(sub==blank,-1,sub>0)))
        flags=[0]*4
        pairs=[]
        for (k,u,b),(m,v,d) in combinations(table,2):
            if b.shape!=d.shape or not np.array_equal(b,d):continue
            rgb=np.array_equal(u,v)
            flags[0]=1
            flags[1]|=rgb
            flags[2]|=np.any(b==1)
            flags[3]|=rgb and np.any(b==1)
            pairs.append(dict(phases=[k,m],width=u.shape[1],height=u.shape[0],colors=bool(rgb),ones=int((b==1).sum())))
        results.append(dict(shot=i,frame=int(file.stem.split('-f')[-1]),pairs=pairs))
        totals=[int(x+y) for x,y in zip(totals,flags)]
    assert totals==([256,1,256,1] if base.name=='n512' else [64]*4)
    (base/'matches.json').write_text(json.dumps(results,indent=2)+'\n',encoding='utf8')
    print(base.name,totals)
