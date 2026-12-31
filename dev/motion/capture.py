"""Compare the greybox control with three fixed display schedules. Use isolated offline copies."""
from pathlib import Path
import sys, tempfile, os, argparse, json, subprocess, zipfile, hashlib
sys.dont_write_bytecode=True
HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]
sys.path.insert(0,str(HERE.parent/'baseline'))
from run import copy_source, dump
from browser_checks import attach_log, check
from playwright.sync_api import sync_playwright

CACHE=Path.home()/'AppData/Local/ms-playwright'
if CACHE.is_dir():os.environ.setdefault('PLAYWRIGHT_BROWSERS_PATH',str(CACHE))
BASE=ROOT/'tmp/motion-runs'
BASE.mkdir(parents=True,exist_ok=True)
GPU_ARGS=['--use-angle=d3d11','--force_high_performance_gpu','--force-high-performance-gpu']

def before(game):
    copy_source(game,False)
    control=json.loads((HERE.parent/'greybox/evidence/views/source.json').read_bytes())
    with zipfile.ZipFile(HERE/'pre-motion.zip') as z:
        for key in z.namelist():
            check(key in control['files'],'unexpected archived path')
            (game/key).write_bytes(z.read(key))
    for name,digest in control['files'].items():
        check(hashlib.sha256((game/name).read_bytes()).hexdigest()==digest,'control drift '+name)

def open_game(browser,game,**options):
    context=browser.new_context(offline=True,viewport={'width':1920,'height':1080},device_scale_factor=1)
    page=context.new_page()
    log={k:[] for k in ('error','warning','pageerror','failed','external')}
    attach_log(page,log)
    script=(HERE/'tape.js').read_text(encoding='utf8')+'\n;('+(HERE/'replay.js').read_text(encoding='utf8')+')('+json.dumps(options)+')'
    page.add_init_script(script)
    page.goto((game/'index.html').as_uri())
    page.get_by_role('button',name='Continue',exact=True).click()
    page.locator('[data-mode="play"]').wait_for()
    page.locator('#chapter-banner').wait_for(state='hidden')
    return context,page,log

def record(browser,game,out,name,fps,video=False):
    ctx,page,log=open_game(browser,game,fps=fps,reduced=name=='reduced')
    n=round(page.evaluate('motionTape.duration')*fps/60)
    path=out/(name+'.mp4')
    pipe=None
    if video:
        pipe=subprocess.Popen(['ffmpeg','-nostdin','-hide_banner','-loglevel','error','-f','image2pipe',
            '-framerate',str(fps),'-vcodec','mjpeg','-i','pipe:0','-an','-c:v','libx264','-threads','4',
            '-preset','veryfast','-crf','18','-pix_fmt','yuv420p','-movflags','+faststart',str(path)],stdin=subprocess.PIPE)
    try:
        for i in range(1,n+1):
            page.evaluate('study.step()')
            t=i*60/fps
            if (name in ('before','60','reduced') and t in (46,174,220,294,310,336,360,414,454,490)):
                page.screenshot(path=out/f'{name}-{int(t):03}.png')
            if pipe:
                pipe.stdin.write(page.screenshot(type='jpeg',quality=92))
        if pipe:
            pipe.stdin.close()
            check(pipe.wait(timeout=120)==0,'FFmpeg failed')
        data=page.evaluate('study.report()')
        data['log']=log
        if video:
            data['video']=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_entries',
                'stream=width,height,nb_frames,duration,avg_frame_rate','-of','json',str(path)]))['streams'][0]
            check(int(data['video']['nb_frames'])==n,'frame count')
        dump(out/(name+'.json'),data)
        check(data['hud'] and not any(log.values()),str(log))
        print(name,'PASS',len(data['frames']),data['frames'][-1]['pos'],flush=True)
        return data
    finally:
        if pipe and pipe.poll() is None:
            pipe.stdin.close()
            pipe.wait(timeout=120)
        ctx.close()

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--stills',action='store_true')
    parser.add_argument('--before-logic',action='store_true')
    parser.add_argument('--views',nargs='+',choices=['before','30','60','120','reduced'],default=['before','30','60','120','reduced'])
    args=parser.parse_args()
    out=Path(tempfile.mkdtemp(prefix='views-',dir=BASE))
    print(out,flush=True)
    with tempfile.TemporaryDirectory(dir=BASE) as tmp:
        old=Path(tmp)/'before'
        before(old)
        if args.before_logic:
            subprocess.run(['node',str(HERE/'measure.cjs'),str(old)],check=True)
            return
        game=Path(tmp)/'after'
        dump(out/'source.json',copy_source(game,False))
        with sync_playwright() as pw,pw.chromium.launch(headless=True,args=GPU_ARGS) as browser:
            traces=[]
            for name in args.views:
                fps=int(name) if name.isdigit() else 60
                data=record(browser,old if name=='before' else game,out,name,fps,name.isdigit() and not args.stills)
                if name.isdigit():
                    rows=data['frames']
                    traces.append([[f['pos'],f['sim'],f['camera'],f['hp']] for f in rows if f['t']%2==0])
                    check(all(not f['obstruction'] for f in rows),'camera obstruction')
            if len(traces)>1:
                check(all(t==traces[0] for t in traces),'browser trace mismatch')
                print('All common presentation samples match',flush=True)
if __name__=='__main__':main()
