"""Separate, accelerated UI checks. Never used to record the continuous route."""
from candidate import b,HERE,ROOT,save,digest,verify
from pathlib import Path
import json,tempfile,sys

def run(root):
    pkg=verify(root)
    folder=Path(tempfile.mkdtemp(dir=root,prefix='retest-'))
    print(folder,flush=True)
    original=ROOT/'tmp/profile/build-primed-arrival-native-9jds681m'
    if not original.exists():
        from control import restore
        original=restore()
    ref=json.loads((HERE/'stage12.json').read_bytes())
    for k,h in ref['files'].items():assert digest((original/k).read_bytes())==h,k
    checkpoints=json.loads((HERE/'checkpoint-review/after.json').read_bytes())['checkpoints']
    result=dict(before=ref['id'],after=pkg['sha256'],tests=[])
    with b.sync_playwright() as pw,pw.chromium.launch(headless=True,args=b.GPU_ARGS) as browser:
        for label,game in [('before',original),('after',root/'ASTRA')]:
            ctx,p,log=b.open_page(browser,1080)
            p.set_default_timeout(55000)
            p.set_viewport_size({'width':1920,'height':1080})
            cfg=dict(sound=False,difficulty='standard',quality='native',motion=False)
            p.add_init_script("""(()=>{
              localStorage.setItem('astra-settings-01',JSON.stringify(%s));
              if(!localStorage.getItem('astra-story-01'))
                localStorage.setItem('astra-story-01',JSON.stringify({cursor:'arrival'}));
              document.addEventListener('DOMContentLoaded',()=>{
                const proto=AstraArena.prototype,enter=proto.enter;
                window.simStep=proto.tick; proto.tick=function(){};
                proto.enter=function(...args){const r=enter.apply(this,args);window.live=this;return r;};
              });
            })()"""%json.dumps(cfg))
            entry=(game/'index.html').as_uri()
            p.goto(entry)
            p.locator('#play').click()
            p.wait_for_function('!!window.live?.port')
            print(label,'loaded',flush=True)
            death=p.evaluate("""inputs=>{
              const a=live;
              let tick=0,i=0;
              for(;tick<4100&&a.active;tick++){
                while(i<inputs.length&&inputs[i][0]===tick){
                  const [,k,v,y]=inputs[i++];
                  if(tick<=2733){if(k==='pointer')a.pointer(v,y);else a.input(k,v);}
                }
                if(tick===3840)a.input('KeyQ',true);
                simStep.call(a,1/60,true);
              }
              a.draw(0);
              return {tick,dead:a.dead,hp:a.player.hp,cause:a.combat.lastHit,
                hit:a.combat.log.filter(r=>r.action).at(-1),camera:a.world.camera.position.toArray(),
                ui:document.querySelector('#modal-content p').innerText};
            }""",b.data['arrival']['inputs'])
            assert death['tick']==3948 and death['hit']['kind']=='block' and death['hit']['who']=='shade',death
            print(label,death,flush=True)
            assert ('runner' in death['ui'].lower())==(label=='before'),death
            if label=='after':assert 'Shade' in death['ui'] and 'Guard only' in death['ui']
            p.wait_for_timeout(380)
            p.screenshot(path=folder/(label+'-death.png'))
            p.locator('#modal .option').first.click()
            restored=p.evaluate("""()=>({active:live.active,hp:live.player.hp,cause:live.combat.lastHit,
                wave:live.wave,lit:live.port.marker.done,paused:live.paused})""")
            assert restored==dict(active=True,hp=100,cause=None,wave=1,lit=True,paused=False)
            row=dict(label=label,death=death,retry=restored,checks=[],log=log)
            result['tests'].append(row)
            for point in checkpoints:
                state=point['state']
                p.evaluate("""s=>localStorage.setItem('astra-story-01',JSON.stringify({cursor:s.id,port:s}))""",state)
                p.reload()
                p.locator('#play').click()
                p.wait_for_function('!!window.live?.port')
                p.evaluate('simStep.call(live,1/60,false)')
                p.keyboard.press('Escape')
                p.locator('#modal[data-page=pause]').wait_for()
                q=p.evaluate("""()=>({save:JSON.parse(localStorage.getItem('astra-story-01')).port,
                    ui:document.querySelector('#modal-kicker').textContent,lit:live.port.marker.done})""")
                if label=='after':assert q['save']==state and q['ui']==point['objective'] and q['lit'],q
                else:assert q['ui']!=point['objective']
                row['checks'].append(q)
                p.wait_for_timeout(360)
                p.screenshot(path=folder/(label+'-'+state['id']+'.png'))
            if label=='after':
                p.goto(entry+'?dev=1')
                p.locator('[data-open="settings"]:visible').first.click()
                assert 'greybox' not in p.locator('#modal').inner_text()
                p.locator('#modal label.setting').filter(has_text='in-world story').locator('input').uncheck()
                p.locator('#close-modal').click()
                p.locator('#play').click()
                p.locator('#cinematic').wait_for()
                row['fallback']=p.locator('#scene-title').text_content()
                assert row['fallback']=='Two knocks'
            assert not any(log[k] for k in ('error','pageerror','failed','external')),log
            ctx.close()
            save(folder/'ui.json',result)
            print(label,death['ui'],[q['ui'] for q in row['checks']],flush=True)
    assert result['tests'][0]['death']['camera']==result['tests'][1]['death']['camera']
    print('PASS',folder)
if __name__=='__main__':run(Path(sys.argv[1]).resolve())
