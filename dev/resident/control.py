"""Restore Stage 08 in temp. Walk exactly the same inputs from Hurry to the shrine."""
import sys,zipfile,hashlib
sys.dont_write_bytecode=True
from show import *
out=Path(tempfile.mkdtemp(prefix='before-',dir=BASE))
print(out,flush=True)
control=json.loads((HERE.parent/'coast/evidence/source.json').read_text())
tape=json.loads((Path(sys.argv[1])/'standard.json').read_text())
with tempfile.TemporaryDirectory(dir=BASE) as tmp:
    game=Path(tmp)/'control'
    with zipfile.ZipFile(HERE/'pre-resident.zip') as z:
        for key,value in control['files'].items():
            data=z.read(key) if key in z.namelist() else (ROOT/key).read_bytes()
            check(hashlib.sha256(data).hexdigest()==value,'unexpected change '+key)
            dst=game/key;dst.parent.mkdir(parents=True,exist_ok=True);dst.write_bytes(data)
    with sync_playwright() as pw,pw.chromium.launch(headless=True,args=GPU_ARGS) as b:
        ctx,p,log=page_for(b,game,'lamp')
        p.wait_for_function('!!window.act',timeout=60000)
        p.evaluate('e=>{film.events=e}',tape['inputs'])
        views={}
        for t in [16,304,664,892,1140,1256,1398,1554,1768]:
            data=p.evaluate("""n=>{const start=film.at,result=film.advance(n,false);
                act.present((film.at-start)/60,1);
                return {...result,camera:act.world.camera.position.toArray(),fov:act.world.camera.fov};}""",t)
            views[t]=data
            shot(p,out,'before-'+str(t))
        dump(out/'before.json',dict(source=control['id'],views=views,log=log))
        check(not any(log.values()),'control log')
        print('PASS',len(views),flush=True)
        ctx.close()
