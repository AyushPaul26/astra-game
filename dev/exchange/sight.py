"""Alternate shoulder, cues off, timeline in motion and optional cast smoke test."""
import sys,tempfile
from pathlib import Path
sys.dont_write_bytecode=True
here=Path(__file__).resolve().parent
sys.path.insert(0,str(here.parent/'resident'))
from show import page_for,GPU_ARGS,sync_playwright,ROOT,copy_source,dump,shot,check
base=ROOT/'tmp/exchange-runs';base.mkdir(exist_ok=True,parents=True)
out=Path(tempfile.mkdtemp(prefix='sight-',dir=base));print(out,flush=True)
with tempfile.TemporaryDirectory(dir=base) as folder:
    game=Path(folder)/'game';dump(out/'source.json',copy_source(game,False))
    with sync_playwright() as pw,pw.chromium.launch(headless=True,args=GPU_ARGS) as browser:
        for mode in ['off','medium','reduced']:
            ctx,p,log=page_for(browser,game,'gateFight',options=dict(characterStudy=mode,motion=True,combatHints=False,threatRings=False))
            p.wait_for_function('!!window.act?.port')
            p.evaluate("""()=>{
              film.rows=[];act.hooks.combat=e=>film.rows.push(e);
              film.events=[[1,'KeyC',true],[2,'KeyC',false],[10,'pointer',-50,14],[420,'KeyT',true],[421,'KeyT',false]];
            }""")
            views=[]
            for t in [239,258,278,294,310,340,369,390,457]:
                row=p.evaluate("""n=>{film.advance(n);return {t:film.at,hp:act.player.hp,cast:!!act.player.model.rig,
                   active:act.foes.map(e=>[e.type,!!e.model.rig,e.mode,e.model.ring.material.opacity]),clip:act.player.model.motion?.state}}""",t)
                views.append(row)
                if mode=='off' or t in [258,278,340]:shot(p,out,mode+str(t))
            rows=p.evaluate('film.rows')
            dump(out/(mode+'.json'),dict(views=views,records=rows,log=log))
            print(mode,[r['kind'] for r in rows],log,flush=True)
            check(not any(log.values()),'browser')
            check(views[1]['cast']==(mode!='off'),'cast')
            check(p.locator('#strike-time').is_visible(),'timeline')
            check(not any(item[3] for row in views for item in row['active'] if item[2]=='wind'),'hidden rings')
            ctx.close()
