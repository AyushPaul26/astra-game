"""Offline Chromium. Isolated storage, real keyboard, mouse, and touchscreen events."""
from before import *
from show import copy_source
from check import attach_log
import json
out=Path(tempfile.mkdtemp(prefix='devices-',dir=BASE))
print(out,flush=True)
def run(b,game,chapter,touch=False,fallback=False):
    ctx=b.new_context(offline=True,viewport={'width':1280,'height':720},has_touch=touch)
    p=ctx.new_page()
    p.set_default_timeout(50000)
    log={k:[] for k in ('error','warning','pageerror','failed','external')}
    attach_log(p,log)
    p.on('pageerror',lambda e:print(e,flush=True))
    prefs=dict(sound=True,quality='low',touch=touch,difficulty='story',showGeometry=True,greybox=True,rigTest=True)
    p.add_init_script("""(([id,opt,noClips])=>{
      localStorage.setItem('astra-story-01',JSON.stringify({cursor:id}));
      localStorage.setItem('astra-settings-01',JSON.stringify(opt));
      window.events=[];window.calls=[];
      document.addEventListener('DOMContentLoaded',()=>{
        if(noClips)window.AstraFoley=null;
        const audio=GameAudio.prototype,fx=audio.fx;
        audio.fx=function(...args){window.mix=this;events.push([...args]);return fx.apply(this,args);};
        const proto=AstraArena.prototype,{enter,tick,input}=proto;
        proto.enter=function(...args){
          const r=enter.apply(this,args);
          window.unit=this;return r;
        };
        proto.input=function(...args){calls.push(args);return input.apply(this,args);};
        proto.tick=function(){}; // Step only on request, without modifying actor state.
        window.step=n=>{
          for(let i=0;i<n;i++)tick.call(unit,1/60,true,performance.now()+1);
          unit.present(0,1);
        };
      });
    })("""+json.dumps([chapter,prefs,fallback])+')')
    p.goto((game/'index.html').as_uri())
    results={}
    def verify(name,value):
        results[name]=bool(value)
        print(name,value,flush=True)
        dump(out/(chapter+'.json'),dict(results=results,log=log))
        check(value,name)
    def keys(*seq):
        for k in seq:p.keyboard.press(k)
    def tabTo(selector):
        for i in range(35):
            if p.evaluate('s=>document.activeElement.matches(s)',selector):return
            keys('Tab')
        raise AssertionError('tab to '+selector)
    if chapter=='gateFight':
        tabTo('[data-open=controls]');keys('Enter','Enter')
        verify('keyboard opens controls and bindings',p.locator('dialog').get_attribute('data-page')=='bindings')
        tabTo('button[data-type=keys][data-bind=guard]')
        keys('Enter','j')
        verify('duplicate rejected','already' in p.locator('.bind-status').inner_text())
        keys('Enter','h')
        verify('H replaces Q',p.evaluate("JSON.parse(localStorage.getItem('astra-settings-01')).bindings.keys.guard==='KeyH'"))
        shot(p,out,'bindings')
        keys('Escape','Escape')
        verify('escape leaves controls',not p.locator('dialog').is_visible())
        tabTo('[data-open=settings]');keys('Enter')
        verify('debug settings absent',p.locator('dialog').get_by_text('Test GLB',exact=False).count()==0)
        shot(p,out,'settings')
        keys('Escape')
        tabTo('#play');keys('Enter')
    elif touch:p.locator('#play').tap()
    else:keys('Enter')
    p.wait_for_function('window.unit?.active')
    p.wait_for_function("window.mix?.context?.state==='running'")
    p.evaluate('step(2)')
    verify('sample bank or synthesis',p.evaluate('Object.keys(mix.bank).length')==(0 if fallback else 14))
    if touch:
        action=p.locator('[data-action=astra]')
        verify('touch R visible',action.is_visible())
        shot(p,out,'chapter-vi')
        action.tap();p.evaluate('step(2)')
        verify('single Astra request below threshold',p.evaluate("calls.filter(([id,down])=>id==='KeyR'&&down).length===1 && unit.player.focus===35 && !unit.keys.has('KeyR')"))
        verify('focus feedback','focus' in p.locator('#toast').inner_text().lower())
        shot(p,out,'astra')
        # Wait for the suits to approach and build Focus using only touch strikes.
        p.evaluate('step(116)')
        for i in range(32):
            if p.evaluate('unit.player.focus>=100||unit.dead||!unit.active'):break
            p.locator('[data-action=heavy]' if i%3==2 else '[data-action=strike]').tap()
            p.evaluate('step(32)')
        verify('earned full Focus on touch',p.evaluate('unit.player.focus===100'))
        p.evaluate("for(let i=0;i<50&&unit.player.action.kind!=='idle';i++)step(1)")
        shot(p,out,'full')
        action.tap();p.evaluate('step(2)')
        verify('one charged pulse consumes Focus',p.evaluate("events.filter(e=>e[0]==='bell').length===1&&unit.player.focus===0"))
        shot(p,out,'pulse')
    elif chapter=='gateFight':
        keys('g','t');p.evaluate('step(1)')
        verify('debug tools off',p.evaluate("!document.querySelector('#strike-time')&&!unit.settings.showGeometry&&!unit.showTimeline&&!!unit.port"))
        p.keyboard.down('h');p.evaluate('step(3)')
        verify('rebound guard holds',p.evaluate("unit.player.action.kind==='guard'"))
        p.keyboard.up('h');p.evaluate('step(2)')
        p.mouse.move(596,478);p.keyboard.down('j');p.mouse.down();p.keyboard.up('j');p.evaluate('step(2)')
        verify('held across device change',p.evaluate("unit.keys.has('KeyJ')"))
        p.mouse.up();p.evaluate('step(3)')
        verify('one press, one release',p.evaluate("calls.filter(e=>e[0]==='KeyJ').length===2&&!unit.keys.has('KeyJ')"))
        p.evaluate('step(39)')
        p.keyboard.down('l');p.evaluate('step(16)')
        verify('bow ready',p.locator('#bow-aim.ready').is_visible())
        p.evaluate("window.dispatchEvent(new Event('blur'))")
        p.wait_for_function("mix.context.state==='suspended'")
        p.keyboard.up('l')
        verify('focus loss cancels and suspends',p.evaluate("unit.paused&&!unit.keys.size&&unit.player.action.kind==='idle'"))
        keys('Enter')
        p.wait_for_function("mix.context.state==='running'")
        p.evaluate('step(6)')
        verify('resume has no stray arrow',p.evaluate("!unit.paused&&events.every(e=>e[0]!=='bow')"))
        p.keyboard.down('l');p.evaluate('step(17)');p.keyboard.up('l')
        p.evaluate('step(12)')
        verify('one release per shot',p.evaluate("events.filter(e=>e[0]==='bow').length===1"))
        p.evaluate('step(55)');keys('f');p.evaluate('step(5)')
        verify('enemy lock',p.evaluate("!!unit.lockedEnemy&&!document.querySelector('#lock-mark').hidden"))
        shot(p,out,'locked')
        results['voices']=p.evaluate("""()=>{
          mix.clear();
          for(const id of ['guard','parry','swing','hurt','finishSwing','snap','crack','glance','heavy','counterHit','scuff','hit','stepWood'])mix.fx(id);
          const max=mix.voices.length;
          mix.clear();for(let i=0;i<32;i++)mix.fx('knock');
          const repeat=mix.voices.length;
          mix.fx('surf');mix.fx('ui');mix.fx('bell');
          return {max,repeat,buses:mix.voices.map(v=>v.bus)};
        }""")
        verify('voice limits and four buses',results['voices']['max']==10 and results['voices']['repeat']==1 and len(set(results['voices']['buses']))==4)
        p.wait_for_timeout(220)
        verify('bell duck',p.evaluate('mix.tide.gain.value<.35'))
        p.wait_for_timeout(2550)
        p.evaluate("mix.fx('surf')")
        p.wait_for_function('mix.tide.gain.value>.92',timeout=6500)
        verify('ambience recovered',True)
    else:
        p.evaluate("mix.clear();mix.fx('stepWater');mix.fx('guard');mix.fx('knock');mix.fx('scrape')")
        verify('synthesized fallback',p.evaluate("mix.voices.length>0"))
        p.keyboard.down('w');p.evaluate('step(111)');p.keyboard.up('w');p.evaluate('step(3)')
        shot(p,out,'rope')
        verify('one near object cue',p.locator('#object-cue').is_visible() and not p.locator('#weapon-strip').is_visible())
    results['events']=p.evaluate('events')
    verify('offline clean log',not any(log.values()))
    ctx.close()
with tempfile.TemporaryDirectory(dir=BASE) as folder:
    game=Path(folder)/'game'
    dump(out/'source.json',copy_source(game,False))
    with sync_playwright() as pw,pw.chromium.launch(headless=True,args=GPU_ARGS) as b:
        for id in sys.argv[1:] or ['gateFight','stairs','moor']:
            run(b,game,id,id=='stairs',id=='moor')
    print('PASS',flush=True)
