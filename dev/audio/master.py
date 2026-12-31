"""Local processing only. Usage: python dev/audio/master.py music|voice.
Requires ffmpeg with libopus, NumPy, SciPy, soundfile and requests.
"""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import json, math, subprocess, sys
import numpy as np
import soundfile as sf
from scipy import signal
from eleven import ROOT, WORK, digest

AUDIO = ROOT / 'assets/audio'
RATE = 48000

def ff(args, data=None):
    return subprocess.run(['ffmpeg','-nostdin','-hide_banner','-loglevel','error',*args],
        input=data,stdout=subprocess.PIPE,check=True).stdout

def measure(path):
    stats = subprocess.run(['ffmpeg','-nostdin','-hide_banner','-i',str(path),'-af',
        'ebur128=peak=true:framelog=verbose','-f','null','-'],stderr=subprocess.PIPE,check=True).stderr.decode()
    tail = stats.split('Summary:')[-1]
    return tuple(float(tail.split(k)[1].split()[0]) for k in ['I:', 'Peak:'])

def wrap(x, name):
    # Match a window near the opening with one in the final bars. Compare
    # transient patterns and spectral balance, not just a single zero crossing.
    sr = 12000
    low = signal.resample_poly(x.mean(axis=1),1,4)
    freqs,_,spec = signal.stft(low, sr, nperseg=960,noverlap=840)
    energy = np.array([np.linalg.norm(spec[(freqs>=l)&(freqs<r)],axis=0)
        for l,r in [(30,130),(130,310),(310,680),(680,1500),(1500,3000),(3000,5500)]])
    z = np.log(energy+1e-5)
    flux = np.maximum(np.diff(z,axis=1,prepend=z[:,:1]),0).mean(axis=0)
    z = np.vstack([z,flux,flux])
    z = (z-z.mean(axis=1,keepdims=True))/(z.std(axis=1,keepdims=True)+1e-6)
    loud = 20*np.log10(energy.sum(axis=0)+1e-8)
    floor = np.percentile(loud,60)-10
    n = 225 if name in ('boss','combat') else 385
    best=(float('inf'),)
    for i in range(36,735,8):
        if loud[i:i+n].mean()<floor: continue
        a=z[:,i:i+n]
        b=z[:,i+6070:-32]
        if b.shape[1]<n:continue
        # Sum of squared feature distances for each candidate end window.
        c = np.cumsum(np.r_[0,(b*b).sum(axis=0)])
        err = ((a*a).sum()+c[n:]-c[:-n]-2*sum(signal.correlate(v,u,'valid') for u,v in zip(a,b)))/n
        for ix in np.argsort(err)[:6]:
            j=i+6070+ix
            if loud[j:j+n].mean()<floor or loud[j-120:j].mean()<floor:continue
            cost=err[ix]+.035*abs((j-i)/100-69)
            best=min(best,(cost,i,j))
    _,i,j=best
    i,j,n=[round(t*RATE/100) for t in (i,j,n)]
    # Refine the alignment in samples, within 10 ms of the chosen beat.
    a=x[i:i+n].mean(axis=1)
    b=x[j-480:j+n+480].mean(axis=1)
    j+=int(np.argmax(signal.correlate(b,a,'valid')))-480
    theta=np.linspace(0,np.pi/2,n)[:,None]
    seam=x[j:j+n]*np.cos(theta)+x[i:i+n]*np.sin(theta)
    loop=np.concatenate((seam,x[i+n:j]))
    # Move the file split to an ordinary continuous part of the phrase.
    mid=round(len(loop)*.5)
    split=mid+np.argmin(np.abs(loop[mid:mid+2400]).max(axis=1))
    # Keep the opening character of the prompt for the first visit to the mood.
    if name=='explore': split=n-2400+np.argmin(np.abs(loop[n-2400:n]).max(axis=1))
    return np.roll(loop,-split,axis=0),[round(v/RATE,5) for v in (i,j,n,split)]

def trimmed(x):
    # Retain quiet consonants, breaths and natural pauses within the line.
    size=RATE//100
    windows=np.pad(x,(0,(-len(x))%size)).reshape(-1,size)
    rms=np.sqrt((windows**2).mean(axis=1))
    idx=np.flatnonzero(rms>max(.00045,rms.max()*.006))
    if not len(idx): raise ValueError('silent line')
    x=x[max(0,(idx[0]-7)*size):(idx[-1]+12)*size].copy()
    x[:240]*=np.linspace(0,1,240)
    x[-960:]*=np.linspace(1,0,960)
    return x

def encode(path, data, music):
    stage=WORK/(path.stem+'.wav')
    sf.write(stage,data,RATE,subtype='FLOAT')
    start,peak=measure(stage)
    assert math.isfinite(start) and math.isfinite(peak)
    goal=-18.5 if music else -18
    gain=goal-start
    # Only catch transient peaks, before the Opus encoder.
    path.parent.mkdir(parents=True,exist_ok=True)
    for attempt in range(3):
        limiter=',alimiter=limit=0.72:attack=4:release=80:level=0:latency=1' if peak+gain>-2.8 else ''
        ff(['-y','-i',str(stage),'-af',f'volume={gain:.2f}dB'+limiter,'-c:a','libopus',
            '-b:a','112k' if music else '52k','-vbr','constrained','-application','audio',
            '-map_metadata','-1','-f','ogg',str(path)])
        lufs,real_peak=measure(path)
        if abs(lufs-goal)<.65: break
        gain+=goal-lufs
    dur=len(data)/RATE
    peak=real_peak
    assert abs(lufs-goal)<1.25 and peak<-.9,(path,lufs,peak)
    return dict(duration=round(dur,5),lufs=lufs,peak=peak,bytes=path.stat().st_size)

def process(name):
    master=WORK/(WORK/(name+'.source')).read_text()
    raw=ff(['-i',str(master),'-af','highpass=f=34,equalizer=f=2050:t=o:w=2:g=-2.8',
            '-ar',str(RATE),'-ac','2','-f','f32le','-'])
    x=np.frombuffer(raw,dtype='float32').reshape(-1,2)
    loop,join=wrap(x,name)
    path=AUDIO/'music'/(name+'.ogg')
    stats=encode(path,loop,True)
    decoded,_=sf.read(path)
    stats.update(join=join,edge=round(float(np.max(abs(decoded[0]-decoded[-1]))),5),
        p99=round(float(np.percentile(abs(np.diff(decoded,axis=0)),99.99)),5))
    print(name,stats,flush=True)
    assert stats['edge']<stats['p99'] and 60<=stats['duration']<=90
    return stats

def speak(row):
    idx=row['id']
    meta=json.loads((WORK/(idx+'.json')).read_text())
    assert meta['textHash']==row['textHash']
    source=WORK/meta.pop('source')
    path=AUDIO/'voice'/(idx+'.ogg')
    cache=WORK/(idx+'.stats')
    sig=digest(source.read_bytes()+Path(__file__).read_bytes())
    if path.exists() and cache.exists():
        prev=json.loads(cache.read_text())
        if prev['sig']==sig and prev['ogg']==digest(path.read_bytes()):
            return prev['stats']
    x=np.frombuffer(ff(['-i',str(source),'-af','highpass=f=58','-ar',str(RATE),'-ac','1','-f','f32le','-']),dtype='float32')
    stats=dict(meta,**encode(path,trimmed(x),False),file=path.relative_to(ROOT).as_posix())
    cache.write_text(json.dumps(dict(stats=stats,sig=sig,ogg=digest(path.read_bytes()))))
    print(idx,stats['duration'],stats['lufs'],flush=True)
    return stats

if __name__=='__main__':
    if sys.argv[1]=='music':
        from score import moods
        with ThreadPoolExecutor(2) as workers:
            result=dict(zip(moods,workers.map(process,moods)))
        (WORK/'music.json').write_text(json.dumps(result,indent=2))
    elif sys.argv[1]=='voice':
        from speech import lines
        script=lines()
        primary={r['id']:r for r in script if r['id']==r['clip']}
        with ThreadPoolExecutor(4) as workers:
            clips=dict(zip(primary,workers.map(speak,primary.values())))
        output=[dict(row,**clips[row['clip']]) for row in script]
        (ROOT/'dev/audio/manifest.json').write_text(json.dumps(output,indent=2,ensure_ascii=False)+'\n',encoding='utf8')
        print(len(output),'lines', len(clips),'files',sum(c['bytes'] for c in clips.values()),'bytes')
