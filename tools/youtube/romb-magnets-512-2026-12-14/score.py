"""Four phases of the Rhomb Pendulum. No audio input or sample bank."""
from pathlib import Path
import hashlib, json, subprocess, sys, time
import numpy as np

out=Path(sys.argv[1])
rate=48000
fps=4
step=rate//fps
total=int(sys.argv[2]) if len(sys.argv)>2 else 512
rows=int(sys.argv[3]) if len(sys.argv)>3 else 512
if (rows,total) not in ((512,512),(1024,4096)):raise ValueError("Unknown scene")
scale=rows//512
h,w=453*scale,256*scale
mix=np.zeros((step*total,2),dtype=np.float32)
# Natural intervals, two octaves. The field selects every note.
ratios=np.array([1,9/8,6/5,3/2,9/5])
def pitch(degree):
    return 55*ratios[degree%5]*2.**(degree//5)

def sound(at,hz,gain,pan,weights,decay,attack,sweep=0,spread=0):
    n=min(len(mix)-at,int(rate*decay*6))
    if n<=0:return
    t=np.arange(n,dtype=np.float32)/np.float32(rate)
    env=np.float32(gain)*np.exp(-t/decay)*(1-np.exp(-t/attack))
    env[-250:]*=np.linspace(1,0,min(n,250))
    base=2*np.pi*(np.float32(hz)*t+np.float32(sweep)*(1-np.exp(-t/.024)))
    wave=np.zeros(n,dtype=np.float32)
    for k,w in enumerate(weights,1):
        if w and hz*k<rate*.44:
            wave+=np.float32(w)*np.sin(base*k)*np.exp(-t*(k-1)*.6/decay)
    signal=env*wave
    if spread:
        side=env*np.sin(base+np.sin(t*2.4)*.4)*np.sin(2*np.pi*spread*t)*.24
    else:side=0
    mix[at:at+n,0]+=(signal+side)*np.sqrt((1-pan)*.5)
    mix[at:at+n,1]+=(signal-side)*np.sqrt((1+pan)*.5)

prev=0
trace=[]
source=hashlib.sha256()
for i in range(total):
    if i%128==0:print("synth",i,flush=True)
    source_file=out/f'{i:03d}.bits'
    for retry in range(2400):
        if source_file.exists() and source_file.stat().st_size==w*h//2:break
        time.sleep(1)
    packed=source_file.read_bytes()
    source.update(packed)
    m=np.unpackbits(np.frombuffer(packed,'u1'),bitorder='little').reshape(4,h,w)
    born=m>prev
    prev=m
    t=i*step
    counts=born.sum((1,2)).astype(int)
    # Eight radial bands, symmetric about each tile's own vertical axis.
    radial=(born[:,:,w//2:].astype('u1')+born[:,:,w//2-1::-1]).reshape(4,h,8,w//16).sum((1,3))
    # Bass stays on the same degree while the dominant sector stays near the axis.
    root=int(radial[0].argmax())
    if root>1:root=3
    event=[]
    for j in range(4):
        count=int(counts[j])
        if not count:continue
        pan=[.08,-.33,.48,-.58][j]
        power=np.clip(np.sqrt(count/(5000*scale*scale)),.24,1.32)
        bands=radial[j]
        strength=bands/max(1,bands.max())
        # The most active pair of mirror rows determines the pitch.
        activity=born[j].sum(axis=1)
        depth=int((activity[:h//2]+activity[::-1][:h//2]).argmax())
        folded=min(7,depth//(29*scale))
        weights=np.r_[1,strength[1:]/np.arange(2,9)**1.25]
        if j==0:
            degree=root
            # Paired phases alternate the weight of the attack.
            accent=1 if counts[2]>counts[3] else .57
            sound(t,pitch(degree),.38*power*accent,pan,weights,.14,.003,1.5*power)
        elif j==1:
            degree=5+(folded+int(bands.argmax()))%5
            sound(t,pitch(degree),.20*power,pan,weights,.21,.013,spread=1.7)
        elif j==2:
            degree=10+(folded+int(np.argmax(activity))%3)%7
            sound(t,pitch(degree),.16*power,pan,weights,.165,.003,spread=1.2)
        else:
            degree=10+folded
            sound(t,pitch(degree),.14*power,pan,weights,.34,.026,spread=2.6)
        event.append([j+1,count,depth,degree])
    trace.append(event)

# Reflections are computed from the ongoing synthesis alone.
for distance,level in [(3,.18),(5,.10),(8,.05)]:
    offset=distance*step//2
    mix[offset:]+=level*mix[:-offset,::-1]
mix[:rate//8]*=np.linspace(0,1,rate//8)[:,None]
mix[-rate:]*=np.linspace(1,0,rate)[:,None]
mix*=.24/np.sqrt(np.mean(mix*mix))
np.tanh(mix,out=mix)
mix*=.85/np.max(np.abs(mix))
assert np.isfinite(mix).all()
name=f'Zerkalius-{rows}-four-phases-{total}.mp4'
subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-framerate',str(fps),'-t',str(total/fps),'-i',str(out/'%03d.png'),
    '-f','f32le','-ar',str(rate),'-ac','2','-i','pipe:0','-vf','scale=1536:1184:flags=neighbor:out_color_matrix=bt709,format=yuv420p',
    '-c:v','h264_nvenc','-preset','p6','-rc','vbr','-cq','17','-b:v','9M','-maxrate','12M','-bufsize','20M','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',
    '-c:a','aac','-b:a','256k','-movflags','+faststart','-metadata',f'title=Зеркалиус · Четыре фазы · {rows}',str(out/name)],
    input=memoryview(mix).cast('B'),check=True)
probe=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-of','json',str(out/name)]))
video,audio=probe['streams']
assert int(video['nb_frames'])==total and all(abs(float(s['duration'])-total/fps)<.001 for s in [video,audio])
info=dict(rows=rows,first=5,last=5+2*(total-1),stride=2,frames=total,fps=fps,seconds=total/fps,pixels=[1536,1184],
          sourceBitsSHA256=source.hexdigest(),eventsSHA256=hashlib.sha256(json.dumps(trace).encode()).hexdigest(),
          rate=rate,channels=2,notes=sum(map(len,trace)),inputAudioFiles=0,numpy=np.__version__,
          file=name,bytes=(out/name).stat().st_size,sha256=hashlib.file_digest((out/name).open('rb'),'sha256').hexdigest())
(out/f'events-{total}.json').write_text(json.dumps(trace),encoding='utf-8')
(out/f'results-{total}.json').write_text(json.dumps(info,indent=2)+'\n',encoding='utf-8')
print(info)
