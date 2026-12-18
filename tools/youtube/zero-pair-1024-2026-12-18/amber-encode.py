"""Mux the 2,560 native five-panel XNOR frames and make the site copy."""
import sys, subprocess, struct, time, ctypes, zlib
import numpy as np
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor

folder=Path(sys.argv[1]).resolve()
W,H=4096,2160
base=folder/'Zerkalius-amber-2048-2560-4K'
render=ctypes.CDLL(str(folder/'amber.dll')).amber
render.argtypes=[ctypes.c_char_p,ctypes.c_void_p]
render.restype=None
def chunk(kind,payload):
    return struct.pack('>I',len(payload))+kind+payload+struct.pack('>I',zlib.crc32(payload,zlib.crc32(kind)))
palette=bytearray.fromhex('000000 c14231 ffd148 364641 77dbbc a55383 f69fef 100d0c')
bg=np.zeros((H,W+1),dtype='u1')
colors={}
cols=(np.arange(W)*2+1)/W-1
for y in range(H):
    r=np.minimum(1,np.hypot(cols,(2*y+1)/H-1)/(.9*2**.5))
    k=(9.5+2*r).astype(int)*65536+(64.5-42*r).astype(int)*256+(81.5-49*r).astype(int)
    vals,index=np.unique(k,return_inverse=True)
    for v in vals:
        if v not in colors:
            colors[v]=len(palette)//3
            palette.extend(int(v).to_bytes(3,'big'))
    bg[y,1:]=np.array([colors[v] for v in vals],dtype='u1')[index]
header=b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',W,H,8,3,0,0,0))+chunk(b'PLTE',bytes(palette))
end=chunk(b'IEND',b'')
def frame(t):
    f=folder/'fields'/f'{t}.z'
    for _ in range(1200):
        if f.exists():break
        time.sleep(1)
    data=zlib.decompress(f.read_bytes())
    if len(data)!=4095*2047:raise ValueError('Missing bits')
    buf=bg.copy()
    render(data,buf.ctypes.data+1)
    png=header+chunk(b'IDAT',zlib.compress(buf,2))+end
    if t in (70,165,329,342,512,1024,2048,2629):
        (folder/f'film-{t}.png').write_bytes(png)
    return png
def run(args,target,send=False):
    tmp=target.with_name(target.stem+'.partial'+target.suffix)
    with subprocess.Popen(['ffmpeg','-v','error','-n','-nostdin',*args,'-an','-video_track_timescale','10000',
            '-movflags','+faststart','-progress',str(target)+'.log',str(tmp)],stdin=subprocess.PIPE if send else None) as proc:
        if send:
            with ThreadPoolExecutor(5) as pool:
                for i in range(70,2630,32):
                    for png in pool.map(frame,range(i,i+32)):
                        proc.stdin.write(png)
                    if (i-38)%128==0:print(i-38,time.strftime('%H:%M:%S'),flush=True)
            proc.stdin.close()
        if proc.wait():raise RuntimeError('ffmpeg failed')
    tmp.rename(target)
if sys.argv[2:]==['--stills']:
    for t in [165,329,342,512]:print(t,len(frame(t)),flush=True)
    sys.exit()
mov=base.with_suffix('.mov')
if not mov.exists():
    run(['-f','image2pipe','-framerate','5','-c:v','png','-i','pipe:0','-c:v','copy'],mov,True)
if not base.with_suffix('.mp4').exists():
    run(['-threads','4','-filter_threads','2','-i',str(mov),'-vf',
         'scale=out_color_matrix=bt709:flags=accurate_rnd+full_chroma_int,format=yuv420p',
         '-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',
         '-c:v','h264_nvenc','-preset','p6','-rc','vbr','-cq','13','-b:v','20M','-maxrate','28M','-bufsize','45M','-g','25'],base.with_suffix('.mp4'))

