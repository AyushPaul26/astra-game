"""Audit the rendered H.264 including timestamps and picture/audio alignment.
Run after edit.py. Keep the contact sheets and JSON report with the raw takes.
"""
from edit import ROOT, RAW, FPS, S, HZ, call, source
import sys,re,subprocess,json,cv2,numpy as np
from scipy.signal import correlate

def probe(*args):
    return subprocess.check_output(['ffprobe','-v','error',*args,str(movie)],text=True)

def compare(seconds,parts,snd):
    # The picture at a given output time must match the corresponding source
    # frame. Estimate audio lag by maximizing normalized correlation nearby.
    frame=round(seconds*FPS)
    row=next(row for row in parts if row['offset']<=frame<row['offset']+row['frames'])
    f=frame-row['offset']
    meta,raw,original=source(row['take'])
    def thumb(path,n):
        cap=cv2.VideoCapture(str(path))
        cap.set(cv2.CAP_PROP_POS_FRAMES,n)
        ok,im=cap.read()
        assert ok,(path,n)
        cap.release()
        if row.get('card') and path==original:
            im=cv2.copyMakeBorder(im[102:674],254,254,0,0,cv2.BORDER_CONSTANT,value=(28,19,6))
        return cv2.resize(im,(480,270),interpolation=cv2.INTER_AREA)
    v1=thumb(movie,frame)
    v2=thumb(original,row['start']+f)
    err=cv2.absdiff(v1,v2).mean()
    a=frame*S
    b=row['audio']+f*S
    pad=HZ//4
    x=snd[a-pad:a+HZ+pad].mean(axis=1)
    y=raw[b:b+HZ].mean(axis=1)
    cor=correlate(x,y,mode='valid',method='fft')
    peak=np.argmax(cor)
    conf=cor[peak]/(np.linalg.norm(x[peak:peak+HZ])*np.linalg.norm(y))
    return dict(time=round(frame/FPS,3),take=row['take'],pictureMAD=round(float(err),3),
                lagMs=round(float(peak-pad)/HZ*1000,3),correlation=round(float(conf),4))

def contact():
    # One continuous decode. Select the first frame, then one every 600 frames.
    prefix=target/'view-%03d.jpg'
    filters='scale=576:324:flags=fast_bilinear,blackdetect=d=0:pix_th=0.07:pic_th=.985,freezedetect=noise=-56dB:d=0.65,select=not(mod(n\\,600))'
    log=call('-y','-threads',6,'-i',movie,'-an','-vf',filters,'-fps_mode','vfr','-q:v',2,prefix,info=True)
    (target/'decode.log').write_text(log,encoding='utf-8')
    captures=sorted(target.glob('view-*.jpg'))
    for page in range(0,len(captures),12):
        sheet=np.zeros((4*262,3*432,3),np.uint8)
        for k,path in enumerate(captures[page:page+12]):
            image=cv2.imread(str(path));i=k//3*262;j=k%3*432
            sheet[i:i+243,j:j+432]=cv2.resize(image,(432,243),interpolation=cv2.INTER_AREA)
            t=(page+k)*10
            cv2.putText(sheet,f'{t//60}:{t%60:02}',(j+4,i+257),cv2.FONT_HERSHEY_SIMPLEX,.45,(240,240,240),1,cv2.LINE_AA)
        cv2.imwrite(str(target/f'sheet-{page//12}.jpg'),sheet,[cv2.IMWRITE_JPEG_QUALITY,94])
    return dict(images=len(captures),black=re.findall('black_start:([^\\r\\n]+)',log),
                stills=re.findall('freeze_start: ([-0-9.]+)',log),stillEnds=re.findall('freeze_end: ([-0-9.]+)',log),
                warnings=[l for l in log.splitlines() if re.search('corrupt|error|dropp|non-monoton',l,re.I)])

def qa():
    timeline=json.loads((tmp/'timeline.json').read_text())
    info=json.loads(probe('-show_entries','stream=codec_name,width,height,pix_fmt,avg_frame_rate,r_frame_rate,bit_rate,nb_frames,channels,channel_layout,sample_rate,duration:format=size,duration','-of','json'))
    pts=np.sort(np.fromstring(probe('-select_streams','v','-show_entries','packet=pts_time','-of','csv=p=0'),sep='\n'))
    count=sum(row['frames'] for row in timeline)
    assert len(pts)==count
    info['irregularVideoTimestamps']=int(np.sum(abs(np.diff(pts)-1/FPS)>0.00001))
    print('streams',info,flush=True)
    opts=['-f','f32le','-ar',HZ,'-ac',2,tmp/'master.f32']
    log=call('-y','-i',movie,'-vn','-af','silencedetect=noise=-56dB:d=0.45',*opts,info=True)
    info['silences']=re.findall('silence_start: ([-0-9.]+)',log)
    snd=np.memmap(tmp/'master.f32',dtype='float32',mode='r').reshape(-1,2)
    info['sections']=[]
    for row in timeline:
        n=row['frames'];a=row['offset']
        video=np.loadtxt(RAW/row['take']/'frames.tsv')[:,1]
        t=video[(video>=row['start']/FPS)&(video<(row['start']+n)/FPS)]
        diff=np.diff(t)
        levels=call('-ss',a/FPS,'-t',n/FPS,'-i',movie,'-vn','-af','ebur128=peak=true','-f','null','-',info=True)
        entry=dict(take=row['take'],frames=n,sourceFpsMedian=round(1/float(np.median(diff)),2),
                   sourceGapsOver50ms=[round(float(v),3) for v in t[:-1][diff>.05]],
                   lufs=float(re.findall(r'I:\s+([-0-9.]+) LUFS',levels)[-1]))
        info['sections'].append(entry)
    tests=[round((row['offset']+min(5*FPS,row['frames']//2))/FPS,3) for row in timeline]
    info['sync']=[compare(seconds,timeline,snd) for seconds in tests]
    print('sync',info['sync'],flush=True)
    log=call('-i',movie,'-vn','-af','loudnorm=I=-14:TP=-1.0:LRA=10:print_format=json','-f','null','-',info=True)
    info['loudness']=json.loads(log[log.rindex('{'):log.rindex('}')+1])
    print('loudness',info['loudness'],'silence',info['silences'],flush=True)
    (target/'checks.json').write_text(json.dumps(info,indent=2))
    info.update(contact())
    (target/'checks.json').write_text(json.dumps(info,indent=2))
    print('frames',info['images'],'black intervals',info['black'],'still runs',len(info['stills']),'warnings',info['warnings'][:5])

if __name__=='__main__':
    sample='--sample' in sys.argv
    tmp=ROOT/'tmp'/('astra-sample' if sample else 'astra-demo')
    movie=ROOT/'output'/('ASTRA-Gate-Preview-1min.mp4' if sample else 'ASTRA-Gameplay-Demo-10min.mp4')
    target=RAW/('preview-review' if sample else 'demo-review')
    target.mkdir(exist_ok=True)
    qa()
