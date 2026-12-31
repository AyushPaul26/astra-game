"""Unscheduled RAF, default cast, real key events. Missing module only in a disposable copy."""
import sys,shutil
sys.dont_write_bytecode=True
from preview import *

def run(b,game,out,missing):
    ctx,p,log=open_page(b)
    p.add_init_script("""localStorage.setItem('astra-story-01',JSON.stringify({cursor:'lamp'}));
    localStorage.setItem('astra-settings-01',JSON.stringify({sound:false}));
    addEventListener('DOMContentLoaded',()=>{
      const enter=AstraArena.prototype.enter;
      AstraArena.prototype.enter=function(...args){const r=enter.apply(this,args);window.live=this;return r};
    })""")
    p.goto((game/'index.html').as_uri())
    p.locator('#play').click()
    p.wait_for_function('!!window.live && document.getElementById("viewport").dataset.mode==="play"')
    p.locator('#chapter-banner').wait_for(state='hidden')
    def status():
        return p.evaluate("""()=>({route:live.world.level?.id??'original',shore:!!live.world.shore,
          active:live.active,elapsed:live.time,z:live.player.pos.z,settings:live.settings,
          hud:!!document.querySelector('#hud').getClientRects().length,
          objective:document.getElementById('mission-text').textContent})""")
    before=status()
    p.keyboard.down('w')
    p.wait_for_function('z=>live.player.pos.z<z-.73',arg=before['z'],timeout=10000)
    p.keyboard.up('w')
    p.wait_for_timeout(350)
    name='missing' if missing else 'default'
    p.screenshot(path=out/(name+'.png'))
    after=status()
    dump(out/(name+'.json'),dict(before=before,after=after,log=log))
    print(name,before['route'],before['z'],after['z'],after['objective'],str(log)[:420],flush=True)
    check(after['active'] and after['hud'] and before['shore']!=missing,'default start')
    check(not log['external'] and not log['pageerror'],'startup')
    if missing:
        check(len(log['failed'])==1 and 'shore.js' in str(log['failed']),'expected one absent module')
        check(after['route']=='original' and 'Original shore' in after['objective'],'fallback')
    else:check(not any(log.values()),'unexpected browser log')
    ctx.close()

if __name__=='__main__':
    out=Path(tempfile.mkdtemp(prefix='live-',dir=BASE))
    print(out,flush=True)
    with tempfile.TemporaryDirectory(dir=BASE) as tmp:
        game=Path(tmp)/'game'
        dump(out/'source.json',copy_source(game,False))
        other=Path(tmp)/'missing'
        shutil.copytree(game,other,ignore=shutil.ignore_patterns('shore.js'))
        with sync_playwright() as pw,pw.chromium.launch(headless=True,args=GPU_ARGS) as b:
            run(b,game,out,False)
            run(b,other,out,True)
    print('PASS',flush=True)
