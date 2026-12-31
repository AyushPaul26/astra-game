"""Isolated, offline boot probes. No player profile, simulated progress or fast-forward."""
from pathlib import Path
import json,sys,os
from playwright.sync_api import sync_playwright

cache=Path.home()/'AppData/Local/ms-playwright'
if cache.is_dir():os.environ.setdefault('PLAYWRIGHT_BROWSERS_PATH',str(cache))
game=Path(sys.argv[1]).resolve()
cases={
    'default':{},
    'inherited-study':dict(characterStudy='medium',authoredMotion=False,greybox=True,
                           rigTest=True,showGeometry=True,combatSeed=31,combatBufferMs=0),
    'inherited-lod':dict(characterStudy='reduced')
}
results={}
with sync_playwright() as pw:
    b=pw.chromium.launch(headless=True)
    for tag,prefs in cases.items():
        c=b.new_context(offline=True,viewport=dict(width=1280,height=720))
        p=c.new_page()
        p.set_default_timeout(24000)
        log=results[tag]=dict(settings=prefs,errors=[],warnings=[],failed=[],external=[],issues=[])
        p.on('pageerror',lambda e:log['errors'].append(str(e)))
        p.on('requestfailed',lambda r:log['failed'].append(r.url.split('/game/')[-1]))
        p.on('console',lambda m:log['warnings'].append(m.text) if m.type=='warning' and any(q in m.text for q in ('GLB','motion unavailable','fallback','illustrated scene')) else None)
        p.on('request',lambda r:log['external'].append(r.url) if r.url.startswith(('http:','https:')) else None)
        p.add_init_script("""(()=>{
          localStorage.setItem('astra-story-01',JSON.stringify({
            cursor:'gateFight',choices:{},seen:{'1':{}},record:{kills:0,parries:0,retries:0}
          }));
          localStorage.setItem('astra-settings-01',JSON.stringify({quality:'performance',sound:true,...%s}));
          document.addEventListener('DOMContentLoaded',()=>{
            const enter=AstraArena.prototype.enter,setup=GameAudio.prototype.setup;
            AstraArena.prototype.enter=function(...args){
              const result=enter.apply(this,args);
              window.releaseArena=this;
              return result;
            };
            GameAudio.prototype.setup=function(...args){
              window.releaseAudio=this;
              return setup.apply(this,args);
            };
          });
        })()""" % json.dumps(prefs))
        try:
            p.goto((game/'index.html').as_uri()+'?dev=1',wait_until='load')
            p.click('#play')
            p.wait_for_function("window.releaseArena?.active")
            p.wait_for_timeout(180)
            state=log['state']=p.evaluate("""()=>{
              const a=window.releaseArena,q=a.settings;
              return {cursor:JSON.parse(localStorage.getItem('astra-profile-02')).campaign.cursor,
                motion:!!a.player.model.motion,port:!!a.port,coastal:!!a.world.shore,rig:!!a.rig,
                overlay:!!a.world.overlay?.visible,timeline:!!document.querySelector('#strike-time'),
                study:q.characterStudy,bufferMs:q.combatBufferMs,seed:q.combatSeed,
                bank:Object.keys(window.releaseAudio?.bank||{}).sort(),
                stored:JSON.parse(localStorage.getItem('astra-profile-02')).settings.characterStudy,
                labels:document.querySelector('#mission-text').innerText,
                toast:document.querySelector('#toast')?.innerText};
            }""")
            if state['cursor']!='gateFight':log['issues'].append('lost gateFight')
            if state['rig'] or state['overlay'] or state['timeline'] or state.get('study','off')!='off':
                log['issues'].append('development option active')
            if not state['motion']:log['issues'].append('motion off')
            if not state['port'] or not state['coastal']:log['issues'].append('resident coast inactive')
            if not state.get('bank'):log['issues'].append('no decoded PCM')
            for key in ['seed','bufferMs']:
                if state.get(key)!=results['default']['state'].get(key):log['issues'].append('hidden override '+key)
            if any(log[k] for k in ['errors','warnings','failed','external']):log['issues'].append('check resource/console log')
        except Exception as e:
            log['issues'].append(str(e))
        finally:c.close()
    version=b.version
    b.close()
print(json.dumps(dict(browser=version,cases=results)))
