from pathlib import Path
import numpy as np
from PIL import Image, GifImagePlugin as gif
import sys, io, zipfile, json, subprocess, os
base=Path(__file__).resolve().parent
tmp=Path(sys.argv[1]).resolve()
os.chdir(base)
report=json.loads(Path('cycle.json').read_text())
S=report['side']
P=report['period']
start=report['start']
raw=np.memmap(tmp/'windows.raw',mode='r',dtype='uint8',shape=(P,S*2,S))
pal=[8,12,18,226,232,240,23,50,62,0,0,0]
lookup=np.array([0,1]+[2]*254,dtype='uint8')
row,col=np.indices((S,S))
outside=abs(row-127)+abs(col-127)>127
def indexed(a):
    im=Image.frombytes('P',(a.shape[1],a.shape[0]),a.tobytes())
    im.putpalette(pal)
    return im
def png(a,mask=False):
    buf=io.BytesIO()
    indexed(a).save(buf,'PNG',bits=2,compress_level=6,**({'transparency':3} if mask else {}))
    return buf.getvalue()
def layer(i):
    return lookup[raw[i,S:]]
def exposed(i):
    a=lookup[raw[i,:S]]
    a[outside]=3
    return a

def movie(sample=False):
    out=tmp/'sample.mp4' if sample else Path('double.mp4')
    # A 2×2 block per cell. Chroma samples never span two different cells.
    rgb=np.array(pal[:9],dtype=float).reshape(3,3)
    yuv=np.round(rgb @ np.array([[.257,-.148,.439],[.504,-.291,-.368],[.098,.439,-.071]])+[16,128,128]).astype('uint8')
    pix=np.full((512,256),2,dtype='uint8')
    args=['ffmpeg','-hide_banner','-loglevel','error','-y','-f','rawvideo','-pix_fmt','yuv420p','-s','512x1024','-r','50','-i','pipe:0',
          '-an','-c:v','libx264','-threads','6','-preset','medium','-crf','24','-g','250','-bf','3','-x264-params','deblock=-2,-2:scenecut=0',
          '-movflags','+faststart',str(out)]
    with subprocess.Popen(args,stdin=subprocess.PIPE) as enc:
        for i in (range(6380,6880) if sample else range(P)):
            pix[1:-1,:255]=lookup[raw[i]]
            light=yuv[pix,0]
            enc.stdin.write(light.repeat(2,axis=0).repeat(2,axis=1).tobytes())
            enc.stdin.write(yuv[pix,1].tobytes())
            enc.stdin.write(yuv[pix,2].tobytes())
            if i%2000==1999:print('Movie',i+1,flush=True)
        enc.stdin.close()
        if enc.wait():raise RuntimeError('ffmpeg')
    print(out,out.stat().st_size)

def loop(name,indices,read,ms,delta=False):
    with open(name,'wb') as dest:
        last=None
        for i in indices:
            a=read(i)
            if last is None:
                header,_=gif.getheader(indexed(a),info={'loop':0,'transparency':3,'optimize':False})
                dest.writelines(header)
            frame=np.where(a==last,3,a) if delta and last is not None else a
            dest.writelines(gif.getdata(indexed(frame),duration=ms,disposal=1 if delta else 2,transparency=3))
            last=a
        dest.write(b';')
    print(name,Path(name).stat().st_size,flush=True)
def archive(name,indices,read,mask):
    with zipfile.ZipFile(name,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=3) as z:
        for k,i in enumerate(indices,1):
            img=png(read(i),mask)
            filename=('romb-%05d-f%d.png'%(k,start+i) if mask else 'frame-%05d.png'%(start+i))
            z.writestr(zipfile.ZipInfo(filename,(2026,12,18,0,0,0)),img,compress_type=zipfile.ZIP_DEFLATED,compresslevel=3)
            if mask:
                (Path('shots')/filename).write_bytes(img)
    print(name,Path(name).stat().st_size,flush=True)
def snapshots():
    shots=range(S,P,S)
    Path('shots').mkdir(exist_ok=True)
    archive('shots.zip',shots,exposed,True)
    loop('shots.gif',shots,exposed,200)
    Path('poster.png').write_bytes(png(lookup[raw[0]]))
    Path('preview.png').write_bytes(png(layer(0)))
    for t in [751,752,753,8942,17133]:
        a=layer((t-start)%P)
        Path('f%d.png'%t).write_bytes(png(a))
        if t!=751:
            diff=np.where(a!=layer(0),1,0).astype('uint8')
            Path('diff%d.png'%t).write_bytes(png(diff))
    # В след уходит верхняя строка нижнего окна ДО следующего сдвига.
    Path('trail.png').write_bytes(png(lookup[raw[:,S,:]]))
if __name__=='__main__':
    snapshots()
    loop('steps.gif',range(P),layer,40,True)
    archive('steps.zip',range(P),layer,False)
    movie()
