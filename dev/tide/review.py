"""Offline browser review of the exact extracted folder. Disposable profiles only.
Arena tape playback at 60 Hz with selected renders. Scenes run on their real clock.
"""
import json,sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'market'))
from browser import db,option,start,snap,sync_playwright

def setup(p,id,manual=True,crews=True,testimony=True):
    flags=dict(crews=crews,testimony=testimony)
    save=dict(cursor=id,choices=flags,record=dict(kills=7,parries=1,retries=0),seen={'5':flags,'6':flags})
    settings=dict(quality='balanced',difficulty='standard',sound=False,captionScale=1)
    p.add_init_script("""(()=>{
      if(!sessionStorage.seed){
        localStorage.setItem('astra-story-01',JSON.stringify(%s));
        localStorage.setItem('astra-settings-01',JSON.stringify(%s));
        sessionStorage.seed=1;
      }
      document.addEventListener('DOMContentLoaded',()=>{
        const proto=AstraArena.prototype,enter=proto.enter,advance=proto.tick;
        proto.enter=function(...args){const result=enter.apply(this,args);window.live=this;return result;};
        if(%s){
          proto.tick=function(){};
          window.sim=n=>{for(let j=0;j<n&&live.active&&!live.paused;j++) advance.call(live,1/60,true);};
          window.draw=()=>live.present(1/60,1);
          for(const name of ['Summit','Oath','Tide']){
            const director=Astra3D[name];
            if(!director)continue;
            const make=director.scene;
            director.scene=(...args)=>{
              const d=make(...args);
              return {...d,line(i){window.stageLine=i;window.stageTime=0;d.line(i);},
                tick(dt){window.stageTime+=dt;d.tick(dt);}};
            };
          }
        }
      });
    })()"""%(json.dumps(save),json.dumps(settings),json.dumps(manual)))

def checkpoint(p,id):
    p.wait_for_function("id=>JSON.parse(localStorage.getItem('astra-profile-02')).campaign.cursor===id",arg=id)
    assert not p.locator('#save-warning').is_visible()
    return db(p)
def reload(p,id):
    before=checkpoint(p,id)
    p.reload();p.click('#play')
    assert checkpoint(p,id)==before
def scene(p,out,id,marks=None):
    checkpoint(p,id)
    assert p.locator('#cinematic.performed').count()==1,(id,'fallback')
    if marks is None:
        p.click('#skip');return
    n=p.evaluate("id=>AstraStory.nodes[id].lines.length",id)
    for i in range(n):
        assert p.evaluate('stageLine')==i
        if i in marks:
            wait=marks[i]
            p.wait_for_function('s=>stageTime>=s',arg=wait)
            snap(p,out,id+'-'+str(i))
        p.click('#dialogue-next')
def replay(p,out,id,marks):
    checkpoint(p,id)
    p.wait_for_function("window.live?.active")
    tape=json.loads((out/('standard-'+id+'.json')).read_bytes())
    pos=0
    for t in list(marks)+[tape['ticks']]:
        events=[q for q in tape['inputs'] if pos<=q[0]<t]
        p.evaluate("""([events,prev,end])=>{
          for(const [at,k,x,y] of events){
            sim(at-prev);prev=at;
            if(k==='pointer')live.pointer(x,y);else live.input(k,x);
          }
          sim(end-prev);
          if(live.active)draw();
        }""",[events,pos,t])
        pos=t
        if t in marks:
            snap(p,out,id+'-'+str(t))
    assert p.evaluate('live.finished'),id

def route(p,out,result):
    setup(p,'lowTide')
    start(p,out/'game/index.html')
    p.click('#scene-art')
    assert not p.locator('#cinematic.performed').count()
    p.click('#scene-art')
    scene(p,out,'lowTide',{0:1})
    replay(p,out,'tidalSteps',[29,109,250])
    scene(p,out,'exchange',{1:1.3,7:1})
    replay(p,out,'astra',[65,216])
    scene(p,out,'oneMinute',{0:1.1,2:1})
    scene(p,out,'dawn',{0:1.6,1:1})
    replay(p,out,'stairs',[56,305,766])
    scene(p,out,'ironTalk',{0:1,1:1})
    replay(p,out,'oniFight',[1,105,137,197,417,639])
    scene(p,out,'names',{1:1})
    replay(p,out,'flame',[10,128,315,525])
    scene(p,out,'lowerBow',{0:.8,1:.8,2:2.42,4:1,7:1.6})
    result['continued']=checkpoint(p,'lastChoice')
    assert result['continued']['record']['kills']==13
    snap(p,out,'decision')
def ending(p,out,mode,crews,testimony):
    flags=dict(crews=crews,testimony=testimony)
    setup(p,'lastChoice',True,crews,testimony)
    start(p,out/'game/index.html')
    reload(p,'lastChoice')
    def opt(label):return p.locator('dialog .option').filter(has_text=label).first
    assert opt('Share the vow').is_enabled()==(crews and testimony)
    assert opt('Become keeper').is_enabled() and opt('Break the bell').is_enabled()
    labels={'shared':'Share the vow','keeper':'Become keeper','silence':'Break the bell'}
    option(p,labels[mode])
    reload(p,mode)
    complete=crews and testimony
    frames={'shared':{3:1.45,4:1.6,7:1.2,9:1.8},'keeper':{1:1.45,3:1.25,6:1.43,7:1.1,9:1.2},
            'silence':{2:2.08,5:1.32,6:1.65,7:1.36,9:1.1}}
    scene(p,out,mode,frames[mode] if complete else None)
    id='end'+mode.title()
    after=checkpoint(p,id)
    assert after['choices']==flags
    assert p.locator('.credits').is_visible()
    if complete:snap(p,out,id)
    p.reload()
    data=p.evaluate("JSON.parse(localStorage.getItem('astra-profile-02'))")
    assert data['lifetime']['endings']==[mode.title()] and data['campaign']==after
    gear=p.evaluate('c=>AstraStory.inventory(c.cursor,c.choices)',after)
    assert gear['oathArrow']==('unused' if mode=='silence' else 'spent')
    return dict(mode=mode,flags=flags,scene='played' if complete else 'skipped',end=after,gear=gear)
def play(out):
    result=dict(errors=[],routes=[])
    with sync_playwright() as pw:
        b=pw.chromium.launch(headless=True,args=['--use-angle=d3d11','--force-high-performance-gpu'])
        result['browser']=b.version
        def run(mode,crews=True,testimony=True):
            print('Browser',mode,crews,testimony,flush=True)
            c=b.new_context(offline=True,viewport={'width':1280,'height':720})
            p=c.new_page()
            p.on('pageerror',lambda e:result['errors'].append(str(e)))
            def console(m):
                if m.type=='error' or 'Playing the illustrated scene' in m.text:
                    result['errors'].append(m.text)
            p.on('console',console)
            p.set_default_timeout(20000)
            try:
                if mode=='new':
                    start(p,out/'game/index.html');assert db(p)['cursor']=='opening'
                elif mode=='chapter':
                    p.add_init_script("Object.defineProperty(window,'localStorage',{get(){throw Error('real storage unavailable')}})")
                    start(p,out/'chapter/index.html')
                    assert p.text_content('#scene-title')=='One empty line'
                    p.reload();assert p.text_content('#play span')=='Continue'
                elif mode in ['before','after']:
                    setup(p,'oniFight');start(p,out/('game' if mode=='after' else 'before')/'index.html')
                    p.wait_for_function('window.live?.active')
                    p.evaluate('sim(98)');snap(p,out,mode)
                    result[mode]=p.evaluate("""()=>({eye:live.world.camera.position.toArray(),
                      rotation:live.world.camera.quaternion.toArray(),fov:live.world.camera.fov,
                      pixels:[innerWidth,innerHeight],internal:live.world.renderer.getDrawingBufferSize(new THREE.Vector2()).toArray()})""")
                elif mode=='full':route(p,out,result)
                else:result['routes'].append(ending(p,out,mode,crews,testimony))
            except Exception:
                print(ascii((result,p.locator('body').inner_text()[-370:]))[-1280:],flush=True)
                p.screenshot(path=out/'error.jpg')
                raise
            finally:c.close()
        for mode in ['new','chapter','before','after','full']:run(mode)
        for flags in [(True,True),(False,False),(True,False),(False,True)]:
            for mode in (['shared','keeper','silence'] if all(flags) else ['keeper','silence']):run(mode,*flags)
        b.close()
    assert len(result['routes'])==9 and not result['errors'],result['errors']
    return result
if __name__=='__main__':print(play(Path(sys.argv[1])))
