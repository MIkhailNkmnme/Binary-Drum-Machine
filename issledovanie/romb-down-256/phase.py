"""Для каждого N делим снимки на фазы как phaseGrid в Плеере. Сохраняем без пересчёта цвета."""
from pathlib import Path
import io,zipfile
import numpy as np
from PIL import Image, GifImagePlugin
from contextlib import ExitStack

import json,math
from itertools import product
# Геометрия diamondPositioner и phaseGrid на квадратном поле Плеера.
def layout(n,depth):
    radii=[math.ceil(n/2**(level+1))+3 for level in range(depth+1)]
    reach=radii[-1]
    hw=hh=reach
    moves={}
    for i in range(depth,0,-1):
        distance=radii[i-1]+reach
        dx=min(distance-hh,max(hw,(distance+hh-hw+1)//2)) if i==1 else distance//2
        dy=distance-dx
        moves[i]=(dx,dy)
        hw+=dx
        hh+=dy
        reach+=distance
    size=max(hw,hh)+1
    tiles=[]
    for k in range(depth+1):
        for path in product((1,2,3,4),repeat=k):
            x=y=size
            dx=dy=0
            for j,a in enumerate(path):
                sx,sy=moves[j+1]
                x+=sx if a%2==0 else -sx
                y+=sy if a>2 else -sy
                dx+=((a-1)%2)<<j
                dy+=((a-1)//2)<<j
            step=2**k
            w=math.ceil((n-dx)/step)
            h=math.ceil((n-dy)/step)
            tiles.append(dict(path=path,left=x-w//2,top=y-h//2,w=w,h=h,x=x,y=y,r=radii[k]-1,dx=dx,dy=dy,step=step))
    return dict(side=size*2+1,tiles=tiles)

def extract(data,positions,empty):
    grid=np.full((positions['side'],)*2,empty,dtype='uint8')
    recovered={}
    parts={}
    for t in positions['tiles']:
        step=t['step']
        dx,dy=t['dx'],t['dy']
        pixels=data[dy::step,dx::step]
        h,w=pixels.shape
        i,j=t['top'],t['left']
        dest=grid[i:i+h,j:j+w]
        mask=pixels!=empty
        assert not np.any((dest!=empty)&mask)
        dest[mask]=pixels[mask]
        # Тонкая граница снаружи данных.
        r=t['r']
        u=np.arange(-r,r+1)
        for sign in (-1,1):
            y=t['y']+sign*(r-abs(u))
            x=t['x']+u
            assert np.all((grid[y,x]==empty)|(grid[y,x]==6))
            grid[y,x]=6
        if step>1:
            recovered.setdefault(step,np.full_like(data,empty))[dy::step,dx::step]=pixels
            if step==positions['tiles'][-1]['step']:
                parts['-'.join(map(str,t['path']))]=pixels
    for rec in recovered.values():assert np.array_equal(data,rec)
    return grid,parts

def generate(base,k):
    shots=sorted((base/'shots').glob('romb-*.png'))
    with Image.open(shots[0]) as src:positions=layout(src.width,{2:1,4:2}[k])
    stem=base/f'phases-{k*k}'
    with zipfile.ZipFile(stem.with_suffix('.zip'),'w') as z, stem.with_suffix('.gif').open('wb') as g:
        for idx,path in enumerate(shots):
            with Image.open(path) as source:
                empty=source.info['transparency']
                palette=(source.getpalette()+[0]*24)[:18]+[64,100,117,0,0,0]
                grid,parts=extract(np.asarray(source),positions,empty)
                def indexed(a):
                    im=Image.frombytes('P',(a.shape[1],a.shape[0]),a.tobytes())
                    im.putpalette(palette)
                    im.info['transparency']=empty
                    return im
                im=indexed(grid)
                if not idx:g.writelines(GifImagePlugin.getheader(im,info={'loop':0,'transparency':empty,'optimize':False})[0])
                g.writelines(GifImagePlugin.getdata(im,duration=200,disposal=2,transparency=empty))
                for name,a in parts.items():
                    buf=io.BytesIO()
                    indexed(a).save(buf,'PNG',bits=4,transparency=empty)
                    z.writestr(zipfile.ZipInfo(f'phase-{name}/'+path.name,(2026,12,18,0,0,0)),buf.getvalue())
        g.write(b';')
    with Image.open(stem.with_suffix('.gif')) as anim, zipfile.ZipFile(stem.with_suffix('.zip')) as z:
        assert len(z.namelist())==k*k*len(shots)
        for i,path in enumerate(shots):
            with Image.open(path) as source:
                grid,parts=extract(np.asarray(source),positions,empty)
                anim.seek(i)
                assert anim.info['duration']==200
                assert anim.convert('RGBA').tobytes()==indexed(grid).convert('RGBA').tobytes()
                for name,a in parts.items():
                    with Image.open(io.BytesIO(z.read(f'phase-{name}/'+path.name))) as photo:
                        assert np.array_equal(np.asarray(photo),a)
                        assert photo.convert('RGBA').tobytes()==indexed(a).convert('RGBA').tobytes()
        assert anim.n_frames==len(shots)
        print(stem.name,anim.n_frames,len(z.namelist()),'OK',flush=True)

if __name__=='__main__':
    root=Path(__file__).resolve().parent
    for folder in [root,root/'n512']:
        with Image.open(next((folder/'shots').glob('*.png'))) as src:n=src.width
        (folder/'layout.js').write_text('window.diamondLayouts='+json.dumps({2**d:layout(n,d) for d in range(3)},separators=(',',':'))+';\n',encoding='utf8')
        for k in [2,4]:generate(folder,k)
