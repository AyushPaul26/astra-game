from pathlib import Path
import sys,json,tempfile
sys.dont_write_bytecode=True
HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]
sys.path.insert(0,str(HERE.parent/'characters'))
from check import open_page,sync_playwright,GPU_ARGS,copy_source,dump,check
BASE=ROOT/'tmp/coast-runs'
BASE.mkdir(exist_ok=True,parents=True)

def stage(browser,game,opts,size=(1280,720)):
    ctx,page,log=open_page(browser)
    page.set_viewport_size({'width':size[0],'height':size[1]})
    page.add_init_script(';('+(HERE/'camera.js').read_text(encoding='utf8')+')('+json.dumps(opts)+')')
    page.on('console',lambda m:print(m.text[:1500],flush=True) if m.type=='error' else None)
    page.goto((game/'index.html').as_uri())
    page.locator('#play').click()
    page.wait_for_function('!!window.gameArena || document.body.dataset.mode==="error"',timeout=25000)
    page.wait_for_function('!!window.gameArena')
    page.locator('#chapter-banner').wait_for(state='hidden')
    page.wait_for_function('Object.values(AstraMaterials).every(g=>Object.values(g).every(t=>t.image?.width))')
    print(opts,page.evaluate('[trip.route,trip.tier,trip.rig,trip.internal]'),flush=True)
    return ctx,page,log

def view(page,out,name,t,side=False):
    page.evaluate('a=>{trip.advance(a[1]);trip.bookmark(a[0],a[2]);}',[name,t,side])
    page.screenshot(path=out/(name+'.png'))

if __name__=='__main__':
    out=Path(tempfile.mkdtemp(prefix='try-',dir=BASE))
    print(out,flush=True)
    with sync_playwright() as pw,pw.chromium.launch(headless=True,args=GPU_ARGS) as browser:
        for id,frames in [('lamp',[0,55,112,202,275,304,358]),('gateFight',[0,65,202])]:
            ctx,page,log=stage(browser,ROOT,dict(id=id))
            for t in frames:view(page,out,id+str(t),t)
            dump(out/(id+'.json'),dict(log=log,**page.evaluate('trip.report()')))
            ctx.close()
            print(id,str(log)[:500],flush=True)
