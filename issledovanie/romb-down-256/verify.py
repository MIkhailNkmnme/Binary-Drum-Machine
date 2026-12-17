"""Проверка готовых файлов относительно матрицы из cycle.cjs."""
from render import *
import hashlib
def verify(name,seq,read,ms):
    colors=np.array(pal,dtype='uint8').reshape(4,3)
    with zipfile.ZipFile(name+'.zip') as z,Image.open(name+'.gif') as anim:
        assert len(seq)==len(z.namelist()) and anim.info['loop']==0
        for j,(i,f) in enumerate(zip(seq,z.namelist())):
            anim.seek(j)
            assert anim.info['duration']==ms
            data=z.read(f)
            if name=='shots':assert data==(Path('shots')/f).read_bytes()
            expected=read(i)
            with Image.open(io.BytesIO(data)) as img:
                assert np.array_equal(np.asarray(img),expected)
                assert img.getpalette()[:9]==pal[:9]
                if name=='shots':assert img.info['transparency']==3
            assert anim.size==(S,S)
            image=anim.convert('RGB')
            want=Image.frombytes('RGB',(S,S),colors[expected].tobytes())
            if name=='shots':
                assert np.array_equal(np.asarray(anim.convert('RGBA'))[:,:,3]==0,outside)
                assert np.array_equal(np.asarray(image)[~outside],np.asarray(want)[~outside])
            else:
                assert image.tobytes()==want.tobytes(),j
        assert anim.n_frames==len(seq)
        print(name,len(seq),'PNG and GIF OK',flush=True)
def video():
    info=json.loads(subprocess.check_output(['ffprobe','-v','error','-count_frames','-show_streams','-of','json','double.mp4']))['streams']
    assert len(info)==1
    v=info[0]
    assert int(v['nb_read_frames'])==P and v['avg_frame_rate']=='50/1'
    assert (v['width'],v['height'])==(512,1024)
    print('video',v['nb_read_frames'],v['duration'],flush=True)
if __name__=='__main__':
    verify('shots',range(S,P,S),exposed,200)
    verify('steps',range(P),layer,40)
    video()
