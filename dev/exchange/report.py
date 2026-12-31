"""Verify game samples, cues and portable playback. Keep large captures under tmp."""
from pathlib import Path
import sys,json,math,subprocess,array,hashlib,shutil,zipfile,tempfile
sys.dont_write_bytecode=True
here=Path(__file__).resolve().parent
sys.path.insert(0,str(here.parent/'resident'))
from show import ROOT,check,sync_playwright
base=ROOT/'tmp/exchange-runs'
control,tapes,checks,views,movie,sight,trial,original=[base/name for name in sys.argv[1:]]
report=Path(tempfile.mkdtemp(dir=base,prefix='review-'))
proof=here/'evidence';proof.mkdir(exist_ok=True)
print(report,flush=True)
def read(root,name):
    return json.loads((root/(name+'.json')).read_text(encoding='utf8'))
def write(root,name,data):
    (root/(name+'.json')).write_text(json.dumps(data,indent=2,ensure_ascii=False,allow_nan=False),encoding='utf8')
def sha(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()
source=read(movie,'source')
before=read(control,'before')
check(read(here.parent/'resident/evidence','source')['id']==before['source'],'control')
check(not any(before['log'].values()),'control log')
for folder in (views,sight,trial):
    check(read(folder,'source')['id']==source['id'],'source mismatch '+folder.name)
for file,digest in source['files'].items():
    check(sha(ROOT/file)==digest,'changed '+file)
test=read(checks,'checks')
check(all(x['pass'] for x in test),'failed check')
shots=read(original/'original-inputs','baseline')['checks']
legacy=read(original,'report')
check(not legacy['failed'],'earlier suite')
traces={}
for name in ['gateFight','duel','escort','stairs','oniFight']:
    row=shots[name]
    check(row['shots']==row['kills']==0 and row['result']!='complete',name)
    traces[name]={k:row.get(k) for k in ['result','tick','time','hp','shots','kills','openingCount']}
write(proof,'original-L',traces)
write(proof,'checks',test);write(proof,'source',source)
viewer=[]
for diff in ('standard','story'):
    for style in ('defense','aggressive','mixed'):
        name=style+'-'+diff
        tape=read(tapes,name)
        check(tape['exit']=='debt' and tape['safe'] and tape['scraped'] and tape['knocks']==2,name)
        check(tape['kills']==5 and sum(e['kind']=='pin' for e in tape['records'])==1,'last sleeve')
        write(proof,name,tape);write(report,name,tape)
        viewer.append([style,diff,tape['hp'],tape['parries'],tape['shots']])
        if diff=='story':continue
        for folder in [views]+([movie] if style=='mixed' else []):
            rendered=read(folder,style);r=rendered['report']
            check(not any(rendered['log'].values()) and r['save']['cursor']=='debt','browser '+name)
            check(r['loads']==r['enters']==1 and not r['panels'],'scene')
            signature=lambda events:[(e['step'],e['kind'],e['who'],e.get('move'),e.get('target')) for e in events]
            check(signature(tape['records'])==signature(r['events']),'event mismatch '+name)
            write(proof,'browser-'+style if folder==views else 'film',rendered)
idle=read(views,'idle')
deltas={}
for row in before['views']:
    t=row['tick']
    r=next(v for v in idle['frames'] if v['tick']==t)
    deltas[t]=[math.dist(row[k],r[k]) for k in ('camera','pos')]
    if t in [210,228,244,260]:
        check(max(deltas[t])<.00001,'approach camera')
        for d,prefix in [(control,'before-'),(views,'idle-')]:
            shutil.copy(d/(prefix+str(t)+'.png'),report)
write(proof,'idle',idle)
for mode in ['off','medium','reduced']:
    r=read(sight,mode)
    check(not any(r['log'].values()),'optional cast '+mode)
    check([(e['step'],e['kind']) for e in r['records'] if e['kind'] in ('arc','rush')]==[(278,'arc'),(369,'rush')],'contacts')
    write(proof,'visibility-'+mode,r)
for folder,prefix,stops in [(sight,'off',[258,278,310,340,369,390,457]),(views,'defense-',[270,278,304]),
    (views,'aggressive-',[320,325,345]),(views,'mixed-',[254,264,278,824,838,852])]:
    for t in stops:shutil.copy(folder/(prefix+str(t)+'.png'),report)
smoke=read(trial,'smoke')
check(smoke['automationOnly'] and not smoke['humanTester'],'trial provenance')
write(proof,'trial-automation',smoke)
mix=read(movie,'mixed')['report']
streams=mix['streams']
check(len(streams)==2 and abs(float(streams[0]['duration'])-float(streams[1]['duration']))<.035,'track lengths')
file=report/'Gate.mp4'
shutil.copy(movie/'Gate.mp4',file)
audio=array.array('h',subprocess.check_output(['ffmpeg','-v','error','-i',str(file),'-vn','-f','s16le','-ac','1','-ar','24000','pipe:1']))
peaks=[]
for t,id,pan in mix['sounds']:
    if id not in {'brace','rush','rushHit','bend','drawCreak','snap','crack','loose','knock','scrape'}:continue
    peak=max(abs(n) for n in audio[t*400:t*400+3600])/32768
    check(peak>0,id)
    peaks.append([t,id,peak])
check({'brace','rushHit','bend','snap','crack','loose','scrape'}<={e[1] for e in peaks},'sound cues')
template=(here/'review.html').read_text(encoding='utf8')
(report/'review.html').write_text(template.replace('__ROWS__',json.dumps(viewer)),encoding='utf8')
with sync_playwright() as pw,pw.chromium.launch(headless=True) as b:
    p=b.new_page(offline=True,viewport={'width':1440,'height':960})
    errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto((report/'review.html').as_uri())
    n=p.evaluate("""async()=>{let seen=0;
      for(const id of ['moves','stops']){
        for(const button of document.querySelectorAll('#'+id+' button')){
          button.click();
          const items=[...document.querySelectorAll((id==='moves'?'#triptych':'#pair')+' img')];
          for(const item of items){await item.decode();if(item.naturalWidth!==1280)throw Error('frame');seen++;}
        }
      }return seen;}""")
    check(n==26,'images')
    p.locator('#moves button').nth(1).click()
    p.locator('#cues button').nth(4).click()
    p.wait_for_function('document.querySelector("video").currentTime>13.95')
    p.evaluate("document.querySelector('video').pause()")
    p.screenshot(path=movie/'player.png',full_page=True)
    p.locator('#speed button').first.click()
    check(p.evaluate("document.querySelector('video').playbackRate")==.25,'speed')
    p.locator('#speed button').last.click()
    p.locator('#cues button').last.click()
    p.wait_for_function("document.querySelector('video').ended")
    check(not errors and not p.evaluate("!!document.querySelector('video').error"),str(errors))
data=dict(technical='PASS',firstTimeHumanObservation='OUTSTANDING',control=before['source'],source=source['id'],
    checks=len(test),earlierChecks=legacy['total'],originalL=traces,comparisonDeltasCameraAndHeroM=deltas,
    displayedStills=n,traces=viewer,streams=streams,sha256=sha(file),mixedPeaksFirst150ms=peaks,
    automatedTrial=smoke['rounds'],humanTesters=0)
for d in [proof,report]:write(d,'verification',data)
target=movie/'Astra-Gate-review.zip'
with zipfile.ZipFile(target,'w') as z:
    for f in report.iterdir():z.write(f,f.name)
with zipfile.ZipFile(target) as z:
    check(z.testzip() is None,'archive CRC')
print('PASS offline player, speeds, cues, checksum,',n,'stills',flush=True)
print(target,sha(target),target.stat().st_size,flush=True)
