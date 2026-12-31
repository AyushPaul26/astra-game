"""Offline ASTRA input laboratory. Targets an unmodified release extraction.
Run python -Bu dev/release/devices.py tmp/release/control/game [optional case names].
Nonpersistent contexts only. No state edits beyond bootstrapping version 1 profiles.
"""
from pathlib import Path
from hashlib import sha256
import os,sys,time,json,tempfile,traceback
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[2]
GAME=Path(sys.argv[1]).resolve() if len(sys.argv)>1 else ROOT/'tmp/release/control/game'
INSTALL=json.loads((GAME.parent/'install.json').read_bytes())
for name,digest in INSTALL['files'].items():
    if sha256((GAME/name).read_bytes()).hexdigest()!=digest:raise ValueError('mismatched extraction '+name)
CACHE=Path.home()/'AppData/Local/ms-playwright'
if CACHE.is_dir():os.environ.setdefault('PLAYWRIGHT_BROWSERS_PATH',str(CACHE))
OUT=Path(tempfile.mkdtemp(prefix='devices-',dir=ROOT/'tmp/release'))
print(OUT,flush=True)
report=dict(archive=INSTALL['archive'],sha256=INSTALL['sha256'],runtime='Playwright offline Chromium',
  human=False,method='Real app with scripted events and 60 Hz simulation. Selected WebGL renders only. Isolated profiles. No position or damage edits.',
  hostLimit='Synthetic keyboard values, touch emulation, simulated Gamepad API and browser focus. Physical hardware and OS Alt+Tab remain unobserved.',
  cases=[])
DB="JSON.parse(localStorage.getItem('astra-profile-02'))"
JS=r"""
  const q=window.qa={inputs:[],audio:[],focus:[],ticks:0};
  for(const event of ['blur','focus','visibilitychange'])addEventListener(event,e=>q.focus.push([event,document.visibilityState,document.hasFocus(),e.isTrusted]));
  document.addEventListener('DOMContentLoaded',()=>{
    const proto=AstraArena.prototype,{enter,input,tick}=proto;
    const sound=GameAudio.prototype,fx=sound.fx;
    sound.fx=function(id,...args){q.mix=this;q.audio.push([q.ticks,id,...args]);return fx.call(this,id,...args);};
    proto.enter=function(...args){const value=enter.apply(this,args);window.u=this;return value;};
    proto.input=function(...args){q.inputs.push([q.ticks,...args]);return input.apply(this,args);};
    proto.tick=function(){};
    q.step=(n=1,draw=true)=>{
      for(let i=0;i<n&&u.active;i++){
        // The queue uses the midpoint of the tick as its input cutoff.
        // Give already-dispatched events one complete simulated frame.
        tick.call(u,1/60,true,performance.now()+1000/60);
        if(!u.paused)q.ticks++;
      }
      if(draw&&u.active&&!u.paused)u.present(1/60,1);
    };
    q.pose=()=>({active:u.active,hp:u.player.hp,action:u.player.action.kind,foes:u.foes.map(f=>f.hp),kills:u.stats.kills,
      focus:u.player.focus,time:u.time,hitStop:u.hitStop,kick:u.world.kick.length(),camera:u.world.camera.position.toArray(),
      pos:u.player.pos.toArray(),pending:u.pending.length,keys:[...u.keys],audio:q.mix?.context?.state});
  });
"""
def check(condition,expect,actual=None):
    case['checks'].append(dict(expected=expect,actual=actual,passCheck=bool(condition)))
    if not condition:raise AssertionError((expect,actual))
def screenshot(p,label):
    filename=case['name']+'-'+label+'.jpg'
    p.screenshot(path=OUT/filename,quality=88)
    case['images'].append(filename)
def step(p,n=1):
    return p.evaluate("n=>{qa.step(n);return qa.pose()}",n)
def play(p):
    p.locator('#play').click()
    p.wait_for_function('window.u?.active')
def resume(p):
    p.locator('dialog .option').filter(has_text='Resume').first.click()
    p.wait_for_function('!u.paused')
def audioStatus(p,state):
    p.wait_for_function('s=>qa.mix?.context?.state===s',arg=state)
def tab(p,selector):
    for i in range(90):
        if p.evaluate('s=>document.activeElement.matches(s)',selector):return
        p.keyboard.press('Tab')
    raise AssertionError('Tab could not reach '+selector)
def run(b,name,fn,node=None,*,touch=False,pad=False,locale='en-US',width=1280,**opt):
    global case
    prefs=dict(difficulty='standard',quality='balanced',sound=True,touch=touch,**{})
    prefs.update(opt)
    case=dict(name=name,fixture=node or 'new game',profile='legacy 01 to 02' if node else 'fresh',settings=prefs if node else {},
              input='touch emulation' if touch else 'standard Gamepad API double' if pad else 'scripted keyboard and mouse',
              locale=locale,checks=[],images=[],errors=[],warnings=[],external=[],failed=[])
    report['cases'].append(case)
    context=b.new_context(offline=True,has_touch=touch,locale=locale,viewport=dict(width=width,height=720))
    p=context.new_page()
    p.set_default_timeout(14000)
    p.on('pageerror',lambda e:case['errors'].append(str(e)))
    p.on('console',lambda m:case['errors'].append(m.text) if m.type=='error' else case['warnings'].append(m.text) if m.type=='warning' else None)
    p.on('requestfailed',lambda r:case['failed'].append(r.url))
    p.on('request',lambda r:case['external'].append(r.url) if r.url.startswith(('http:','https:')) else None)
    if node:
        save=dict(cursor=node,choices=dict(crews=True,testimony=True),record=dict(kills=2,parries=1,retries=0))
        p.add_init_script("""if(!sessionStorage.seed){
          localStorage.setItem('astra-story-01',JSON.stringify(%s));localStorage.setItem('astra-settings-01',JSON.stringify(%s));sessionStorage.seed='1';
        }"""%(json.dumps(save),json.dumps(prefs)))
    if pad:p.add_init_script(path=ROOT/'dev/presentation/pad.js')
    else:p.add_init_script('(()=>{'+JS+'})()')
    t=time.monotonic()
    try:
        p.goto((GAME/'index.html').as_uri())
        if node:
            db=p.evaluate(DB)
            check(db['version']==2 and db['campaign']['cursor']==node,'migrate to v2 at the intended checkpoint',db['campaign'])
        fn(p)
        db=p.evaluate(DB)
        case['end']=db['campaign']
        case['published']=dict((k,db['settings'][k]) for k in ['sound','quality','motion','difficulty','contrast','captions','captionScale','touch'])
        check(not (case['errors'] or case['external'] or case['failed']),'zero browser errors, external or failed requests')
        case['result']='PASS'
    except Exception:
        case['result']='FAIL';case['error']=traceback.format_exc()
        print(case['error'],flush=True)
        try:screenshot(p,'failure')
        except Exception:pass
    finally:
        if not pad:
            try:case['trace']=p.evaluate("()=>({inputs:qa.inputs,audio:qa.audio,focus:qa.focus,simTicks:qa.ticks,pose:window.u?qa.pose():null})")
            except Exception:pass
        case['seconds']=round(time.monotonic()-t,3)
        context.close()
        print(name,case['result'],len(case['checks']),flush=True)
        (OUT/'devices.json').write_text(json.dumps(report,indent=2,ensure_ascii=False),encoding='utf8')

def remap(p):
    # A French AZERTY keyboard places Z at the same switch as US W.
    check(not p.evaluate("localStorage.getItem('astra-story-01')"),'fresh browser without campaign')
    tab(p,'[data-open=controls]');p.keyboard.press('Enter');p.keyboard.press('Enter')
    check(p.locator('dialog').get_attribute('data-page')=='bindings','open bindings using Tab and Enter')
    tab(p,'button[data-bind=guard][data-type=keys]')
    p.keyboard.press('Enter');p.keyboard.press('j')
    message=p.locator('.bind-status').inner_text()
    check('already' in message,'decline a duplicate physical key',message)
    p.keyboard.press('Enter');p.keyboard.press('h')
    check(p.evaluate(DB+".settings.bindings.keys.guard")== 'KeyH','guard bound to H and saved')
    screenshot(p,'bindings')
    p.keyboard.press('Escape');p.keyboard.press('Escape')
    p.reload()
    check(p.evaluate(DB+".settings.bindings.keys.guard")== 'KeyH','remap survived page reload')
    tab(p,'#play');p.keyboard.press('Enter')
    p.click('#skip')
    p.wait_for_function('window.u?.active')
    p.keyboard.down('q');before=step(p,2);p.keyboard.up('q');step(p)
    check(before['action']=='idle','old guard key idle',before)
    p.keyboard.down('h');held=step(p,3);p.keyboard.up('h');after=step(p)
    check(held['action']=='guard' and after['action']=='idle','guard follows new key down/up',held)
    cdp=p.context.new_cdp_session(p)
    p.evaluate("window.rawKeys=[];addEventListener('keydown',e=>rawKeys.push([e.key,e.code,e.isTrusted]))")
    def physical(key,code,n):
        for event in ['rawKeyDown','keyUp']:
            cdp.send('Input.dispatchKeyEvent',dict(type=event,key=key,code=code,windowsVirtualKeyCode=ord(key.upper())))
            if event=='rawKeyDown':mid=step(p,n)
        end=step(p,10)
        return mid,end
    z,settle=physical('z','KeyW',22)
    check(z['pos'][2]<before['pos'][2]-.5,'French Z at physical KeyW moves forward',z)
    w,settle2=physical('w','KeyZ',18)
    check(abs(w['pos'][2]-settle['pos'][2])<.15,'French W at physical KeyZ is walk modifier',w)
    case['layout']=p.evaluate("({pressed:rawKeys,locale:navigator.language,assigned:u.settings.bindings.keys.forward})")
    p.keyboard.press('Escape')
    p.locator('dialog .option').filter(has_text='Controls').first.click()
    case['layout']['shown']=p.locator('.controls-list kbd').first.inner_text()
    screenshot(p,'azerty')
    p.keyboard.press('Escape');resume(p);audioStatus(p,'running')
    # Mouse handoff must keep the attack pressed until the final source lifts.
    p.mouse.move(610,415);p.keyboard.down('j');p.mouse.down();p.keyboard.up('j');mid=step(p,2)
    p.mouse.up();after=step(p,3)
    edges=p.evaluate("qa.inputs.filter(e=>e[1]==='KeyJ')")
    check('KeyJ' in mid['keys'] and not after['keys'] and len(edges)==2,'one strike down/up across keyboard and mouse',edges)
    step(p,80)
    # Try actual headless tab activation, then use an explicit synthetic blur if unsupported.
    p.keyboard.down('l');held=step(p,25)
    check(held['action']=='draw' and held['audio']=='running' and p.locator('#bow-aim.ready').is_visible(),'audio running and bow ready before focus loss',held)
    cdp.send('Emulation.setFocusEmulationEnabled',{'enabled':False})
    other=p.context.new_page();other.bring_to_front();other.wait_for_timeout(330)
    case['blurMethod']='sibling Playwright tab'
    if not p.evaluate('u.paused'):
        case['blurMethod']='synthetic window blur after headless sibling page did not suspend'
        p.evaluate("window.dispatchEvent(new Event('blur'))")
    p.bring_to_front();other.close()
    p.keyboard.up('l');audioStatus(p,'suspended')
    lost=step(p,15)
    check(p.evaluate('u.paused') and not lost['keys'] and not lost['pending'] and lost['action']=='idle' and held['time']==lost['time'],
          'lost focus pauses, empties pending input and safely cancels draw',lost)
    screenshot(p,'blur')
    resume(p);audioStatus(p,'running');step(p,3)
    check(p.evaluate("qa.audio.every(e=>e[1]!=='bow')"),'no stale arrow after focus return')
    p.keyboard.down('l');step(p,19);p.keyboard.up('l');step(p,6)
    check(p.evaluate("qa.audio.filter(e=>e[1]==='bow').length===1"),'next deliberate draw and release fires once')
    check(case['layout']['shown']=='Z' and case['layout']['assigned']=='KeyW','observed AZERTY keycap Z is displayed while preserving physical KeyW',case['layout'])

def impact(p):
    play(p)
    step(p,110);p.keyboard.press('k');impact=step(p,23)
    audioStatus(p,'running')
    case['contact']=impact
    check(impact['hitStop']>0 and impact['kills']==1 and impact['action']=='melee','heavy contact and a live hit stop',impact)
    check((impact['kick']==0)==case['settings']['motion'],'camera response matches motion setting',impact['kick'])
    screenshot(p,'hit')
    p.keyboard.press('Escape');audioStatus(p,'suspended');paused=step(p,60)
    check(p.evaluate('u.paused') and all(impact[k]==paused[k] for k in ['time','foes','hp','hitStop','action','camera','pos']),
          'simulation stays frozen across sixty tick requests on pause',paused)
    screenshot(p,'paused')
    resume(p);audioStatus(p,'running');after=step(p,10)
    check(after['hitStop']==0 and after['kills']==1 and after['foes']==impact['foes'] and p.evaluate("qa.audio.filter(e=>e[1]==='heavy').length===1"),
          'resume exits hit stop with exactly one target impact',after)

def touch(p):
    p.locator('#play').tap();p.wait_for_function('window.u?.active')
    action=p.locator('[data-action=astra]')
    check(action.is_visible() and 'Resonate' in action.inner_text(),'touch Resonance button visible',action.inner_text())
    step(p,2);action.tap();state=step(p,2)
    check(35<=state['focus']<40 and not state['keys'] and 'focus' in p.locator('#toast').inner_text().lower(),'low Focus touch leaves charge and gives feedback',state)
    p.evaluate("for(let i=0;i<710&&u.summit.slams<3;i++)qa.step(1,false);qa.step(1)")
    full=p.evaluate('qa.pose()')
    check(full['focus']==100 and p.evaluate('u.summit.slams===3'),'naturally charged by third slam',full)
    case['touchHint']=p.locator('#mission-hint').text_content()
    screenshot(p,'charged')
    action.tap();shield=step(p,3)
    check(shield['focus']<1 and p.evaluate("u.player.inv>.9 && qa.audio.filter(e=>e[1]==='bell').length===1"),
          'full charge spends once for defense',shield)
    screenshot(p,'shield')
    end=step(p,55)
    edges=p.evaluate("qa.inputs.filter(e=>e[1]==='KeyR')")
    check(end['hp']==full['hp'] and not end['keys'] and len(edges)==4 and end['foes']==full['foes'] and p.evaluate("!u.markers.some(m=>m.done)"),
          'the wave causes no damage, no shot credit and two total physical taps have two edges each',edges)
    check(all(case['touchHint'].count(s)==1 for s in ['Resonate','Bow','Draw and release']), 'touch guidance uses each actual button name once',case['touchHint'])

def silent(p):
    play(p)
    step(p,8)
    check(p.evaluate("!u.settings.sound&&!u.settings.captions&&u.world.reduced&&document.body.classList.contains('contrast')"),
         'sound and captions preference off with reduced motion and contrast on')
    text=p.locator('#port-line').inner_text()
    check(p.locator('#port-line').is_visible() and 'KAVI' in text.upper() and 'mango' in text and ('ahead' in text.lower() or 'left' in text.lower()),
         'muting keeps Kavi’s words and direction visible',text)
    check(p.evaluate("!qa.mix?.context&&qa.audio.some(e=>e[1]==='voiceKavi')"),'voice cue delivered without creating an AudioContext')
    for w,h in [(1280,720),(1920,1080),(2560,1080)]:
        p.set_viewport_size(dict(width=w,height=h));p.wait_for_timeout(150);step(p,2)
        layout=p.evaluate("""()=>{
          const q=document.querySelector('#port-line'),r=q.getBoundingClientRect();
          const v=document.querySelector('#viewport').getBoundingClientRect();
          return {size:[innerWidth,innerHeight],font:getComputedStyle(q).fontSize,
             scale:document.body.style.getPropertyValue('--caption-scale'),rect:r.toJSON(),viewport:v.toJSON(),
             fits:r.left>=v.left-.5&&r.right<=v.right+.5&&r.top>=v.top-.5&&r.bottom<=v.bottom+.5&&q.scrollWidth<=q.clientWidth+1};
        }""")
        check(layout['fits'] and layout['scale']=='1.6','160% caption fits the viewport at '+str(w),layout)
        screenshot(p,str(w))

def standard_pad(p):
    p.evaluate('padTest.frame();padTest.tap(13)')
    check(p.evaluate("document.activeElement.id==='play'"),'D-pad reaches Play')
    p.evaluate('padTest.tap(0)')
    p.wait_for_function('!!window.unit?.port',timeout=40000)
    p.evaluate('padTest.frame();padTest.tap(9);padTest.tap(13);padTest.tap(13);padTest.tap(0)')
    check(p.locator('dialog').get_attribute('data-page')=='controls','Menu, D-pad and A open controls')
    screenshot(p,'controls')
    p.evaluate('padTest.tap(1);padTest.tap(0);padTest.frame()')
    check(p.evaluate('!unit.paused'),'B and A resume')
    p.evaluate('for(let i=0;i<24;i++)padTest.frame([6])')
    check(p.evaluate("unit.player.action.kind==='draw'&&unit.keys.has('KeyL')"),'LT draws')
    p.evaluate('padTest.pad.connected=false;padTest.frame()')
    check(p.evaluate("unit.paused&&unit.player.action.kind==='idle'&&!unit.keys.size&&!unit.pending.length"),'unplug cancels draw and pauses')
    screenshot(p,'unplug')
    p.evaluate('padTest.pad.connected=true;padTest.frame([0]);padTest.frame([0])')
    check(p.evaluate("unit.paused"),'held A on reconnect cannot activate Resume')
    p.evaluate('padTest.frame();padTest.tap(0);padTest.frame()')
    check(p.evaluate("!unit.paused&&unit.arrows.length===0"),'neutral reconnect resumes once without a stray shot')
    for i in range(4):
        p.evaluate("padTest.fight();if(unit.active)unit.present(0,1)")
        screenshot(p,'fight'+str(i))
        if not p.evaluate('unit.active'):break
    data=p.evaluate("({ticks:padTest.ticks,edges:padTest.edges,buttonFrames:padTest.events,trace:padTest.trace,stats:unit.stats})")
    (OUT/'pad-inputs.json').write_text(json.dumps(data,indent=2))
    case['simTicks']=data['ticks']
    final=p.evaluate(DB+'.campaign')
    check(final['cursor']=='debt' and data['stats']['kills']==5,'ordinary pad polls reach debt with five kills',final)

with sync_playwright() as pw:
    b=pw.chromium.launch(channel='chromium',headless=True,args=['--use-angle=d3d11','--force-high-performance-gpu'])
    report['browser']=b.version
    tests=[
        ('remap',remap,None,dict(locale='fr-FR')),
        ('hit',impact,'stairs',dict(motion=False)),
        ('reduced',impact,'stairs',dict(motion=True)),
        ('resonance',touch,'oniFight',dict(touch=True,quality='performance')),
        ('captions',silent,'flame',dict(quality='native',difficulty='story',motion=True,contrast=True,sound=False,captions=False,captionScale=1.6)),
        ('controller',standard_pad,'gateFight',dict(pad=True,quality='auto',difficulty='story',motion=True,sound=False))]
    for name,fn,node,opt in tests:
        if not sys.argv[2:] or name in sys.argv[2:]:run(b,name,fn,node,**opt)
    b.close()
assert report['cases'] and all(c['result']=='PASS' for c in report['cases'])
