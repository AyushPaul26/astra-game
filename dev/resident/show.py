"""Isolated, offline app driver. Change only the display schedule, never actor state."""
import sys,tempfile,json
from pathlib import Path
sys.dont_write_bytecode=True
HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]
sys.path.insert(0,str(HERE.parent/'characters'))
from check import open_page,sync_playwright,GPU_ARGS,copy_source,dump,check
BASE=ROOT/'tmp/resident-runs'
BASE.mkdir(parents=True,exist_ok=True)
def page_for(b,g,id='arrival',save=None,options=None):
    ctx,p,log=open_page(b)
    prefs=dict(sound=False,quality='high',difficulty='standard',motion=False,touch=False,**{})
    prefs.update(options or {})
    script=(HERE/'take.js').read_text(encoding='utf8')
    p.add_init_script(';('+script+')('+json.dumps([save or dict(cursor=id),prefs])+')')
    p.on('console',lambda m:print(m.text[:410],flush=True) if m.type in ('error','warning') else None)
    p.goto((g/'index.html').as_uri())
    p.locator('#play').click()
    try:p.wait_for_function('!!window.act || !document.querySelector("#cinematic").hidden',timeout=45000)
    except Exception:
        print(p.evaluate("""()=>[document.body.innerText.slice(0,350),film.enters,film.save(),Object.keys(window.Astra3D)]"""),log,flush=True)
        raise
    return ctx,p,log
def shot(p,out,key):
    p.screenshot(path=out/(key+'.png'))
if __name__=='__main__':
    out=Path(tempfile.mkdtemp(prefix='actors-',dir=BASE));print(out,flush=True)
    with sync_playwright() as pw,pw.chromium.launch(headless=True,args=GPU_ARGS) as b:
        for id,times in [('arrival',[5,260]),('lamp',[215,319]),('bellRings',[345,578]),('twoKnocks',[44,250,393])]:
            c,p,log=page_for(b,ROOT,id)
            p.wait_for_function('window.act?.port')
            p.evaluate("""id=>{if(id==='lamp')film.events=[[0,'KeyW',true],[83,'KeyW',false],[96,'KeyD',true],[171,'KeyD',false],[187,'KeyW',true],[233,'KeyW',false]];
            if(id==='twoKnocks')film.events=[[124,'KeyE',true],[125,'KeyE',false]];}""",id)
            rows=[]
            for t in times:
                rows.append(p.evaluate('t=>film.advance(t)',t))
                shot(p,out,id+str(t))
            dump(out/(id+'.json'),dict(rows=rows,log=log));c.close()
            print(id,[r['pos'] for r in rows],log,flush=True)
