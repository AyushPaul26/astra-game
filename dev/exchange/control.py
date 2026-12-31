"""Rebuild verified 09 and take hands-off reference frames at the gate."""
from pathlib import Path
import sys,zipfile,hashlib
sys.dont_write_bytecode=True
HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent/'resident'))
from show import ROOT,Path,page_for,shot,dump,check,sync_playwright,GPU_ARGS
import tempfile,json
base=ROOT/'tmp/exchange-runs'
base.mkdir(exist_ok=True,parents=True)
out=Path(tempfile.mkdtemp(dir=base,prefix='control-'))
print(out,flush=True)
control=json.loads((HERE.parent/'resident/evidence/source.json').read_text())
with tempfile.TemporaryDirectory(dir=base) as work:
    dest=Path(work)/'before'
    with zipfile.ZipFile(HERE/'pre-exchange.zip') as z:
        for name,h in control['files'].items():
            data=z.read(name) if name in z.namelist() else (ROOT/name).read_bytes()
            check(hashlib.sha256(data).hexdigest()==h,name)
            dst=dest/name
            dst.parent.mkdir(exist_ok=True,parents=True)
            dst.write_bytes(data)
    with sync_playwright() as pw,pw.chromium.launch(headless=True,args=GPU_ARGS) as b:
        ctx,p,log=page_for(b,dest,'gateFight',options={'motion':True})
        p.wait_for_function('window.act?.port')
        views=[]
        for t in [120,160,190,210,228,244,260,280,310,340]:
            d=p.evaluate("""t=>{const r=film.advance(t);r.phase=act.foes.map(e=>[e.type,e.mode,e.timer]);return r}""",t)
            print(t,d['hp'],d['phase'],flush=True)
            views.append(d)
            shot(p,out,'before-'+str(t))
        dump(out/'before.json',dict(source=control['id'],log=log,views=views))
        check(not any(log.values()),str(log))
        ctx.close()
