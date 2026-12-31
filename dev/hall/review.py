"""Offline Chromium. Drive the real Arena at fixed 60 Hz and inspect the game UI, saves and views."""
import sys,json
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'market'))
from browser import setup,db,option,start,snap,sync_playwright

def play(out):
    result=dict(errors=[],traces={})
    with sync_playwright() as pw:
        b=pw.chromium.launch(headless=True,args=['--use-angle=d3d11','--force-high-performance-gpu'])
        result['runtime']=b.version
        for mode in ['new','chapter','before','signed','public']:
            print('Testing',mode,flush=True)
            c=b.new_context(offline=True,viewport={'width':1280,'height':720})
            p=c.new_page()
            p.on('pageerror',lambda e:result['errors'].append(str(e)))
            p.on('console',lambda m:result['errors'].append(m.text) if m.type=='error' else None)
            p.set_default_timeout(18000)
            folder=mode if mode in ['chapter','before'] else 'game'
            try:
                if mode=='new':
                    start(p,out/folder/'index.html')
                    assert p.text_content('#scene-title')=='The last place'
                    assert db(p)['cursor']=='opening'
                    continue
                if mode=='chapter':
                    p.add_init_script("Object.defineProperty(window,'localStorage',{get(){throw Error('real storage unavailable')}})")
                    start(p,out/folder/'index.html')
                    assert p.text_content('#scene-title')=='The captain’s ink'
                    p.reload()
                    assert p.text_content('#play span')=='Continue'
                    continue
                setup(p,'duel' if mode=='before' else 'reckoning')
                start(p,out/folder/'index.html')
                if mode!='before':p.click('#skip')
                p.wait_for_function('window.live?.active')
                if mode=='before':
                    p.wait_for_timeout(500)
                    p.evaluate('sim(38)');snap(p,out,mode)
                    result['controlCamera']=p.evaluate('live.world.camera.position.toArray()')
                    continue
                def story(id):
                    p.wait_for_function("id=>JSON.parse(localStorage.getItem('astra-profile-02')).campaign.cursor===id",arg=id)
                    assert p.locator('#save-warning').get_attribute('hidden') is not None
                    return db(p)
                def replay(name,shots):
                    tape=json.loads((out/('standard-'+name+'.json')).read_bytes())
                    p.wait_for_function('window.live?.active&&live.hall')
                    p.wait_for_timeout(500)
                    steps=0
                    for end,img in [*shots,(tape['ticks'],None)]:
                        p.evaluate("""({steps,end,inputs})=>{
                          for(const [t,k,x,y] of inputs){
                            if(t<steps||t>=end)continue;
                            if(t>steps)sim(t-steps);
                            steps=t;
                            if(k==='pointer')live.pointer(x,y);else live.input(k,x);
                          }
                          if(end>steps)sim(end-steps);
                        }""",dict(steps=steps,end=end,inputs=tape['inputs']))
                        if img:
                            snap(p,out,img)
                            result['traces'][img]=p.evaluate("""()=>({phase:live.hall.phase,t:live.hall.t,
                              move:live.hall.move,cords:live.hall.cords,camera:live.world.camera.position.toArray(),
                              landing:live.hall.witness?.pos.toArray(),hp:live.player.hp})""")
                        steps=end
                assert story('duel')['record']['kills']==7
                if mode=='signed':
                    replay('parry',[(38,'after'),(143,'sweep'),(168,'contact'),(182,'open'),(235,'reset'),
                        (288,'thrust'),(488,'loose'),(565,'drop'),(622,'palm')])
                else:
                    replay('feet',[(168,'inside'),(307,'sidestep')])
                public=mode=='public'
                assert story('keyConfession')['record']['parries']==(1 if public else 4)
                assert db(p)['record']['kills']==7
                p.click('#skip')
                story('testimony')
                option(p,'Demand public testimony' if public else 'Take the signed confession')
                if public:
                    here=story('escort')
                    p.wait_for_function('live.active&&!!live.hall.witness')
                    p.reload();p.click('#play')
                    p.wait_for_function('window.live?.active&&!!live.hall.witness')
                    assert db(p)==here
                    assert p.evaluate("live.foes.map(e=>e.type)")==['ward','ward','archer']
                    replay('escort',[(12,'stairs'),(98,'hold'),(242,'move'),(436,'landing')])
                key='escortDone' if public else 'signed'
                ending=story(key)
                p.reload();p.click('#play')
                assert story(key)==ending
                p.wait_for_timeout(500)
                snap(p,out,key)
                p.click('#skip')
                final=story('lowTide')
                assert final['choices']==dict(crews=True,testimony=public)
                assert final['record']==dict(kills=10 if public else 7,parries=1 if public else 4,retries=0)
                p.reload();p.click('#play')
                assert story('lowTide')==final
                gear=p.evaluate("c=>AstraStory.inventory(c.cursor,c.choices)",final)
                assert gear['seal'] and gear['gateKey'] and gear['kit']=='naginata' and gear['roll']
                assert gear['confession']==gear['gateOrder']==(not public)
                result[mode]=dict(campaign=final,items=gear)
            except Exception:
                print(ascii((result['errors'],p.locator('body').inner_text()[-440:])),flush=True)
                p.screenshot(path=out/'error.jpg')
                raise
            finally:c.close()
        b.close()
    assert not result['errors'],result['errors']
    return result
if __name__=='__main__':
    print(play(Path(sys.argv[1])))
