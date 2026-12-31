"""Run from the project root. The browser only sees shipping files and a temporary profile."""
import sys,zipfile,hashlib
sys.dont_write_bytecode=True
from preview import *

def read(path):
    return json.loads(path.read_text(encoding='utf-8'))

def previous(base):
    manifest=read(HERE.parent/'action/evidence/source.json')
    with zipfile.ZipFile(HERE/'pre-coast.zip') as z:
        for path,sha in manifest['files'].items():
            raw=z.read(path) if path in z.namelist() else (ROOT/path).read_bytes()
            check(hashlib.sha256(raw).hexdigest()==sha,'07 changed since capture '+path)
            dest=base/path
            dest.parent.mkdir(parents=True,exist_ok=True)
            dest.write_bytes(raw)
    return manifest['id']

def finish(ctx,p,log,out,name):
    data=p.evaluate('trip.report()')
    data['log']=log
    dump(out/(name+'.json'),data)
    ctx.close()
    check(not any(log.values()),str(log)[:800])
    return data

def lock(v1,v2):
    for key in ['tick','camera','rotation','target','zoom','fov','player','feet','foes','side']:
        check(v1[key]==v2[key],str([key,v1[key],v2[key]]))

def run(browser,game,old,out):
    setup=lambda g,**opts:stage(browser,g,opts,(1920,1080))
    saved={}
    for name,tier in [('before',0),('geometry',1),('materials',2),('lights',3),('atmosphere',4),('off',4)]:
        ctx,p,log=setup(game if tier else old,id='lamp',mode='coast' if tier else 'grey',tier=tier,reflections=name!='off')
        for t in (0,55,112,202,275,304,358,398):
            view(p,out,name+'-'+str(t),t)
            if t in [112,304]:
                view(p,out,name+'-side-'+str(t),t,True)
        data=finish(ctx,p,log,out,name)
        saved[name]=data
        check(data['tier']==tier and data['rig'],'route or rig')
        check(data['maxGap']<.001 and data['views'][name+'-398']['marker'][0]['done'],'support or interaction')
        if tier:
            for tag,v in data['views'].items():
                lock(saved['before']['views'][tag.replace(name,'before')],v)
                check(not v['marker'][0]['ring'] and not v['marker'][0]['core'],'guidance')
                if name=='off':
                    touching=sum(abs(h)<.115 for h in v['soleGaps'])
                    check(v['skiffPasses']==0 and v['shadowInstances']==1+touching,'off')
                    if v['tick'] in (0,358,398):check(touching==2,'settled feet')
            check(data['anchors']==saved['before']['anchors'],'03 collision data')
    for name,opts in [('foes',{}),('sunset',dict(sunset=True)),('battle07',dict(mode='grey'))]:
        ctx,p,log=setup(old if name=='battle07' else game,id='gateFight',**opts)
        for t in [0,65,202]:
            view(p,out,name+'-'+str(t),t)
            if name!='battle07' and t==65:
                # Match the exposure under each suit, including its shadow contribution.
                p.evaluate("""()=>{
                    const a=gameArena,c=a.world.camera;
                    trip.chests=a.foes.map(e=>{
                      const v=e.pos.clone();v.y+=1.19;v.project(c);
                      return [Math.round((v.x+1)*960),Math.round((1-v.y)*540)];
                    });
                    for(const e of a.foes)e.model.root.visible=false;
                    a.draw(0);
                }""")
                p.screenshot(path=out/(name+'-background.png'))
                p.evaluate('()=>{for(const e of gameArena.foes)e.model.root.visible=true}')
        data=finish(ctx,p,log,out,name)
        saved[name]=data
        for tag,v in data['views'].items():
            lock(saved['foes']['views'][tag.replace(name,'foes')],v)
    for id in ['lamp','gateFight']:
        camera=read(HERE.parent/('evidence/browser/'+id+'.json'))
        for mode in ['original','coast']:
            name='01-'+mode+'-'+id
            ctx,p,log=setup(game,id=id,mode=mode)
            p.evaluate('b=>{trip.edges=[];trip.advance(90);trip.original(b)}',camera)
            p.screenshot(path=out/(name+'.png'))
            d=finish(ctx,p,log,out,name)['fixed01']
            for k in ['camera','target','fov']:
                check(d[k]==([round(x,6) for x in camera[k]] if k!='fov' else camera[k]),'01 '+k)

def diagnostics(browser,game,out):
    ctx,p,log=stage(browser,game,dict(id='lamp'),(1920,1080))
    p.evaluate((HERE/'neutral.js').read_text())
    for name in ['wood','stone','finish']:
        p.evaluate('n=>trip.coupons(n)',name)
        p.screenshot(path=out/(name+'.png'))
    p.evaluate("trip.advance(330);trip.bookmark('active');trip.edges=[];trip.advance(760);trip.bookmark('expired')")
    d=finish(ctx,p,log,out,'neutral')
    print(d['calibration']['samples'],[v['stamps'] for v in d['views'].values()],flush=True)
    check(d['views']['active']['stamps']>0 and d['views']['expired']['stamps']==0,'lifespan')
    for name,opts,variants in [
        ('dock',dict(id='lamp'),['proxy','full','off','full','off','proxy','off','proxy','full']),
        ('court',dict(id='gateFight'),['proxy']),
        ('low',dict(id='lamp',preset='low'),['proxy'])]:
        ctx,p,log=stage(browser,game,opts,(1920,1080))
        p.evaluate('trip.advance(65)' if name=='court' else 'trip.advance(0)')
        p.evaluate((HERE/'passes.js').read_text())
        for variant in variants:
            result=p.evaluate('v=>trip.profile(v,24)',variant)
            print(name,variant,result['synchronizedMs'],result['passes']['water'],flush=True)
        p.evaluate('trip.endProfile()')
        if name=='dock':
            p.evaluate("""()=>{
              trip.edges=[[0,'KeyW',true],[65,'KeyW',false],[67,'look',[237,18]]];
              trip.advance(112);
            }""")
            for variant in ['off','proxy','full']:
                p.evaluate("""v=>{
                  gameArena.settings.waterReflection=v!=='off';
                  Astra3D.shore.review.fullMirror=v==='full';
                  for(let i=0;i<3;i++)gameArena.draw(0);
                  trip.bookmark('mirror-'+v);
                }""",variant)
                p.screenshot(path=out/('mirror-'+variant+'.png'))
            p.evaluate('Astra3D.shore.review.fullMirror=false;trip.advance(352);trip.bookmark("later")')
            p.screenshot(path=out/'mirror-later.png')
        finish(ctx,p,log,out,'profile-'+name)

if __name__=='__main__':
    out=Path(tempfile.mkdtemp(prefix='run-',dir=BASE))
    print(out,flush=True)
    with tempfile.TemporaryDirectory(dir=BASE) as tmp:
        game,old=Path(tmp)/'game',Path(tmp)/'control'
        dump(out/'source.json',copy_source(game,False))
        print('07 restored in temp',previous(old),flush=True)
        with sync_playwright() as pw,pw.chromium.launch(headless=True,args=GPU_ARGS) as browser:
            print('Chrome',browser.version,flush=True)
            run(browser,game,old,out)
            diagnostics(browser,game,out)
    print('PASS',flush=True)
