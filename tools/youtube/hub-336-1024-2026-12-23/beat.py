"""One grid step per sixteenth. Generate all pressure samples for this export."""
import json, sys, wave
from pathlib import Path
import numpy as np

out = Path(sys.argv[1])
events = json.loads((out/'events.json').read_text())
sr = 48000
size = 1025 * (sr//24)
bus = np.zeros((size, 2))
rng = np.random.default_rng(3361024)
changes = np.array([e['changes'] for e in events], dtype=float)
levels = (changes-changes.min(0))/np.ptp(changes, axis=0)

def times(seconds):
    return np.arange(round(seconds*sr))/sr

def noise(t, low, high):
    # Fresh band-limited noise for each hit, never a recorded voice.
    f = np.fft.rfftfreq(len(t), 1/sr)
    spectrum = np.fft.rfft(rng.standard_normal(len(t)))
    band = (1-np.exp(-(f/low)**4))*np.exp(-(f/high)**6)
    y = np.fft.irfft(spectrum*band, len(t))
    return y/y.std()

def env(t, attack, decay):
    return (1-np.exp(-t/attack))*np.exp(-t/decay)*np.minimum(1,(t[-1]-t)/.005)

def place(start, samples, pan=0):
    n = min(size-start, len(samples))
    if n>0:
        bus[start:start+n] += samples[:n,None]*np.sqrt([1-pan,1+pan])

for k,(e,(core,near,far,rim)) in enumerate(zip(events, levels)):
    pos = e['frame']*(sr//24)
    if not sum(e['changes']): continue
    # The same unpitched drum gestures on every beat. Grid activity
    # controls strength, texture and release, never a note sequence.
    if k%4==0:
        t = times(.47)
        phase = 2*np.pi*(49*t + 3.4*(1-np.exp(-t/.019)) + .62*(1-np.exp(-t/.0025)))
        driver = np.sin(phase)+.15*np.sin(2*phase)+.066*np.sin(3*phase)
        kick = np.tanh(1.85*driver)*env(t,.0006,.134+.044*core)
        kick += .14*noise(t,1100,6100)*env(t,.00015,.004)
        place(pos, (.73+.20*core)*kick)
    if k%8==4:
        for j,delay in enumerate((0,430,917,1360)):
            t=times(.042 if j<3 else .19)
            body = .68*noise(t,900,3000)+.32*noise(t,3300,7500)
            place(pos+delay, (.145+.105*near)*body*env(t,.00032,.005 if j<3 else .041),
                  (.22 if j%2 else -.22))
    if k%4==2:
        t = times(.232)
        hiss = .72*noise(t,6000,13900)+.28*noise(t,3100,9300)
        place(pos,(.102+.077*far)*hiss*env(t,.00037,.031+.047*rim),.08)
    elif k%2:
        t=times(.062)
        place(pos,(.035+.081*rim)*noise(t,7000,14700)*env(t,.00024,.009+.007*far),
              (.34 if k%4==1 else -.34))
    if k%4 and (near>.53 or rim>.68):
        t=times(.099)
        tap=noise(t,310,1030)*.73+noise(t,2100,4100)*.27
        place(pos,(.043+.10*near)*tap*env(t,.0007,.016+.006*core),.38*(far-rim))
    # Very short stereo room reflections, computed from this new attack.
    if k%4==2 or k%8==4:
        t=times(.205)
        for side in [-1,1]:
            place(pos+1830+side*373,.029*(.57+rim)*noise(t,1400,7900)*env(t,.006,.051),.7*side)

bus = np.tanh(1.36*bus)
bus[-4800:] *= np.cos(np.linspace(0,np.pi/2,4800))[:,None]**2
bus *= .85 / np.max(np.abs(bus))
with wave.open(str(out/'grid.wav'),'wb') as wav:
    wav.setparams((2,2,sr,0,'NONE','NONE'))
    wav.writeframes(np.rint(bus*32767).astype('<i2').tobytes())
