"""Render the same 60 Hz input recording with and without diagnostics."""
import json, os, sys, subprocess, tempfile, argparse
from pathlib import Path
sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0,str(HERE.parent/'baseline'))
from run import copy_source, dump
from browser_checks import attach_log, check
from playwright.sync_api import sync_playwright


def record(chromium,game,out,name,movie):
    context=chromium.new_context(viewport={'width':1920,'height':1080},device_scale_factor=1,offline=True)
    page=context.new_page()
    log={k:[] for k in ('error','warning','pageerror','failed','external')}
    attach_log(page,log)
    mode='side' if name.startswith('side') else 'pursuit' if name=='pursuit' else 'play'
    page.add_init_script('('+(HERE/'replay.js').read_text(encoding='utf8')+')('+json.dumps(mode)+')')
    page.goto((game/'index.html').as_uri())
    if name!='original':
        page.get_by_role('button',name='Settings',exact=True).click()
        page.get_by_label('Chapter I greybox',exact=False).check()
        page.get_by_role('button',name='Done',exact=True).click()
    page.get_by_role('button',name='Continue',exact=True).click()
    page.locator('[data-mode="play"]').wait_for()
    page.locator('#chapter-banner').wait_for(state='hidden')
    if name=='side-overlay':
        page.keyboard.press('g')
        page.locator('#toast').wait_for(state='hidden')
    stills=([0] if name=='original' else [0,112,202,304,358,398] if name=='walk' else [112,304])
    if mode=='pursuit':stills=[0,202]
    record_video=movie and name not in ('original','pursuit')
    cmd=['ffmpeg','-nostdin','-hide_banner','-loglevel','error','-threads','2','-f','image2pipe',
        '-framerate','30','-vcodec','mjpeg','-i','pipe:0','-an','-c:v','libx264','-threads','4',
        '-preset','veryfast','-crf','17','-pix_fmt','yuv420p','-movflags','+faststart',str(out/(name+'.mp4'))]
    encoder=subprocess.Popen(cmd,stdin=subprocess.PIPE) if record_video else None
    try:
        frames=range(0,400,2) if record_video else sorted(set(stills+[398]))
        if name in ('original','pursuit'):frames=stills
        for t in frames:
            page.evaluate("n=>probe.advance(n)",t)
            if t in stills:
                page.screenshot(path=out/f'{name}-{t:03}.png')
            if encoder:
                encoder.stdin.write(page.screenshot(type='jpeg',quality=94))
        if encoder:
            encoder.stdin.close()
            check(encoder.wait(timeout=120)==0,'encoder failed')
        data=page.evaluate('probe.result()')
        check(data['hud'] and data['overlay']==(name=='side-overlay'),name+' HUD/overlay')
        if name=='pursuit':
            check(data['level']=='hurry-court' and len(data['foes'])==3,'absent wave')
            check(any(row[-1].startswith('step') for row in data['foes']),'no tread contact')
        elif name!='original':
            check(data['level']=='hurry-court' and data['lit'],'lamp was not lit')
            page.evaluate('probe.advance(402)')
        data.update(log=log,clock='60 Hz simulation, full viewport every two ticks' if encoder else '60 Hz simulation, fixed ticks')
        if encoder:
            data['video']=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_entries',
                'stream=width,height,duration,nb_frames,avg_frame_rate','-of','json',str(out/(name+'.mp4'))]))['streams'][0]
            check(data['video']['nb_frames']=='200','wrong frame count')
        dump(out/(name+'.json'),data)
        check(not any(log.values()),str(log))
        print(name,'PASS',data['drawCalls'],data['triangles'],flush=True)
        return data['trace']
    finally:
        if encoder and encoder.poll() is None:
            encoder.stdin.close()
            encoder.wait(timeout=120)
        context.close()


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--stills',action='store_true')
    args=parser.parse_args()
    base=ROOT/'tmp/greybox-runs'
    base.mkdir(parents=True,exist_ok=True)
    out=Path(tempfile.mkdtemp(prefix='views-',dir=base))
    print(out,flush=True)
    cache=Path.home()/'AppData/Local/ms-playwright'
    if cache.is_dir():os.environ.setdefault('PLAYWRIGHT_BROWSERS_PATH',str(cache))
    with tempfile.TemporaryDirectory(dir=base) as temp,sync_playwright() as pw:
        game=Path(temp)
        dump(out/'source.json',copy_source(game,False))
        with pw.chromium.launch(headless=True,args=['--use-angle=d3d11'] if sys.platform=='win32' else []) as chrome:
            record(chrome,game,out,'original',False)
            record(chrome,game,out,'pursuit',False)
            traces=[record(chrome,game,out,name,not args.stills) for name in ['walk','side-overlay','side']]
            check(traces[0]==traces[1]==traces[2],'walk mismatch')
            print('All three walks identical',flush=True)


if __name__=='__main__':
    main()
