"""Continuous browser recording with keyboard inputs on the normal render clock.
Run with an extracted build folder printed by build.py. No frame stepping.
"""
from pathlib import Path
import sys,json,tempfile,time
from review import sync_playwright,setup,start,db,option
game=Path(sys.argv[1]).resolve()/'game'
assert (game/'index.html').is_file()
out=Path(tempfile.mkdtemp(dir=game.parent.parent,prefix='live-'))
print(out,flush=True)
with sync_playwright() as pw:
    b=pw.chromium.launch(headless=True,args=['--use-angle=d3d11','--force-high-performance-gpu'])
    size=dict(width=1280,height=720)
    c=b.new_context(offline=True,viewport=size,record_video_dir=out,record_video_size=size)
    p=c.new_page();events=[];errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('console',lambda m:errors.append(m.text) if m.type=='error' else None)
    setup(p,'reckoning',False)
    def log(event):
        row=p.evaluate("""()=>!window.live?.hall?{}:{
          time:live.time,t:live.hall.t,phase:live.hall.phase,move:live.hall.move,
          health:live.player.hp,cords:live.hall.cords,parries:live.stats.parries,
          landing:live.hall.witness?.pos.toArray(),kills:live.stats.kills}""")
        events.append(dict(seconds=round(time.monotonic()-t0,3),event=event,**row))
    def key(k,down):
        if down:p.keyboard.down(k)
        else:p.keyboard.up(k)
        log(k+(' down' if down else ' up'))
    def wait(condition):
        p.wait_for_function('()=>!window.live?.active||('+condition+')',timeout=15000)
        return p.evaluate('!!live.active')
    t0=time.monotonic()
    try:
        start(p,game/'index.html')
        p.wait_for_timeout(720)
        p.click('#skip')
        p.wait_for_function('window.live?.active&&!!live.hall')
        log('duel')
        for _ in range(13):
            if not wait("live.hall.quiet||live.hall.phase==='wind'&&live.hall.t>(live.hall.move==='sweep'?.968:.865)"):break
            if p.evaluate('live.hall.quiet'):break
            key('q',True)
            if not wait("!['wind','strike'].includes(live.hall.phase)"):break
            key('q',False)
            if not p.evaluate("live.hall.phase==='open'"):continue
            key('w',True)
            wait("live.player.pos.distanceTo(live.hall.captain.pos)<1.55||live.hall.phase!=='open'")
            key('w',False)
            p.keyboard.press('j');log('j')
            wait("live.hall.phase!=='open'||live.player.action.kind==='idle'")
            if p.evaluate("live.hall.phase==='open'"):
                p.keyboard.press('j');log('j')
                wait("live.hall.phase!=='open'")
        p.wait_for_function("JSON.parse(localStorage.getItem('astra-profile-02')).campaign.cursor==='keyConfession'",timeout=10000)
        p.wait_for_timeout(1400)
        result=db(p)
        assert result['record']['kills']==7 and not errors
        print('PASS real-clock duel',result,flush=True)
        if '--public' in sys.argv[2:]:
            p.click('#skip')
            option(p,'Demand public testimony')
            p.wait_for_function('window.live?.active&&!!live.hall.witness')
            log('escort')
            p.keyboard.press('f')
            for i in range(43):
                if not wait("live.player.action.kind==='idle'&&!live.player.action.queued"):break
                if not p.evaluate("live.foes.some(e=>e.hp>0)"):break
                if p.evaluate("live.player.pos.distanceTo(live.target(35).pos)>1.99"):
                    key('w',True)
                    active=wait("!live.target(35)||live.player.pos.distanceTo(live.target(35).pos)<1.93")
                    key('w',False)
                    if not active:break
                swing='k' if i%2==0 else 'j'
                p.keyboard.press(swing);log(swing)
                p.wait_for_timeout(280)
            p.wait_for_function("JSON.parse(localStorage.getItem('astra-profile-02')).campaign.cursor==='escortDone'",timeout=13000)
            p.wait_for_timeout(1300)
            p.click('#skip')
            p.wait_for_function("JSON.parse(localStorage.getItem('astra-profile-02')).campaign.cursor==='lowTide'")
            p.wait_for_timeout(1300)
            final=db(p)
            assert final['choices']==dict(crews=True,testimony=True) and not errors
            print('PASS real-clock public exit',final,flush=True)
    finally:
        video=p.video;c.close();video.save_as(str(out/'captain.webm'));b.close()
        (out/'events.json').write_text(json.dumps(dict(events=events,errors=errors),indent=2))
