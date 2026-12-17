"""Сверка сравнения, снимков ленты и файлов полного цикла."""
from color import *
import color
def study():
    # После заполнения пустоты постоянны. Для двух состояний XOR гасит
    # обязательную единицу в вершине. Разность переходит в себя за один шаг.
    d=delta.copy()
    assert not (d>1).any() and d.sum()==101250
    d[:-1]=d[1:].copy()
    d[-1]=0
    previous=d[0].copy()
    previous[255]=0
    for i in range(1,N):
        reach=min(i,N-1-i)
        left=255-reach
        right=256+reach
        parents=np.pad(previous,(1,1))
        d[i,left:right:2]^=(parents[:-2]^parents[2:])[left:right:2]
        previous=d[i]
    assert np.array_equal(d,delta)
    assert np.array_equal(raw[:N]^d,raw[half:half+N])
    for k,count in r['changed'].items():
        assert np.count_nonzero(lower((int(k)-start)%P)!=lower(0))==count
    color.past=rows()
    import hashlib
    combined=np.vstack([color.past[:N],lower(0)])
    assert hashlib.sha256(combined.tobytes()).hexdigest()==r['sha256BothAtStart']==r['sha256BothAfterPeriod']
    assert np.array_equal(color.past[:N],color.past[P:P+N])
    with Image.open(out/'trail.png') as im:assert np.array_equal(np.asarray(im),paint(color.past[N:]))
    with Image.open(out/'shots.gif') as anim,zipfile.ZipFile(out/'shots.zip') as z:
        assert anim.n_frames==len(z.namelist())==P//N==256
        for j,f in enumerate(z.namelist()):
            anim.seek(j)
            i=(j+1)*N
            a=shot(i)
            assert anim.info['duration']==200
            assert z.read(f)==(out/'shots'/f).read_bytes()
            with Image.open(io.BytesIO(z.read(f))) as img:
                assert img.info['transparency']==5 and np.array_equal(np.asarray(img),a)
                assert img.convert('RGBA').tobytes()==anim.convert('RGBA').tobytes()
    print('Mask, trail and 256 PNG/GIF OK')
def movie_check():
    file=tmp/'double512.mp4'
    v=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-of','json',str(file)]))['streams'][0]
    assert (v['width'],v['height'],v['avg_frame_rate'],int(v['nb_frames']))==(512,1024,'50/1',P)
    assert float(v['duration'])==P/50
    print('MP4',v['duration'])
def frames():
    with zipfile.ZipFile(tmp/'steps512.zip') as z:
        assert len(z.infolist())==P
        for i in range(P):
            file=z.infolist()[i]
            assert file.filename=='frame-%05d.png'%(start+i)
            data=z.read(file)
            if i%521==0 or i in (P//2-1,P//2,P-1):
                with Image.open(io.BytesIO(data)) as im:assert np.array_equal(np.asarray(im),paint(lower(i)))
    print(P,'PNG, CRC and sample OK',flush=True)
    with Image.open(tmp/'steps512.gif') as anim:
        assert anim.info['loop']==0 and anim.size==(N,N)
        for i in range(P):
            anim.seek(i)
            assert anim.info['duration']==40
            if i%521==0 or i in (P//2-1,P//2,P-1):
                assert anim.convert('RGB').tobytes()==indexed(paint(lower(i))).convert('RGB').tobytes()
        assert anim.n_frames==P
    print(P,'GIF OK')
if __name__=='__main__':
    study()
    movie_check()
    frames()
