"""Reconstruct the previous build or create and play the last two chapters from a clean offline ZIP."""
from pathlib import Path
from zipfile import ZipFile,ZIP_DEFLATED
from hashlib import sha256
import sys,tempfile,json,subprocess
HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]
BASE=ROOT/'tmp/tide'
BASE.mkdir(exist_ok=True,parents=True)

def rollback(out):
    with ZipFile(HERE/'pre-tide.zip') as z:
        files=json.loads(z.read('hashes.json'))
        for name in files:
            dest=(out/'before'/name).resolve()
            assert dest.is_relative_to(out/'before')
            data=z.read(name) if name in z.namelist() else (ROOT/name).read_bytes()
            assert sha256(data).hexdigest()==files[name],name
            dest.parent.mkdir(parents=True,exist_ok=True)
            dest.write_bytes(data)
        for name in z.namelist():
            if name.startswith(('dev/','docs/')):
                f=(out/'previous'/name).resolve()
                assert f.is_relative_to(out/'previous')
                f.parent.mkdir(parents=True,exist_ok=True)
                f.write_bytes(z.read(name))
    print('Verified previous runtime',len(files),flush=True)

def package(out):
    paths=['index.html','style.css','engine/vendor/THREE-LICENSE.txt','output/pdf/Astra-The-Bell-of-Two-Shores-Comic.pdf']
    for folder,glob in [('engine','*.js'),('assets/animations','*.js'),('assets/audio','*.js'),('assets/panels','*.webp'),('assets/scenes','*.webp')]:
        paths.extend(f.relative_to(ROOT).as_posix() for f in (ROOT/folder).rglob(glob))
    raw={name:(ROOT/name).read_bytes() for name in sorted(paths)}
    flag=b"const development=new URLSearchParams(location.search).get('dev')==='1';"
    assert raw['engine/app.js'].count(flag)==1
    raw['engine/app.js']=raw['engine/app.js'].replace(flag,b'const development=false;')
    raw['Start here.txt']=(
        'ASTRA / The Bell of Two Shores / Chapters V and VI review build\r\n\r\n'
        'Extract the whole ASTRA folder. Open index.html in a WebGL-enabled browser. Select Play.\r\n'
        'Controls and Settings appear on the title and pause menus. Escape pauses.\r\n'
        'Use Saves to export a copy before moving to a different folder or profile.\r\n'
        'This development build includes temporary characters and animation. No network or account required.\r\n'
    ).encode('utf8')
    archive=out/'Astra-PC-Stage-18.zip'
    with ZipFile(archive,'x',compression=ZIP_DEFLATED,compresslevel=6) as z:
        for name,data in raw.items():z.writestr('ASTRA/'+name,data)
    with ZipFile(archive) as z:
        assert z.testzip() is None and len(z.namelist())==len(raw)
        for name,data in raw.items():
            dest=out/'game'/name
            dest.parent.mkdir(parents=True,exist_ok=True)
            dest.write_bytes(z.read('ASTRA/'+name))
            assert dest.read_bytes()==data
    return dict(files={name:sha256(data).hexdigest() for name,data in raw.items()},
                sha256=sha256(archive.read_bytes()).hexdigest(),size=archive.stat().st_size)

def trial(out):
    # One chapter entry in a disposable tab. Never reads the player's local storage.
    import shutil
    dest=out/'chapter'
    shutil.copytree(out/'game',dest)
    app=dest/'engine/app.js'
    source=app.read_text(encoding='utf8')
    find='AstraSave.open({defaults:'
    assert source.count(find)==1
    app.write_text("""(()=>{
      const prefix='astra-tide-trial-',memory=new Map();
      const tab=window.tideTrial={
        getItem(k){try{return sessionStorage.getItem(prefix+k)??memory.get(k)??null}catch{return memory.get(k)??null}},
        setItem(k,v){try{sessionStorage.setItem(prefix+k,v)}catch{memory.set(k,v)}},
        removeItem(k){try{sessionStorage.removeItem(prefix+k)}catch{}memory.delete(k)}
      };
      const k=AstraSave.keys;
      if(!tab.getItem(k.primary))tab.setItem(k.story,JSON.stringify({
        cursor:'lowTide',choices:{crews:true,testimony:true},seen:{5:{crews:true,testimony:true}},endings:[],record:{kills:0,parries:0,retries:0}
      }));
    })();
    """+source.replace(find,'AstraSave.open({storage:window.tideTrial,defaults:'),encoding='utf8')

def main():
    out=Path(tempfile.mkdtemp(dir=BASE,prefix='package-'))
    print(out,flush=True)
    rollback(out)
    if sys.argv[1:]==['--rollback']:return
    assert not sys.argv[1:]
    info=package(out)
    trial(out)
    subprocess.run(['node','dev/tide/route.cjs',str(out)],cwd=ROOT,check=True)
    from review import play
    info.update(play(out))
    (out/'package.json').write_text(json.dumps(info,indent=2,ensure_ascii=False),encoding='utf8')
    print('PASS offline package',info['size'],info['sha256'],flush=True)
if __name__=='__main__':main()
