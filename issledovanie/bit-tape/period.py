# Encode the triangle on one checkerboard in motion-relative rows.
import json, math
from pathlib import Path
from flint import nmod_poly  # python-flint 0.9.0

def states(d):
    a=[0]*d
    a[-1]=(1<<d)-1
    while True:
        yield a
        a[-1]=(1<<(d-1))|1|(a[-3]<<1)
        for i in range(d-2,-1,-1):
            a[i]=((a[i-2]<<1) if i>1 else 0) ^ ((a[i+1]^(a[i+1]>>1))&((1<<(i+1))-1))
def orbit(d):
    basis={}
    for n,a in enumerate(states(d)):
        k=1<<n
        flat=1
        for v in a: flat=flat<<d|v
        while flat:
            i=flat.bit_length()
            if i not in basis:break
            other,tag=basis[i]
            k^=tag;flat^=other
        if not flat:
            t=(k&-k).bit_length()-1
            k>>=t
            return t,k
        basis[i]=(flat,k)

# The first dependency is x**t * p. The constant coordinate linearizes the two fixed ends.
t,p=orbit(256)
diff=[0]*256
for n,a in enumerate(states(256)):
    if n>=t-1 and (p>>(n-t+1))&1:
        for r in range(256):diff[r]^=a[r]
    if n>=t-2+p.bit_length():break
# At k=t-1, p(shift) gives the difference from the periodic extension.
if not diff[254]:raise ValueError('Check the last transient interlaced row')
factors=[]
# https://homes.cerias.purdue.edu/~ssw/cun/pmain1126a.txt
poly=nmod_poly([int(b) for b in bin(p)[2:][::-1]],2)
x=nmod_poly([0,1],2)
# Cunningham Project, Tables 2-, 2+, 2LM, 2+(4k). P41 and P142 are the respective residual primes.
known=[43,3,5,7,11,13,17,23,31,41,73,89,127,151,331,683,2143,
 3391,23279,65993,1868569,1066818132868207,227,48817,636190001,491003369344660409,
 10384593717069655112945804582584321,58309,2362153,15079116213901326178369,
 983,7707719,110097436327057,6976447052525718623,19970905118623195851890562673,3717542676439779473786876643915388439,
 601,1801,71,122921,39551,60816001,535347624791488552837151,
 251,4051,281,86171,1051,110251,347833278451,34010032331525251,
 113,29,101,8101,268501,47392381,7416361,701,2430065924693517198550322751963101,1038213793447841940908293355871461401,
 61681,15790321,401,340801,2787601,3173389601,84179842077657862011867889681,2801]
period=1
for f,e in poly.factor()[1]:
    d=f.degree()
    seq=(1<<d)-1
    left=seq
    primes=[]
    for q in known:
        if left%q==0:primes.append(q)
        while left%q==0:left//=q
    if left>1:
        if (d,len(str(left))) not in [(491,41),(1400,142)]:raise ValueError((d,left))
        primes.append(left)
    order=seq
    for q in primes:
        while order%q==0 and x.pow_mod(order//q,f)==1:order//=q
    extra=1<<(e-1).bit_length()
    factors.append(dict(degree=d,multiplicity=e,divisor=seq//order,multiplier=extra))
    period=math.lcm(period,extra*order)
result=dict(period=str(2*period),step4=str(period//2),first=2*t+3,
    preperiod=t,polynomial=hex(p),degree=p.bit_length()-1,factors=factors,
    lastMismatch=diff[254].bit_count())
Path(__file__).with_suffix('.json').write_text(json.dumps(result,indent=2)+'\n',encoding='utf-8')
print(result['first'],len(result['period']),result['period'][:16],result['lastMismatch'])
