"""python pack.py <directory created by node table.cjs>"""
import csv,io,json,sys,zipfile,hashlib
from pathlib import Path
import numpy as np
from PIL import Image
here=Path(__file__).resolve().parent
out=Path(sys.argv[1])
scene=json.loads((here/'scene.json').read_text(encoding='utf8'))
src=np.fromfile(out/'assembly.bin',dtype=np.int8).reshape(1046,1046)
field=np.fromfile(out/'field.bin',dtype=np.int8).reshape(511,1023)
palette=np.array([[0,0,0,0]]+[list(bytes.fromhex(c[1:]))+[255] for c in scene['settings']['bitPalette']],dtype=np.uint8)
def png(a):
    f=io.BytesIO()
    canvas=Image.fromarray((a+1).astype('uint8'),'P')
    canvas.putpalette(palette[:,:3].tobytes())
    canvas.save(f,format='PNG',bits=2,transparency=0)
    return f.getvalue()
def put(z,name,b):
    z.writestr(zipfile.ZipInfo(name,(2026,12,14,0,0,0)),b,compress_type=zipfile.ZIP_DEFLATED)
def path_for(q,x,y):
    return [1+((x>>i)&1)+2*((y>>i)&1) for i in range(q.bit_length()-1)]
def archive(name,qs):
    with zipfile.ZipFile(out/name,'w') as z:
        if len(qs)>1:
            put(z,'field.png',png(field))
            put(z,'assembly.png',png(src))
            put(z,'scene.json',(here/'scene.json').read_bytes())
        for q in qs:
            table=io.StringIO()
            w=csv.writer(table,delimiter=';')
            w.writerow(['Номер','Порядок','Путь','dx','dy','Нулей','Единиц','Пустых','Файл'])
            size=(1046+q-1)//q
            recovered=np.full_like(src,-2)
            for y in range(q):
                for x in range(q):
                    a=src[y::q,x::q]
                    tile=np.full((size,size),-1,dtype=np.int8)
                    h,b=a.shape
                    tile[:h,:b]=a
                    n=y*q+x+1
                    steps=path_for(q,x,y)
                    order=1+sum((v-1)*4**i for i,v in enumerate(steps[::-1]))
                    fname=f'q{q}/phase-{n:04}-x{x}-y{y}.png'
                    put(z,fname,png(tile))
                    counts=np.bincount(tile.ravel()+1,minlength=3)
                    w.writerow([n,order,'.'.join(map(str,steps)),x,y,*counts[[1,2,0]],fname])
                    decoded=np.array(Image.open(io.BytesIO(z.read(fname))).convert('RGBA'))
                    assert np.array_equal(decoded,palette[tile+1])
                    recovered[y::q,x::q]=tile[:h,:b]
            assert np.array_equal(src,recovered)
            put(z,f'q{q}/phases.csv',table.getvalue().encode('utf-8-sig'))
    print(name,(out/name).stat().st_size,flush=True)
archive('phases-4.zip',[2])
archive('phases-256.zip',[16])
archive('phases-5460.zip',[2,4,8,16,32,64])
with zipfile.ZipFile(out/'frames.zip','w') as z:
    put(z,'frames.csv',(out/'frames.csv').read_bytes())
    put(z,'cycle.json',(here/'cycle.json').read_bytes())
(out/'side-inward-512-17.rgba').write_bytes(palette[src+1].tobytes())
(here/'phases-4.zip').write_bytes((out/'phases-4.zip').read_bytes())

