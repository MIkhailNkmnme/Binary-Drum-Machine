"""Run after replay.cjs. x,y=0..1022, origin upper left, centre (511,511).
Output grid x=-129..1151, y=0..1022, fixed coordinates for all variants."""
from pathlib import Path
import numpy as np, json, os
from functools import lru_cache
os.chdir(os.environ.get("OUT",Path(__file__).parent))
slots=json.load(open('slots.json'))
n=lambda x:int(np.count_nonzero(x))
@lru_cache(None)
def field(f):
    # Minus sign in the file name means opposite rotation, not a mirror.
    src={'ccw':-10466,'both':-10466,'mirror':10466}.get(f,f)
    bits=10466 if src in ('other','unfold') else src
    a=np.fromfile(str(bits)+'.bits',dtype='i1').reshape(1023,1023)
    b=np.fromfile(str(src)+'.ink',dtype='<u4').reshape(1023,1023)
    return (a[:,::-1],b[:,::-1]) if f in ("mirror","both") else (a,b)
def phase(f,i):
    u,v=((i-1)%2,(i-1)//2) if i else (0,0)
    stride=2 if i else 1
    return tuple(t[v::stride,u::stride] for t in field(f))
def write(name,m):
    m.astype('<u4').tofile(name+'.rgba')
def compose(f,which=(4,5),detail=False):
    shape=(1023,1281)
    count=np.zeros(shape,'u1')
    raw=count.copy()
    zero=np.zeros(shape,bool)
    value=count.copy()
    ink=np.zeros((2,*shape),np.uint32)
    for k,slot in enumerate(slots):
        i=slot['i']
        x,y=slot['at']
        a,col=phase(f if k in which else 10466,i)
        region=np.s_[y:y+a.shape[0],129+x:129+x+a.shape[1]]
        mask=a>=0
        cap=mask & (np.arange(len(a))[:,None]<slot['cap'])
        raw[region]+=mask
        count[region][cap]=0
        zero[region][cap]=False
        zero[region]|=a==0
        value[region][cap]=0
        count[region]+=mask
        value[region]^=a==1
        for bit,word in enumerate((0xff7e6221,0xffecf2e1)):
            dst=ink[bit][region]
            dst[cap]=0
            use=(a==bit)&(col!=0)&((dst==0)|(col!=word))
            dst[use]=col[use]
    color=np.where(value,ink[1],ink[0])
    fallback=(value==0)&(count>=2)&(ink[1]!=0)&(ink[0]==0)
    # Only use the base zero colour if no zero participated in an all-one overlap.
    # Zero participation is tracked independently of the visible ink.
    if detail:print('raw/effective',np.bincount(raw.ravel()),np.bincount(count.ravel()),'fallback candidates',n(fallback))
    color[fallback & ~zero]=0xff7e6221
    return value,color,count,raw
base,baseink=field(10466)
orig,colors,mult,raw=compose(10466,detail=True)
write('base',colors)
data={'occupied':n(base>=0),'ones':n(base==1),'lit':n(baseink),'raw':np.bincount(raw.ravel()).tolist(),'effective':np.bincount(mult.ravel()).tolist(),'variants':{}}
for name,f in [('base',10466),('prev',10450),('one',10465),('mirror','mirror'),('ccw','ccw'),('both','both')]:
    a,c=field(f)
    rebuilt=np.full_like(a,-1)
    restored=np.zeros_like(c)
    stats=[]
    for i in range(1,5):
        b,h=phase(f,i)
        old,oldcolor=phase(10466,i)
        stats.append([n(b>=0),n(b==1),n(b!=old),n(h!=oldcolor)])
        idx=np.s_[(i-1)//2::2,(i-1)%2::2]
        rebuilt[idx]=b
        restored[idx]=h
    assert n(rebuilt!=a)==n(restored!=c)==0
    val,col,mu,ra=compose(f)
    assert n(mult!=mu)==n(ra!=raw)==0
    vis=(colors!=0); now=(col!=0)
    assert n((a>=0)!=(base>=0))==0
    item=dict(phases=stats,sourceDiff=n(a!=base),sourceOnes=n(a==1),pairDiff=stats[0][2]+stats[3][2],
              xorDiff=n(val!=orig),xorOnes=n(val),visible=n(now),appear=n(now&~vis),lost=n(vis&~now),
              change=n(colors!=col),union=n(vis|now),remain=n((mu>0)&~vis&~now),
              sourceNew=n((c!=0)&(baseink==0)),sourceHidden=n((c==0)&(baseink==0)&(base>=0)))
    data['variants'][name]=item
    print(name,item)
    if name!='base':
        write(name,col)
        write(name+'-diff',np.where(val!=orig,0xff8ce2ff,np.where(mu,0xff312214,0)))
    if name in ('prev','one'):
        full,fc,_,_=compose(f,range(7))
        item.update(fullDiff=n(full!=orig),fullOnes=n(full),fullVisible=n(fc))
        write(name+'-full',fc)
        if name=='one':
            low,lc,_,_=compose(f,range(3,7))
            assert n(low!=val)==n(lc!=col)==0
print(data['occupied'],data['ones'],data['lit'])
b1,c1=field('other')
ba,ca=field('unfold')
assert n((c1!=0)&(baseink!=0))==0 and n((c1|baseink)!=ca)==0 and n((ca!=0)!=(base>=0))==0
data['sourceComplement']=n(c1)
for key,f in [('other','other'),('unfold','unfold')]:
    v,c,m,r=compose(f,range(7))
    assert n(v!=orig)==0
    data[key]=dict(visible=n(c),both=n((colors!=0)&(c!=0)),neither=n((m>0)&(c==0)&(colors==0)),changedBits=n(v!=orig))
    print(key,data[key])
    write(key,c)
write('occupancy',np.array([0,0xff504028,0xffdfc94c,0xffff96a6,0xff79bdff],dtype=np.uint32)[mult])
# Render exact cell coordinates directly from the numerical fields.
import struct,zlib
def chunk(key,value):
    return struct.pack('>I',len(value))+key+value+struct.pack('>I',zlib.crc32(key+value))
for file in [Path(k+'.rgba') for k in ['base','prev','one','mirror','ccw','both','other','unfold','occupancy','prev-full','one-full']+ [k+'-diff' for k in ('prev','one','mirror','ccw','both')]]:
    rgba=np.fromfile(file,'u1').reshape(1023,1281,4)
    lines=b''.join(bytes([0])+row.tobytes() for row in rgba)
    header=struct.pack('>IIBBBBB',1281,1023,8,6,0,0,0)
    file.with_suffix('.png').write_bytes(bytes.fromhex('89504e470d0a1a0a')+chunk(b'IHDR',header)+chunk(b'IDAT',zlib.compress(lines,6))+chunk(b'IEND',b''))
json.dump(data,open('result.json','w'),ensure_ascii=False,indent=2)
