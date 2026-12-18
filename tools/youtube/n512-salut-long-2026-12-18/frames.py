"""N512 bit layouts and a common picture for three rhythm auditions."""
from pathlib import Path
from PIL import Image
import numpy as np
import sys,json,subprocess as sp
here=Path(__file__).resolve().parent
old=here.parent/'phase-square-512-2026-12-18'
src=here.parents[2]/'issledovanie/romb-down-256'
shots=json.loads((src/'cycle512.json').read_text())['shots']
out=Path(sys.argv[1])
out.mkdir(exist_ok=True,parents=True)
sp.run(['node',str(old/'map.cjs'),str(out)],check=True)
refs=np.fromfile(out/'map.i32','<i4')[np.fromfile(out/'phase.u32','<u4')].reshape(1659,1659)
palettes={'lime':'080f20 66aaff 98f75d efffac 1c2946 040912',
          'ember':'170b10 ff4235 ff9567 ffead5 411b24 0e070c'}
def source(i):
    with Image.open(src/'n512/shots'/f'romb-{i:05}-f{shots[i-1]}.png') as im:
        return np.asarray(im).ravel()[refs]
def mask(a):
    return (a>=1)&(a<=3)
def inverse(a):
    # Swap binary occupancy first. A newly occupied cell takes its colour from its new neighbours.
    b=(a==0).astype('uint8')
    c=b.copy()
    c[:,1:]+=b[:,:-1]
    c[:,:-1]+=b[:,1:]
    return np.where(a>=4,a,c*b).astype('uint8')
def scene(a,i,cycle,color):
    canvas=Image.new('P',(3840,2160),5)
    canvas.putpalette(bytes.fromhex(palettes[color]))
    def put(tile,x,y,neg=False):
        if neg: tile=inverse(tile)
        part=Image.frombytes('P',(tile.shape[1],tile.shape[0]),tile.tobytes())
        part.putpalette(bytes.fromhex(palettes[color]))
        canvas.paste(part,(x,y))
    invert=cycle in (1,2,5,6,8,9)
    odd=i%2==1
    flip=invert and odd==(cycle in (1,5,8))
    if cycle<3:
        put(a,237,250,flip)
        put(a,1944,250,invert and not flip)
    else:
        if cycle<7:
            put(a,1090,250)
        else:
            for y in range(2):
                for x in range(2):
                    put(a[y::2,x::2],1086+838*x,246+838*y)
        n=2 if cycle<7 else 4
        order=[0,1] if n==2 else [0,2,1,3]
        half=n//2
        sizes=[len(range(k,1659,n)) for k in order]
        xcenter=1090 if n==2 else 1086
        y0=246 if cycle==3 else (2160-sum(sizes)-8*(n-1))//2
        for row,by in enumerate(order):
            x0=xcenter-48-sum(sizes[:half])-8*(half-1)
            for col,bx in enumerate(order):
                if col==half:x0=xcenter+1659+8*(n==4)+48
                tile=a[::2,::2] if cycle==3 else a[by::n,bx::n]
                put(tile,x0,y0,flip)
                x0+=tile.shape[1]+8
            y0+=838 if cycle==3 else sizes[row]+8
    return canvas
def changes(a):
    y,x=np.nonzero(a)
    if not len(y):return None
    # Strongest horizontal row. Resolve equal counts towards the top.
    row=int(np.argmax(np.bincount(y)))
    return [len(x),row,round(float(x[y==row].mean()))]
def collect(first,last):
    prev=mask(source(first-1 if first>1 else 256))
    for i in range(first,last+1):
        a=source(i)
        now=mask(a)
        delta=prev^now
        yield a,dict(shot=i,frame=shots[i-1],all=changes(delta),phases=[
             changes(delta[y::2,x::2]) for y in range(2) for x in range(2)])
        prev=now
def audition():
    events=[]
    for color in palettes:
        a=source(6)
        strip=Image.new('RGB',(1920,1080))
        for j,c in enumerate([0,3,4,7]):
            frame=scene(a,6,c,color)
            frame.save(out/f'{color}-{c}.png',bits=4)
            strip.paste(frame.convert('RGB').resize((960,540),Image.Resampling.LANCZOS),(960*(j%2),540*(j//2)))
        strip.save(here/f'{color}.png')
    for a,data in collect(96,159):
        events.append(data)
        scene(a,data['shot'],7,'lime').save(out/('%03d.png'%data['shot']),bits=4,compress_level=2)
    (here/'events.json').write_text(json.dumps(events,indent=1)+'\n',encoding='utf8')
    sp.run(['node',str(here/'compose.cjs'),str(out)],check=True)
    run=['ffmpeg','-nostdin','-loglevel','error','-y']
    sp.run([*run,'-framerate','5','-start_number','96','-i',str(out/'%03d.png'),
        '-vf','scale=1920:1080:flags=area,setsar=1,fps=25,format=yuv420p','-frames:v','320',
        '-c:v','libx264','-crf','17','-preset','veryfast',str(out/'common.mp4')],check=True)
    for mode in ['A','B','C']:
        sp.run([*run,'-i',str(out/'common.mp4'),'-i',str(out/(mode+'.wav')),
            '-c:v','copy','-c:a','aac','-b:a','256k','-movflags','+faststart',str(out/(mode+'.mp4'))],check=True)
def package():
    import io,base64,zipfile
    encode=lambda b:base64.b64encode(b).decode('ascii')
    pics=[]
    for i in range(96,160):
        buf=io.BytesIO()
        with Image.open(out/f'{i:03}.png') as image:
            image.convert('RGB').resize((960,540),Image.Resampling.BOX).save(buf,'WEBP',quality=87)
        pics.append(encode(buf.getvalue()))
    sounds=[encode((out/(m+'.wav')).read_bytes()) for m in 'ABC']
    html=(here/'listen.html').read_text(encoding='utf8').replace('PICTURE_DATA',json.dumps(pics)).replace('SOUND_DATA',json.dumps(sounds))
    player=out/'N512-ABC.html'
    player.write_text(html,encoding='utf8')
    with zipfile.ZipFile(here/'N512-ABC.zip','w',zipfile.ZIP_DEFLATED) as z:z.write(player,player.name)
def film():
    from concurrent.futures import ThreadPoolExecutor
    from collections import deque
    import io,struct,zlib,hashlib
    events=[data for _,data in collect(1,256)]
    (here/'cycle.json').write_text(json.dumps(events,indent=1)+'\n',encoding='utf8')
    sp.run(['node',str(here/'compose.cjs'),str(out),'--film'],check=True)
    def build(t):
        cycle,index=divmod(t,256)
        img=scene(source(index+1),index+1,cycle,'lime')
        buf=io.BytesIO()
        img.save(buf,format='PNG',bits=4,compress_level=3)
        data=buf.getvalue()
        # The second movie has identical cell indices, only the PNG palette differs.
        pos=data.index(b'PLTE')
        size=int.from_bytes(data[pos-4:pos],'big')
        chunk=b'PLTE'+bytes.fromhex(palettes['ember']).ljust(size,b'\0')
        red=data[:pos]+chunk+struct.pack('>I',zlib.crc32(chunk))+data[pos+size+8:]
        return data,red
    targets=[out/('N512-'+color+'-ABC-4K.mov') for color in palettes]
    encoders=[]
    try:
        for target in targets:
            encoders.append(sp.Popen(['ffmpeg','-nostdin','-loglevel','error','-y','-f','image2pipe',
                '-framerate','5','-c:v','png','-i','pipe:0','-i',str(out/'ABC.wav'),
                '-map','0:v:0','-map','1:a:0','-c:v','copy','-aspect','16:9','-c:a','pcm_s24le',
                '-metadata','comment=Contains alternating high-contrast images / Инверсия битов через снимок',
                '-movflags','+faststart',str(target)],stdin=sp.PIPE))
        with ThreadPoolExecutor(max_workers=4) as pool:
            jobs=deque()
            for t in range(2560+8):
                if t<2560:jobs.append(pool.submit(build,t))
                if t<8:continue
                for proc,packet in zip(encoders,jobs.popleft().result()):
                    proc.stdin.write(packet)
                if (t-7)%256==0:print('Rendered',t-7,'of 2560 per movie',flush=True)
    finally:
        for proc in encoders:
            if proc.stdin:proc.stdin.close()
        codes=[proc.wait() for proc in encoders]
    if any(codes):raise RuntimeError(codes)
    records=[]
    for file in [out/'ABC.wav',*targets]:
        with file.open('rb') as f:digest=hashlib.file_digest(f,'sha256').hexdigest()
        records.append(dict(name=file.name,bytes=file.stat().st_size,sha256=digest))
    (here/'masters.json').write_text(json.dumps(records,indent=2)+'\n',encoding='utf8')
    print(records,flush=True)

if __name__=='__main__':
    if '--film' in sys.argv:
        film()
    else:
        if '--pack-only' not in sys.argv:audition()
        package()