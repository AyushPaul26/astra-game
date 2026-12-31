"""Check fail-closed behavior of the real audit in an isolated, intentionally bad copy."""
import shutil,subprocess,sys
from matrix import Path,ROOT,HERE,origin,load

def check(game,out):
    build=origin({'candidate':game.parent})
    # No code is added. Reintroduce a development path using the repository's own data.
    out.mkdir(parents=True)
    dst=out/'game'
    shutil.copytree(game,dst)
    shutil.copyfile(game.parent/'install.json',out/'install.json')
    (dst/'assets/models').mkdir()
    model=next((ROOT/'assets/models').rglob('reed-test.glb'))
    shutil.copyfile(model,dst/'assets/models/reed-test.glb')
    f=dst/'engine/app.js'
    assert f.read_bytes().count(b'const development=false;')==1
    f.write_bytes(f.read_bytes().replace(b'const development=false;',b'const development=true;'))
    with (dst/'index.html').open('ab') as file:file.write(b'\n<!-- TODO placeholder -->\n')
    report=out/'negative.json'
    command=[sys.executable,'-Bu',str(HERE/'assets.py'),str(dst),'--report',str(report)]
    proc=subprocess.run(command,capture_output=True)
    assert proc.returncode==1 and report.exists(),proc.stderr[-500:]
    record=load(report)
    assert record['production']=='FAIL'
    codes={i['code'] for i in record['issues']}
    assert codes.issuperset({'file-drift','unexpected-content','debug-file','development','placeholder-review'}),codes
    assert any('index.html' in i['detail'] and i['code']=='placeholder-review' for i in record['issues'])
    assert any('reed-test.glb' in i['detail'] and i['code']=='debug-file' for i in record['issues'])
    assert origin({'candidate':game.parent})==build
    print('PASS negative test only. Audit exited 1 and identified the proxy, dev switch, placeholder and drift.')
if __name__=='__main__':check(*(Path(x).resolve() for x in sys.argv[1:]))
