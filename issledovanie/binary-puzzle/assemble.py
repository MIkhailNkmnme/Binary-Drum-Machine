"""Pack exact ternary states and compare phase signatures. Python 3 + NumPy."""
import csv
import json
from pathlib import Path
from collections import Counter
from math import factorial, prod
import sys
import numpy as np

source = Path(sys.argv[1])
dst = Path(__file__).resolve().parent / 'data'
dst.mkdir(exist_ok=True)
W = 1023
counts = []
def read(step):
    packed = np.fromfile(source/f'frame-{step}.bin', np.uint8).reshape(W,W)
    return packed&3, (packed>>2)&3, (packed>>4)&3

for row in csv.DictReader((source/'counts.csv').open()):
    r = {k:int(v) for k,v in row.items()}
    step = r['step']
    a,b,c = read(step)
    assert np.array_equal(c,b[:,::-1])
    assert np.count_nonzero(a != b)==r['direct']
    assert np.count_nonzero(a != c)==r['reflected']
    counts.append(r)
    if step in (6273,6274,6275,6276,6288,16384,32768):
        continue
    # Two cells per byte. In each nibble bits 0,1 hold CW and 2,3 CCW.
    packed = np.pad((a | (b<<2)).ravel(), (0,1))
    (packed[::2] | packed[1::2]<<4).tofile(dst/f'{step}.bin')
(dst/'counts.json').write_text(json.dumps(counts,indent=1)+'\n')

def tiles(board,f):
    side=1024//f
    return board.reshape(side,f,side,f).transpose(1,3,0,2).reshape(f*f,side,side)

def orientations(a):
    for i in range(4):
        r=np.rot90(a,i)
        yield r
        yield r[:,::-1]

def by_shape(stack,f,allow_turns):
    signatures=[]
    for part in tiles(stack,f):
        signatures.append(min(t.tobytes() for t in orientations(part)) if allow_turns else part.tobytes())
    labels=[signatures.index(v) for v in signatures]
    sizes=Counter(labels)
    return dict(groups=len(sizes),forced=sum(n==1 for n in sizes.values()),
                permutations=str(prod(factorial(n) for n in sizes.values())),labels=labels)

# Predict footprints without reading a single original bit. Empty is 0.
steps=[1,2,3,4,5,6,7,8,16,64,336,500,1024,1025]
first=np.zeros((1024,1024),np.uint16)
shapes=np.zeros_like(first)
v=np.arange(511)
u=np.arange(-255,256)
pass_mask=(abs(u)[None,:]<=np.minimum(v,510-v)[:,None]) & (((u[None,:]+v[:,None])%2)==0)
for k in range(1025):
    radius=(k+3)//4
    dx,dy=[(-radius,0),(0,-radius),(radius,0),(0,radius)][k%4]
    if k in (1,2): dx,dy=-k,0
    x,y=511-dx,256-dy
    rect=first[y:y+511,x-255:x+256]
    rect[(rect==0)&pass_mask]=k+1
    if k+1 in steps:
        observed=np.pad(read(k+1)[0]!=0,((0,1),(0,1)))
        assert np.array_equal(first!=0,observed)
        shapes=(shapes<<1)|observed

a,b,_=read(6272)
board=np.pad(a,((0,1),(0,1)))
assert np.array_equal(board!=0,first!=0)
masks={'outline':(first!=0),'history':shapes,'first':first}
result={}
for f in [2,4,8]:
    original=tiles(board,f)
    recovered=np.zeros_like(board)
    seen=np.zeros_like(board)
    for i,part in enumerate(original):
        y,x=divmod(i,f)
        recovered[y::f,x::f]=part
        seen[y::f,x::f]+=1
    assert np.all(seen==1) and np.array_equal(recovered,board)
    # Compare full byte strings, not just checksums. All four rotations,
    # both mirror choices, and the optional complement preserve empty cells.
    matches=Counter()
    for part in original:
        for t in orientations(part):
            matches[t.tobytes()]+=1
            matches[np.where(t==0,0,3-t).astype('u1').tobytes()]+=1
    possibilities=[matches[t.tobytes()] for t in original]
    data={key:by_shape(val,f,False) for key,val in masks.items()}
    data['unknown_direction']=by_shape(first,f,True)
    data['reference']=dict(min=min(possibilities),max=max(possibilities),errors=int((board!=recovered).sum()))
    data['parts']=[dict(zeros=int((p==1).sum()),ones=int((p==2).sum()),changed=int(np.count_nonzero(p!=q)))
        for p,q in zip(original,tiles(np.pad(b,((0,1),(0,1))),f))]
    result[f]=data
    print(f,[(key,item['groups'],item['forced'],item['permutations']) for key,item in data.items() if 'groups' in item],data['reference'])
(dst/'pieces.json').write_text(json.dumps(result,indent=1)+'\n')

# Find short witnesses among measured steps using exact equivalence classes.
from itertools import combinations
def shortest(f):
    streams=[]
    for k in steps:
        rows=tiles((first>0)&(first<=k),f)
        keys={}
        ids=[]
        for p in rows:
            for rotated in orientations(p):
                key=np.packbits(rotated).tobytes()
                ids.append(keys.setdefault(key,len(keys)))
        streams.append(ids)
    def witness(n):
        for size in range(1,len(steps)+1):
            for ids in combinations(range(len(steps)),size):
                tuples=zip(*(streams[j][::n] for j in ids))
                if len(set(tuples))==8*f*f//n:
                    return [steps[j] for j in ids]
        return None
    all_poses=Counter(t.tobytes() for p in tiles(first,f) for t in orientations(p))
    unique=sum(all_poses[p.tobytes()]==1 for p in tiles(first,f))
    return {'fixed':witness(8),'turns':witness(1),'unique_pose_full':unique}
witnesses={f:shortest(f) for f in [2,4,8]}
print(witnesses)
(dst/'witnesses.json').write_text(json.dumps(witnesses,indent=1)+'\n')

# Blind reconstruction. Ground truth is not passed to solve(). Mask templates
# were generated above using only the path and triangle extents.
def pose(a, i):
    r=np.rot90(a,i//2)
    return r[:,::-1] if i%2 else r

def complement(a):
    return np.where(a==0,0,3-a).astype(np.uint8)

def calibrate():
    # The first two passes touch opposite checkerboards. Each equals
    # Pascal modulo two. 0=empty, 1=zero, 2=one.
    out=np.zeros((1024,1024),np.uint8)
    for apex in [511,512]:
        for r in range(511):
            width=min(r,510-r)
            for dx in range(-width,width+1,2):
                j=(r+dx)//2
                out[256+r,apex+dx]=1+int((j&r)==j)
    return out

def solve(parts,f,model,calibration):
    labels={p.tobytes():i for i,p in enumerate(tiles(model,f))}
    keys=tiles(calibration,f)
    solution=np.zeros((1024,1024),np.uint8)
    mapping=[]
    for observed,second,final in parts:
        hits=[]
        for op in range(8):
            j=labels.get(pose(observed,op).tobytes())
            if j is not None: hits.append((j,op))
        if len(hits)!=1: raise ValueError('ambiguous placement')
        j,op=hits[0]
        known=keys[j]
        y,x=np.argwhere(known>0)[0]
        early=pose(second,op)
        neg=bool(known[y,x]!=early[y,x])
        if not np.array_equal(known,complement(early) if neg else early):
            raise ValueError('inconsistent polarity')
        current=pose(final,op)
        dy,dx=divmod(j,f)
        solution[dy::f,dx::f]=complement(current) if neg else current
        mapping.append([j,op,neg])
    if len(set(item[0] for item in mapping))!=f*f: raise ValueError('duplicate placement')
    return solution,mapping

observed=np.fromfile(source/'growth.bin',np.uint16).reshape(1024,1024)
assert np.array_equal(first,observed)
second=np.pad(read(2)[0],((0,1),(0,1)))
calibration=calibrate()
assert np.array_equal(second,calibration)
blind={}
for f in [2,4,8]:
    pieces=[]
    for j,(mask2,early,final) in enumerate(zip(tiles(observed,f),tiles(second,f),tiles(board,f))):
        op=(j*5+j//4+3)%8
        neg=(j%3==0)
        pieces.append((pose(mask2,op),pose(complement(early) if neg else early,op),
                       pose(complement(final) if neg else final,op)))
    shuffled=[pieces[(13*i+7)%(f*f)] for i in range(f*f)]
    restored,mapping=solve(shuffled,f,first,calibration)
    wrong=int(np.count_nonzero(restored!=board))
    blind[f]=dict(errors=wrong,mapping=mapping)
    print('Blind',f,'errors',wrong,'inversions',sum(t[2] for t in mapping))
    assert wrong==0
(dst/'blind.json').write_text(json.dumps(blind,indent=1)+'\n')
