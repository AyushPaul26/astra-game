"""Continuous real-clock capture of the offline game's approach, smoke step and ring.
Normal keyboard and pointer controls, no frame step, scene jumps or position writes."""
import json,time
from browser import folder,setup,start,sync_playwright,ready
out=folder('live')
size={'width':1280,'height':720}
with sync_playwright() as pw:
    b=pw.chromium.launch(headless=True,args=['--use-angle=d3d11','--force-high-performance-gpu'])
    ctx=b.new_context(offline=True,viewport=size,record_video_dir=out,record_video_size=size)
    p=ctx.new_page()
    errors=[];log=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('console',lambda m:errors.append(m.text) if m.type=='error' else None)
    setup(p,'market',False)
    clock=time.monotonic()
    def log_event(event):
        data=p.evaluate("""()=>window.live?.market?{x:live.player.pos.x,z:live.player.pos.z,sim:live.time,
          kills:live.stats.kills,hp:live.player.hp,passed:live.smokeOpen,away:!!live.market.ring}:{}""")
        log.append(dict(t=round(time.monotonic()-clock,3),event=event,**data))
        print(log[-1],flush=True)
    def wait(condition):p.wait_for_function(condition,timeout=25000)
    def press(k):
        p.keyboard.press(k)
        log_event(k)
    def move(k,condition):
        p.keyboard.down(k)
        wait(condition)
        p.keyboard.up(k);log_event(k+' released')
    try:
        start(p,out/'game/index.html')
        p.wait_for_timeout(950)
        p.click('#skip');ready(p);log_event('arrival')
        p.wait_for_timeout(950)
        move('a','live.player.pos.x < -2.8')
        p.wait_for_timeout(350);press('e')
        p.wait_for_selector('dialog[data-sheet=carp][open]',timeout=6500)
        p.wait_for_timeout(1300);press('Escape')
        move('d','live.player.pos.x > -.43')
        p.wait_for_timeout(430)
        move('w','live.player.pos.z < 2.35')
        p.wait_for_timeout(470)
        p.keyboard.down('w');press('Shift');wait('live.smokeOpen')
        p.keyboard.up('w')
        wait('live.foes.length>0')
        for j in range(7):
            wait('!live.market.ring && live.player.action.kind==="idle"')
            press('j')
            wait('!!live.market.ring || live.stats.kills===2')
            wait('!live.market.ring')
            if p.evaluate('live.stats.kills===2'):break
        p.wait_for_timeout(980)
        log_event('caught')
        assert log[-1]['kills']==2 and log[-1]['passed'] and not log[-1]['away'] and not errors
    finally:
        video=p.video
        ctx.close()
        video.save_as(str(out/'crossing.webm'))
        b.close()
        (out/'events.json').write_text(json.dumps(dict(events=log,errors=errors),indent=2))
