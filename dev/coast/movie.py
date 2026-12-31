"""Continuous, normal-speed 20 s input tape. Captures are outside the shipping tree."""
import sys,subprocess,json
sys.dont_write_bytecode=True
from preview import *

def record(browser,game,out):
    ctx,p,log=stage(browser,game,dict(id='lamp'),(1920,1080))
    p.evaluate((HERE/'walk.js').read_text()+'\ntrip.edges=shoreWalk;')
    p.evaluate((HERE/'sight.js').read_text())
    movie=out/'Hurry.mp4'
    cmd=['ffmpeg','-nostdin','-v','error','-f','image2pipe','-framerate','30','-vcodec','mjpeg','-i','pipe:0',
         '-an','-c:v','libx264','-threads','4','-preset','veryfast','-crf','17','-pix_fmt','yuv420p','-movflags','+faststart',str(movie)]
    encoder=subprocess.Popen(cmd,stdin=subprocess.PIPE)
    try:
        for frame in range(1,601):
            p.evaluate('t=>{trip.advance(t);trip.probe()}',frame*2)
            if frame in [1,80,196,245,260,272,326,400,413,495,576,599]:
                p.screenshot(path=out/f'walk-{frame:03}.png')
            encoder.stdin.write(p.screenshot(type='jpeg',quality=92))
            if frame%100==0:print('frame',frame,flush=True)
    finally:
        encoder.stdin.close()
        check(encoder.wait(timeout=120)==0,'FFmpeg')
    data=p.evaluate("""()=>({...trip.report(),lamp:gameArena.markers[0].done,active:gameArena.active,
      storedSteps:gameArena.world.shore?.stamps,passes:gameArena.world.shore?.passes,
      currentPrints:gameArena.world.shore?.prints.count,hud:!!document.querySelector('#hud').getClientRects().length})""")
    data.update(log=log,output=[1920,1080],browser=browser.version)
    data['stream']=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_entries',
        'stream=width,height,duration,nb_frames,avg_frame_rate','-of','json',str(movie)]))['streams'][0]
    dump(out/'walk.json',data)
    print(data['stream'],data['lamp'],data['maxGap'],len(data['contacts']),data['passes'],log,flush=True)
    check(data['lamp'] and data['active'] and data['hud'] and data['tier']==4,'route or HUD')
    check(data['maxGap']<.001 and len(data['contacts'])>14 and data['passes']>0,'anchor or water')
    check(int(data['stream']['nb_frames'])==600 and float(data['stream']['duration'])==20,'length')
    check(data['sight']['rays']==1200 and not data['sight']['hits'],str(data['sight'])[:500])
    check(not any(log.values()),str(log))
    ctx.close()

if __name__=='__main__':
    out=Path(tempfile.mkdtemp(prefix='walk-',dir=BASE))
    print(out,flush=True)
    with tempfile.TemporaryDirectory(dir=BASE) as tmp:
        game=Path(tmp)/'game';dump(out/'source.json',copy_source(game,False))
        with sync_playwright() as pw,pw.chromium.launch(headless=True,args=GPU_ARGS) as browser:
            record(browser,game,out)
