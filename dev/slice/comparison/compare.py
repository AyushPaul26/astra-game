"""Matched offline gate views. Run python dev/slice/comparison/compare.py from the game root."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile

from playwright.sync_api import sync_playwright

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path.insert(0, str(ROOT/'dev/baseline'))
from run import copy_source, dump
from browser_checks import VIEWPORT, attach_log, check

BASE = ROOT/'tmp/slice-comparison'
ARGS = ['--use-angle=d3d11','--force_high_performance_gpu','--force-high-performance-gpu']
START, END = 90, 390


def tape():
    events = [[90,'KeyW',True],[116,'KeyW',False],[124,'KeyQ',True],[174,'KeyQ',False]]
    for t,dx in [(104,-5),(144,5)]:
        events.extend([t+i,'pointer',dx,0] for i in range(12))
    for t,key in [(174,'J'),(203,'J'),(232,'J'),(261,'K'),(310,'J'),(339,'K')]:
        events.extend([[t,'Key'+key,True],[t+1,'Key'+key,False]])
    return sorted(events,key=lambda e:e[0])


def aligned(row, ref, offset=(0,0,0)):
    for k in ['zoom','fov','near','far','aspect','tick']:
        check(row[k]==ref[k],k)
    for k in ['camera','target','rotation']:
        for i,(x,y) in enumerate(zip(row[k],ref[k])):
            check(abs(x-y-(offset[i] if k!='rotation' else 0)) < 1e-7,k)


def capture(browser, game, out, cursor, variant, ref=None):
    old, matched = variant=='01', variant=='match'
    ctx = browser.new_context(offline=True,viewport=VIEWPORT,device_scale_factor=1)
    p = ctx.new_page()
    logs = {k:[] for k in ['error','warning','pageerror','failed','external']}
    attach_log(p,logs)
    p.on('pageerror',lambda e:print(e,flush=True))
    p.set_default_timeout(40000)
    options = dict(cursor=cursor,quality='high' if old else 'native',edges=tape() if cursor=='gateFight' else [])
    p.add_init_script('('+ (HERE/'take.js').read_text(encoding='utf8') +')('+json.dumps(options)+')')
    p.goto((game/'index.html').as_uri())
    p.locator('#play').click()
    p.wait_for_function('!!window.comparison?.initial')
    report = p.evaluate('()=>({meta:comparison.meta,initial:comparison.initial})')
    meta = report['meta']
    check(meta['quality']==options['quality'] and meta['output']==[1920,1080],str(meta))
    check(meta['internal']==([1580,889] if old else [1920,1080]),str(meta))
    check(old or meta['resident']==cursor,'wrong resident phase')
    view = p.evaluate('comparison.advance(90).at(-1)')
    p.locator('#chapter-banner').wait_for(state='hidden')
    p.locator('#toast').wait_for(state='hidden')
    name = variant+'-'+cursor
    if old:
        bookmark = json.loads((ROOT/'dev/evidence/browser'/f'{cursor}.json').read_bytes())
        for k in ('yaw','pitch','fov','camera','target'):
            check(view[k]==bookmark[k],f'{k} drift {view[k]}')
        check(view['player']==bookmark['lastFrame']['position'],'spawn changed')
    if matched:
        world = p.evaluate('r=>comparison.picture(r,true)',ref['view'])
        aligned(world,ref['view'])
        report['world'] = world
        p.screenshot(path=out/f'world-{cursor}.png')
        view = p.evaluate('r=>comparison.picture(r)',ref['view'])
        aligned(view,ref['view'],view['offset'])
    p.screenshot(path=out/f'{name}.png')
    report.update(view=view,options=options,rows=[],log=logs)
    if cursor=='gateFight':
        frames = out/variant
        frames.mkdir()
        for i,t in enumerate(range(START+2,END+1,2)):
            pair = ref['rows'][2*i:2*i+2] if matched else None
            rows = p.evaluate('([n,refs])=>comparison.advance(n,refs)',[t,pair])
            if matched:
                for row,reference in zip(rows,pair):
                    aligned(row,reference,row['offset'])
            report['rows'].extend(rows)
            p.screenshot(path=frames/f'{i:03}.jpg',type='jpeg',quality=95)
    report['events'] = p.evaluate('comparison.events')
    ctx.close()
    dump(out/f'{name}.json',report)
    last = (report['rows'] or [view])[-1]
    print(name,meta['renderer'],last['tick'],last['hp'],last['kills'],logs,flush=True)
    check(not any(logs[k] for k in logs if k!='warning'),str(logs))
    return report


def render(out):
    cache = Path.home()/'AppData/Local/ms-playwright'
    if cache.is_dir():
        os.environ.setdefault('PLAYWRIGHT_BROWSERS_PATH',str(cache))
    with tempfile.TemporaryDirectory(dir=out) as work:
        for variant in ['01','current']:
            build = copy_source(Path(work)/variant,variant=='01')
            if variant=='01':
                check(build['id']==build['reference'] and not build['changes'],'control mismatch')
            dump(out/f'{variant}-source.json',build)
            print(variant,build['id'],flush=True)
        with sync_playwright() as pw, pw.chromium.launch(headless=True,args=ARGS) as b:
            dump(out/'runtime.json',dict(browser=b.version,args=ARGS))
            print('Chromium',b.version,flush=True)
            for cursor in ['lamp','gateFight']:
                ref = capture(b,Path(work)/'01',out,cursor,'01')
                current = capture(b,Path(work)/'current',out,cursor,'current')
                match = capture(b,Path(work)/'current',out,cursor,'match',ref)
                for x,y in zip(current['rows'],match['rows']):
                    for k in ['player','hp','kills','yaw','pitch','foes','phase']:
                        check(x[k]==y[k],f'{k} diverged at {x["tick"]}')
    print('GPU complete',flush=True)


def pairs(out):
    details = {}
    for variant in ['world','match','current']:
        for cursor in ['lamp','gateFight']:
            dest = out/f'pair-{variant}-{cursor}.png'
            subprocess.run(['ffmpeg','-v','error','-nostdin','-y','-i',out/f'01-{cursor}.png',
                            '-i',out/f'{variant}-{cursor}.png','-filter_complex','hstack=inputs=2',
                            '-frames:v','1','-update','1',dest],check=True)
        if variant=='world':
            continue
        dest = out/f'pair-{variant}.mp4'
        inputs = []
        for side in ['01',variant]:
            inputs.extend(['-framerate','30','-start_number','0','-i',out/side/'%03d.jpg'])
        subprocess.run(['ffmpeg','-v','error','-nostdin','-y',*inputs,
                        '-filter_complex','hstack=inputs=2','-c:v','libx264','-crf','16','-threads','4',
                        '-pix_fmt','yuv420p','-preset','veryfast','-an','-movflags','+faststart',dest],check=True)
        streams = json.loads(subprocess.check_output(['ffprobe','-v','error','-count_frames',
            '-show_entries','stream=codec_type,width,height,avg_frame_rate,nb_read_frames,duration',
            '-of','json',dest]))['streams']
        expected = dict(codec_type='video',width=3840,height=1080,avg_frame_rate='30/1',
                        nb_read_frames=str((END-START)//2),duration=f'{(END-START)/60:.6f}')
        check(len(streams)==1 and all(streams[0].get(k)==v for k,v in expected.items()),str(streams))
        details[dest.name] = streams[0]
        print(dest.name,streams[0],flush=True)
    files = {x.name:hashlib.sha256(x.read_bytes()).hexdigest() for x in out.glob('pair-*')}
    dump(out/'verified.json',dict(files=files,videos=details))


if __name__=='__main__':
    BASE.mkdir(exist_ok=True,parents=True)
    parser = argparse.ArgumentParser()
    parser.add_argument('--encode-existing',metavar='RUN')
    args = parser.parse_args()
    if args.encode_existing:
        out = (BASE/args.encode_existing).resolve()
        check(out.parent==BASE and out.name.startswith('review-'),'Invalid capture directory')
    else:
        out = Path(tempfile.mkdtemp(dir=BASE,prefix='review-'))
        print(out,flush=True)
        render(out)
    pairs(out)
