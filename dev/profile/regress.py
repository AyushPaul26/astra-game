"""Offline regression set. Run outside the timed GPU series."""
import subprocess,sys,json
from pathlib import Path
HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]
result=[]
def run(args):
    p=subprocess.run(['node',*args],cwd=ROOT,capture_output=True,encoding='utf8',errors='replace')
    text=(p.stdout+p.stderr).replace(str(ROOT),'[project]').strip()
    print(args,p.returncode,text[-170:],flush=True)
    result.append(dict(node=args,exit=p.returncode,log=text))
for file in ['actors','arena','app','world','shore']:run(['--check',f'engine/{file}.js'])
for file in ['profile/check','presentation/actions','exchange/check','resident/route','combat/run']:run([f'dev/{file}.cjs'])
(HERE/'evidence/regression.json').write_text(json.dumps(result,indent=2,ensure_ascii=False)+'\n',encoding='utf8')
sys.exit(any(r['exit'] for r in result))
