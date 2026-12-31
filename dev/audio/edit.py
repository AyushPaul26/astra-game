"""Reproducible, frame-accurate edit of the isolated Chrome captures. No retiming.
Run from the repository root with Python, numpy and an NVENC build of ffmpeg.
"""
from pathlib import Path
import numpy as np
import sys,subprocess,json,re
ROOT=Path(__file__).resolve().parents[2]
RAW=ROOT/'output/Recordings/Voiced'
FPS=60
HZ=48000
S=HZ//FPS
preview=[('Gate fight','gate-02',19.466667,78.833333)]
show=[
    ('ASTRA — The Bell of Two Shores', 'intro-02', 0.84, 46.575),
    ('', 'intro-02', 49.0333, 79.25),
    ('Chapter I — Hurry and the shrine lamp', 'quay-01', 4.05, 81.45),
    ('The red gate and the two knocks', 'gate-02', 26.25, 104.5),
    ('Chapter II — The burning harbor', 'fire-02', 4.1, 58.3),
    ('Chapter III — Mira in the flooded market', 'crossing-01', 1.84, 65.05),
    ('Chapter IV — Captain Tomoe', 'tomoe-02', 10.35, 65.85),
    ('', 'tomoe-02', 67.8, 99.6),
    ('Chapter V — Down to the ferry', 'river-02', 1.39, 48.85),
    ('Chapter VI — The stairs', 'stairs-02', 4.46, 21.15),
    ('', 'stairs-02', 22.54, 39.4),
    ('Kurogane and the iron clasps', 'stairs-02', 43.17, 83.7),
    ('Arun and Mira — The signal', 'finale-02', 5, 41.1),
    ('', 'intro-01', 6, 12.5),
]
def call(*args,info=False):
    cmd=['ffmpeg','-hide_banner','-nostdin','-loglevel','info' if info else 'error','-nostats',*map(str,args)]
    p=subprocess.run(cmd,stdout=subprocess.DEVNULL,stderr=subprocess.PIPE,encoding='utf-8',errors='replace')
    if p.returncode:raise RuntimeError(p.stderr[-1600:])
    return p.stderr

def source(name):
    folder=RAW/name
    meta=json.loads((folder/'info.json').read_text())
    assert meta['rate']==HZ
    sound=np.memmap(folder/'mix.pcm',dtype='<i2',mode='r').reshape(-1,2)
    if meta['errors']:
        # Accept only an isolated early time stamp corrected on the next
        # buffer. Reject a real loss, a silent block or a repeated PCM block.
        gaps=[(i,n) for i,n in meta['gaps'] if i>=3]
        assert len(gaps)==2 and gaps[1][0]==gaps[0][0]+1
        assert -512<=gaps[0][1]<0 and gaps[0][1]+gaps[1][1]==0
        i=gaps[0][0]
        blocks=sound[(i-1)*4096:(i+3)*4096].reshape(-1,256)
        assert blocks.any(axis=1).all() and np.any(blocks[1:]!=blocks[:-1],axis=1).all()
    # A quiz page briefly suspends the audio context as it opens. Its sample
    # clock stands still during that interval. Restore only those recorded
    # silences so the whisper and the two knocks remain at their wall times.
    stops=[(e[0],e[3]) for e in meta['events'] if e[1:3]==['clock','suspended'] and e[0]<meta['secondsVideo']]
    if stops:
        clocks=np.asarray(meta['sync'])
        wall=clocks[:,0]-meta['origin']
        shifts=clocks[:,0]-clocks[:,1]
        points=[0]+[t for t,ctx in stops]+[meta['secondsVideo']]
        segments=[shifts[(wall>u+.18)&(wall<v-.035)] for u,v in zip(points,points[1:])]
        reference=np.median(segments[0])
        meta['trim']+=float(np.median(shifts)-reference)
        delta=0
        for (t,ctx),s in zip(stops,segments[1:]):
            if not len(s):continue
            total=round((np.median(s)-reference)*HZ)
            padding=total-delta
            if padding<.009*HZ:continue
            assert padding<.23*HZ
            pos=round((ctx-meta['start'])*HZ)-meta.get('preRollFrames',0)+delta
            sound=np.concatenate((sound[:pos],np.zeros((padding,2),dtype='<i2'),sound[pos:]))
            shape=np.linspace(1,0,144)[:,None]
            sound[pos-144:pos]=sound[pos-144:pos]*shape
            sound[pos+padding:pos+padding+144]=sound[pos+padding:pos+padding+144]*shape[::-1]
            delta=total
    return meta,sound,folder/'picture.mkv'

def span(label,name,start,end):
    m,a,v=source(name)
    first=round(start*FPS)
    last=round(end*FPS)
    n=last-first
    assert n>=60 and first>=0 and last<=m['secondsVideo']*FPS
    for t,k,*data in m['events']:
        if k=='voice':
            t+=data[1]
            if t+data[2]-.035<start or t+.035>end:continue
            assert t>=start-.035 and t+data[2]<=end+.035,(name,data[0],start,t,t+data[2],end)
    begin=round(m['trim']*HZ)+first*S
    assert begin>=0 and begin+n*S<=len(a)
    return dict(title=label,take=name,start=first,frames=n,audio=begin,card=name=='intro-01')

def soundedit(parts,tmp):
    # Align the in-game stereo capture to the matching picture. Adjacent takes
    # overlap only in the audio handles. Each cut keeps its original running time.
    tail=round(.13*HZ)
    out=np.zeros((sum(c['frames'] for c in parts)*S,2),dtype='float32')
    wave=tmp/'edit.f32'
    opts=['-f','f32le','-ar',HZ,'-ac',2,'-i',wave]
    for i,c in enumerate(parts):
        m,a,v=source(c['take'])
        n=c['frames']*S;begin=c['audio'];offset=c['offset']*S
        section=a[begin-tail:begin+n+tail].astype('float32')/32768.
        assert len(section)==n+tail*2
        section[tail:-tail].tofile(wave)
        report=call(*opts,'-af','ebur128=peak=true','-f','null','-',info=True)
        loud=float(re.findall(r'I:\s+([-0-9.]+) LUFS',report)[-1])
        c['lufs']=loud
        section*=10**((-15-loud)/20)
        # Equal power overlap in the 130 ms on each side of each picture cut.
        ramp=np.sin(np.linspace(0,np.pi/2,2*tail))[:,None]
        section[:2*tail]*=ramp
        section[-2*tail:]*=ramp[::-1]
        if i==0:
            section=section[tail:]
            section[:tail]*=np.linspace(0,1,tail)[:,None]
        else:offset-=tail
        if i==len(parts)-1:
            section=section[:-tail]
            release=HZ if c['card'] else tail
            section[-release:]*=np.linspace(1,0,release)[:,None]
        out[offset:offset+len(section)]+=section
        print(c,flush=True)
    out.tofile(wave)
    del out
    target='loudnorm=I=-14:TP=-1.8:LRA=10:print_format=json'
    report=call(*opts,'-af',target,'-f','null','-',info=True)
    stats=json.loads(report[report.rindex('{'):report.rindex('}')+1])
    opt=':'.join('measured_'+k+'='+stats['input_'+k.lower()] for k in ['I','LRA','TP','thresh'])
    target+=':'+opt+':offset='+stats['target_offset']+':linear=true,aresample=48000'
    report=call('-y',*opts,'-af',target,'-c:a','aac','-b:a','320k',tmp/'audio.m4a',info=True)
    (tmp/'meter.json').write_text(report[report.rindex('{'):report.rindex('}')+1])

def picture(parts,tmp):
    paths=[]
    for i,c in enumerate(parts):
        name=c['take'];n=c['frames'];first=c['start']
        m,a,v=source(name)
        path=tmp/f'shot-{name}-{first}-{n}.mp4'
        fade=9 if n>260 else 7
        filters=f'fade=t=in:s=0:n={fade},fade=t=out:s={n-fade}:n={fade},format=nv12'
        if c['card']:
            # A wide crop of the recorded title retains the art and live music,
            # leaving the menu outside the closing card.
            filters=('crop=1920:572:0:102,pad=1920:1080:0:254:color=0x06131c,'
                     f'fade=t=in:s=0:n=18,fade=t=out:s={n-44}:n=44,format=nv12')
            path=tmp/f'closing-{name}-{first}-{n}.mp4'
        # The game briefly paints its preparation label while switching scenes.
        # Dip at those boundaries without losing or retiming a frame.
        switch={('fire-02',246):999,('crossing-01',110):2886,('stairs-02',2590):821}.get((name,first))
        if switch is not None:
            filters=(f"fade=t=out:s={switch-7}:n=6:enable='lte(n,{switch})',"
                     f"fade=t=in:s={switch+2}:n=7:enable='gt(n,{switch})',"+filters)
            path=tmp/f'fade-{name}-{first}-{n}.mp4'
        if not path.exists():
            print('Encoding',name,n,flush=True)
            call('-n','-threads',4,'-ss',first/FPS,'-i',v,'-an','-frames:v',n,
                '-vf',filters,'-r',60,'-c:v','h264_nvenc','-preset','p5','-rc','cbr',
                '-b:v','18M','-maxrate','18M','-bufsize','36M','-multipass','qres','-g','120',
                '-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',
                '-video_track_timescale',60000,path)
        frames=subprocess.check_output(['ffprobe','-v','error','-select_streams','v:0',
            '-show_entries','stream=nb_frames','-of','csv=p=0',path],text=True)
        assert int(frames)==n,(name,n,frames)
        # MP4 container duration can round up to milliseconds. Use exact
        # frame counts so the next shot starts on its 60 Hz boundary.
        paths.extend(('file '+path.name,f'duration {n/FPS:.9f}'))
    (tmp/'cuts.txt').write_text('\n'.join(paths)+'\n')

def mux(tmp,final):
    call('-n','-f','concat','-safe',0,'-i',tmp/'cuts.txt','-i',tmp/'audio.m4a',
        '-map','0:v','-map','1:a','-c','copy','-movflags','+faststart',final)

def edit(sample):
    tmp=ROOT/'tmp'/('astra-sample' if sample else 'astra-demo')
    tmp.mkdir(parents=True,exist_ok=True)
    final=ROOT/'output'/('ASTRA-Gate-Preview-1min.mp4' if sample else 'ASTRA-Gameplay-Demo-10min.mp4')
    assert not final.exists(),final
    parts=[span(*cut) for cut in (preview if sample else show)]
    n=0;chapters=[]
    for c in parts:
        c['offset']=n
        s=round(n/FPS)
        if c['title']:chapters.append(f"{s//60}:{s%60:02d} "+c['title'])
        if not sample and n==0:
            event=next(t for t,kind,*data in source(c['take'])[0]['events']
                       if kind=='voice' and data[0]=='opening-00')
            chapters.append(f"0:{round(event-c['start']/FPS):02d} Prologue — The last ferry")
        n+=c['frames']
    print('\n'.join(chapters),n/FPS,flush=True)
    assert sample or 590<=n/FPS<=610
    soundedit(parts,tmp)
    (tmp/'timeline.json').write_text(json.dumps(parts,indent=2))
    picture(parts,tmp)
    mux(tmp,final)
    if not sample:
        chapterfile=final.with_name(final.stem+'-chapters.txt')
        with chapterfile.open('x',encoding='utf8') as f:f.write('\n'.join(chapters)+'\n')
    print(final,final.stat().st_size)

if __name__=='__main__':edit('--sample' in sys.argv)
