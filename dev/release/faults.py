"""Destructive paths are tested only on newly copied/extracted private profiles."""
from pathlib import Path
import json,shutil,sys,time,re,hashlib
from soak import sync_playwright

root=Path(__file__).resolve().parents[2]
fixture=dict(id='gateFight',wave=2,safe=True,lost=True,argued=True,knocks=0,scraped=False,
             stats={'kills':3,'parries':1,'retries':0},x=.45,z=-9.91,face=.26,yaw=-1.23,pitch=.24)
def setup(p,cursor=None,controls={},flags={},manual=False):
    if cursor:
        old=dict(cursor=cursor,choices=flags,seen={'1':{},'6':flags},record=dict(kills=7,retries=1,parries=3))
        if cursor=='gateFight':old['port']=fixture
        prefs=dict(quality='balanced',sound=True,difficulty='standard',volume=.06)
        prefs.update(controls)
        p.add_init_script("""if(!sessionStorage.seeded){
          localStorage.setItem('astra-story-01',JSON.stringify(%s));
          localStorage.setItem('astra-settings-01',JSON.stringify(%s));sessionStorage.seeded='true';}
        """%(json.dumps(old),json.dumps(prefs)))
    p.add_init_script("""document.addEventListener('DOMContentLoaded',()=>{
        window.entered=0;
        const A=AstraArena.prototype,tick=A.tick,enter=A.enter,fx=GameAudio.prototype.fx;
        A.enter=function(...args){const r=enter.apply(this,args);window.a=this;window.entered++;return r};
        A.tick=function(...args){if(!%s)return tick.apply(this,args)};
        GameAudio.prototype.fx=function(...args){window.sound=this;return fx.apply(this,args)};
      });"""%json.dumps(manual))
def db(p):
    return p.evaluate("JSON.parse(localStorage.getItem('astra-profile-02'))")
def capture(p,out,name):
    p.screenshot(path=out/(name+'.jpg'),quality=85)
def option(p,label):
    return p.locator('dialog .option').filter(has_text=re.compile('^'+re.escape(label))).first
def state(p):
    return p.evaluate("""()=>({active:!!window.a?.active,scene:!document.querySelector('#cinematic').hidden,
      modal:document.querySelector('dialog[open]')?.dataset.page,port:!!window.a?.port,
      wave:window.a?.port?.wave,motion:!!window.a?.player?.model?.motion,
      actor:window.a?.hero,sound:window.sound?.context?.state,bank:Object.keys(window.sound?.bank||{}).length,
      cast:!!document.querySelector('#cinematic.performed'),notice:document.body.innerText.slice(-280)})""")
def boot(p,where):
    p.goto((where/'index.html').as_uri());p.click('#play')
    p.wait_for_function("""window.a?.active||document.querySelector('dialog[open]')||
                         !document.querySelector('#cinematic').hidden""",timeout=11000)
    p.wait_for_timeout(280)

def checkMissing(p,game,out,cursor,asset,rec):
    # No deletions or edits in the candidate. Omit just the named file.
    directory=out/'copies'/asset.replace('/','_')
    omit=(game/asset).resolve()
    assert omit.is_file()
    shutil.copytree(game,directory,ignore=lambda d,items:[omit.name] if Path(d)==omit.parent else [])
    setup(p,cursor,dict(castScenes=False) if asset.endswith('webp') else {},manual=True)
    boot(p,directory)
    before=rec['impaired']=state(p)
    rec['checkpoint']=db(p)['campaign']
    capture(p,out,rec['id'])
    if cursor=='opening' or cursor=='exchange':
        p.click('#dialogue-next');rec['dialogue']=p.text_content('#line')
    # Restore only the excluded asset on the same origin, then re-open Continue.
    shutil.copyfile(omit,directory/asset)
    p.reload();p.click('#play')
    p.wait_for_function("window.a?.active||!document.querySelector('#cinematic').hidden")
    rec['restored']=state(p)
    after=db(p)['campaign']
    rec['after']=after
    assert rec['checkpoint']['cursor']==after['cursor']==cursor
    assert rec['checkpoint']['record']==after['record']==dict(kills=7,retries=1,parries=3)
    if cursor=='gateFight':
        assert rec['checkpoint'].get('port',{}).get('wave')==2 and rec['restored']['wave']==2,'wave 2 checkpoint discarded'
        assert after['port']['stats']==fixture['stats']
    if cursor in ('opening','exchange'):
        assert before['scene'] and rec['dialogue']
    else:assert before['active'],'encounter unavailable while missing asset'
    if 'animations/' in asset:assert not before['motion'] and rec['restored']['motion']
    if asset.endswith('port.js') or asset.endswith('shore.js'):assert not before['port'] and rec['restored']['port']
    if asset.endswith('strait.js'):assert before.get('sound')=='running' and before['bank']==0 and rec['restored']['bank']>0

def upgrade(p,game,out,rec):
    # A v1 fixture opens in Stage 17 first. Select a real option there so the
    # current profile advances beyond its legacy backup. Upgrade at the SAME URL.
    old=root/'tmp/release/stage17/game'
    dest=out/'previous'
    shutil.copytree(old,dest)
    setup(p,'lastChoice',dict(motion=True,sound=False,captionScale=1.35),dict(crews=True,testimony=True))
    boot(p,dest)
    option(p,'Share the vow').click()
    assert db(p)['campaign']['cursor']=='shared'
    rec['previous']=db(p)['campaign']
    assert 'castScenes' not in db(p)['settings']
    # Stay on the original file until its replacement is complete.
    shutil.copytree(game,dest,dirs_exist_ok=True)
    p.goto((dest/'index.html').as_uri())
    rec['warning']=p.locator('#save-warning').inner_text()
    rec['title']=p.locator('#play').inner_text()
    capture(p,out,rec['id']+'-title')
    p.click('#play')
    rec['current']=db(p)['campaign']
    rec['scene']=state(p)
    capture(p,out,rec['id'])
    assert rec['current']==rec['previous'] and rec['scene']['scene'],'Continue reverted after upgrade'
    p.click('#skip');assert db(p)['campaign']['cursor']=='endShared'
    p.reload()
    d=db(p)
    assert d['campaign']['cursor']=='endShared' and d['lifetime']['endings']==['Shared']
    assert d['settings']['captionScale']==1.35 and d['settings']['motion'] and not d['settings']['sound']
    rec['end']=d['campaign']
def run(game,out):
    out.mkdir(parents=True)
    results=dict(build=json.loads((game.parent/'install.json').read_bytes())['sha256'],cases=[])
    with sync_playwright() as pw:
        b=pw.chromium.launch(headless=True,args=['--use-angle=d3d11','--force-high-performance-gpu'])
        results['runtime']=b.version
        for name,cursor,asset in [
            ('upgrade',None,None),
            ('port','gateFight','engine/port.js'),
            ('dressing','gateFight','engine/shore.js'),
            ('material','gateFight','engine/surface-data.js'),
            ('motion','gateFight','assets/animations/arun-study.js'),
            ('audio','oniFight','assets/audio/strait.js'),
            ('panel','exchange','assets/panels/f2.webp'),
            ('vista','burningPier','engine/vistas.js'),
            ('textures','moor','engine/surfaces.js'),
            ('finale','oniFight','engine/summit.js')]:
            c=b.new_context(offline=True,viewport=dict(width=1280,height=720))
            p=c.new_page();p.set_default_timeout(15000)
            row=dict(id=name,cursor=cursor,missing=asset,errors=[],console=[],external=[],failed=[])
            p.on('pageerror',lambda e:row['errors'].append(str(e)))
            p.on('requestfailed',lambda r:row['failed'].append([r.url.split('/')[-1],r.failure]))
            p.on('request',lambda r:row['external'].append(r.url) if r.url.startswith('http') else None)
            p.on('console',lambda m:row['console'].append(m.text[:200]) if m.type in ('warning','error') else None)
            try:
                if name=='upgrade':upgrade(p,game,out,row)
                else:checkMissing(p,game,out,cursor,asset,row)
                assert not row['external'] and not row['errors'],str(row['errors'])
                row['status']='PASS'
            except Exception as e:
                row['status']='FAIL';row['failure']=str(e)[:500] or type(e).__name__
                capture(p,out,name+'-failure')
            finally:c.close()
            results['cases'].append(row)
            print(name,row['status'],row.get('failure','')[:98],flush=True)
            (out/'faults.json').write_text(json.dumps(results,indent=2))
        b.close()
    return any(t['status']=='FAIL' for t in results['cases'])
if __name__=='__main__':sys.exit(run(Path(sys.argv[1]).resolve(),Path(sys.argv[2]).resolve()))
