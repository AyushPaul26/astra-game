"""Run Stage 14 from the project root. All test output stays in new temporary directories."""
from pathlib import Path
from hashlib import sha256
import json, os, platform, re, subprocess, sys, tempfile

HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]
base=ROOT/'tmp/saves'
base.mkdir(parents=True,exist_ok=True)
out=Path(tempfile.mkdtemp(dir=base,prefix='checks-'))
print(out,flush=True)
report={'python':platform.python_version(),'node':subprocess.check_output(['node','-v'],text=True).strip(),
        'runtime':{},'checks':[]}
for name in ['index.html','style.css','engine/story.js','engine/save.js','engine/app.js','engine/port.js',
             'engine/arena.js','engine/controls.js','engine/vendor/three.min.js']:
    report['runtime'][name]=sha256((ROOT/name).read_bytes()).hexdigest()
def run(name,*args):
    cmd=[sys.executable if args[0]=='python' else args[0],*args[1:]]
    done=subprocess.run(cmd,cwd=ROOT,env={**os.environ,'PYTHONUTF8':'1'},encoding='utf8',
                        errors='replace',stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
    log=done.stdout.replace(str(ROOT),'[root]')
    (out/(name+'.txt')).write_text(log,encoding='utf8')
    result=dict(name=name,command=' '.join(args),exit=done.returncode)
    if name=='node':
        result['tests']=[line[3:] for line in log.splitlines() if line.startswith('ok ')]
        result['observations']=[line[2:] for line in log.splitlines() if line.startswith('# ') and
                                re.search('legal|boundaries|fatal blow',line)]
    if name=='browser':
        result['runtime']=next((line for line in log.splitlines() if line.startswith('Chromium')),None)
        path=Path(done.stdout.splitlines()[0])/'browser.json'
        if path.is_file():result['cases']=json.loads(path.read_bytes())
    if name=='regression':
        path=Path(done.stdout.splitlines()[0])/'checks.json'
        if path.is_file():
            result['suites']=[dict(node=r['node'],exit=r['exit']) for r in json.loads(path.read_bytes())]
    report['checks'].append(result)
    print(name,'exit',done.returncode,log.strip()[-(1800 if done.returncode else 156):],flush=True)
    (out/'results.json').write_text(json.dumps(report,indent=2,ensure_ascii=False)+'\n',encoding='utf8')

run('control','python','-B','dev/saves/control.py')
run('node','node','--test','--test-reporter=tap','dev/saves/storage.cjs','dev/saves/routes.cjs','dev/saves/port.cjs')
run('browser','python','-Bu','dev/saves/browser.py')
run('regression','python','-Bu','dev/slice/check.py')
sys.exit(any(r['exit'] for r in report['checks']))
