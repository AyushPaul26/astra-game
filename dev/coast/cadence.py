"""Real RAF intervals on the same input tape. No screenshots, readbacks or scripted clock."""
import sys,math
sys.dont_write_bytecode=True
from preview import *
out=Path(tempfile.mkdtemp(prefix='raf-',dir=BASE))
print(out,flush=True)
with tempfile.TemporaryDirectory(dir=BASE) as tmp:
    game=Path(tmp)/'game'
    dump(out/'source.json',copy_source(game,False))
    with sync_playwright() as pw,pw.chromium.launch(headless=True,args=GPU_ARGS) as b:
        ctx,p,log=open_page(b)
        p.set_viewport_size(dict(width=1920,height=1080))
        p.add_init_script("""localStorage.setItem('astra-story-01',JSON.stringify({cursor:'lamp'}));
          localStorage.setItem('astra-settings-01',JSON.stringify({sound:false,difficulty:'standard',quality:'high',
            motion:false,characterStudy:'medium',touch:false}));
          addEventListener('DOMContentLoaded',()=>{
            const enter=AstraArena.prototype.enter;
            AstraArena.prototype.enter=function(...args){
              const r=enter.apply(this,args);window.live=this;return r
            }
          })""")
        p.goto((game/'index.html').as_uri())
        p.locator('#play').click()
        p.wait_for_function('!!window.live')
        p.locator('#chapter-banner').wait_for(state='hidden')
        p.evaluate((HERE/'walk.js').read_text())
        p.evaluate("""()=>{
          const a=live,r=a.world.renderer,gl=r.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info');
          const simulate=a.simulate,tick=a.tick;
          const trial=window.trial={times:[],steps:0,done:false,settings:a.settings,
            renderer:gl.getParameter(ext?ext.UNMASKED_RENDERER_WEBGL:gl.RENDERER),
            internal:[gl.drawingBufferWidth,gl.drawingBufferHeight]};
          const lost=a.droppedTime,passes=a.world.shore.passes;
          let next=0;
          a.simulate=function(...args){
            while(next<shoreWalk.length&&shoreWalk[next][0]===trial.steps){
              const [,code,x]=shoreWalk[next++];
              if(code==='look')this.pointer(...x);else this.input(code,x);
            }
            trial.steps++;
            return simulate.apply(this,args);
          };
          a.tick=function(...args){
            trial.times.push(performance.now());
            const v=tick.apply(this,args);
            if(trial.steps>=1200){
              trial.done=true;trial.dropped=this.droppedTime-lost;trial.here=this.player.pos.toArray();
              trial.lamp=this.markers[0].done;trial.passes=this.world.shore.passes-passes;
              this.tick=tick;this.simulate=simulate;
            }
            return v;
          };
        }""")
        p.wait_for_function('trial.done',polling=250,timeout=90000)
        trial=p.evaluate('trial')
        ctx.close()
        times=trial.pop('times')
        durations=[round(v-u,3) for u,v in zip(times,times[1:])]
        q=lambda f:sorted(durations)[math.ceil(f*len(durations))-1]
        trial.update(log=log,browser=b.version,intervals=len(durations),elapsedMs=round(times[-1]-times[0],2),
                     averageHz=round(1000*len(durations)/(times[-1]-times[0]),2),p50=q(.50),p95=q(.95),p99=q(.99),
                     over20ms=sum(n>20 for n in durations),over33ms=sum(n>33.34 for n in durations))
        dump(out/'cadence.json',dict(summary=trial,intervalMs=durations))
        print(trial,flush=True)
        check(trial['lamp'] and not any(log.values()),'route')
