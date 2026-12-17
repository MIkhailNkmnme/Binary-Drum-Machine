"""4K at 24 fps. The camera follows the expanding base without cutting the corners."""
import hashlib, json, subprocess, sys, time
from pathlib import Path
import numpy as np
from PIL import Image

root = Path(sys.argv[1])
movie = root / "Zerkalius-68-706-4K.mp4"
def background():
    y,x = np.ogrid[-1079.5:1080, -1919.5:1920]
    weight = (np.hypot(x/1920,y/1080)/(.9*2**.5)).clip(0,1)
    rgb = [np.rint(a+(b-a)*weight).astype('uint8') for a,b in zip((9,64,81),(11,22,32))]
    return Image.fromarray(np.stack(rgb,axis=2))

def compose(index, phase, bg):
    png = root / f"{index*2+phase}.png"
    n = 68+index*2
    w = 2046+n
    data = Image.open(png).crop((1500-w//2,0,1500+w//2,1024))
    mask = data.getchannel("A").point([0]*255+[255])
    if mask.histogram()[255] != (1023+n)*1024: raise ValueError(f"Unexpected area at {n}")
    size=(3624,round(3624*1024/w))
    im = bg.copy()
    im.paste(data.convert('RGB').resize(size,Image.Resampling.NEAREST),
             (108,(2160-size[1])//2),mask.resize(size, Image.Resampling.NEAREST))
    return im

def encode():
    if movie.exists(): raise FileExistsError(movie)
    cmd = ['ffmpeg','-v','error','-n','-f','rawvideo','-pix_fmt','rgb24','-s','3840x2160',
           '-framerate','4/3','-i','pipe:0','-vf','scale=out_color_matrix=bt709:flags=accurate_rnd+full_chroma_int,format=yuv420p,fps=24',
           '-color_primaries','bt709','-color_trc','bt709','-colorspace','bt709','-an',
           '-c:v','hevc_nvenc','-tag:v','hvc1','-preset','p5','-tune','hq','-rc','vbr',
           '-cq','16','-b:v','0','-g','18','-bf','0','-movflags','+faststart',str(movie)]
    bg=background()
    enc=subprocess.Popen(cmd,stdin=subprocess.PIPE)
    try:
        for i in range(320):
            meta=root/f"{i}.json"
            for t in range(900):
                if meta.exists() and meta.stat().st_size: break
                time.sleep(1)
            if json.loads(meta.read_text())["n"]!=68+i*2: raise ValueError(i)
            for k in (0,1):
                image = compose(i,k,bg)
                if i in (0,160,319): image.save(root/f"{68+i*2}-{'AB'[k]}.png",compress_level=3)
                enc.stdin.write(image.tobytes())
            if i%10==0: print(i, movie.stat().st_size if movie.exists() else 0,flush=True)
    finally:
        enc.stdin.close()
        if enc.wait(): raise RuntimeError("FFmpeg failed")
    probe=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-of','json',str(movie)]))
    s=probe["streams"][0]
    if (s["width"],s["height"],s["r_frame_rate"],int(s["nb_frames"]),float(s["duration"]))!=(3840,2160,"24/1",11520,480.0): raise ValueError(s)
    with movie.open('rb') as f: digest=hashlib.file_digest(f,'sha256').hexdigest()
    record=dict(file=movie.name,bytes=movie.stat().st_size,sha256=digest,first=68,last=706,step=2,phaseFrames=18,
                images=320,stream={k:s[k] for k in ['codec_name','width','height','pix_fmt','r_frame_rate','nb_frames','duration']})
    print(record)
    Path(__file__).with_name('results.json').write_text(json.dumps(record,indent=2)+'\n')


def measure():
    """Count pixels in the native cell mask before scaling or HEVC encoding."""
    rows=[]
    for i in range(320):
        n=68+2*i
        a,b=[np.asarray(Image.open(root/f"{2*i+j}.png")) for j in (0,1)]
        inside=a[:,:,3]==255
        if not np.array_equal(inside,b[:,:,3]==255):raise ValueError('Outline changed')
        size=int(inside.sum())
        changed=int((inside & (a.view('<u4')[:,:,0]!=b.view('<u4')[:,:,0])).sum())
        assert size==(n+1023)*1024 and 0<changed<size
        rows.append((n,size,changed))
    lines=['frame,cells,changed']+[f'{n},{size},{count}' for n,size,count in rows]
    study=Path(__file__).resolve().parents[3]/'issledovanie'/'romb-68'
    (study/'counts.csv').write_text('\n'.join(lines)+'\n',encoding='utf8')
    print('frames',len(rows),'min',min(rows,key=lambda x:x[2]),'max',max(rows,key=lambda x:x[2]))

if __name__ == '__main__':
    if '--measure' in sys.argv: measure()
    else: encode()
