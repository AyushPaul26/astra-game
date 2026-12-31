"""Uncut real-time capture. One isolated legacy wave-two checkpoint, then ordinary browser inputs."""
from pathlib import Path
import sys,json,time
from graphics import args,setup,sync_playwright,db
from localweb import serve,isolated,prefix,console_error
def record(game,out):
    out.mkdir(parents=True)
    data={'fixture':'gateFight, wave 2, Story, Medium, guidance on','environment':[],'events':[],'errors':[]}
    with serve(game) as (base,failed),sync_playwright() as pw:
        b=pw.chromium.launch(headless=True,args=args)
        size=dict(width=1280,height=720)
        ctx=b.new_context(viewport=size,record_video_dir=out,record_video_size=size)
        isolated(ctx,base,data['environment'])
        p=ctx.new_page()
        video=p.video
        setup(p,'gateFight',dict(sound=False,quality='balanced',difficulty='story',guidance='always',motion=False))
        p.on('pageerror',lambda e:data['errors'].append(str(e)))
        p.on('console',lambda m:data['errors'].append(m.text[:200]) if console_error(m) else None)
        p.goto(base+prefix[1:])
        p.wait_for_timeout(450);p.click('#play')
        p.wait_for_function('window.a?.active')
        start=time.perf_counter()
        def mark(event):
            row=p.evaluate("""()=>({time:a.time,hp:a.player.hp,attack:a.player.action?.kind,hero:a.hero,
              opponents:a.foes.length,kills:a.stats.kills,internal:[a.world.renderer.domElement.width,a.world.renderer.domElement.height]})""")
            data['events'].append([round(time.perf_counter()-start,3),event,row])
        def press(key,ms,rest=0):
            p.keyboard.down(key);mark(key+' down');p.wait_for_timeout(ms)
            p.keyboard.up(key);mark(key+' up');p.wait_for_timeout(rest)
        mark('entered');p.wait_for_timeout(340)
        press('KeyD',410)
        press('KeyF',75,180)
        press('KeyL',690,510)
        press('KeyW',490)
        press('KeyJ',85,390);press('KeyJ',95,380);press('KeyJ',90,490)
        press('KeyQ',730)
        p.keyboard.down('KeyA');press('ShiftLeft',95,220);p.keyboard.up('KeyA')
        press('KeyK',180,820);press('KeyQ',460)
        press('KeyJ',120,420);press('KeyJ',130,680)
        mark('end')
        p.screenshot(path=out/'finish.png')
        ctx.close()
        data.update(video=Path(video.path()).name,missing=failed)
        (out/'inputs.json').write_text(json.dumps(data,indent=2))
        b.close()
        assert not failed and not data['errors']
        print(data['video'],data['events'][-1])
if __name__=='__main__':record(Path(sys.argv[1]),Path(sys.argv[2]))
