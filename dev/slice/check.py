"""Read-only save/CPU checks. All variable output goes to fresh development directories."""
import subprocess,sys,json,tempfile
from pathlib import Path
HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]
base=ROOT/'tmp/slice'
base.mkdir(exist_ok=True)
folder=Path(tempfile.mkdtemp(dir=base,prefix='checks-'))
print(folder,flush=True)
results=[]
def run(*args):
    p=subprocess.run(['node',*args],cwd=ROOT,capture_output=True,encoding='utf8',errors='replace')
    text=(p.stdout+p.stderr).replace(str(ROOT),'[project]').strip()
    print(*args,'exit',p.returncode,text[-110:],flush=True)
    results.append(dict(node=args,exit=p.returncode,log=text))
    (folder/'checks.json').write_text(json.dumps(results,indent=2,ensure_ascii=False)+'\n',encoding='utf8')
for file in ['engine/arena.js','engine/port.js','engine/app.js','dev/slice/live.js']:
    run('--check',file)
for file in ['slice/checkpoint-review/check','slice/checkpoint-review/cases','presentation/actions','resident/route','exchange/check','combat/run']:
    run('dev/'+file+'.cjs')
sys.exit(any(r['exit'] for r in results))
