"""N512 · fold / 2+2 / flips 9 / swap 0. Palette indices encode the original field."""
from pathlib import Path
import json, sys, subprocess as sp
import numpy as np
from PIL import Image
here=Path(__file__).resolve().parent
src=here.parents[2]/'issledovanie/romb-down-256'
dest=Path(sys.argv[1])
frames=json.loads((src/'cycle512.json').read_text())['shots']
# Invert fold.js sourceAt, then two.js unpack at the same (u,v).
y,x=np.indices((511,511))-255
inside=abs(x)+abs(y)<=255
dx=x[inside];dy=y[inside]
swap=False  # The side swap button is off in the captured view.
dx=np.where(swap,-dx,dx);dy=np.where(swap,-dy,dy)
q=np.where(dy<=0,np.where(dx<=0,0,1),np.where(dx<=0,3,2))
u=np.where(dx>0,dx-1,-dx)
v=np.where(dy>0,dy-1,-dy)
flip=(9 & (1<<q))!=0
u,v=np.where(flip,v,u),np.where(flip,u,v)
k=(q>=2).astype(int)
u=np.where(dx>0,255-k-u,u)
v=np.where(dx>0,255-k-v,v)
sx=u+v+k
sy=255+v-u
regions=[(x<=0)&(y<=0),(x>0)&(y<=0),(x>0)&(y>0),(x<=0)&(y>0)]
previous=np.zeros_like(x,bool)
events=[]
for i,frame in enumerate(frames,1):
    name=f'romb-{i:05}-f{frame}.png'
    with Image.open(src/'n512/shots'/name) as im:
        if im.mode!='P':raise ValueError('Expected the indexed output of color.py')
        palette=np.array(im.getpalette(),dtype=np.uint8).reshape(-1,3)
        a=np.full((511,511),5,dtype=np.uint8)
        a[inside]=np.asarray(im)[sy,sx]
    # Indices 1,2,3 all mean bit 1 irrespective of the number of neighbours.
    bits=(a>=1)&(a<=3)
    born=bits&~previous
    waves=[int(np.count_nonzero(r&born)) for r in regions]
    rings=[int(born[(abs(x)+abs(y))//32==j].sum()) for j in range(8)]
    score=int((a[255,1:-1]==a[256,1:-1]).sum()+(a[1:-1,255]==a[1:-1,256]).sum())
    events.append(dict(shot=i,frame=frame,ones=int(bits.sum()),quarters=waves,rings=rings,axes=score))
    previous=bits
    palette[5]=[4,11,19]
    image=Image.fromarray(palette[a])
    image.save(dest/f'{i:03}.png',compress_level=1)
    if i==238:
        print(events[-1],flush=True)
        for width,height,mul,file in [(1920,1080,2,here/'preview.png'),(3840,2160,4,dest/'cover.png')]:
            cover=Image.new('RGB',(width,height),(4,11,19))
            edge=511*mul
            cover.paste(image.resize((edge,edge),Image.Resampling.NEAREST),((width-edge)//2,(height-edge)//2))
            cover.save(file)
(here/'events.json').write_text(json.dumps(events,ensure_ascii=False,indent=1)+'\n',encoding='utf8')
sp.run(['ffmpeg','-nostdin','-v','error','-y','-framerate','2','-start_number','1','-i',str(dest/'%03d.png'),
        '-vf','scale=2044:2044:flags=neighbor:out_color_matrix=bt709:out_range=tv,format=yuv420p,pad=3840:2160:898:58:color=0x040b13,fps=24',
        '-color_range','tv','-colorspace','bt709','-color_trc','bt709','-color_primaries','bt709',
        '-c:v','h264_nvenc','-preset','p6','-rc','vbr','-cq','14','-b:v','0','-g','48','-bf','3','-an',str(dest/'visual.mp4')],check=True)
print('visual stream finished')
