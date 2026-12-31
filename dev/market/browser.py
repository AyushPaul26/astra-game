"""Offline market acceptance check, in a disposable copy and nonpersistent profile.
The CPU tape drives Arena at 60 Hz. Only selected instants are rendered here.
Use live.py for a separate real-time browser recording.
"""
from pathlib import Path
from zipfile import ZipFile
import json,sys,os,subprocess,tempfile,re
from playwright.sync_api import sync_playwright
HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]
sys.path.insert(0,str(ROOT/'dev/baseline'))
from run import copy_source
cache=Path.home()/'AppData/Local/ms-playwright'
if cache.is_dir():os.environ.setdefault('PLAYWRIGHT_BROWSERS_PATH',str(cache))
def folder(prefix):
    base=ROOT/'tmp/market'
    base.mkdir(parents=True,exist_ok=True)
    out=Path(tempfile.mkdtemp(prefix=prefix+'-',dir=base))
    print(out,flush=True)
    copy_source(out/'game',False)
    return out
def old(out):
    copy_source(out/'before',False)
    with ZipFile(HERE/'pre-market.zip') as z:
        import hashlib
        for f,h in json.loads(z.read('hashes.json')).items():
            target=out/'before'/f
            if f in z.namelist():target.write_bytes(z.read(f))
            if f in ('engine/places.js','engine/audio.js') and hashlib.sha256(target.read_bytes()).hexdigest()!=h:
                with ZipFile(ROOT/'dev/hall/pre-hall.zip') as hall:target.write_bytes(hall.read(f))
            assert hashlib.sha256(target.read_bytes()).hexdigest()==h,f
def setup(p,id,manual=True):
    save=dict(cursor=id,choices={'crews':True},record={'kills':7,'parries':1,'retries':0},seen={'3':{'crews':True}})
    settings=dict(quality='balanced',difficulty='standard',sound=False,captionScale=1)
    p.add_init_script("""(()=>{
      if(!sessionStorage.seed){
        localStorage.setItem('astra-story-01',JSON.stringify(%s));
        localStorage.setItem('astra-settings-01',JSON.stringify(%s));
        sessionStorage.seed=1;
      }
      document.addEventListener('DOMContentLoaded',()=>{
        const proto=AstraArena.prototype,enter=proto.enter,advance=proto.tick;
        proto.enter=function(...args){const result=enter.apply(this,args);window.live=this;return result;};
        if(%s){
          proto.tick=function(){};
          window.sim=n=>{for(let j=0;j<n&&live.active&&!live.paused;j++) advance.call(live,1/60,true);};
          window.draw=()=>live.present(1/60,1);
        }
      });
    })()"""%(json.dumps(save),json.dumps(settings),json.dumps(manual)))
def start(p,path):
    p.goto(path.as_uri(),wait_until='load')
    p.click('#play')
def option(p,name):
    b=p.locator('dialog .option').filter(has_text=re.compile('^'+re.escape(name))).first
    b.click(timeout=5500)
def snap(p,out,name):
    if p.evaluate('!!window.live?.active && !live.paused && !!window.draw'):p.evaluate('draw()')
    p.screenshot(path=out/(name+'.jpg'),quality=92)
def db(p):return p.evaluate("JSON.parse(localStorage.getItem('astra-profile-02')).campaign")
def current(p):return p.evaluate("document.querySelector('dialog').open ? document.querySelector('dialog').dataset.sheet : null")
def ready(p):
    p.wait_for_function('window.live?.active && !!live.market',timeout=30000)
def test(p,out,tape):
    setup(p,'market')
    start(p,out/'game/index.html')
    p.click('#skip');ready(p)
    pos=0
    def step(t):
        nonlocal pos
        if t<pos:return
        p.evaluate('n=>sim(n)',t-pos)
        pos=t
    def act(event):p.evaluate("""([t,k,d,y])=>{if(k==='pointer')live.pointer(d,y);else live.input(k,d)}""",event)
    def check():
        assert p.locator('#save-warning').get_attribute('hidden') is not None
        assert p.locator('#dialog-warning').get_attribute('hidden') is not None
    step(8);snap(p,out,'arrival')
    for e in tape['inputs']:
        t,k,down=e[:3]
        for at,name in [(400,'backward'),(503,'smoke'),(517,'land'),(555,'ring'),(576,'paper')]:
            if pos<at<=t:step(at);snap(p,out,name)
        step(t)
        if k=='KeyE' and down:
            if t in (175,289,791,931,1173):snap(p,out,'station-'+str(t))
            act(e)
            check()
            if t==931:
                assert p.evaluate("live.market.beat.kind==='hatch'")
                step(tape['cutoff'])
                assert db(p)['cursor']=='hatch'
                p.wait_for_selector('#skip')
                snap(p,out,'hatch')
                p.click('#skip');ready(p)
                assert db(p)['market']['opened']
            elif t==1173:
                assert current(p)=='book'
                snap(p,out,'book')
                option(p,'Auntie Pickle')
                assert current(p)=='match'
                option(p,'Token 36')
                assert 'does not fit' in p.text_content('.market-feedback')
                snap(p,out,'mismatch')
                for i in range(1,4):option(p,'Hint '+str(i))
                option(p,'Token 19')
                option(p,'Consult the ledger')
                snap(p,out,'ledger')
                option(p,'Turn back')
                option(p,'Kavi')
                assert 'different token' in p.text_content('.market-feedback')
                c=db(p)
                assert c['cursor']=='fumiToken' and c['market']['placed']==2 and not c['market']['matched']
                # Real page reload. Continue must reopen the book, not skip the other two.
                p.reload();p.click('#play');ready(p)
                assert db(p)==c,(db(p),c)
                assert current(p)=='book'
                option(p,'Auntie Pickle');option(p,'Fumi')
                option(p,'Girl with a shell clip');option(p,'Token 36');option(p,'Emi')
                option(p,'Cricket');option(p,'Token 07');option(p,'Kavi')
                assert db(p)['market']['matched']==7 and current(p)=='compare'
                snap(p,out,'records');option(p,'Back to the market')
                # Restore the same neutral idle duration before following the last waypoints.
                p.evaluate('sim(8)')
            elif t==1261:
                assert current(p)=='compare'
                option(p,'Return to Arun')
                p.evaluate('sim(95)');snap(p,out,'conceal')
                p.evaluate('sim(80)')
                assert db(p)['cursor']=='seal'
                p.click('#skip')
                assert db(p)['cursor']=='reckoning' and 'market' not in db(p)
                break
            else:
                assert current(p) in ('witness','carp'),(t,current(p),p.evaluate('live.player.pos.toArray()'))
                if t==175:
                    option(p,'Mira’s notes');option(p,'Cricket')
                    assert 'half my rice' in p.text_content('.statement')
                option(p,'Back to the market')
        else:act(e)
    c=db(p)
    check()
    assert c['choices']=={'crews':True} and c['record']['kills']==9 and c['cursor']=='reckoning',c
    return c

def main():
    out=folder('browser')
    old(out)
    subprocess.run(['node','dev/market/route.cjs',str(out/'input.json')],cwd=ROOT,check=True)
    tape=json.loads((out/'input.json').read_bytes())[0]
    with sync_playwright() as pw:
        b=pw.chromium.launch(headless=True,args=['--use-angle=d3d11','--force-high-performance-gpu'])
        errors=[]
        for version in ['before','game']:
            context=b.new_context(offline=True,viewport={'width':1280,'height':720})
            p=context.new_page()
            p.on('pageerror',lambda e:errors.append(str(e)))
            p.on('console',lambda m: errors.append(m.text) if m.type=='error' or 'Kitchen unavailable' in m.text else None)
            try:
                if version=='before':
                    setup(p,'paperGuard')
                    start(p,out/'before/index.html')
                    p.wait_for_function('window.live?.active',timeout=30000)
                    p.evaluate('sim(8)');snap(p,out,'before')
                    cam=p.evaluate('live.world.camera.position.toArray()')
                else:
                    final=test(p,out,tape)
            except Exception:
                print(ascii((errors,db(p),p.locator('body').inner_text()[-650:])),flush=True)
                p.screenshot(path=out/'failure.jpg')
                raise
            finally:context.close()
        b.close()
    assert not errors,errors
    print('PASS muted browser',final)
    (out/'result.json').write_text(json.dumps(dict(final=final,errors=errors,controlCamera=cam),indent=2))
if __name__=='__main__':main()
