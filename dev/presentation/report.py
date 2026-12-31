"""Validate a matched set of captures and build a local, non-shipping review."""
from before import *
import shutil
before,views,walk,combat,muted,pad,devices,foley,package=[BASE/name for name in sys.argv[1:10]]
out=Path(tempfile.mkdtemp(dir=BASE,prefix='review-'))
print(out,flush=True)
def read(path):
    return json.loads(path.read_bytes())
def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()
source=read(package/'source.json')
assert all(sha(ROOT/k)==h for k,h in source['files'].items())
for folder in [views,walk,combat,muted,pad,devices]:
    assert read(folder/'source.json')['id']==source['id'],str(folder)
archive=read(package/'package.json')
assert sha(package/archive['archive'])==archive['sha256']
assert all(not any(archive[key]['log'].values()) for key in ['fresh','chapter','developer'])
with zipfile.ZipFile(package/archive['archive']) as z:
    assert z.testzip() is None and 'ASTRA/index.html' in z.namelist()

def video(folder,name,n):
    r=read(folder/'recording.json')
    assert not r['issues'] and not any(r['log'].values()) and 0<r['peak']<1
    assert int(r['streams']['streams'][0]['nb_frames'])==n
    sounds=r['report']['sounds']
    if n==210:assert not any(row['shown'] for row in r['frames'])
    else:
        assert [v[1] for v in sounds if v[1] in ['knock','scrape']]==['knock','knock','scrape']
        assert r['report']['cursor']=='debt'
    return dict(frames=n,peak=r['peak'],sha256=sha(folder/name),signals=[v for v in sounds if v[1] in ['knock','scrape']])
recordings=[video(walk,'Walk.mp4',210),video(combat,'Gate.mp4',975)]
assert read(views/'layout.json')==[]
layout=[]
for node in ['arrival','gateFight','twoKnocks']:
    for large in ['False','True']:
        batch=read(views/(node+large+'.json'))
        assert not any(batch['log'].values())
        for row in batch['views']:
            assert not row['overflow'] and not row['overlap']
            layout.append({k:row[k] for k in ['name','tick','output','buffer','device']})
assert len(layout)==32
mute=read(muted/'muted.json')
assert mute['result']['save']['cursor']=='debt' and not any(mute['log'].values())
assert mute['result']['loads']==1 and not mute['result']['panels']
signals=[r for r in mute['rows'] if not r['hidden'] and ('Knock.' in r['caption'] or 'scrapes along' in r['caption'])]
assert len(signals)==3
controller=read(pad/'controller.json')
assert controller['device']=='pad' and controller['cursor']=='debt' and controller['stats']['kills']==5 and not any(controller['log'].values())
tests={}
for node in ['gateFight','moor','stairs']:
    run=read(devices/(node+'.json'))
    assert not any(run['log'].values())
    tests[node]={k:v for k,v in run['results'].items() if k!='events'}
    assert all(tests[node].values())
sounds=read(foley/'footsteps.json')['fx']
assert {'stepWater','stepStone','stepWood','boat','surf','cloth'}<={e['id'] for e in sounds}
assert all((foley/k).is_file() for k in ['guard-true.json','guard-false.json','bow.json'])
sink=HERE/'evidence'
dump(sink/'source.json',source)
dump(sink/'verification.json',dict(source=source['id'],review=out.name,package=archive,
     tests=tests,display=layout,recordings=recordings,signals=[(r['tick'],r['caption'].strip()) for r in signals],
     pad=dict(kind='Virtual standard Gamepad API',ticks=controller['buttons'],result=controller['cursor'],stats=controller['stats']),
     folders=[d.name for d in (before,views,walk,combat,muted,pad,devices,foley,package)]))
# Compare identical simulation times. Allow tiny GPU rounding in transforms.
banks=[]
for key in ['arrival255','arrival863','arrival1740','gateFight240','gateFight271','twoKnocks59']:
    ref=read(before/(key+'.json'))
    batch=read(views/(key.rstrip('0123456789')+'False.json'))
    row=next(t['state'] for t in batch['views'] if t['name']==key)
    for field in ['camera','pos']:
        assert max(abs(x-y) for x,y in zip(ref[field],row[field]))<.001,(key,field)
    banks.append(key)
for name,value in {'BEFORE':before,'VIEWS':views,'WALK':walk,'COMBAT':combat,'MUTED':muted,'PAD':pad,'DEVICES':devices,'PACKAGE':package}.items():
    if name=='BEFORE':html=(HERE/'review.html').read_text(encoding='utf8')
    html=html.replace('@'+name+'@','../'+value.name)
for index,state in enumerate(signals):
    html=html.replace('@BEAT'+str(index)+'@',str(state['tick']))
html=html.replace('@KNOCK@',str(recordings[1]['signals'][0][0]/60-.35))
(out/'index.html').write_text(html,encoding='utf8')
with sync_playwright() as pw,pw.chromium.launch(headless=True,args=GPU_ARGS) as b:
    ctx=b.new_context(offline=True,viewport={'width':1280,'height':900})
    p=ctx.new_page()
    errors=[]
    p.on('pageerror',lambda err:errors.append(str(err)))
    p.goto((out/'index.html').as_uri())
    p.wait_for_function("document.querySelector('video').readyState>=1")
    p.locator('#beats').click()
    p.wait_for_function("document.querySelector('video').currentTime>10")
    p.locator('#motion button').first.click()
    p.wait_for_function("document.querySelector('video').duration===7")
    for el in p.locator('#frames button').all():
        el.click()
        p.wait_for_function("Array.from(document.images).every(im=>im.complete&&im.naturalWidth)")
    p.evaluate("scrollTo(0,0)")
    p.screenshot(path=out/'review.png')
    assert not errors,errors
    ctx.close()
print('PASS matched source, archive, views, videos, signal captions, virtual controls and review')
