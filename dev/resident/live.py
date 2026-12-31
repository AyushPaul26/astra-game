"""Real Chromium key events with the normal game loop, from the end of the prologue."""
import sys
sys.dont_write_bytecode=True
from show import BASE, GPU_ARGS, Path, tempfile, copy_source, dump, check, sync_playwright, open_page

out=Path(tempfile.mkdtemp(prefix='live-',dir=BASE))
print(out,flush=True)
with tempfile.TemporaryDirectory(dir=BASE) as tmp:
    game=Path(tmp)/'game'
    dump(out/'source.json',copy_source(game,False))
    with sync_playwright() as pw,pw.chromium.launch(headless=True,args=GPU_ARGS) as browser:
        ctx,p,log=open_page(browser)
        p.set_default_timeout(80000)
        p.add_init_script("""(()=>{
          localStorage.setItem('astra-story-01',JSON.stringify({cursor:'cut',seen:{0:{}},choices:{},endings:[]}));
          localStorage.setItem('astra-settings-01',JSON.stringify({sound:false,difficulty:'story',quality:'high',touch:false}));
          document.addEventListener('DOMContentLoaded',()=>{
            const proto=AstraArena.prototype,enter=proto.enter;
            proto.enter=function(...args){
              const r=enter.apply(this,args);
              window.live=this;
              window.original={player:this.player,scene:this.world.scene,camera:this.world.camera};
              return r;
            };
          });
        })()""")
        p.goto((game/'index.html').as_uri())
        p.locator('#play').click()
        check(p.locator('#cinematic').is_visible(),'cut')
        p.locator('#skip').click()
        p.wait_for_function('window.live?.port?.id==="arrival" && !document.querySelector("#port-line").hidden')
        def state():
            return p.evaluate("""()=>({
              id:live.port.id,time:live.time,pos:live.player.pos.toArray(),keys:[...live.keys],
              paused:live.paused,line:document.querySelector('#port-line').textContent.trim(),
              same:live.player===original.player&&live.world.scene===original.scene&&live.world.camera===original.camera,
              panel:!document.querySelector('#cinematic').hidden,cursor:JSON.parse(localStorage.getItem('astra-story-01')).cursor
            })""")
        start=state()
        check('Seven years later' in start['line'],'prologue transition')
        p.keyboard.down('w')
        p.wait_for_function('live.player.pos.z<17.35')
        p.keyboard.press('n')
        p.wait_for_function('live.port.id==="lamp" && live.player.pos.z<16.58')
        moved=state()
        check('KeyW' in moved['keys'] and moved['cursor']=='lamp','lost held input')
        p.keyboard.up('w')
        p.wait_for_function('!live.keys.has("KeyW")')
        p.keyboard.press('Escape')
        p.wait_for_function('live.paused')
        pause=state()
        p.get_by_text('Resume',exact=True).click()
        p.wait_for_function('!live.paused')
        p.keyboard.down('w')
        p.wait_for_function('z=>live.player.pos.z<z-.35',arg=pause['pos'][2])
        p.keyboard.up('w')
        p.wait_for_function('!live.keys.has("KeyW")')
        resumed=state()
        states=[start,moved,pause,resumed]
        renderer=p.evaluate("""()=>{
          const gl=live.world.renderer.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info');
          return [gl.drawingBufferWidth,gl.drawingBufferHeight,ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):'unknown'];
        }""")
        dump(out/'live.json',dict(states=states,log=log,browser=browser.version,renderer=renderer))
        print(renderer,log,flush=True)
        check(all(r['same'] and not r['panel'] for r in states),'continuity')
        check(not any(log.values()),'unexpected browser errors')
        print('PASS cut, held W across N, pause, release and resume',flush=True)
        ctx.close()
