"""Recreate the Stage 10 build in a fresh folder and record comparison frames."""
from pathlib import Path
import sys,tempfile,zipfile,json,hashlib
sys.dont_write_bytecode=True
HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent/'resident'))
from show import ROOT,sync_playwright,GPU_ARGS,page_for,shot,check,dump
BASE=ROOT/'tmp/presentation'
BASE.mkdir(exist_ok=True,parents=True)
if __name__=='__main__':
    out=Path(tempfile.mkdtemp(prefix='control-',dir=BASE))
    print(out,flush=True)
    with tempfile.TemporaryDirectory(dir=BASE) as temp:
        dst=Path(temp)
        manifest=json.loads((HERE.parent/'exchange/evidence/source.json').read_bytes())
        with zipfile.ZipFile(HERE/'pre-presentation.zip') as z:
            for k,h in manifest['files'].items():
                data=z.read(k) if k in z.namelist() else (ROOT/k).read_bytes()
                check(hashlib.sha256(data).hexdigest()==h,k)
                (dst/k).parent.mkdir(exist_ok=True,parents=True)
                (dst/k).write_bytes(data)
        with sync_playwright() as pw,pw.chromium.launch(headless=True,args=GPU_ARGS) as b:
            for node,frames in [('arrival',[255,863,1740]),('gateFight',[240,271]),('twoKnocks',[59])]:
                ctx,p,log=page_for(b,dst,node,options=dict(motion=True,combatSeed=90741))
                p.wait_for_function('window.act?.port')
                if node=='arrival':
                    p.evaluate('edges=>film.events=edges',json.loads((HERE.parent/'resident/evidence/standard.json').read_bytes())['inputs'])
                for t in frames:
                    state=p.evaluate('t=>film.advance(t)',t)
                    shot(p,out,node+str(t))
                    dump(out/(node+str(t)+'.json'),state)
                check(not any(log.values()),str(log))
                ctx.close()
        print('PASS',manifest['id'])
