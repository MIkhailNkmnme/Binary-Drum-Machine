"""Независимый пересчёт сжатого Серпинского. Запуск без зависимостей."""
from collections import Counter
import json
from pathlib import Path

N = 512
bits = [int((c & r) == c) for r in range(N) for c in range(r+1)]
length = len(bits)
R = 0
while (2*R+1)**2 < length:
    R += 1
side = 2*R+1
# Координаты от центра, вправо X, вниз Y. Отдельно перечисляем стороны каждого кольца.
points = [(0,0)]
for r in range(1,R+1):
    points.extend((x,-r) for x in range(1-r,r+1))
    points.extend((r,y) for y in range(1-r,r+1))
    points.extend((x,r) for x in range(r-1,-r-1,-1))
    points.extend((-r,y) for y in range(r-1,-r-1,-1))
assert len(points)==len(set(points))==side**2
slots = {xy:i for i,xy in enumerate(points[:length])}
def field(t):
    out = {}
    for x,y in points:
        i,j = slots.get((x,y)),slots.get((y,x))
        a = str(bits[(i+t)%length]) if i is not None else '·'
        b = str(bits[(j-t)%length]) if j is not None else '·'
        out[x+R,y+R]=a+b
    return out

def split_and_join(f,nx,ny):
    groups = [dict() for _ in range(nx*ny)]
    for (x,y),p in f.items():
        c,i = divmod(x,nx)
        r,j = divmod(y,ny)
        groups[i+j*nx][c,r]=p
    recovered = {}
    for k,g in enumerate(groups):
        j,i = divmod(k,nx)
        for (c,r),p in g.items():
            x,y = c*nx+i,r*ny+j
            assert (x,y) not in recovered
            recovered[x,y]=p
    delta = sum(f.get(xy)!=recovered.get(xy) for xy in set(f)|set(recovered))
    assert sum(map(len,groups))==len(f) and delta==0
    return dict(grid=[nx,ny],sizes=Counter(map(len,groups)),differences=delta)

frames={}
for t in [0,3505,3506]:
    f=field(t)
    frames[t]=dict(counts=Counter(f.values()),center=f[R,R],above=f[R,R-1],
        phases=[split_and_join(f,nx,ny) for nx,ny in [(2,2),(4,4),(8,8),(8,16),(16,16)]])
old=field(3505)
new=field(3506)
moves=Counter((p,new[xy]) for xy,p in old.items() if '·' not in p)
assert all(tuple(a=='·' for a in p)==tuple(b=='·' for b in new[xy]) for xy,p in old.items())
comparison=dict(both=sum(moves.values()),
    pair_changed=sum(n for (a,b),n in moves.items() if a!=b),
    xor_changed=sum(n for (a,b),n in moves.items() if (a[0]!=a[1])!=(b[0]!=b[1])),
    matrix={a:{b:moves[a,b] for b in ('00','01','10','11')} for a in ('00','01','10','11')})
print(comparison)
out=dict(N=N,length=length,ones=sum(bits),side=side,frames=frames,comparison=comparison)
Path(__file__).with_name('frames.json').write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
for t,frame in frames.items():
    print(t,frame['counts'],frame['center'],frame['above'])
print(frames[3505]['phases'])
