"""Sequential checks with isolated profiles, shipping extraction and retained QA tools."""
from pathlib import Path
import subprocess,os,json,sys
root=Path(__file__).resolve().parents[2]
def check(out,names,install):
    out.mkdir(parents=True,exist_ok=True)
    receipt=Path(install)
    game=receipt.parent/'game'
    result={'build':json.loads(receipt.read_bytes())['sha256'],'tests':{}}
    def run(name,*cmd):
        if names and name not in names:return
        log=out/(name+'.log')
        with log.open('x',encoding='utf8') as f:
            print(name,flush=True)
            r=subprocess.run(cmd,stdout=f,stderr=subprocess.STDOUT,cwd=root,env={**os.environ,
                'PYTHONUTF8':'1','ASTRA_GAME':str(game.resolve())})
        result['tests'][name]=dict(status=r.returncode,command=subprocess.list2cmdline(list(map(str,cmd))))
        print(name,r.returncode,flush=True)
        (out/'results.json').write_text(json.dumps(result,indent=2))
    py=[sys.executable,'-Bu']
    run('web',*py,'dev/beta/web.py','dist/astra-web',out/'site',receipt,'chrome','firefox')
    run('old',*py,'dev/beta/graphics.py','tmp/release/patch3/game',out/'before','--legacy')
    run('display',*py,'dev/beta/graphics.py','dist/astra-web',out/'after')
    run('node','node','--test','--test-reporter=tap','dev/release/upgrade.cjs','dev/release/devices-bindings.cjs',
       'dev/tide/steps.cjs','dev/tide/cast.cjs','dev/tide/summit.cjs','dev/tide/oath.cjs',
       'dev/saves/storage.cjs','dev/saves/routes.cjs','dev/saves/port.cjs')
    run('recovery',*py,'dev/release/recovery.py',game,out/'graphics','oniFight','burningPier','gateFight','--trace-gl')
    run('faults',*py,'dev/release/faults.py',game,out/'faults')
    run('endings',*py,'dev/release/endings.py',game,out/'endings')
    run('devices',*py,'dev/release/devices.py',game)
    run('saves',*py,'dev/saves/browser.py')
    return not result['tests'] or any(q['status'] for q in result['tests'].values())
if __name__=='__main__':sys.exit(check(Path(sys.argv[1]),sys.argv[2:],os.getenv('ASTRA_RECEIPT','tmp/beta/revision/install.json')))
