"""Checkpoints, skips, missing bundles and real retry buttons on isolated file:// profiles."""
import sys,shutil
sys.dont_write_bytecode=True
from show import *

def inspect(p):
    return p.evaluate("""()=>{
      const a=act,z=a.port;
      return {...film.state(),strokes:z.strokes,
        people:a.world.dynamic.children.map(o=>o.name).filter(n=>n.startsWith('Festival · ')),
        cast:!!a.player.model.rig,study:!!a.player.model.motion,inputs:Array.from(a.keys),
        sounds:film.sounds,samePlayer:!film.player||film.player===a.player,
        sameScene:!film.scene||film.scene===a.world.scene,loads:film.loads,enters:film.enters};
    }""")

def reload_game(p):
    p.reload()
    p.locator('#play').click()
    p.wait_for_function('!!window.act?.port',timeout=65000)

def test(b,game,out,tape):
    c,p,log=page_for(b,game,'arrival')
    events=tape['inputs'];tag=tape['tag']
    p.wait_for_function('!!window.act?.port',timeout=60000)
    tests={}
    checkpoints={k:next(x for x in tape['boundaries'] if x['id']==k) for k in ['arrival','lamp','bellRings','gateFight','twoKnocks']}
    for id,point in checkpoints.items():
        # Write only the save under test into the isolated profile. A real
        # browser reload now exercises app.next and the local asset loader.
        p.evaluate("""s=>{const data=film.save();data.cursor=s.id;data.port=s;
          localStorage.setItem('astra-story-01',JSON.stringify(data));}""",point)
        reload_game(p)
        p.evaluate("film.advance(60)")
        before=inspect(p)
        check(before['area']==id and before['id']==id and not before['panels'],str(before))
        check(before['lit']==(id not in ('arrival','lamp')),'lamp')
        check(len(before['people'])==len(set(before['people'])),'duplicates')
        check(abs(before['pos'][0]-point['x'])<.01 and abs(before['pos'][2]-point['z'])<.01,'position')
        if id in ['arrival','bellRings','twoKnocks']:
            check(not before['hidden'] and before['caption'],'silent caption')
            p.locator('#port-skip').click()
        else:p.evaluate("()=>{act.input('KeyN',true);act.input('KeyN',false)}")
        p.evaluate('film.advance(70)')
        after=inspect(p)
        check(after['area']==dict(arrival='lamp',bellRings='gateFight').get(id,id),id+' skip')
        check(after['sameScene'] and after['samePlayer'] and not after['panels'],id+' skip cleared')
        if id=='twoKnocks':check(after['knocks']==2 and not after['scraped'],'scrape cannot be skipped')
        if id=='bellRings':check(after['lost'] and after['strokes']==1,'one stroke')
        tests[id]=dict(before=before,after=after)
        shot(p,out,id+'.skip')
        dump(out/'reload.json',tests)
        print('PASS',id,after['area'],flush=True)
    s=next(x for x in tape['boundaries'] if x['id']=='gateFight' and x['wave']==2)
    p.evaluate("""s=>{const data=film.save();data.cursor=s.id;data.port=s;
          localStorage.setItem('astra-story-01',JSON.stringify(data));}""",s)
    reload_game(p)
    p.evaluate('film.advance(3400)')
    dead=inspect(p)
    check(dead['dead'] and dead['wave']==2,'death')
    shot(p,out,'death')
    p.get_by_text('Retry encounter',exact=True).click()
    p.evaluate('film.advance(film.at+70)')
    after=inspect(p)
    check(after['wave']==2 and not after['dead'] and after['hp']==100 and after['lit'] and after['safe'],'wave restore')
    check(after['sameScene'] and after['samePlayer'] and after['strokes']==0 and after['enters']==1,'retry reentered')
    shot(p,out,'retry');dump(out/'death.json',dict(before=dead,after=after,log=log))
    check(not any(log.values()),str(log)[:310])
    print('PASS retry',flush=True);c.close()

def assets(b,game,base,out):
    for name,missing,opts in [('script',['port.js'],{}),('shore',['shore.js'],{}),
          ('rig',['arun-0.js','motion.js'],{'characterStudy':'medium'}),('illustrated',[],{'residentPort':False})]:
        alt=base/name
        shutil.copytree(game,alt,ignore=shutil.ignore_patterns(*missing))
        c,p,log=page_for(b,alt,'arrival',options=opts)
        if name=='rig':
            p.wait_for_function('!!window.act?.port',timeout=60000)
            p.evaluate('film.advance(80)')
            state=inspect(p);check(not state['cast'] and not state['study'] and state['area']=='arrival','rig fallback')
            check(not state['hidden'] and state['caption'],'captions')
        else:
            p.locator('#cinematic').wait_for(state='visible')
            state=p.evaluate("""()=>({line:document.getElementById('line').textContent,save:film.save()})""")
            check('Seven years later' in state['line'] and state['save']['cursor']=='arrival','illustrated fallback')
            p.locator('#skip').click()
            p.wait_for_function('!!window.act',timeout=60000)
            state['lamp']=p.evaluate('film.advance(6)')
            check(state['lamp']['id']=='lamp' and not state['lamp'].get('area'),'classic lamp')
        shot(p,out,name)
        dump(out/(name+'.json'),dict(state=state,log=log))
        check(not log['external'] and not log['pageerror'],str(log)[:260])
        check(all(any(path.endswith(file) for file in missing) for path,reason in log['failed']),'unexpected failure')
        if missing:check(log['failed'],'expected failure missing')
        print('PASS',name,len(log['failed']),'expected missing resources',flush=True)
        c.close()

if __name__=='__main__':
    out=Path(tempfile.mkdtemp(prefix='qa-',dir=BASE));print(out,flush=True)
    tape=json.loads((Path(sys.argv[1])/'standard.json').read_text())
    with tempfile.TemporaryDirectory(dir=BASE) as tmp:
        game=Path(tmp)/'game';dump(out/'source.json',copy_source(game,False))
        with sync_playwright() as pw,pw.chromium.launch(headless=True,args=GPU_ARGS) as b:
            if '--assets' not in sys.argv:test(b,game,out,tape)
            assets(b,game,Path(tmp),out)
