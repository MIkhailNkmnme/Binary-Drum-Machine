"""Append 64 native snapshots to the exact film. Requires Pillow and FFmpeg."""
import hashlib,json,sys,subprocess,tempfile
from pathlib import Path
from PIL import Image

src=Path(__file__).resolve().parent
target=Path(sys.argv[1]).resolve()
original=src/'double.mp4'
report=json.loads((src/'cycle.json').read_text())
shots=sorted((src/'shots').glob('romb-*.png'))
assert len(shots)==64 and [int(p.stem.split('-f')[-1]) for p in shots]==report['shots']
assert not target.exists(),target

def sha(path):
    with path.open('rb') as f:
        return hashlib.file_digest(f,'sha256').hexdigest()

def decoded(path):
    result=subprocess.check_output(['ffmpeg','-v','error','-xerror','-i',str(path),'-f','framemd5','-'])
    return [line.split(b',')[-1] for line in result.splitlines() if not line.startswith(b'#')]

def compose(png):
    with Image.open(png) as inp:
        assert inp.size==(255,255)
        rhomb=inp.convert('RGBA').resize((510,510),Image.Resampling.NEAREST)
    frame=Image.new('RGB',(512,1024),'#08141e')
    frame.paste(rhomb,(1,257),rhomb.getchannel('A'))
    return frame.tobytes()

with tempfile.TemporaryDirectory(dir=target.parent) as tmp:
    path=Path(tmp)
    tail=path/'shots.mp4'
    args=['ffmpeg','-v','error','-n','-f','rawvideo','-pix_fmt','rgb24','-s','512x1024','-r','5','-i','pipe:0',
          '-vf','format=yuv420p,fps=50','-an','-c:v','libx264','-threads','6','-preset','medium','-crf','12',
          '-g','250','-bf','3','-x264-params','deblock=-2,-2:scenecut=0','-movflags','+faststart',str(tail)]
    with subprocess.Popen(args,stdin=subprocess.PIPE) as enc:
        for png in shots:enc.stdin.write(compose(png))
        enc.stdin.close()
        if enc.wait(): raise RuntimeError('FFmpeg failed')
    listing=path/'concat.txt'
    listing.write_text("".join("file '"+p.as_posix().replace("'","'\\''")+"'\n" for p in (original,tail)),encoding='utf8')
    subprocess.run(['ffmpeg','-v','error','-n','-f','concat','-safe','0','-i',str(listing),'-c','copy','-movflags','+faststart',str(target)],check=True)
    s=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-of','json',str(target)]))['streams'][0]
    assert (s['width'],s['height'],s['r_frame_rate'],int(s['nb_frames']),float(s['duration']))==(512,1024,'50/1',17022,340.44)
    print('Encoded',target.stat().st_size,flush=True)
    first=decoded(original)
    end=decoded(tail)
    assert len(first)==16382 and len(end)==640 and decoded(target)==first+end
    data={'name':target.name,'sha256':sha(target),'bytes':target.stat().st_size,'width':512,'height':1024,
          'fps':50,'duration':340.44,'originalSha256':sha(original),'originalFrames':len(first),
          'shots':64,'framesPerShot':10,'allDecodedFramesMatched':len(first)+len(end)}
    print(data)
    (src/'youtube.json').write_text(json.dumps(data,indent=2)+'\n',encoding='utf8')
