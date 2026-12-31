"""Cross-check the actual capture against the control, silent run and functional tests."""
import sys,json,hashlib,math,array,subprocess,shutil,zipfile
from pathlib import Path
sys.dont_write_bytecode=True
from show import sync_playwright
from PIL import Image
here=Path(__file__).resolve().parent
root=here.parents[1]
out,old,silent,route,qa,actors,live=map(lambda x:Path(x).resolve(),sys.argv[1:])
def read(d,name):
    return json.loads((d/(name+'.json')).read_text(encoding='utf8'))
def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()
def verify(value,reason):
    if not value:raise ValueError(reason)
source=read(out,'source')
for f,sha in source['files'].items():
    verify(digest(root/f)==sha,'changed after recording '+f)
for d in (silent,qa,live):
    verify(read(d,'source')['id']==source['id'],'different source '+d.name)
control=read(old,'before')
verify(control['source']==read(here.parent/'coast/evidence','source')['id'],'control')
movie=read(out,'take')
mute=read(silent,'take')
test=read(qa,'reload')
retry=read(qa,'death')
keys=read(live,'live')
standard=read(route,'standard')
story=read(route,'story')
snaps=read(route,'skip-reload')
attempt=read(route,'retry')
for doc in [control,movie,mute,retry,keys]:
    verify(not any(doc['log'].values()),str(doc['log']))
ids=['arrival','lamp','bellRings','gateFight','twoKnocks']
for take in [movie,mute]:
    r=take['report']
    verify([x['id'] for x in r['transitions']]==ids,'order')
    verify(r['save']['cursor']=='debt' and not r['panels'],'finish')
    verify(r['enters']==r['loads']==1 and r['clears']==2,'lifetime')
    verify(take['tape']['inputs']==standard['inputs'],'input tape')
    verify([x[1] for x in r['sounds']]==['collect','bell','bow','knock','knock','scrape'],'cues')
verify(list(test)==ids and len(snaps)==len(standard['boundaries']),'checkpoints')
verify(retry['before']['dead'] and retry['after']['wave']==2 and retry['after']['safe'] and retry['after']['lit'],'retry')
verify(attempt['miss']<attempt['retry'] and attempt['stats']['kills']==5,'sleeve')
for tape in (standard,story):
    verify(tape['end']=='debt' and tape['kills']==5 and tape['shots']==1,'end')
paired=[]
for tick,r in control['views'].items():
    t=int(tick)
    m=next(x for x in movie['samples'] if x['tick']==t)
    s=next(x for x in mute['samples'] if x['tick']==t)
    item=dict(tick=t,playerDeltaM=math.dist(m['pos'],r['pos']),silentCameraDeltaM=math.dist(s['camera'],r['camera']),
              silentFovDeltaDegrees=abs(r['fov']-s['fov']))
    verify(max(item[k] for k in item if k!='tick')<1e-6,str(item))
    paired.append(item)
    shutil.copyfile(old/f'before-{t}.png',out/f'before-{t}.png')
    for f in [out/f'before-{t}.png',out/f'frame-{t:04}.png']:
        with Image.open(f) as im:verify(im.size==(1280,720),str(f))
captions=[r['caption'].strip() for r in mute['samples'] if r['caption'].strip() and not r['hidden']]
for text in ['Seven years later','lower pier','bell sounds','forty-three shadows','Water splashes','Knock. Knock.','scrapes along','expensive sleeve','look at the water']:
    verify(any(text in x for x in captions),'missing silent caption '+text)
fallback={}
for name,missing in [('script',{'port.js'}),('shore',{'shore.js'}),('rig',{'arun-0.js','motion.js'}),('illustrated',set())]:
    d=read(qa,name)
    log=d['log']
    errors=[url.split('/')[-1] for url,_ in log['failed']]
    verify(set(errors)==missing and not log['pageerror'] and not log['external'],str(log))
    state=d['state']
    verify(state['area']=='arrival' and not state['cast'] if name=='rig' else state['lamp']['id']=='lamp',name)
    fallback[name]=errors
roles={}
for name,id,j in [('Nao','arrival',0),('Tomoe','lamp',1),('Mira','twoKnocks',2)]:
    doc=read(actors,id)
    verify(not any(doc['log'].values()),id)
    visible=[r['rigs'][j] for r in doc['rows'] if r['rigs'][j][0]]
    verify(len(visible)>=2 and all(r[1] for r in visible),name)
    dist=[math.dist(visible[0][k],visible[-1][k]) for k in (3,4,5)]
    verify(max(dist[1:])>.001,'static '+name)
    roles[name]=dict(bones=visible[0][2],headAndHandsWorldDeltasM=dist)
mp4=out/'Festival.mp4'
streams=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_entries',
  'stream=codec_name,duration,width,height,nb_frames,channels,sample_rate,avg_frame_rate','-of','json',str(mp4)]))['streams']
verify(len(streams)==2 and streams[0]['codec_name']=='h264' and streams[1]['codec_name']=='aac','tracks')
verify(abs(float(streams[0]['duration'])-float(streams[1]['duration']))<.05,'track lengths')
audio=array.array('h',subprocess.check_output(['ffmpeg','-v','error','-i',str(mp4),'-vn','-f','s16le','-ar','24000','-ac','1','pipe:1']))
events=[]
for t,cue in movie['report']['sounds']:
    start=t*400
    peak=max(abs(x) for x in audio[start:start+4800])/32768
    verify(peak>0,'silence '+cue)
    events.append(dict(tick=t,seconds=round(t/60,4),cue=cue,mixedPeakFirst200ms=peak))
print('Matched',len(paired),'views and',len(captions),'caption samples. Media',streams,flush=True)
shutil.copyfile(here/'review.html',out/'review.html')
with sync_playwright() as pw,pw.chromium.launch(headless=True) as browser:
    p=browser.new_page(offline=True,viewport=dict(width=1440,height=930))
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto((out/'review.html').as_uri())
    p.wait_for_function('document.querySelector("video").readyState>=1')
    p.locator('#views button').first.click()
    p.wait_for_function('Array.from(document.images).every(x=>x.complete&&x.naturalWidth===1280)')
    p.locator('#views button').nth(7).click()
    p.wait_for_function('Array.from(document.images).every(x=>x.complete&&x.naturalWidth===1280)')
    p.locator('#cues button').nth(9).click()
    p.wait_for_function('document.querySelector("video").currentTime>65 && document.querySelector("video").readyState>=2')
    p.evaluate('document.querySelector("video").pause()')
    p.screenshot(path=out/'player.png',full_page=True)
    verify(not errors and not p.evaluate('!!document.querySelector("video").error'),str(errors))
summary=dict(source=source['id'],control=control['source'],movieSHA256=digest(mp4),streams=streams,
    liveBrowser=keys['browser'],liveRenderer=keys['renderer'],compared=paired,
    inGamePrincipalStudy=roles,entryTicks=[[d['id'],d['tick']] for d in movie['report']['transitions']],
    cues=events,soundOffCaptionSamples=captions,unplannedPanel=movie['report']['panels'],
    enterCount=movie['report']['enters'],loadCount=movie['report']['loads'],exit=movie['report']['save'],
    traces=[{k:d[k] for k in ['difficulty','end','ticks','seconds','hp','kills','shots']} for d in (standard,story)],
    offlineReloadAndSkip=list(test),restores=len(snaps),intentionalFileFailures=fallback,
    deathTick=retry['before']['tick'],retryWave=retry['after']['wave'],sameHero=retry['after']['samePlayer'],
    sameScene=retry['after']['sameScene'],missWindow=attempt['miss'],successfulWindow=attempt['retry'],
    playerCheck='offline load, compare, seek, play, pause')
(out/'verification.json').write_text(json.dumps(summary,indent=2,ensure_ascii=False),encoding='utf8')
evidence=here/'evidence'
evidence.mkdir(exist_ok=True)
for src,names in [(out,['source','verification','take']),(old,['before']),(silent,['take']),
    (route,['standard','story','retry','skip-reload']),(qa,['death','reload','script','shore','rig','illustrated']),
    (actors,['arrival','lamp','bellRings','twoKnocks']),(live,['live'])]:
    for name in names:
        dest='muted' if src==silent else name
        shutil.copyfile(src/(name+'.json'),evidence/(dest+'.json'))
review=out/'Astra-Chapter-I-review.zip'
with zipfile.ZipFile(review,'w') as z:
    for name in ['Festival.mp4','review.html','verification.json','take.json']:
        z.write(out/name,name)
    for t in control['views']:
        for name in [f'before-{t}.png',f'frame-{int(t):04}.png']:
            z.write(out/name,name)
with zipfile.ZipFile(review) as z:
    verify(z.testzip() is None,'archive')
print('PASS',review,review.stat().st_size,flush=True)
