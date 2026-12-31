"""Run from the game root with python dev/rig/browser.py. All profiles and changed assets are temporary."""
import sys, json, hashlib, argparse, tempfile, zipfile, subprocess
from pathlib import Path
sys.dont_write_bytecode=True
HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]
sys.path.insert(0,str(HERE.parent/'motion'))
from capture import sync_playwright, GPU_ARGS, copy_source, dump, check, attach_log
BASE=ROOT/'tmp/rig-runs'
BASE.mkdir(parents=True,exist_ok=True)

def context(browser):
    ctx=browser.new_context(offline=True,viewport={'width':1920,'height':1080},device_scale_factor=1)
    page=ctx.new_page()
    log={k:[] for k in ('error','warning','pageerror','failed','external')}
    attach_log(page,log)
    return ctx,page,log

def live(browser,game,out):
    # Leave requestAnimationFrame, tick and input untouched. Use the Settings UI on the old layout.
    ctx,page,log=context(browser)
    try:
        page.add_init_script("""localStorage.setItem('astra-story-01',JSON.stringify({cursor:'gateFight'}));
          localStorage.setItem('astra-settings-01',JSON.stringify({sound:false}));
          document.addEventListener('DOMContentLoaded',()=>{
            const enter=AstraArena.prototype.enter;
            AstraArena.prototype.enter=function(...args){
              const result=enter.apply(this,args);
              window.live=this;window.originZ=this.player.pos.z;return result;
            };
          });""")
        page.goto((game/'index.html').as_uri())
        page.locator('[data-open="settings"]').click()
        box=page.get_by_role('checkbox',name='Test GLB',exact=False)
        check(not box.is_checked(),'proxy must default to off')
        box.check()
        page.locator('#close-modal').click()
        page.locator('#play').click()
        page.locator('[data-mode="play"]').wait_for()
        page.keyboard.down('w')
        page.wait_for_function('live.foes.length===3 && live.player.pos.z<originZ-.5')
        page.keyboard.up('w')
        page.wait_for_function('live.time>1')
        page.keyboard.press('Escape')
        info=page.evaluate("""({time:live.time,deltaZ:live.player.pos.z-originZ,greybox:!!live.level,
          difficulty:live.settings.difficulty,actors:live.foes.filter(f=>f.model.rig).length,
          times:live.foes.map(f=>f.model.rig?.time),paused:live.paused})""")
        check(info['paused'] and info['actors']==2 and info['difficulty']=='story' and not info['greybox'],str(info))
        page.get_by_role('button',name='Main menu').click()
        page.locator('#title-screen').wait_for()
        pool=page.evaluate('Astra3D.rigs.stats()')
        dump(out/'live.json',dict(info=info,unloaded=pool,log=log))
        check(not pool['actors'] and not pool['refs'] and not any(log.values()),str(log)+str(pool))
        print('live PASS',flush=True)
    finally:
        ctx.close()

def viewer(browser,out):
    ctx,page,log=context(browser)
    try:
        page.goto((HERE/'viewer.html').as_uri())
        page.wait_for_function("document.querySelector('#times').textContent || document.querySelector('#status').textContent.includes('Could not')")
        status=page.locator('#status').inner_text()
        check('separate skeletons' in status,status+str(log))
        page.locator('#freeze').check()
        page.locator('#bones').check()
        t=page.locator('#times').inner_text()
        page.wait_for_timeout(340)
        end=page.locator('#times').inner_text()
        check(t.split('/')[0]==end.split('/')[0] and t!=end,'freeze: '+t+' '+end)
        page.locator('#play').click()
        page.screenshot(path=out/'viewer.png')
        page.locator('#play').click()
        for clip in ['idle','wind','strike','hit','stride']:
            page.locator('#action').select_option(clip)
            page.wait_for_timeout(90)
        dump(out/'viewer.json',dict(status=status,freeze=[t,end],log=log))
        check(not any(log.values()),str(log))
        print('viewer PASS',flush=True)
    finally:
        ctx.close()

def capture(page,out,name,video):
    pipe=None
    if video:
        pipe=subprocess.Popen(['ffmpeg','-nostdin','-hide_banner','-loglevel','error','-f','image2pipe','-framerate','30',
            '-vcodec','mjpeg','-i','pipe:0','-an','-c:v','libx264','-threads','4','-preset','veryfast','-crf','18',
            '-pix_fmt','yuv420p','-movflags','+faststart',str(out/'gate.mp4')],stdin=subprocess.PIPE)
    try:
        for i in range(1,121):
            page.evaluate('study.step()')
            if i in [28,49,82]:
                page.screenshot(path=out/f'{name}-{2*i}.png')
            if pipe:
                pipe.stdin.write(page.screenshot(type='jpeg',quality=92))
    finally:
        if pipe:
            pipe.stdin.close()
            check(pipe.wait(timeout=90)==0,'FFmpeg')
    if video:
        info=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_entries',
            'stream=width,height,nb_frames,duration,avg_frame_rate','-of','json',str(out/'gate.mp4')]))['streams'][0]
        dump(out/'video.json',info)
        check(int(info['nb_frames'])==120,'missing frames')

def run(browser,game,out,name,video):
    ctx,page,log=context(browser)
    try:
        opts={'preview':name not in ['before','off'],'slow':name=='cancel'}
        page.add_init_script(';('+(HERE/'replay.js').read_text(encoding='utf8')+')('+json.dumps(opts)+')')
        page.goto((game/'index.html').as_uri())
        page.get_by_role('button',name='Continue',exact=True).click()
        if name=='cancel':
            page.wait_for_function('study.loading')
            page.keyboard.press('Escape')
            page.evaluate('study.resume()')
            page.wait_for_function('study.settled')
            page.wait_for_timeout(100)
            result=page.evaluate("""({aborted:study.aborted,title:!document.querySelector('#title-screen').hidden,
                staleArena:!!study.device,veil:document.querySelector('#veil').classList.contains('show')})""")
            dump(out/'cancel.json',dict(result=result,log=log))
            check(result==dict(aborted=True,title=True,staleArena=False,veil=False) and not any(log.values()),str(result)+str(log))
            print('cancel PASS',flush=True)
            return
        page.locator('[data-mode="play"]').wait_for(timeout=15000)
        page.locator('#chapter-banner').wait_for(state='hidden')
        if name in ['before','after']:
            capture(page,out,name,name=='after' and video)
        else:
            page.evaluate('for(let i=0;i<30;i++)study.step()')
        data=page.evaluate('study.report()')
        data['log']=log
        dump(out/(name+'.json'),data)
        check(data['hud'] and not log['external'] and not log['pageerror'],str(log))
        check(len(data['foes'])==3 and all(f[3:]==['function','function',True] for f in data['foes']),'fighter contract')
        if name=='after':
            check([f[1] for f in data['foes']]==[True,True,False],str(data))
            check(data['samples']>200 and data['maxTipError']<1e-5 and 'strike' in data['actions'],str(data))
            proof=page.evaluate('study.prove()')
            proof['log']=log
            dump(out/'cycles.json',proof)
            for state in ('loaded','unloaded'):
                history=[tuple(row[state][k] for k in ('geometries','textures','programs','children')) for row in proof['cycles']]
                check(len(set(history))==1,state+str(history))
                print(state,history[0],flush=True)
        else:
            check(not any(f[1] for f in data['foes']),'unexpected proxy')
        if name in ['missing','malformed']:
            page.screenshot(path=out/f'{name}.png')
            check('Original fighters active' in data['mission'] and data['pos'][2]<data['start'][2]-.5,str(data))
            check(data['pool'] is None or not data['pool']['refs'],'retained error lease')
            check(len(log['warning'])==1 and 'Optional GLB unavailable' in log['warning'][0],str(log))
            if name=='missing':
                check(len(log['failed'])==1 and 'actor.bundle.js' in log['failed'][0][0],str(log))
            else:
                check(not log['failed'] and not log['error'],str(log))
        else:
            check(not any(log.values()),str(log))
        if name in ['before','off']:
            check(len(data['originalScripts'])==10,'baseline startup changed')
        print(name,'PASS',data['foes'],data['actions'],flush=True)
    except Exception:
        print('browser events',log,flush=True)
        raise
    finally:
        ctx.close()

def original(game):
    expected=json.loads((HERE.parent/'motion/evidence/views/source.json').read_bytes())
    with zipfile.ZipFile(HERE/'pre-rig.zip') as z:
        for key in z.namelist():
            check(key in expected['files'],'unexpected control file')
        for key,digest in expected['files'].items():
            path=game/key
            path.parent.mkdir(exist_ok=True,parents=True)
            content=z.read(key) if key in z.namelist() else (ROOT/key).read_bytes()
            check(hashlib.sha256(content).hexdigest()==digest,'control drift '+key)
            path.write_bytes(content)

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--stills',action='store_true')
    parser.add_argument('--cases',nargs='+',default=['live','after','before','viewer','off','cancel','missing','malformed'])
    args=parser.parse_args()
    out=Path(tempfile.mkdtemp(prefix='views-',dir=BASE))
    print(out,flush=True)
    with tempfile.TemporaryDirectory(dir=BASE) as tmp:
        game=Path(tmp)/'current'
        dump(out/'source.json',copy_source(game,False))
        bundle=game/'assets/models/actor.bundle.js'
        with sync_playwright() as pw,pw.chromium.launch(headless=True,args=GPU_ARGS) as browser:
            print('Chromium',browser.version,flush=True)
            for case in args.cases:
                if case=='live':
                    live(browser,game,out)
                    continue
                if case=='viewer':
                    viewer(browser,out)
                    continue
                folder=game
                if case=='before':
                    folder=Path(tmp)/'previous'
                    original(folder)
                if case=='missing':
                    bundle.rename(bundle.with_suffix('.disabled'))
                if case=='malformed':
                    bundle.write_text('window.AstraRigBundle={meta:{},base64:"e30="};')
                try:
                    run(browser,folder,out,case,not args.stills)
                finally:
                    if case=='missing':
                        bundle.with_suffix('.disabled').rename(bundle)
                    elif case=='malformed':
                        bundle.write_bytes((ROOT/'assets/models/actor.bundle.js').read_bytes())
    print('PASS',out)
if __name__=='__main__':
    main()
