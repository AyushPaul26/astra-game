"""Poll a simulated standard gamepad from the actual application menu and combat loop."""
from before import *
from show import open_page,copy_source
out=Path(tempfile.mkdtemp(prefix='pad-',dir=BASE))
print(out,flush=True)
with tempfile.TemporaryDirectory(dir=BASE) as folder:
    game=Path(folder)/'game'
    dump(out/'source.json',copy_source(game,False))
    with sync_playwright() as pw,pw.chromium.launch(headless=True,args=GPU_ARGS) as b:
        ctx,p,log=open_page(b)
        p.add_init_script("""localStorage.setItem('astra-story-01',JSON.stringify({cursor:'gateFight'}));
          localStorage.setItem('astra-settings-01',JSON.stringify({motion:true,sound:false,difficulty:'story',quality:'high',touch:false}));""")
        p.add_init_script(path=HERE/'pad.js')
        p.goto((game/'index.html').as_uri())
        check(p.evaluate("""()=>{const t=padTest;t.frame();t.tap(13);return document.activeElement.id;}""")=='play','title focus')
        p.evaluate('padTest.tap(0)')
        p.wait_for_function('!!window.unit?.port',timeout=60000)
        def snap(name):
            p.evaluate('if(unit.active)unit.present(0,1)')
            shot(p,out,name)
        p.evaluate('padTest.frame();padTest.tap(9)')
        check(p.locator('dialog').is_visible(),'menu')
        p.evaluate('padTest.tap(13);padTest.tap(13);padTest.tap(0)')
        check(p.locator('dialog').get_attribute('data-page')=='controls','controls via D-pad')
        snap('controls')
        p.evaluate('padTest.tap(1);padTest.tap(0)')
        check(not p.locator('dialog').is_visible(),'resume')
        p.evaluate('padTest.frame([6]);padTest.pad.connected=false;padTest.frame()')
        check(p.evaluate("unit.paused&&unit.player.action.kind==='idle'&&!unit.keys.size"),'disconnect')
        p.evaluate('padTest.pad.connected=true;padTest.frame([0]);padTest.frame([0])')
        check(p.evaluate("unit.paused"),'held reconnect does not resume')
        p.evaluate('padTest.frame();padTest.tap(0)')
        check(p.evaluate("!unit.paused"),'neutral reconnect')
        for i in range(4):
            p.evaluate('padTest.fight()')
            snap('play-'+str(i))
            print(p.evaluate("[padTest.ticks,unit.player?.hp,unit.port?.id,unit.stats,unit.paused]"),flush=True)
            if not p.evaluate('unit.active'):break
        outcome=p.evaluate("""()=>({cursor:JSON.parse(localStorage.getItem('astra-story-01')).cursor,
            trace:padTest.trace,edges:padTest.edges,events:padTest.events,buttons:padTest.ticks,
            stats:unit.stats,device:document.body.dataset.device})""")
        dump(out/'controller.json',dict(log=log,**outcome))
        check(not any(log.values()),str(log))
        check(outcome['cursor']=='debt' and outcome['stats']['kills']==5,str(outcome['trace'][-3:]))
        print('PASS virtual standard gamepad',flush=True)
        ctx.close()
