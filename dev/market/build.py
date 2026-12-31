"""Offline player build and rollback. Does not modify the installed game or any save."""
from pathlib import Path
from hashlib import sha256
from zipfile import ZipFile, ZIP_DEFLATED
import tempfile,sys,subprocess,json
HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]
BASE=ROOT/'tmp/market'
BASE.mkdir(exist_ok=True,parents=True)

def control():
    out=Path(tempfile.mkdtemp(dir=BASE,prefix='pre-market-'))
    with ZipFile(HERE/'pre-market.zip') as z:
        source=json.loads(z.read('hashes.json'))
        for name,digest in source.items():
            target=(out/'game'/name).resolve()
            assert target.is_relative_to(out/'game')
            data=z.read(name) if name in z.namelist() else (ROOT/name).read_bytes()
            if name in ('engine/places.js','engine/audio.js') and sha256(data).hexdigest()!=digest:
                with ZipFile(ROOT/'dev/hall/pre-hall.zip') as hall:data=hall.read(name)
            assert sha256(data).hexdigest()==digest,name
            target.parent.mkdir(parents=True,exist_ok=True)
            target.write_bytes(data)
        for old in ('docs/production.md','dev/combat/run.cjs','dev/saves/control.py'):
            f=out/'previous'/old
            f.parent.mkdir(parents=True,exist_ok=True)
            f.write_bytes(z.read(old))
    print('Verified rollback',len(source),out/'game')

def build():
    from browser import sync_playwright,test
    out=Path(tempfile.mkdtemp(dir=BASE,prefix='package-'))
    print(out,flush=True)
    paths=['index.html','style.css','engine/vendor/THREE-LICENSE.txt','output/pdf/Astra-The-Bell-of-Two-Shores-Comic.pdf']
    for folder,glob in [('engine','*.js'),('assets/animations','*.js'),('assets/audio','*.js'),('assets/panels','*.webp'),('assets/scenes','*.webp')]:
        paths.extend(f.relative_to(ROOT).as_posix() for f in (ROOT/folder).rglob(glob))
    raw={name:(ROOT/name).read_bytes() for name in sorted(paths)}
    flag=b"const development=new URLSearchParams(location.search).get('dev')==='1';"
    assert raw['engine/app.js'].count(flag)==1
    raw['engine/app.js']=raw['engine/app.js'].replace(flag,b'const development=false;')
    raw['Start here.txt']=(
        'ASTRA / The Bell of Two Shores / Chapter III review build\r\n\r\n'
        'Extract the entire ASTRA folder. Open index.html in a WebGL-enabled browser. Select Play.\r\n'
        'Controls and Settings are on the title and pause menus. Escape pauses.\r\n'
        'Your game is local to this browser profile. Use Saves to export before moving the game.\r\n'
        'In the flooded market, use E near a passenger or object. Away from stations, E opens notes.\r\n'
        'This development build contains temporary characters and animation. No account or network is required.\r\n'
    ).encode('utf8')
    archive=out/'Astra-PC-Stage-16.zip'
    with ZipFile(archive,'x',compression=ZIP_DEFLATED,compresslevel=6) as z:
        for name,data in raw.items():z.writestr('ASTRA/'+name,data)
    with ZipFile(archive) as z:
        assert z.testzip() is None
        for name,data in raw.items():
            member='ASTRA/'+name
            assert z.read(member)==data
            target=out/'game'/name
            target.parent.mkdir(exist_ok=True,parents=True)
            target.write_bytes(z.read(member))
    subprocess.run(['node','dev/market/route.cjs',str(out/'input.json')],cwd=ROOT,check=True)
    tape=json.loads((out/'input.json').read_bytes())[0]
    with sync_playwright() as pw:
        b=pw.chromium.launch(headless=True,args=['--use-angle=d3d11','--force-high-performance-gpu'])
        errors=[]
        for new in (True,False):
            ctx=b.new_context(offline=True,viewport={'width':1280,'height':720})
            p=ctx.new_page()
            p.on('pageerror',lambda e:errors.append(str(e)))
            p.on('console',lambda m:errors.append(m.text) if m.type=='error' or 'Kitchen unavailable' in m.text else None)
            if new:
                p.goto((out/'game/index.html').as_uri())
                assert p.text_content('#play span')=='Play'
                p.click('#play')
                assert p.text_content('#scene-title')=='The last place'
            else:final=test(p,out,tape)
            ctx.close()
        b.close()
    assert not errors,errors
    evidence={'files':{name:sha256(data).hexdigest() for name,data in raw.items()},
              'size':archive.stat().st_size,'sha256':sha256(archive.read_bytes()).hexdigest(),
              'errors':errors,'final':final,'start':'opening'}
    (out/'package.json').write_text(json.dumps(evidence,indent=2))
    print('Verified offline extraction',len(raw),evidence['size'],evidence['sha256'],archive,flush=True)

if __name__=='__main__':
    if sys.argv[1:]==['--rollback']:control()
    elif not sys.argv[1:]:build()
    else:raise SystemExit('Run with --rollback to reconstruct the prior build, or without options to package.')
