from pathlib import Path
import json,sys,subprocess as sp
from PIL import Image
import numpy as np
here=Path(__file__).resolve().parent
out=Path(sys.argv[1]).resolve()
out.mkdir(exist_ok=True,parents=True)
src=here.parents[2]/'issledovanie/romb-down-256'
sp.run(['node',str(here/'map.cjs'),str(out)],check=True)
table=json.loads((out/'tiles.json').read_text())
w,h,l,t=[table[k] for k in ('w','h','l','t')]
square=np.fromfile(out/'map.i32',dtype='<i4').reshape(511,511)
phases=np.fromfile(out/'phase.u32',dtype='<u4').reshape(h,w)
lookup=square.ravel()[phases]
frames=json.loads((src/'cycle512.json').read_text())['shots']
history=[]
preview='--preview' in sys.argv
for i,frame in enumerate(frames,1):
    if preview and i!=6:continue
    with Image.open(src/'n512/shots'/f'romb-{i:05}-f{frame}.png') as im:
        if im.mode!='P':raise ValueError('Expected the palette from color.py')
        image=np.asarray(im).ravel()[lookup]
        pal=im.getpalette()[:15]+[4,11,19]
    a=image[t:t+511,l:l+511]
    axes=int((a[255,1:-1]==a[256,1:-1]).sum()+(a[1:-1,255]==a[1:-1,256]).sum())
    pairs=[(a[:,0],image[t:t+511,l-1]),(a[0,:],image[t-1,l:l+511]),
           (a[:,-1],image[t:t+511,l+511]),(a[-1,:],image[t+511,l:l+511])]
    seams=[int((x==y).sum()) for x,y in pairs]
    bits=sum(int(((x>0)==(y>0)).sum()) for x,y in pairs)
    history.append(dict(shot=i,frame=frame,axes=axes,seams=seams,colors=sum(seams),bits=bits))
    if i==6:
        print(history[-1],flush=True)
        if (axes,seams,bits)!=(871,[236,311,244,316],1201):raise ValueError('Different view from the selected construction')
    # Render two independent 4K frames, preserving every source cell.
    for n,step,colors in [(4,2,pal),(16,4,list(bytes.fromhex('100a21 9a68ff f05bc5 ffabbf 281441 090616')))]:
        folder=out/str(n)
        folder.mkdir(exist_ok=True)
        canvas=Image.new('P',(3840,2160),5)
        canvas.putpalette(colors)
        def put(a,x,y):
            ny,nx=a.shape
            tile=Image.frombytes('P',(nx,ny),a.tobytes())
            tile.putpalette(colors)
            canvas.paste(tile,(x,y))
        put(image,(3840-w)//2,(2160-h)//2)
        order=[0,1] if step==2 else [0,2,1,3]
        gap=8
        gutter=48
        left=(3840-w)//2-gutter-sum(len(range(bx,w,step)) for bx in order[:step//2])-gap*(step//2-1)
        right=(3840-w)//2+w+gutter
        y0=(2160-h-gap*(step-1))//2
        for by in order:
            x0=left
            for col,bx in enumerate(order):
                if col==step//2:x0=right
                a=image[by::step,bx::step]
                put(a,x0,y0)
                x0+=a.shape[1]+gap
            y0+=a.shape[0]+gap
        canvas.save(folder/f'{i:03}.png',bits=4,compress_level=3)
        if i==6:
            canvas.save(here/f'full-{n}.png',bits=4)
            canvas.convert('RGB').resize((1920,1080),Image.Resampling.LANCZOS).save(here/f'view-{n}.png')
    if preview:sys.exit(0)
    if i%64==0:print('Shots',i,flush=True)
(here/'frames.json').write_text(json.dumps(history,indent=1)+chr(10),encoding='utf8')
