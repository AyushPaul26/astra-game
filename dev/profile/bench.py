"""Local hardware trace. No editing of the game copy or the user's browser profile."""
from pathlib import Path
import sys,json,hashlib,gzip,subprocess,time,ctypes,platform,os,tempfile
from zipfile import ZipFile
sys.dont_write_bytecode=True
HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]
sys.path.insert(0,str(HERE.parent/'resident'))
from show import sync_playwright,GPU_ARGS,open_page,copy_source
BASE=ROOT/'tmp/profile'
BASE.mkdir(parents=True,exist_ok=True)
data=json.loads((HERE/'inputs.json').read_bytes())

def status():
    def read(cmd):
        try:return subprocess.check_output(cmd,timeout=6,creationflags=0x08000000,text=True).strip()
        except Exception:return None
    power=(ctypes.c_byte*12)()
    if ctypes.windll.kernel32.GetSystemPowerStatus(power):power=list(power)[:3]
    else:power=None
    return dict(time=time.time(),power=power,plan=read(['powercfg','/getactivescheme']),
        nvidia=read(['nvidia-smi','--query-gpu=name,driver_version,memory.total,memory.used,pstate,power.draw,temperature.gpu,utilization.gpu','--format=csv']))
def write(path,d):
    raw=json.dumps(d,separators=(',',':')).encode()
    if path.suffix=='.gz':raw=gzip.compress(raw,compresslevel=3)
    path.write_bytes(raw)

def control():
    g=BASE/'control'
    ref=json.loads((HERE.parent/'presentation/evidence/source.json').read_bytes())
    if not g.exists():
        # Only ever build inside a new directory. Verify the complete frozen
        # 129-file manifest before using or publishing this local copy.
        stage=Path(tempfile.mkdtemp(dir=BASE,prefix='assemble-'))
        with ZipFile(HERE/'pre-profile.zip') as backup:
            for k,h in ref['files'].items():
                dst=(stage/k).resolve()
                assert dst.is_relative_to(stage)
                contents=backup.read(k) if k in backup.namelist() else (ROOT/k).read_bytes()
                assert hashlib.sha256(contents).hexdigest()==h,k
                dst.parent.mkdir(exist_ok=True,parents=True)
                dst.write_bytes(contents)
        stage.rename(g)
    return g,ref

def source(build,out):
    if build=='control':g,ref=control()
    else:g=BASE/('build-'+out.name);ref=copy_source(g,False)
    if build in ('study','timed'):
        # Isolate the before/after tests without editing the working copy.
        names=['before-shot.zip']+(['timed.zip'] if build=='timed' else [])
        for filename in names:
            with ZipFile(HERE/filename) as z:
                for k in z.namelist():
                    assert k in ref['files'] and (g/k).resolve().is_relative_to(g)
                    (g/k).write_bytes(z.read(k))
                    ref['files'][k]=hashlib.sha256(z.read(k)).hexdigest()
        ref['id']=hashlib.sha256(json.dumps(ref['files'],sort_keys=True,separators=(',',':')).encode()).hexdigest()
        ref['source']=build+' replay fixture'
    for k,h in ref['files'].items():
        assert hashlib.sha256((g/k).read_bytes()).hexdigest()==h,k
    write(out/'source.json',ref)
    return g

def page(b,game,id,quality,variant='base',extra=None):
    ctx,p,log=open_page(b,1080)
    p.set_viewport_size(dict(width=1920,height=1080))
    p.set_default_timeout(50000)
    options=dict(quality=quality,sound=True,volume=.66,combatSeed=90741,touch=False,difficulty='standard',
                 motion=False,residentPort=True,coastalRoute=True,waterReflection=True)
    if extra:options.update(extra)
    if variant!='base':p.add_init_script(path=HERE/'cases.js')
    args=dict(id=id,variant=variant,options=options,tape=data[id],screening=False)
    p.add_init_script('('+ (HERE/'probe.js').read_text(encoding='utf8')+')('+json.dumps(args)+');')
    p.goto((game/'index.html').as_uri())
    return ctx,p,log
def sample(p,log,out,label,ticks,cycles=0):
    pre=status()
    start=time.time()
    p.evaluate('v=>profile.beginRun(...v)',[label,ticks,cycles])
    try:p.wait_for_function('window.profile.done || window.profile.fail',polling=300,timeout=max(65000,ticks*90))
    except Exception:
        print(log,p.evaluate('()=>[profile.step,profile.events.slice(-6),document.body.innerText.slice(0,300)]'),flush=True)
        raise
    r=p.evaluate('profile.take()')
    r.update(pre=pre,post=status(),log=log,wall=time.time()-start)
    write(out/(label+'.json.gz'),r)
    f=r['final'] or {}
    ts=sorted(e['dt'] for e in r['rows'] if e['dt']!=None)
    print(label,r['fail'],r['step'],len(ts),round(sum(ts)/1000,3),[round(ts[int(len(ts)*k)],2) for k in [.5,.95,.99]],f,flush=True)
    if label=='cold':print(r['info'],flush=True)
    assert not r['fail'] and not r['hidden'] and not log['pageerror'],log
    return r
def bench(build,id,quality,mode):
    out=Path(tempfile.mkdtemp(prefix=build+'-'+id+'-'+quality+'-',dir=BASE))
    print(out,flush=True)
    game=source(build,out)
    with sync_playwright() as pw:
        launch=time.time()
        b=pw.chromium.launch(headless=True,args=GPU_ARGS)
        boot=time.time()-launch
        try:
            ctx,p,log=page(b,game,id,quality)
            write(out/'runtime.json',dict(boot=boot,version=b.version,os=platform.platform(),args=GPU_ARGS,mode=mode))
            cold=sample(p,log,out,'cold',120 if mode=='smoke' else 540)
            assert '3050' in (cold['info']['gpu'] or ''),cold['info']
            for i in range(1,4 if mode!='smoke' else 2):
                r=sample(p,log,out,'warm'+str(i),90 if mode=='smoke' else 5400)
                if mode!='smoke' and id=='arrival':
                    assert any(e[2]=='phase' and e[3]['phase'].startswith('twoKnocks') for e in r['events'])
                    assert len(r['retries'])==1
            if mode!='smoke':sample(p,log,out,'retries',3000,10)
            print('PASS',out.name,flush=True)
            ctx.close()
        finally:b.close()
    return out.name
if __name__=='__main__':bench(*sys.argv[1:])
