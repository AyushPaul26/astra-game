"""Continuous muted capture, ordinary keyboard + right mouse drag, real browser clock.
Pass a package folder and 'tide', 'summit' or 'ending'. No frame stepping or scene jumps.
"""
from pathlib import Path
from review import sync_playwright,setup,start,checkpoint,option
import tempfile,json,sys,time
source=Path(sys.argv[1]).resolve()
mode=sys.argv[2]
node={'tide':'lowTide','summit':'oniFight','ending':'lastChoice'}[mode]
out=Path(tempfile.mkdtemp(prefix=mode+'-',dir=source.parent))
print(out,flush=True)
with sync_playwright() as pw:
    b=pw.chromium.launch(headless=True,args=['--use-angle=d3d11','--force-high-performance-gpu'])
    size=dict(width=1280,height=720)
    c=b.new_context(offline=True,viewport=size,record_video_dir=out,record_video_size=size)
    p=c.new_page();events=[];errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('console',lambda m:errors.append(m.text) if m.type=='error' or 'Playing the illustrated scene' in m.text else None)
    setup(p,node,False)
    p.set_default_timeout(17000)
    t0=time.monotonic()
    def log(event):
        row=p.evaluate("""()=>!window.live?{}:{
          time:live.time,health:live.player.hp,action:live.player.action.kind,
          markers:live.markers.filter(m=>m.done).length,slams:live.summit?.slams,
          pos:live.player.pos.toArray(),yaw:live.yaw,cursor:JSON.parse(localStorage.getItem('astra-profile-02')).campaign.cursor}""")
        events.append(dict(seconds=round(time.monotonic()-t0,3),event=event,**row))
    def key(k,down):
        if down:p.keyboard.down(k)
        else:p.keyboard.up(k)
        log(k+(' down' if down else ' up'))
    def wait(expr):
        p.wait_for_function('()=>!live.active||('+expr+')')
        assert not p.evaluate("live.dead")
    def advance(name,seconds):
        checkpoint(p,name)
        assert p.locator('#cinematic.performed').count()
        n=p.evaluate('id=>AstraStory.nodes[id].lines.length',name)
        for i in range(n):
            p.wait_for_timeout(int(seconds[i]*1000));log(name+' '+str(i))
            p.click('#dialogue-next')
    def ready(id):
        checkpoint(p,id)
        p.wait_for_function('id=>window.live?.active&&live.node===AstraStory.nodes[id]',arg=id)
    def aim():
        dx=p.evaluate("""()=>{const a=live,p=a.player.pos,m=a.markers.find(m=>!m.done).root.position;
          const r=a.yaw-Math.atan2(p.x-m.x,p.z-m.z);
          return Math.atan2(Math.sin(r),Math.cos(r))/.006/(a.settings.lookX||1)}""")
        if abs(dx)>1:
            p.mouse.move(633,348);p.mouse.down(button='right')
            p.mouse.move(633+dx,348,steps=4);p.mouse.up(button='right')
            wait('!live.pending.length');log('drag '+str(round(dx,3)))
    def call(i,lamp=False):
        m='live.markers['+str(i)+']'
        aim();key('w',True);wait('live.player.pos.distanceTo('+m+'.root.position)<1.44');key('w',False)
        wait('live.player.velocity.length()<.65')
        p.keyboard.press('e');log('use')
        if lamp:
            wait('live.wind?.time>.37');key('q',True)
        wait(m+'.done')
        if lamp:key('q',False)
        log('complete')
    try:
        start(p,source/'game/index.html')
        if mode=='tide':
            advance('lowTide',[3.2,2.4,2.5])
            ready('tidalSteps');call(0);call(1)
            advance('exchange',[4,4,2.7,2,4.6,3.4,2,2])
            ready('astra');call(0);call(1)
            checkpoint(p,'oneMinute');p.wait_for_timeout(3200)
        if mode=='summit':
            ready('oniFight')
            key('a',True);wait('live.player.pos.x<-4.8');key('a',False)
            wait('live.player.velocity.length()<.35')
            for i in range(3):
                aim()
                wait('live.claspsOpen>1.76')
                wait("live.effects.some(e=>e.damage&&!e.used&&(e.mesh.position.distanceTo(live.player.pos)/e.radius*e.time-e.time+e.ttl)<.42)")
                if i==2 and p.evaluate('live.player.focus===100'):
                    p.keyboard.press('r');log('resonate')
                else:
                    p.keyboard.press('Space');log('jump')
                    wait('!live.player.grounded');wait('live.player.grounded')
                key('l',True);wait("live.player.action.kind==='draw'&&live.time-live.player.action.start>.3");key('l',False)
                wait('live.markers['+str(i)+'].done');log('line released')
            advance('names',[2.2,3.7])
            ready('flame')
            for i in range(3):call(i,True)
            advance('lowerBow',[2.45,2.5,4.4,2.15,1.65,3.8,2.95,3.55])
            checkpoint(p,'lastChoice');p.wait_for_timeout(1300)
        if mode=='ending':
            p.wait_for_timeout(1700);option(p,'Share the vow')
            advance('shared',[3.36,2.52,2.3,3,5,3.22,2.35,3.8,5,3.64,2.52])
            checkpoint(p,'endShared');p.wait_for_timeout(2200)
        assert not errors,errors
        print('PASS',mode,len(events),flush=True)
    finally:
        log('stop')
        print(events[-1],errors,flush=True)
        video=p.video;c.close();video.save_as(str(out/(mode+'.webm')));b.close()
        (out/'events.json').write_text(json.dumps(dict(events=events,errors=errors),indent=2))
