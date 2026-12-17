"""Verify all decoded frames. Compare the right-hand panel with the first pass and the original PNGs."""
import json,sys,subprocess as sp
from pathlib import Path
import numpy as np
from PIL import Image
movie,images=map(Path,sys.argv[1:3])
src=Path(sys.argv[3])
num=131068
period=256
def ff(*args):
    return ['ffmpeg','-nostdin','-v','error','-xerror',*args]
filters='scale_cuda=480:270:interp_algo=bilinear:format=nv12,hwdownload,format=nv12,extractplanes=y,crop=256:256:192:7,scale=64:64:flags=neighbor'
# Match the centre sample used by the second reduction.
ref=np.stack([np.asarray(Image.open(images/f'{i+1:03d}.png').convert('L').resize((256,256),Image.Resampling.BILINEAR))[2::4,2::4] for i in range(period)]).astype('float32')*219/255+16
cmd=ff('-hwaccel','cuda','-hwaccel_output_format','cuda','-i',str(movie),'-vf',filters,'-fps_mode','passthrough','-f','rawvideo','-pix_fmt','gray','pipe:1')
first=np.zeros_like(ref)
total=0
largest_hold=0
smallest_change=255
max_ref=0
max_repeat=0
previous=None
with sp.Popen(cmd,stdout=sp.PIPE) as p:
    while True:
        chunk=p.stdout.read(4096*500)
        if not chunk:break
        data=np.frombuffer(chunk,np.uint8).reshape(-1,64,64).astype('float32')
        ids=np.arange(total,total+len(data))
        if previous is not None:
            diffs=np.abs(np.diff(data,axis=0,prepend=previous)).mean((1,2))
        else:diffs=np.r_[0.,np.abs(np.diff(data,axis=0)).mean((1,2))]
        previous=data[-1:]
        starts=(ids%10==0)&(ids!=0)
        if starts.any():smallest_change=min(smallest_change,float(diffs[starts].min()))
        largest_hold=max(largest_hold,float(diffs[~starts].max()))
        ix=(ids//10)%period
        record=(ids<period*10)&(ids%10==4)
        first[ix[record]]=data[record]
        max_ref=max(max_ref,float(np.abs(data-ref[ix]).mean((1,2)).max()))
        repeat=ids>=period*10
        if repeat.any():max_repeat=max(max_repeat,float(np.abs(data[repeat]-first[ix[repeat]]).mean((1,2)).max()))
        total+=len(data)
        if total%10000==0:print(total,flush=True)
    if p.wait():raise RuntimeError('decode error')
report=dict(decoded=total,referenceMeanErrorMax=max_ref,repeatMeanErrorMax=max_repeat,
            largestWithinShotDifference=largest_hold,smallestCutDifference=smallest_change)
print(report,flush=True)
assert total==num and largest_hold<smallest_change and max_repeat<smallest_change and max_ref<smallest_change
def sample(path,t,area):
    args=ff('-ss',f'{t/50:.2f}','-i',str(path),'-vf',area,'-frames:v','1',
            '-pix_fmt','gray','-f','rawvideo','pipe:1')
    data=np.frombuffer(sp.check_output(args),dtype=np.uint8)
    assert data.size==512*1024
    return data.astype('float32')
errors={}
for frame in [0,650,2559,2560,65534,130559,130560,131067]:
    a=sample(src,frame,'null')
    b=sample(movie,frame,'crop=512:1024:128:28')
    errors[frame]=float(np.mean(np.abs(a-b)))
    print(frame,errors[frame],flush=True)
report['leftMeanLumaErrorByFrame']=errors
assert max(errors.values())<12
Path(__file__).with_name('verification.json').write_text(json.dumps(report,indent=2)+'\n')

