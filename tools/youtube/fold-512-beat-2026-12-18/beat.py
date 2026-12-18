"""Original synthesis from the folded binary field. No sample input."""
from pathlib import Path
import sys, json, subprocess as sp, wave
import numpy as np
dest=Path(sys.argv[1])
events=json.loads(Path(__file__).with_name('events.json').read_text())
rate=48000
rng=np.random.default_rng(512122385)
mix=np.zeros((len(events)*rate//2,2),np.float32)
tau=2*np.pi
def clock(d):
    return np.arange(round(d*rate))/rate
def note(start,s,level,pan=0):
    k=round(start*rate)
    n=min(len(s),len(mix)-k)
    if n<=0:return
    v=level*s[:n]*np.minimum(1,(len(s)-np.arange(n))/300)
    mix[k:k+n]+=v[:,None]*np.sqrt([1-pan,1+pan])
def env(t,r,d):
    return (1-np.exp(-t/r))*np.exp(-t/d)
def metal(start,length,vol,pan):
    t=clock(length)
    hiss=np.diff(rng.standard_normal(len(t)+1))*.33
    note(start,(hiss+.13*np.sin(tau*7389*t)*np.sin(tau*4831*t))*env(t,.0004,length/4),vol,pan)
def pluck(start,f,vol,pan,edge):
    t=clock(.78)
    phase=tau*f*t
    s=np.sin(phase+edge*np.exp(-20*t)*np.sin(2*phase))+.29*np.sin(2.003*phase)+.11*np.sin(3*phase)
    note(start,s*env(t,.003,.136),vol,pan)
    note(start+.375,s*env(t,.007,.116),vol*.27,-pan)
    note(start+.75,s*env(t,.008,.105),vol*.1,pan)
def fundamental(n):
    return 55*2**(n/12)
# A minor pentatonic. The axis seam and the radial onset map choose the notes.
scale=[0,3,5,7,10,12,15,17,19]
for i,e in enumerate(events):
    at=i/2
    bar=i//4
    part=bar//8
    q=e['quarters']
    rings=e['rings']
    density=e['ones']/130561
    intensity=min(1,(sum(q)/30000)**.5)
    if not e['ones']:continue
    if i%8==0:
        root=[0,-5,-2,3][(e['axes']//16+int(np.argmax(rings)))%4]
        if i%32==0 or i==248:root=0
    f=fundamental(root)
    drop=part==4 and bar<36
    last=i>=252
    # A fresh pitch sweep with a short transient for every new picture.
    t=clock(.48)
    tail=49+4*density
    kick=np.sin(tau*(tail*t+(105+28*intensity)*.021*(1-np.exp(-t/.021))))
    kick+=.17*rng.standard_normal(len(t))*np.exp(-t/.002)
    note(at,np.tanh(1.65*kick)*env(t,.00065,.127),(.53+.12*intensity)*(.55 if drop else 1))
    if i%2 and not drop and not last:
        for z in (0,.012,.022):
            t=clock(.195)
            snare=.45*np.sin(tau*(178+e['axes']%39)*t)*np.exp(-t/.036)
            noise=rng.standard_normal(len(t))
            snare+=(noise-np.roll(noise,3))*.32
            note(at+z,snare*env(t,.0008,.057),.22 if z==.022 else .124,(z-.011)*18)
    if i%8==0:
        # Slowly beating harmonic voices. No stored wavetable.
        for j,n in enumerate([0,7,12,15 if root!=-2 else 17]):
            t=clock(4.25)
            a=tau*f*2**(n/12)*2*t
            pad=np.sin(a)+.52*np.sin(a*1.003)+.22*np.sin(2*a)
            duck=1-.5*np.exp(-18*(t%.5))
            note(at,pad*env(t,.28,2.2)*duck,.046+.015*intensity,(-1)**j*(.27+.14*j))
    if not last:
        for j in range(4):
            onset=at+j*.125+(.011 if j%2 else 0)
            accent=min(1,q[j]/7000)
            if j==2 or (part in (2,3,5,6) and (rings[j+3]>>3)&1):
                metal(onset,.141 if j==2 else .052,(.074+.063*accent)*(.46 if drop else 1),(-1)**j*.35)
            if not drop and (j==2 or (j==3 and part in (2,3,5,6) and q[j]%5<2)):
                t=clock(.23 if j==2 else .116)
                phi=tau*f*(2 if j==3 else 1)*t
                bass=np.sin(phi)+.36*np.sin(2*phi)+.18*np.sin(3*phi)
                note(onset,np.tanh(1.26*bass)*env(t,.007,.132),.31+.11*accent)
            if j==0 or (j==3 and part in (1,2,3,4,5,6) and rings[5]%3==0) or (j==2 and part in (3,6)):
                tone=scale[(rings[2*j+1]//61+e['axes']//12+2*j)%len(scale)]
                pluck(onset,fundamental(tone)*4,.073+.055*accent,(-1)**(j+i)*.48,.5+density*2)
    else:
        pluck(at,fundamental([12,7,3,0][i-252])*4,.14,0,.7)
    if i%32==31 and not last:
        for j in range(4):
            metal(at+.25+j*.0625,.07,.09+j*.024,-.55+j*.36)
mix[-rate:]*=np.linspace(1,0,rate)[:,None]
mix=np.tanh(mix*1.42)
mix*=.87/np.max(abs(mix))
with wave.open(str(dest/'beat.wav'),'wb') as wav:
    wav.setparams((2,2,rate,0,'NONE','NONE'))
    wav.writeframes((mix*32767).round().astype('<i2').tobytes())
print('Synthesized',len(mix),'stereo frames',flush=True)
sp.run(['ffmpeg','-nostdin','-v','error','-y','-i',str(dest/'visual.mp4'),'-i',str(dest/'beat.wav'),
        '-map','0:v','-map','1:a','-c:v','copy','-c:a','aac','-b:a','320k','-movflags','+faststart',
        '-metadata','title=Zerkalius · Общий ромб N=512 · 120 BPM',str(dest/'Zerkalius-N512-Diamond-Beat-4K.mp4')],check=True)
