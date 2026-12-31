"""Live browser events and display submission timings. No RAF replacement during samples."""
import sys, math, statistics, tempfile
from pathlib import Path
sys.dont_write_bytecode=True
from capture import sync_playwright, open_game, copy_source, BASE, dump, check, GPU_ARGS

def controls(browser,game,out):
    ctx,page,log=open_game(browser,game,fps=None,reduced=False,stage='lamp')
    try:
        page.evaluate('study.live=true')
        page.wait_for_function('study.frames.length>=8')
        state='''() => { const a=study.arena,w=a.world;return {yaw:a.yaw,pitch:a.pitch,mode:a.player.moveMode,
            lock:document.pointerLockElement===document.querySelector('#arena'),shoulder:a.shoulder,clock:a.time,
            paused:a.paused,keys:a.keys.size,shots:a.arrows.length,tick:study.frames.length};}'''
        snapshots={}
        def snap(name):
            snapshots[name]=page.evaluate(state)
            return snapshots[name]
        snap('start')
        page.mouse.move(860,635)
        page.mouse.down(button='right')
        page.mouse.move(913,648,steps=3)
        page.mouse.up(button='right')
        page.wait_for_function('Math.abs(study.arena.yaw+.318)<.0001',timeout=3500)
        drag=snap('rightDrag')
        check(abs(drag['yaw']+.318)<.0001,'wrong drag')
        page.keyboard.press('c')
        page.wait_for_function('study.arena.shoulder===-1')
        snap('shoulder')
        page.keyboard.down('l')
        page.wait_for_function('study.arena.bowHUD()?.ready')
        snap('ready')
        page.screenshot(path=out/'aim.png')
        page.keyboard.press('Escape')
        page.keyboard.up('l')
        frozen=snap('pause')
        page.wait_for_timeout(180)
        check(frozen==snap('stillPaused') and frozen['paused'],'simulation advanced during pause')
        page.get_by_role('button',name='Settings',exact=False).click()
        page.get_by_role('slider',name='Horizontal look',exact=True).press('ArrowRight')
        page.get_by_role('slider',name='Vertical look',exact=True).press('ArrowLeft')
        page.get_by_label('Reduced motion',exact=False).check()
        page.screenshot(path=out/'controls.png')
        page.get_by_role('button',name='Done',exact=True).click()
        page.wait_for_function('!study.arena.paused && study.arena.player.moveMode==="travel"')
        resumed=snap('resume')
        check(resumed['shots']==0 and not resumed['keys'],'paused release leaked')
        page.keyboard.press('m')
        page.wait_for_function('!!document.pointerLockElement||document.querySelector("#toast").textContent.includes("unavailable")',timeout=4000)
        captured=snap('captured')
        if captured['lock']:
            page.mouse.move(948,666)
            page.wait_for_function('x=>Math.abs(study.arena.yaw-x)>.01',arg=drag['yaw'],timeout=4000)
            snap('capturedMove')
            page.keyboard.press('m')
            page.wait_for_function('!document.pointerLockElement')
            snap('released')
            page.keyboard.press('m')
            page.wait_for_function('!!document.pointerLockElement',timeout=4000)
            page.keyboard.press('Escape')
            page.wait_for_function('!document.pointerLockElement',timeout=4000)
            snap('escape')
        settings=page.evaluate('study.arena.settings')
        check(settings['motion'] and settings['quality']=='high' and
            settings['lookX']==1.05 and settings['lookY']==.95,'preference wiring')
        dump(out/'controls.json',dict(states=snapshots,settings=settings,log=log))
        check(not any(log.values()),str(log))
        print('Controls',captured['lock'],flush=True)
    finally:
        ctx.close()

def load_test(browser,game,out):
    ctx,page,log=open_game(browser,game,fps=None,reduced=False)
    try:
        page.evaluate('''()=>{
          const b=study;
          b.live=true;b.events=[];
          window.addEventListener('keydown',e=>{
            if(!e.repeat)b.events.push({key:e.code,n:b.frames.length,dispatch:performance.now(),stamp:e.timeStamp});
          },true);
        }''')
        page.wait_for_function('study.frames.length>=12')
        # Real DOM key events on the live RAF path. Braking is allowed between probes.
        for key in ['s','a','d','w']:
            page.keyboard.down(key)
            page.wait_for_function('study.frames.length>=study.events.at(-1).n+5')
            page.keyboard.up(key)
            page.wait_for_function('study.frames.length>=study.events.at(-1).n+19')
        page.keyboard.press('Space')
        page.wait_for_function('study.frames.length>=study.events.at(-1).n+18')
        page.keyboard.press('j')
        page.wait_for_function('study.frames.length>=300||!study.arena.active')
        data=page.evaluate('''()=>{
          study.live=false;
          return {...study.report(),events:study.events,dropped:study.arena.droppedTime};
        }''')
        rows=data['frames']
        samples=[]
        for event in data['events']:
            n=event['n']
            prev=rows[n-1]
            def response(f):
                if event['key']=='Space':return f['pos'][1]>prev['pos'][1]+.005
                if event['key']=='KeyJ':return f['action']=='melee' and math.dist(f['blade'],prev['blade'])>.001
                x,z={'KeyW':(0,-1),'KeyS':(0,1),'KeyD':(1,0),'KeyA':(-1,0)}[event['key']]
                return x*(f['pos'][0]-prev['pos'][0])+z*(f['pos'][2]-prev['pos'][2])>.001
            i=next((j for j in range(n,min(n+8,len(rows))) if response(rows[j])),None)
            samples.append(dict(key=event['key'],frame=None if i is None else i-n+1,
                ms=None if i is None else round(rows[i]['submitted']-event['dispatch'],2),
                eventToSubmitMs=None if i is None else round(rows[i]['submitted']-event['stamp'],2)))
        dt=[b['start']-a['start'] for a,b in zip(rows[11:],rows[12:])]
        stats=dict(intervals=len(dt),p50ms=round(statistics.median(dt),2),
            p95ms=round(sorted(dt)[math.ceil(.95*len(dt))-1],2),meanHz=round(1000/statistics.mean(dt),2),
            samples=samples,device=data['device'],internal=data['internal'],output=data['viewport'],
            maxMs=round(max(dt),2),over25ms=sum(x>25 for x in dt),dropped=round(data['dropped'],4))
        data.update(log=log,summary=stats)
        dump(out/'live.json',data)
        print(stats,flush=True)
        check(not any(log.values()),str(log))
    finally:ctx.close()

def quality(browser,game,out):
    results=[]
    for reduced in (False,True):
        ctx,page,log=open_game(browser,game,fps=60,reduced=reduced,stage='moor')
        try:
            data=page.evaluate('''()=>{
              const a=study.arena,w=a.world,r=w.renderer,render=r.render.bind(r);
              const passes={reflection:0,main:0};
              r.render=(scene,camera)=>{
                if(camera===w.reflectCamera)passes.reflection++;
                if(camera===w.camera)passes.main++;
                return render(scene,camera);
              };
              for(let i=0;i<6;i++)study.step();
              return {passes,visible:w.mirror.visible,weather:w.weatherPoints.visible,internal:study.internal,
                shadow:w.keyLight.shadow.mapSize.x,quality:w.quality,reduced:w.reduced,device:study.device};
            }''')
            results.append(dict(**data,log=log))
            check(not any(log.values()),str(log))
            check(data['passes']==dict(main=6,reflection=2) and data['visible'],'reflection pass missing')
        finally:ctx.close()
    dump(out/'quality.json',results)
    check(all(results[0][k]==results[1][k] for k in results[0] if k!='reduced'),'quality drift')
    print('Quality passes match',flush=True)
def main():
    out=Path(tempfile.mkdtemp(prefix='live-',dir=BASE))
    print(out,flush=True)
    with tempfile.TemporaryDirectory(dir=BASE) as tmp,sync_playwright() as pw:
        game=Path(tmp)
        dump(out/'source.json',copy_source(game,False))
        with pw.chromium.launch(headless=True,args=GPU_ARGS) as browser:
            if '--controls-only' not in sys.argv:load_test(browser,game,out)
            if '--load-only' not in sys.argv:
                controls(browser,game,out)
                quality(browser,game,out)

if __name__=='__main__':main()
