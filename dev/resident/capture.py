"""Capture an uncut input tape with the live HUD and the game's Web Audio effects."""
import sys,subprocess,base64
sys.dont_write_bytecode=True
from show import *

def run(b,game,out,source,movie):
    ctx,p,log=page_for(b,game,options=dict(sound=movie))
    p.wait_for_function('!!window.act?.port')
    tape=json.loads((source/'standard.json').read_text())
    p.evaluate('events=>{film.events=events}',tape['inputs'])
    t=tape['tag']
    instants=[15,304,665,891,1140,1257,1398,1554,1767,t['wick']+15,t['wick']+102,t['wick']+351,
      t['wick']+427,t['wick']+482,t['wick']+534,t['wick']+655,t['fight']+68,t['fight']+124,t['fight']+218,
      t['fight']+449,t['last']+3,t['draw']+25,t['knocks']+29,t['scrape']+10,t['scrape']+54,
      t['scrape']+187,t['water']-7,t['water']+102]
    times=sorted(set(round(t/2)*2 for t in instants))
    end=(tape['ticks']//2+1)*2
    samples=[]
    if movie:
        cmd=['ffmpeg','-v','error','-nostdin','-f','image2pipe','-framerate','30','-vcodec','mjpeg','-i','pipe:0',
         '-an','-c:v','libx264','-threads','4','-preset','veryfast','-crf','18','-pix_fmt','yuv420p','-movflags','+faststart',str(game.parent/'video.mp4')]
        encoder=subprocess.Popen(cmd,stdin=subprocess.PIPE)
    try:
        for i in (range(2,end+1,2) if movie else times+[end]):
            if i in times or i==end:
                data=p.evaluate('t=>film.advance(t)',i)
                samples.append(data)
                print(i,data['id'],data.get('hp'),data.get('lit'),data.get('alive'),flush=True)
                shot(p,out,f'frame-{i:04}')
                if i<end:check(data['tick']==i and not data['dead'],'unexpected stop')
            else:p.evaluate('t=>{film.advance(t)}',i)
            if movie:
                encoder.stdin.write(p.screenshot(type='jpeg',quality=86))
                if i%300==0:print('tick',i,flush=True)
    finally:
        if movie:
            encoder.stdin.close();check(encoder.wait(timeout=90)==0,'encode')
    report=p.evaluate("""()=>({transitions:film.transitions,panels:film.panels,loads:film.loads,enters:film.enters,
      clears:film.clears,sounds:film.sounds,save:film.save(),device:act.world.renderer.getContext().drawingBufferWidth})""")
    if movie:
        peak,n=p.evaluate('film.render()')
        check(0<peak<1,'audio peak '+str(peak))
        report['audioPeak']=peak
        with (game.parent/'stereo.raw').open('wb') as raw:
            for i in range(0,n,49152):
                raw.write(base64.b64decode(p.evaluate('i=>btoa(String.fromCharCode(...film.bytes.subarray(i,i+49152)))',i)))
        subprocess.run(['ffmpeg','-v','error','-i',str(game.parent/'video.mp4'),'-f','s16le','-ar','24000','-ac','2',
            '-i',str(game.parent/'stereo.raw'),'-c:v','copy','-c:a','aac','-b:a','128k','-t',str(end/60),
            '-movflags','+faststart',str(out/'Festival.mp4')],check=True)
        stream=subprocess.check_output(['ffprobe','-v','error','-show_entries','stream=width,height,duration,nb_frames,avg_frame_rate','-of','json',str(out/'Festival.mp4')])
        report['stream']=json.loads(stream)['streams'][0]
        check(int(report['stream']['nb_frames'])==end//2,'frame count')
    dump(out/'take.json',dict(report=report,log=log,samples=samples,tape=tape))
    print('sounds',report['sounds'],'callback count',report['loads'],report['enters'],report['clears'],log,flush=True)
    check([e['id'] for e in report['transitions']]==['arrival','lamp','bellRings','gateFight','twoKnocks'],'boundaries')
    check(report['save']['cursor']=='debt' and not report['panels'],'continuity')
    check(report['enters']==report['loads']==1 and report['clears']==2,'ownership')
    check(not any(log.values()),'browser errors')
    check([v for t,v in report['sounds'] if v in ['knock','scrape','bell']]==['bell','knock','knock','scrape'],'sound cues')
    ctx.close()
    print('PASS',flush=True)

if __name__=='__main__':
    movie='--movie' in sys.argv
    out=Path(tempfile.mkdtemp(prefix='take-' if movie else 'views-',dir=BASE))
    print(out,flush=True)
    with tempfile.TemporaryDirectory(dir=BASE) as tmp:
        game=Path(tmp)/'game';dump(out/'source.json',copy_source(game,False))
        with sync_playwright() as pw,pw.chromium.launch(headless=True,args=GPU_ARGS) as browser:
            run(browser,game,out,Path(sys.argv[1]),movie)
