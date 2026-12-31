"""Functional live GL tests in a disposable profile. Excluded from timing."""
from bench import *
out=Path(tempfile.mkdtemp(prefix='restore-',dir=BASE))
print(out,flush=True)
g=source('tuned',out)
states=[]
init="""(()=>{
  localStorage.setItem('astra-story-01',JSON.stringify({cursor:'arrival',seen:{1:{}}}));
  localStorage.setItem('astra-settings-01',JSON.stringify({quality:'high',waterReflection:false,sound:false,combatSeed:90741}));
  window.framesDrawn=0;window.notifications=[];
  addEventListener('DOMContentLoaded',()=>{
    const enter=AstraArena.prototype.enter,draw=Astra3D.World.prototype.draw;
    AstraArena.prototype.enter=function(...args){const v=enter.apply(this,args);window.a=this;return v;};
    Astra3D.World.prototype.draw=function(...args){const v=draw.apply(this,args);framesDrawn++;return v;};
    for(const name of ['webglcontextlost','webglcontextrestored'])
      document.querySelector('#arena').addEventListener(name,()=>notifications.push(name));
  });
})()"""
snapshot="""()=>{
  const w=a.world,g=w.renderer.getContext(),c=w.renderer.domElement;
  const t=document.querySelector('#pause').getBoundingClientRect();
  return {draws:framesDrawn,t:a.time,phase:a.port.id,pause:a.paused,dpr:devicePixelRatio,
    screen:[innerWidth,innerHeight],canvas:[c.clientWidth,c.clientHeight],panel:[t.width,t.height],size:[g.drawingBufferWidth,g.drawingBufferHeight],
    shadow:w.keyLight.shadow.map?.width,settings:[w.quality,w.scale,w.reflections],cam:[w.camera.aspect,w.reflectCamera.aspect],
    notifications:notifications.slice(),glError:g.getError(),programs:w.renderer.info.programs.length,
    keys:JSON.parse(localStorage.getItem('astra-settings-01')).quality};
}"""
def stable(name,expected):
    p.wait_for_function('n=>framesDrawn>=n',arg=p.evaluate('framesDrawn')+12)
    d=p.evaluate(snapshot)
    states.append(dict(name=name,**d))
    print(name,d['size'],d['settings'],d['shadow'],d['notifications'],d['glError'],flush=True)
    assert d['size']==expected and d['screen']==d['canvas'] and d['glError']==0 and d['programs'] and not d['pause']
    assert all(abs(x-d['screen'][0]/d['screen'][1])<1e-6 for x in d['cam'])
    return d
def menu():
    p.locator('#pause').click()
    p.locator('#modal .option').filter(has_text='Settings').click()
def pick(text,value):
    p.locator('#modal label.setting').filter(has_text=text).locator('select').select_option(value)
def resume():
    p.locator('#close-modal').click()
    p.locator('#modal .option').filter(has_text='Resume').click()
with sync_playwright() as pw,pw.chromium.launch(headless=True,args=GPU_ARGS) as b:
    ctx,p,log=open_page(b,1080)
    p.on('console',lambda m:print(m.type,m.text[:300],flush=True) if m.type in ('warning','error') else None)
    p.set_viewport_size(dict(width=1920,height=1080))
    p.set_default_timeout(60000)
    p.add_init_script(init)
    p.goto((g/'index.html').as_uri())
    p.locator('#play').click()
    p.wait_for_function('!!window.a?.port')
    native=stable('saved High and reflections disabled',[1920,1080])
    assert native['keys']=='native' and native['settings']==['native',1,'off'] and native['shadow']==1536
    menu();pick('Graphics','performance');pick('Water reflections','preset')
    p.locator('#modal label.setting').filter(has_text='Graphics').evaluate("x=>x.scrollIntoView({block:'center'})")
    p.screenshot(path=out/'graphics.png')
    resume()
    perf=stable('performance',[1152,648])
    assert perf['panel']==native['panel'] and perf['shadow']==512
    menu();pick('Graphics','balanced');resume()
    bal=stable('balanced',[1536,864])
    assert bal['panel']==native['panel'] and bal['shadow']==1024
    p.set_viewport_size(dict(width=2560,height=1080))
    stable('ultrawide',[2048,864])
    p.set_viewport_size(dict(width=1280,height=720))
    stable('720p',[1024,576])
    cd=ctx.new_cdp_session(p)
    cd.send('Emulation.setDeviceMetricsOverride',dict(width=1280,height=720,deviceScaleFactor=1.5,mobile=False))
    stable('DPR 1.5',[1536,864])
    menu();pick('3D resolution','0.7');resume()
    stable('custom',[1344,756])
    cd.send('Emulation.setDeviceMetricsOverride',dict(width=1280,height=720,deviceScaleFactor=1,mobile=False))
    stable('DPR 1',[896,504])
    menu();pick('3D resolution','preset');resume()
    stable('before loss',[1024,576])
    p.keyboard.down('w')
    p.wait_for_function('n=>framesDrawn>=n',arg=p.evaluate('framesDrawn')+4)
    p.evaluate("""()=>{window.lose=a.world.renderer.getContext().getExtension('WEBGL_lose_context');lose.loseContext()}""")
    p.wait_for_function("notifications.includes('webglcontextlost') && a.paused && document.querySelector('#modal').open")
    timeLost=p.evaluate('a.time')
    p.keyboard.up('w')
    p.wait_for_timeout(400)
    p.evaluate("lose.restoreContext()")
    p.wait_for_function("notifications.includes('webglcontextrestored')")
    assert p.evaluate("a.paused && a.time==="+str(timeLost))
    print('Before resume',p.evaluate('a.world.renderer.getContext().isContextLost()'),log,flush=True)
    p.locator('#modal .option').filter(has_text='Resume').click()
    recovered=stable('restored',[1024,576])
    assert recovered['shadow']==1024 and recovered['t']>timeLost
    p.screenshot(path=out/'restored.png')
    yaw=p.evaluate('a.yaw')
    p.mouse.move(420,360);p.mouse.down(button='right');p.mouse.move(570,360,steps=6);p.mouse.up(button='right')
    moved=stable('orbit after reconnect',[1024,576])
    assert abs(p.evaluate('a.yaw')-yaw)>.15
    p.locator('#pause').click()
    p.locator('#modal .option').filter(has_text='Restart encounter').click()
    restart=stable('restart after restore',[1024,576])
    assert restart['phase']=='arrival' and restart['shadow']==1024
    menu();pick('Graphics','performance');resume()
    stable('switch preset after restore',[768,432])
    r=dict(folder=out.name,states=states,log=log)
    write(out/'restore.json',r)
    assert not any(log.values()),log
    write(HERE/'evidence/restore.json',r)
    print('PASS',log,flush=True)
    ctx.close()
