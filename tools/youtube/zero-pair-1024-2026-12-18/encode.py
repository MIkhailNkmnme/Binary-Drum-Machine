"""Create a lossless MOV with indexed PNG frames and a 4K H.264 viewing copy."""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
import sys, struct, subprocess, zlib, mmap, time, json
import numpy as np

out=Path(sys.argv[1]).resolve()
name=sys.argv[2]
fps=int(sys.argv[3])
W,H,N=2047,1023,2560 if name in ('xnor','five') else 4096
base=out/f'Zerkalius-{name}-1024-{N}-4K'
palette=bytes.fromhex('0a2e3c 21627e e1f2ec d44e4e ffe184 000000')
def chunk(kind,data):
    return struct.pack('>I',len(data))+kind+data+struct.pack('>I',zlib.crc32(data,zlib.crc32(kind)))
head=(b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',4096,2160,8,3,0,0,0))
      +chunk(b'PLTE',palette))
end=chunk(b'IEND',b'')

def frame(i):
    pixels=np.frombuffer(raw,dtype=np.uint8,count=W*H,offset=i*W*H).reshape(H,W)
    if i in (159,357,1023,2047,4095):
        im=Image.frombytes('P',(W,H),pixels.tobytes())
        im.putpalette(palette)
        im.save(out/f'{name}-{(i+1)*2}.png')
    # One filter byte per row. The second line of each pair uses PNG Up.
    canvas=np.zeros((2160,4097),np.uint8)
    canvas[57:2103:2,2:4096:2]=pixels
    canvas[57:2103:2,3:4096:2]=pixels
    canvas[58:2103:2,0]=2
    return head+chunk(b'IDAT',zlib.compress(canvas,2))+end

def xnor_frame(i):
    # The two horizontal tiles use all 4096 pixels. Keep the vertical gap from the scene.
    cells=np.empty((1024,2048),np.uint32)
    for lane in range(4):
        p=out/f'xnor{lane}'/f'{70+i}.z'
        for tick in range(1800):
            if p.exists():break
            time.sleep(1)
        pixels=np.frombuffer(zlib.decompress(p.read_bytes()),'<u4').reshape(512,1024)
        y,x=divmod(lane,2)
        cells[y*512:y*512+512,x*1024:x*1024+1024]=pixels
    cells[cells>>24==0]=0xff3c2e0a
    if name=='five':return compose(i,cells)
    # Generate an exact frame palette, including colours introduced on later frames.
    colors=np.unique(cells)
    if len(colors)>=256:raise ValueError('Too many colours')
    pal=palette[:3]+colors.astype('<u4').view('u1').reshape(-1,4)[:,:3].tobytes()
    data=np.zeros((2160,4097),np.uint8)
    for row,y in enumerate((32,1104)):
        values=1+np.searchsorted(colors,cells[row*512:row*512+512]).astype('u1')
        data[y:y+1024:2,1::2]=values
        data[y:y+1024:2,2::2]=values
        data[y+1:y+1024:2,0]=2
    if i in (0,255,1023,2047,2559):
        Image.frombytes('RGBA',(2048,1024),cells.tobytes()).save(out/f'xnor-{70+i}.png')
    return head[:33]+chunk(b'PLTE',pal)+chunk(b'IDAT',zlib.compress(data,2))+end

if name=='five':
    import ctypes
    settings=json.loads(Path(__file__).with_name('scene-xnor.json').read_text(encoding='utf-8'))['settings']
    original_palette=bytes.fromhex(''.join(color[1:] for color in [
        '#0a2e3c',*settings['bitPalette'],*settings['patternPalette'],settings['adjacentFillColor'],
        settings['patternAxisColor'],settings['patternFourthColor'],
        settings['apexPaintColor'],settings['apexPaintColorSecond']]))
    original=ctypes.CDLL(str(out/'original.dll')).original
    original.argtypes=[ctypes.c_char_p,ctypes.c_void_p]
    original.restype=None

def compose(i,cells):
    p=out/'xnor4'/f'{70+i}.z'
    for tick in range(1200):
        if p.exists():break
        time.sleep(1)
    bits=p.read_bytes()
    if len(bits)!=W*H:raise ValueError('Missing original field')
    full=np.empty((H,W),np.uint8)
    original(bits,full.ctypes.data)
    colors=np.unique(cells)
    if len(colors)>246:raise ValueError('Too many phase colours')
    pal=original_palette+colors.astype('<u4').view('u1').reshape(-1,4)[:,:3].tobytes()
    phases=10+np.searchsorted(colors,cells).astype('u1')
    data=np.zeros((2160,4097),np.uint8)
    data[32:1055,1025:3072]=full
    data[1079:1591,1025:3073]=phases[:512]
    data[1615:2127,1025:3073]=phases[512:]
    if i in (0,255,1023,2047,2559):
        poster=Image.frombytes('P',(4096,2160),data[:,1:].tobytes())
        poster.putpalette(pal)
        poster.save(out/f'five-{70+i}.png')
    return head[:33]+chunk(b'PLTE',pal)+chunk(b'IDAT',zlib.compress(data,2))+end

def run(cmd,target,produce=False):
    partial=target.with_suffix('.partial'+target.suffix)
    with subprocess.Popen(['ffmpeg','-hide_banner','-loglevel','error','-nostdin','-n',*cmd,
            '-an','-video_track_timescale','10000','-movflags','+faststart',
            '-progress',str(target)+'.log',str(partial)],stdin=subprocess.PIPE if produce else None) as proc:
        if produce:
            with ThreadPoolExecutor(4) as pool:
                for first in range(0,N,32):
                    for png in pool.map(xnor_frame if name in ('xnor','five') else frame,range(first,first+32)):
                        proc.stdin.write(png)
                    if (first+32)%256==0:print(name,first+32,flush=True)
            proc.stdin.close()
        if proc.wait(): raise RuntimeError('ffmpeg failed')
    partial.rename(target)

mov=base.with_suffix('.mov')
if not mov.exists() and name in ('xnor','five'):
    run(['-f','image2pipe','-framerate',str(fps),'-c:v','png','-i','pipe:0','-c:v','copy'],mov,True)
elif not mov.exists():
    with (out/(name+'.idx')).open('rb') as stream, mmap.mmap(stream.fileno(),0,access=mmap.ACCESS_READ) as raw:
        if len(raw)!=W*H*N: raise ValueError('Incomplete field sequence')
        run(['-f','image2pipe','-framerate',str(fps),'-c:v','png','-i','pipe:0','-c:v','copy'],mov,True)
if not base.with_suffix('.mp4').exists():
    run(['-threads','4','-filter_threads','2','-i',str(mov),'-vf',
         'scale=out_color_matrix=bt709:flags=accurate_rnd+full_chroma_int,format=yuv420p',
         '-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',
         '-c:v','h264_nvenc','-preset','p5','-rc','vbr','-cq','14','-b:v',str(fps*3600000),
         '-maxrate',str(fps*5000000),'-bufsize',str(fps*9000000),'-g',str(fps*5)],base.with_suffix('.mp4'))
