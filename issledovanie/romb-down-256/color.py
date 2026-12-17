"""Цветной опыт N=512. Запустите python color.py <временный каталог> movie|export|join|shots."""
from pathlib import Path
from PIL import Image, GifImagePlugin as gif
import numpy as np
import sys, json, zipfile, io, subprocess, os, shutil
from concurrent.futures import ProcessPoolExecutor
base=Path(__file__).resolve().parent
out=base/'n512'
out.mkdir(exist_ok=True)
tmp=Path(sys.argv[1]).resolve()
r=json.loads((base/'cycle512.json').read_text())
N,P,start=r['side'],r['period'],r['start']
raw=np.memmap(tmp/'windows512.raw',mode='r',dtype='uint8',shape=(N+P//2,N,N))
half=P//2
delta=raw[half]^raw[0]
def lower(i):
    if i<half:return raw[N+i]
    return raw[N+i-half]^delta
def rows():
    a=raw[:half,0]
    return np.vstack((a,a^delta[0],a[:N]))

# Нули, единица с 0, 1, 2 соседями-единицами по горизонтали, пустота, прозрачность.
pal=[7,12,26,255,125,93,68,223,224,255,215,122,23,50,62,0,0,0,0,0,0,0,0,0]
yy,xx=np.indices((N,N))
outside=abs(yy-255)+abs(xx-255)>255
def paint(a):
    ones=np.equal(a,1).view('uint8')
    near=ones.copy()
    near[:,1:]+=ones[:,:-1]
    near[:,:-1]+=ones[:,1:]
    near*=ones
    near[a==255]=4
    return near
def indexed(a):
    im=Image.frombytes('P',(a.shape[1],a.shape[0]),a.tobytes())
    im.putpalette(pal)
    return im
def png(a,cut=False):
    f=io.BytesIO()
    indexed(a).save(f,'PNG',bits=4,compress_level=2,**({'transparency':5} if cut else {}))
    return f.getvalue()
def header(a):
    return gif.getheader(indexed(a),info={'loop':0,'transparency':5,'optimize':False})[0]
def shot(i):
    a=paint(past[i:i+N])
    a[outside]=5
    return a
def shots():
    global past
    past=rows()
    (out/'shots').mkdir(exist_ok=True)
    with zipfile.ZipFile(out/'shots.zip','w',compression=zipfile.ZIP_DEFLATED) as z,(out/'shots.gif').open('wb') as g:
        for k,i in enumerate(range(N,P,N),1):
            a=shot(i)
            if k==1:g.writelines(header(a))
            g.writelines(gif.getdata(indexed(a),duration=200,disposal=2,transparency=5))
            name='romb-%05d-f%d.png'%(k,start+i)
            data=png(a,True)
            (out/'shots'/name).write_bytes(data)
            z.writestr(zipfile.ZipInfo(name,(2026,12,18,0,0,0)),data,compress_type=zipfile.ZIP_DEFLATED)
        g.write(b';')
    above=raw[:N,0]
    (out/'poster.png').write_bytes(png(paint(np.vstack([above,raw[N]]))))
    (out/'preview.png').write_bytes(png(paint(raw[N])))
    (out/'trail.png').write_bytes(png(paint(past[N:])))
    for t in [start,*map(int,r['changed'])]:
        data=lower((t-start)%P)
        (out/f'f{t}.png').write_bytes(png(paint(data)))
        if t!=start:
            diff=Image.fromarray((data!=raw[N]).astype('uint8')*255)
            diff.save(out/f'diff{t}.png')
def movie():
    # В верхней половине кадра ровно 511 ранее пройденных строк.
    args=['ffmpeg','-hide_banner','-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s','512x1024','-r','50','-i','pipe:0',
          '-an','-c:v','h264_nvenc','-preset','p5','-rc','vbr','-cq','23','-b:v','0','-pix_fmt','yuv420p','-g','250','-bf','3','-movflags','+faststart',str(tmp/'double512.mp4')]
    margin=Image.new('P',(512,1024),4)
    margin.putpalette(pal)
    past=paint(rows())
    with subprocess.Popen(args,stdin=subprocess.PIPE) as enc:
        for i in range(P):
            margin.paste(indexed(past[i:i+N]),(0,1))
            margin.paste(indexed(paint(lower(i))),(0,1+N))
            enc.stdin.write(margin.convert('RGB').tobytes())
            if i%5000==4999:print('movie',i+1,flush=True)
        enc.stdin.close()
        if enc.wait():raise RuntimeError('ffmpeg')
def block(k):
    begin=k*4096
    end=min(P,begin+4096)
    last=paint(lower(begin-1)) if begin else None
    with (tmp/f'part{k}.bin').open('wb') as g,zipfile.ZipFile(tmp/f'frames{k:02d}.zip','w') as z:
        for i in range(begin,end):
            a=paint(lower(i))
            info=zipfile.ZipInfo('frame-%05d.png'%(start+i),(2026,12,18,0,0,0))
            z.writestr(info,png(a))
            if last is None:g.writelines(header(a))
            frame=a.copy()
            if last is not None:frame[a==last]=5
            g.writelines(gif.getdata(indexed(frame),duration=40,disposal=1,transparency=5))
            last=a
    print(k,begin,end,flush=True)
def join():
    with (tmp/'steps512.gif').open('wb') as g,zipfile.ZipFile(tmp/'steps512.zip','w') as z:
        for k in range(32):
            with (tmp/f'part{k}.bin').open('rb') as part:shutil.copyfileobj(part,g)
            with zipfile.ZipFile(tmp/f'frames{k:02d}.zip') as src:
                for info in src.infolist():
                    z.writestr(info,src.read(info))
        g.write(b';')
if __name__=='__main__':
    if sys.argv[2]=='export':
        with ProcessPoolExecutor(max_workers=4) as pool:list(pool.map(block,range(32)))
        join()
    else:{'join':join,'movie':movie,'shots':shots}[sys.argv[2]]()
