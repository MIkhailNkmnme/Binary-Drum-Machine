"""Synthesize one soundtrack for both encodings of the same Three Serps film."""
import json
import sys
import os
import wave
from pathlib import Path

import numpy as np

out = Path(sys.argv[1])
events = json.loads((out / 'events.json').read_text())
stride = int(os.environ.get('STRIDE',8))
last, period = 9216//stride, 1024//stride
if len(events) != last+1 or any(e['at'] != -stride*i for i,e in enumerate(events)):
    raise ValueError('Expected the uninterrupted negative branch, 0 through -9216')

rate, step = 48000, 9600
size = (len(events)+10)*step
mix = np.zeros((size, 2), dtype=np.float32)
rng = np.random.default_rng(921600+stride)
rise, fall = [np.array([e[name] for e in events], dtype=np.float64)
              for name in ('rise', 'fall')]
movement = rise+fall
activity = movement.sum(axis=1)
# The four parent phases use the low bit of each coordinate of the 8x8 grid.
groups = movement.reshape(-1, 4, 2, 4, 2).sum(axis=(1,3)).reshape(-1,4)

def normal(x):
    lo, hi = np.percentile(x[64:], [5,95], axis=0)
    return np.clip((x-lo)/np.maximum(hi-lo, 1), 0, 1)

energy = normal(activity)
texture = normal(groups)
pulse = normal(rise.sum(axis=1)-fall.sum(axis=1))
fine = normal(movement)

def time(seconds):
    return np.arange(round(seconds*rate))/rate

def envelope(t,attack,decay):
    return -np.expm1(-t/attack)*np.exp(-t/decay)*np.minimum(1,(t[-1]-t)/.004)

def air(t,lo,hi):
    freq = np.fft.rfftfreq(len(t),1/rate)
    spectrum = np.fft.rfft(rng.standard_normal(len(t)))
    band = -np.expm1(-(freq/lo)**4)*np.exp(-(freq/hi)**6)
    signal = np.fft.irfft(spectrum*band, len(t))
    return signal/signal.std()

def put(at,signal,pan=0):
    length = min(size-at,len(signal))
    if length>0:
        mix[at:at+length] += signal[:length,None]*np.sqrt([1-pan,1+pan])

def drum(at,strength,body):
    t = time(.396)
    phase = 2*np.pi*(48*t - 2.7*np.expm1(-t/.017) - .42*np.expm1(-t/.002))
    skin = np.sin(phase)+.19*np.sin(2*phase)+.055*np.sin(3*phase)
    hit = np.tanh(1.75*skin)*envelope(t,.00072,.117+.05*body)
    hit += .095*air(t,1200,5200)*envelope(t,.00018,.005)
    put(at,hit*strength)

def clap(at,strength,width):
    for j,offset in enumerate((0,394,781,1290)):
        t = time(.045 if j<3 else .208)
        skin = .76*air(t,820,2700)+.29*air(t,2900,7800)
        sound = skin*envelope(t,.00028,.0054 if j<3 else .035+.016*width)
        put(at+offset,sound*strength,.19 if j%2 else -.19)

def hat(at,strength,decay,pan):
    t = time(.24 if decay>.02 else .072)
    hiss = .72*air(t,5950,14700)+.28*air(t,3400,10200)
    put(at,strength*hiss*envelope(t,.00034,decay),pan)

def edge(at,amount,pan):
    t = time(.11)
    tap = .66*air(t,340,1210)+.34*air(t,1800,5400)
    put(at,amount*tap*envelope(t,.0005,.017),pan)

# Start with the opening of the grid. Every 1024 steps the trajectory reaches
# a field edge or returns to its centre. Thin out at selected returns.
for i in range(len(events)):
    if not activity[i]:
        continue
    at = i*step
    a,b,c,d = texture[i]
    density = energy[i]
    block,loc = divmod(i,period)
    layer = (block%8)
    turn = i==last
    # Leave room for the last downbeat and its decay.
    release = last-8<=i<last or (layer==7 and loc>=period-16)
    weight = min(1,np.sqrt(activity[i]/max(1,np.median(activity[64:]))))
    if i%2==0 and not release:
        drum(at,weight*(.69+.14*density+.05*a),pulse[i])
    if i%4==2 and i>=32 and (not release or i%8==6):
        clap(at,weight*(.108+.091*b),c)
    if i%2:
        hat(at,weight*(.089+.074*c),.028+.045*d,.10*(a-b))
    # Read a new eighth-resolution phase at each half-frame.
    pos = (i*9+block)%64
    accent = fine[i,pos]
    pan = .52*((pos%8)/3.5-1)
    if i>=16 and (accent>.50 or layer in (2,3,5,6) or release):
        hat(at+step//2,weight*(.033+.051*accent),.009+.006*b,pan)
    if i>=64 and (d>.69 or (layer in (3,6) and d>.40)):
        edge(at+step//2,weight*(.064+.084*d),-pan)
    if turn or (loc==0 and layer in (2,4,6)):
        for side in (-1,1):
            t = time(1.28)
            wash = air(t,3000,13400)*envelope(t,.002,.27)
            put(at,weight*(.084 if turn else .045)*wash,.68*side)
    if release:
        edge(at,weight*(.06+.09*(i%8)/7),pan)

np.tanh(mix*1.26,out=mix)
mix[-rate:] *= np.cos(np.linspace(0,np.pi/2,rate))[:,None]**2
mix *= .83/np.max(np.abs(mix))
with wave.open(str(out/'rhythm.wav'),'wb') as wav:
    wav.setparams((2,2,rate,0,'NONE','NONE'))
    for start in range(0,size,rate):
        wav.writeframes(np.rint(mix[start:start+rate]*32767).astype('<i2').tobytes())
print('Samples per channel',size,'active pictures',np.count_nonzero(activity))
print('Changes at finale',activity[-1], 'range after growth', np.percentile(activity[64:],[0,5,50,95,100]))
