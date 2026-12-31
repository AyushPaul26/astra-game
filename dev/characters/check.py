"""Offline character QA. The input harness and all captures stay outside the runtime."""
import sys, json, tempfile, hashlib, zipfile, subprocess, argparse, shutil, base64
from pathlib import Path
sys.dont_write_bytecode=True
HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]
sys.path.insert(0,str(HERE.parent/'rig'))
from browser import sync_playwright, GPU_ARGS, copy_source, dump, check, attach_log
from PIL import Image,ImageChops
BASE=ROOT/'tmp/character-runs'
BASE.mkdir(parents=True,exist_ok=True)
def open_page(browser,h=720):
    c=browser.new_context(offline=True,viewport={'width':1280,'height':h},device_scale_factor=1)
    page=c.new_page()
    log={k:[] for k in ('error','warning','pageerror','failed','external')}
    attach_log(page,log)
    page.on('pageerror',lambda e:print('Page error',e,flush=True))
    return c,page,log

def review(browser,out):
    ctx,page,log=open_page(browser,850)
    page.goto((HERE/'review.html').as_uri())
    page.wait_for_function('window.review?.ready',timeout=45000)
    report={'log':log,'views':{}}
    for level in (0,1):
        specs=[('front','Front','Neutral','idle',.22),('back','Back','Sunset','idle',.22),
            ('side','Side','Neutral','idle',.22),('flex','Side','Neutral','fold',1),
            ('overhead','Front','Neutral','overhead',1),('bell','Front','First bell','stride',.6),
            ('face','Arun','Neutral','idle',.17),('neck','Shell','First bell','idle',.34)]
        for name,view,light,action,t in specs:
            data=page.evaluate('a=>review.shot(...a)',[level,view,light,action,t])
            report['views'][name+str(level)]={'view':view,'lighting':light,'action':action,'t':t,'actors':data}
            page.locator('canvas').screenshot(path=out/f'{name}-{level}.png')
            if name=='front':
                page.evaluate('a=>review.shot(...a)',[level,view,light,action,t,False])
                page.locator('canvas').screenshot(path=out/f'no-shadow-{level}.png')
                diff=ImageChops.difference(Image.open(out/f'front-{level}.png').convert('RGB'),Image.open(out/f'no-shadow-{level}.png').convert('RGB')).convert('L')
                r=diff.crop((0,int(diff.height*.8),diff.width,diff.height))
                delta=sum(r.histogram()[6:])
                check(delta>50,'no ground shadow difference')
                report['shadowPixels'+str(level)]=delta
        page.locator('#gear').uncheck()
        page.evaluate("()=>review.shot(+document.querySelector('#lod').value,'Back','Neutral','idle',.22)")
        check(page.evaluate('review.entries.every(e=>Object.values(e.model.rig.props).every(p=>!p.visible))'),'removable props')
        page.locator('canvas').screenshot(path=out/f'unmounted-{level}.png')
        page.locator('#gear').check()
        print('studio',level,'done',flush=True)
    dump(out/'review.json',report)
    check(not any(log.values()),str(log))
    ctx.close()

def control(path):
    data=json.loads((HERE.parent/'rig/evidence/source.json').read_bytes())
    with zipfile.ZipFile(HERE/'pre-characters.zip') as z:
        for name,digest in data['files'].items():
            raw=z.read(name) if name in z.namelist() else (ROOT/name).read_bytes()
            assert hashlib.sha256(raw).hexdigest()==digest,name
            dst=path/name
            dst.parent.mkdir(exist_ok=True,parents=True)
            dst.write_bytes(raw)

def encounter(browser,game,out,name,detail,stage='gateFight',grey=False,video=False):
    ctx,page,log=open_page(browser)
    opts=dict(stage=stage,detail=detail,greybox=grey,attack=name=='attack')
    page.add_init_script(';('+(HERE/'take.js').read_text(encoding='utf8')+')('+json.dumps(opts)+')')
    page.goto((game/'index.html').as_uri())
    page.locator('#play').click()
    page.locator('[data-mode="play"]').wait_for(timeout=45000)
    page.locator('#chapter-banner').wait_for(state='hidden')
    pipe=None
    if video:
        pipe=subprocess.Popen(['ffmpeg','-nostdin','-hide_banner','-loglevel','error','-f','image2pipe','-framerate','30',
            '-vcodec','mjpeg','-i','pipe:0','-an','-c:v','libx264','-threads','4','-preset','veryfast','-crf','17',
            '-pix_fmt','yuv420p','-movflags','+faststart',str(out/'gate.mp4')],stdin=subprocess.PIPE)
    short=stage=='lamp' or name in ('missing','bad','grey')
    try:
        for t in range(2,81 if short else 361 if name=='attack' else 241,2):
            page.evaluate('take.step()')
            if t in (56,98,120,158,216):
                page.screenshot(path=out/f'{name}-{t}.png')
            if t in (56,98,158,216) and detail!='off' and not short:
                if t in (56,158,216):
                    (out/f'{name}-profile-{t}.png').write_bytes(base64.b64decode(page.evaluate('take.silhouette()')))
                # HUD-free capture of the unmodified game canvas at the exact same tick.
                css=page.add_style_tag(content='#game-screen *:not(#arena){visibility:hidden!important} #arena{visibility:visible!important}')
                page.screenshot(path=out/f'{name}-view-{t}.png')
                css.evaluate('e=>e.remove()')
            if pipe:pipe.stdin.write(page.screenshot(type='jpeg',quality=92))
    finally:
        if pipe:
            pipe.stdin.close()
            check(pipe.wait(timeout=90)==0,'ffmpeg')
    data=page.evaluate('take.finish()');data.update(opts);data['log']=log
    dump(out/(name+'.json'),data)
    ctx.close()
    print(name,data['geometry'].get('pools'),data['hp'],data['actors'],data['shots'],data['gripError'],flush=True)
    check(not log['pageerror'] and not log['external'],str(log))
    if name in ('missing','bad'):
        check('Original fighters active' in data['mission'] and data['geometry']['arun']['skeletons']==1 and
            not any(e[1] for e in data['geometry']['meshes']) and abs(data['pos'][2]-data['start'][2])>.5,'fallback '+str(log))
        check(not data.get('unloaded',{}).get('refs'),str(data.get('unloaded')))
    else:
        check(not any(log.values()),str(log))
        if detail!='off':
            check(data['geometry']['arun']['materials']==6 and data['geometry']['arun']['shadow'],'Arun material slots')
            if stage=='gateFight':
                check(data['geometry']['shell']['materials']==5 and data['geometry']['independent'] and data['geometry']['shell']['shadow'],'shell material or rig')
                check(data['geometry']['pools']['actors']==3,'cast count')
            check(data['gripError']<1e-5 and data['unloaded']['refs']==0,'grip or lifetime')
            if name=='attack':
                check(data['shots']==1,'test bow release')
                check(any(f[1]=='strike' for s in data['samples'] for f in s['shells']),'shell strike')
    if video:
        stream=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_entries',
            'stream=width,height,nb_frames,duration,avg_frame_rate','-of','json',str(out/'gate.mp4')]))['streams'][0]
        check(int(stream['nb_frames'])==120,'video frames')
        dump(out/'clip.json',stream)

def live(browser,game,out):
    # Use the settings dialog and an unmodified game loop in this test.
    ctx,page,log=open_page(browser)
    page.add_init_script("""localStorage.setItem('astra-story-01',JSON.stringify({cursor:'gateFight'}));
        localStorage.setItem('astra-settings-01',JSON.stringify({sound:false,rigTest:true}));
        document.addEventListener('DOMContentLoaded',()=>{
          const enter=AstraArena.prototype.enter;
          AstraArena.prototype.enter=function(...args){
            const result=enter.apply(this,args);window.live=this;window.startZ=this.player.pos.z;return result;
          };
        });""")
    page.goto((game/'index.html').as_uri())
    page.locator('[data-open="settings"]').click()
    select=page.get_by_role('combobox',name='Chapter I character proxies')
    check(select.input_value()=='off','Study must be opt-in')
    select.select_option('medium')
    page.locator('#close-modal').click()
    page.locator('#play').click()
    page.locator('[data-mode="play"]').wait_for(timeout=45000)
    page.keyboard.down('w')
    page.wait_for_function('live.foes.length===3 && live.player.pos.z<startZ-.5',timeout=25000)
    page.keyboard.up('w')
    page.keyboard.press('Escape')
    state=page.evaluate("""({frames:live.viewportFrames,time:live.time,dz:live.player.pos.z-startZ,
          paused:live.paused,mode:live.settings.difficulty,profile:live.settings.characterStudy,
          ids:[...live.rig.actors.values()].map(x=>x.meta.id),pool:Astra3D.rigs.stats()})""")
    check(state['ids']==['arun-0','drowned-0'] and state['pool']['actors']==3 and state['paused'],'live study')
    page.get_by_role('button',name='Main menu').click()
    page.locator('#title-screen').wait_for()
    pool=page.evaluate('Astra3D.rigs.stats()')
    dump(out/'live.json',dict(state=state,after=pool,log=log))
    check(not pool['actors'] and not pool['refs'] and not any(log.values()),str(log))
    ctx.close()
    print('live PASS',flush=True)

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--stills',action='store_true')
    parser.add_argument('--cases',nargs='+',default=['live','medium','before','reduced','lamp','grey','attack','missing','bad','review'])
    args=parser.parse_args()
    out=Path(tempfile.mkdtemp(prefix='run-',dir=BASE))
    print(out,flush=True)
    with tempfile.TemporaryDirectory(dir=BASE) as tmp:
        game=Path(tmp)/'new';previous=Path(tmp)/'old'
        dump(out/'source.json',copy_source(game,False))
        with sync_playwright() as pw,pw.chromium.launch(headless=True,args=GPU_ARGS) as browser:
            print('Chromium',browser.version,flush=True)
            for name in args.cases:
                if name=='live':
                    live(browser,game,out)
                elif name=='review':
                    review(browser,out)
                elif name=='before':
                    control(previous)
                    encounter(browser,previous,out,name,'off')
                elif name in ('missing','bad'):
                    # Exercise two different failure points, including failure after the first lease.
                    rel='assets/models/strait/'+('arun-0.js' if name=='missing' else 'drowned-0.js')
                    if name=='missing':(game/rel).rename(game/'omitted.js')
                    else:(game/rel).write_text("""window.Astra3D.strait['drowned-0']={meta:{id:'drowned-0'},base64:'e30='};""")
                    try:encounter(browser,game,out,name,'medium')
                    finally:shutil.copyfile(ROOT/rel,game/rel)
                else:
                    encounter(browser,game,out,name,'reduced' if name=='reduced' else 'medium',
                        'lamp' if name=='lamp' else 'gateFight',name=='grey',name=='medium' and not args.stills)
    print('PASS',out,flush=True)
if __name__=='__main__':main()
