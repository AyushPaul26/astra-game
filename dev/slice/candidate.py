"""Package a clean copy and profile that exact extraction, never a real player profile."""
from pathlib import Path
from zipfile import ZipFile,ZipInfo,ZIP_DEFLATED
import sys, json, tempfile, hashlib, time, platform
sys.dont_write_bytecode=True
HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]
BASE=ROOT/'tmp/slice'
BASE.mkdir(exist_ok=True)
sys.path.insert(0,str(ROOT/'dev/profile'))
from report import summary
import bench as b

def digest(data):return hashlib.sha256(data).hexdigest()
def save(path,data):
    path.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
def pack():
    out=Path(tempfile.mkdtemp(dir=BASE,prefix='pc-'))
    print(out,flush=True)
    manifest=b.copy_source(out/'source',False)
    save(out/'source.json',manifest)
    files={}
    for name in sorted(manifest['files']):
        if name in ('index.html','style.css','engine/vendor/THREE-LICENSE.txt') or \
           name.startswith(('engine/','assets/animations/','assets/audio/')) and name.endswith('.js') or \
           name.startswith(('assets/scenes/','assets/panels/')) and name.endswith('.webp') or \
           name=='output/pdf/Astra-The-Bell-of-Two-Shores-Comic.pdf':
            data=(out/'source'/name).read_bytes()
            assert digest(data)==manifest['files'][name]
            if name=='engine/app.js':
                flag=b"const development=new URLSearchParams(location.search).get('dev')==='1';"
                assert data.count(flag)==1
                data=data.replace(flag,b'const development=false;')
            files[name]=data
    files['Start here.txt']=('ASTRA  /  The Bell of Two Shores\r\n\r\n'
        'Extract the entire ASTRA folder. Open index.html in Chrome or Edge with graphics acceleration enabled.\r\n'
        'Choose Play. No account or connection required. Keep the folder together.\r\n'
        'Settings and Controls are on the title screen and pause menu. Escape pauses the game.\r\n'
        'Progress stays in this browser. Moving the folder or clearing browser data may hide the save.\r\n'
        'This review build contains temporary character art and animation. The optional comic contains spoilers.\r\n'
        'Three.js and helper scripts are included under the MIT license in engine/vendor/THREE-LICENSE.txt.\r\n').encode()
    path=out/'Astra-PC-Stage-13.zip'
    with ZipFile(path,'x') as z:
        for k,v in files.items():
            z.writestr(ZipInfo('ASTRA/'+k),v,compress_type=ZIP_DEFLATED,compresslevel=6)
    with ZipFile(path) as z:
        assert z.testzip() is None and len(z.namelist())==len(files)
        z.extractall(out)
    hashes={k:digest(v) for k,v in files.items()}
    save(out/'package.json',dict(source=manifest['id'],archive=path.name,size=path.stat().st_size,
         sha256=digest(path.read_bytes()),files=hashes))
    verify(out)
    print('Verified',len(files),path.stat().st_size,digest(path.read_bytes()))
    return out

def verify(out):
    pkg=json.loads((out/'package.json').read_bytes())
    assert digest((out/pkg['archive']).read_bytes())==pkg['sha256']
    for name,h in pkg['files'].items():assert digest((out/'ASTRA'/name).read_bytes())==h,name
    return pkg

def profile(out):
    pkg=verify(out)
    folder=Path(tempfile.mkdtemp(prefix='hardware-',dir=out))
    print(folder,flush=True)
    with b.sync_playwright() as pw,pw.chromium.launch(headless=True,args=b.GPU_ARGS) as browser:
        ctx,p,log=b.page(browser,out/'ASTRA','arrival','native')
        report=dict(sha256=pkg['sha256'],os=platform.platform(),version=browser.version,args=b.GPU_ARGS,runs={})
        for label,ticks in [('cold',540),('warm1',5400),('warm2',5400),('warm3',5400)]:
            r=b.sample(p,log,folder,label,ticks)
            assert '3050' in (r['info']['gpu'] or '')
            report['info']=r['info']
            s=report['runs'][label]=summary(r)
            if label!='cold':
                assert len(r['retries'])==1 and any(e[2]=='phase' and e[3]['phase'].startswith('twoKnocks') for e in r['events'])
            s['within']=all(x<=y for x,y in zip(s['full']['ms'],[16.7,18,25])) and not s['excludingEdges']['over50']
            save(folder/'measurements.json',report)
        ctx.close()
    print('Trace complete',folder)
if __name__=='__main__':
    if len(sys.argv)==1: pack()
    else: profile(Path(sys.argv[1]).resolve())
