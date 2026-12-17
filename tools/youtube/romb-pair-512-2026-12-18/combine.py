"""Usage: python combine.py double512.mp4 squares-dir output.mp4"""
from pathlib import Path
import json,sys,subprocess,hashlib

src,images,target=(Path(x).resolve() for x in sys.argv[1:])
here=Path(__file__).resolve().parent
def sha(p):
    with p.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()

source=json.loads((here.parents[2]/'issledovanie/romb-down-256/n512/media.json').read_text())['double512.mp4']
assert sha(src)==source['sha256']
records=json.loads((here/'poses.json').read_text())
assert len(records)==256
for i,r in enumerate(records,1):
    assert (r['id'],r['frame'])==(i,767+511*i)
    assert sorted(k>>1 for k in r['poses'])==list(range(32))
    assert (images/f'{i:03d}.png').is_file()
assert not target.exists()
graph=('[0:v]pad=1920:1080:128:28:color=0x08141e[left];'
       '[1:v]format=yuv420p,loop=loop=-1:size=256:start=0,settb=1/50,setpts=N*10[right];'
       '[left][right]overlay=x=768:y=28:shortest=1:format=yuv420[video]')
subprocess.run(['ffmpeg','-v','error','-xerror','-progress',str(images/'encode.log'),'-stats_period','5',
    '-n','-i',str(src),'-framerate','5','-start_number','1','-i',str(images/'%03d.png'),
    '-filter_complex',graph,'-map','[video]','-frames:v','131068','-fps_mode','passthrough',
    '-an','-c:v','hevc_nvenc','-preset','p4','-rc','vbr','-cq','19','-b:v','0',
    '-g','250','-bf','3','-tag:v','hvc1','-pix_fmt','yuv420p','-movflags','+faststart',str(target)],check=True)
stream=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-of','json',str(target)]))['streams'][0]
assert (stream['width'],stream['height'],stream['r_frame_rate'],int(stream['nb_frames']),float(stream['duration']))==(1920,1080,'50/1',131068,2621.36)
record=dict(name=target.name,bytes=target.stat().st_size,sha256=sha(target),original=source,
  width=1920,height=1080,fps=50,frames=131068,duration=2621.36,shots=256,framesPerShot=10,
  fullLoops=51,remainingFrames=508,trianglesPerShot=32)
(here/'video.json').write_text(json.dumps(record,indent=2)+'\n')
print(record)
