"""Record actual file:// gameplay in fresh, offline Chromium profiles. No changes to the save or source."""
from pathlib import Path
import sys, json, tempfile, hashlib, zipfile, subprocess, argparse
sys.dont_write_bytecode=True
HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]
sys.path.insert(0,str(HERE.parent/'characters'))
from check import open_page, copy_source, sync_playwright, GPU_ARGS, dump, check
BASE=ROOT/'tmp/action-runs'
BASE.mkdir(exist_ok=True,parents=True)

def control(folder):
    data=json.loads((HERE.parent/'characters/evidence/source.json').read_bytes())
    with zipfile.ZipFile(HERE/'pre-action.zip') as z:
        for name,digest in data['files'].items():
            raw=z.read(name) if name in z.namelist() else (ROOT/name).read_bytes()
            check(hashlib.sha256(raw).hexdigest()==digest,'control drift '+name)
            target=folder/name
            target.parent.mkdir(exist_ok=True,parents=True)
            target.write_bytes(raw)

def run(browser,game,out,label,record):
    ctx,page,log=open_page(browser)
    name={'before':'combo','missing':'combo','native':'combo','off':'combo','reduced':'combo',
          'subframe':'flat','string':'bow'}.get(label,label)
    fps=120 if label in ('subframe','string') else 30
    detail={'native':'off','reduced':'reduced'}.get(label,'medium')
    opts=dict(name=name,detail=detail,authored=label!='off',fps=fps)
    init='\n'.join((HERE/f).read_text(encoding='utf8') for f in ('tapes.js','probe.js'))
    init+='\n;('+(HERE/'browser.js').read_text(encoding='utf8')+')('+json.dumps(opts)+')'
    page.add_init_script(init)
    page.goto((game/'index.html').as_uri())
    page.locator('#play').click()
    page.locator('[data-mode="play"]').wait_for(timeout=45000)
    page.locator('#chapter-banner').wait_for(state='hidden')
    frames=page.evaluate('take.frames')
    pipe=None
    filename=out/(label+'.mp4')
    if record:
        pipe=subprocess.Popen(['ffmpeg','-nostdin','-hide_banner','-loglevel','error','-f','image2pipe',
            '-framerate',str(fps),'-vcodec','mjpeg','-i','pipe:0','-an','-c:v','libx264','-threads','4',
            '-preset','veryfast','-crf','16','-pix_fmt','yuv420p','-movflags','+faststart',str(filename)],
            stdin=subprocess.PIPE)
    shots={'combo':[24,56,134,144,168,194,224],'steps':[58,130,218,298,414,450,486,524],
           'bow':[18,32,36,50],'interrupt':[216,222,254],'parry':[220],'strafe':[70,98],
           'counter':[212,218,224,232],'rear':[222],'left':[72],'turn':[82],
           'heavy':[144],'aim':[44],'flat':[70,126,146,220],'air':[44,102],'wall':[64],'defeat':[888,912]}.get(name,[])
    try:
        for i in range(1,frames+1):
            page.evaluate('take.step()')
            if i*60/fps in shots:page.screenshot(path=out/f'{label}-{i*60//fps}.png')
            if pipe:pipe.stdin.write(page.screenshot(type='jpeg',quality=93))
    finally:
        if pipe:
            pipe.stdin.close()
            check(pipe.wait(timeout=90)==0,'ffmpeg')
    data=page.evaluate('take.finish()')
    ctx.close()
    data.update(opts);data['log']=log
    if record:
        stream=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_entries',
            'stream=width,height,nb_frames,duration,avg_frame_rate','-of','json',str(filename)]))['streams'][0]
        data['stream']=stream
        check(int(stream['nb_frames'])==frames and stream['avg_frame_rate']==str(fps)+'/1','video timing')
    dump(out/(label+'.json'),data)
    print(label,'ticks',data['ticks'],'rig',data['rig'],'hits',[(h['tick'],h['after']) for h in data['hits']],
          'grip',data['grip'],'drift',data['flatDisplay']['drift'],flush=True)
    check(not log['external'] and not log['pageerror'],str(log))
    check(data['rig']==(detail!='off'),'actor load')
    check(not data.get('unloaded',{}).get('refs'),'lease release')
    if label=='missing':
        check('Original motion active' in data['mission'] and not data['motion'],'missing study fallback')
    else:
        check(not any(log.values()),str(log))
        if label in ('off','before'):
            check(not data['motion'],'opt out')
            return
        check(data['motion'] and data['drawChecks']>0,'controller')
        check(max(data['grip'],data['nock'],data['blade'])<1e-5,'grip')
        check(data['airLocks']==data['outsideTick']==0 and data['flatDisplay']['drift']<.03,'plant')
        if name=='combo':check([h['after'] for h in data['hits']]==[26,4,0],'combo')
        if name=='flat' and detail!='off':
            boot=data['boot']
            check(boot['vertices']==4 and boot['samples']>60 and max(boot['drift'],boot['floorError'])<.03,'skinned boot')
        if name=='heavy':check([h['after'] for h in data['hits']]==[11],'heavy')
        if name=='aim':check('strafeL' in data['aimGaits'] and len(data['shots'])==1,'aim')
        expected={'counter':'stagger','rear':'hitBack','left':'strafeL','turn':'pivot180R'}
        if name in expected:check(expected[name] in [s[1] for s in data['states']],name)
        if name=='counter':check(not data['hits'] and data['hp']==87,'interrupted wind-up')
        if name=='bow':check(len(data['shots'])==1 and data['hits'][0]['after']==21,'bow')
        if name=='interrupt':check(not data['shots'] and data['hp']==87,'interrupt')
        if name=='steps':check([s[3] for s in data['steps']]==[1.7,1.9,2.1],'steps')
        if name=='defeat':check(data['dead'] and not data['active'],'death')

def live(browser,game,out):
    ctx,page,log=open_page(browser)
    page.add_init_script("""localStorage.setItem('astra-story-01',JSON.stringify({cursor:'lamp'}));
      localStorage.setItem('astra-settings-01',JSON.stringify({sound:false,characterStudy:'medium',greybox:true}));
      document.addEventListener('DOMContentLoaded',()=>{
        const enter=AstraArena.prototype.enter;
        AstraArena.prototype.enter=function(...args){
          const result=enter.apply(this,args);window.live=this;window.startZ=this.player.pos.z;return result;
        };
      });""")
    page.goto((game/'index.html').as_uri())
    page.locator('#play').click()
    page.wait_for_function('window.live?.player.model.motion?.state==="idle"')
    page.keyboard.down('z');page.keyboard.down('w')
    page.wait_for_function('live.player.model.motion.state==="walk" && startZ-live.player.pos.z>.6')
    page.keyboard.up('w');page.keyboard.up('z')
    page.wait_for_function('live.player.model.motion.state==="idle"')
    data=page.evaluate('({distance:startZ-live.player.pos.z,state:live.player.model.motion.state,keys:live.keys.size})')
    data['log']=log
    dump(out/'live.json',data)
    check(not any(log.values()) and data['keys']==0,str(data))
    ctx.close()
    print('live keyboard',data,flush=True)

def studio(browser,out):
    ctx,page,log=open_page(browser,840)
    page.goto((HERE/'viewer.html').as_uri())
    page.wait_for_function('window.studio?.ready',timeout=30000)
    shots=[('light2',.254),('walk',.24),('hold',.17),('defeat',.72)]
    for name,t in shots:
        page.evaluate('a=>studio.show(...a)',[name,t])
        page.screenshot(path=out/f'view-{name}.png')
    data=page.evaluate('studio.test()')
    data['log']=log
    dump(out/'viewer.json',data)
    check(not any(log.values()) and data['clips']==32 and data['trails']>0 and data['plants']>0,str(data))
    print('viewer',data,flush=True)
    ctx.close()

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--stills',action='store_true')
    parser.add_argument('--cases',nargs='+',default=['before','combo','bow','steps','flat','strafe','wall','air',
        'parry','interrupt','defeat','native','off','reduced','subframe','string','heavy','aim','counter','rear',
        'left','turn','live','viewer','missing'])
    args=parser.parse_args()
    out=Path(tempfile.mkdtemp(prefix='run-',dir=BASE))
    print(out,flush=True)
    with tempfile.TemporaryDirectory(dir=BASE) as tmp:
        game=Path(tmp)/'new';previous=Path(tmp)/'old'
        dump(out/'source.json',copy_source(game,False))
        with sync_playwright() as pw,pw.chromium.launch(headless=True,args=GPU_ARGS) as browser:
            print('Chromium',browser.version,flush=True)
            for name in args.cases:
                if name=='live':live(browser,game,out);continue
                if name=='viewer':studio(browser,out);continue
                if name=='before':control(previous)
                if name=='missing':
                    # Fault injection only inside the disposable copy.
                    path=game/'assets/animations/arun-study.js'
                    path.rename(path.with_suffix('.disabled'))
                run(browser,previous if name=='before' else game,out,name,
                    not args.stills and name in ('steps','combo','bow','flat'))
                if name=='missing':path.with_suffix('.disabled').rename(path)
if __name__=='__main__':main()
