"""Verify the local QA 19 evidence. A successful evidence check is not release sign-off."""
import sys,json,hashlib
from matrix import options,load,origin,read,ROOT
from measurements import record
from matrix_check import check
from matrix import build

def verify(out,p):
    if not __debug__:raise RuntimeError('Run Python without -O so test assertions are active')
    sha=origin(p)
    install=load(p['candidate']/'install.json')
    dev=b"const development=new URLSearchParams(location.search).get('dev')==='1';"
    for file,h in install['files'].items():
        if file=='Start here.txt':continue
        assert hashlib.sha256((ROOT/file).read_bytes().replace(dev,b'const development=false;')).hexdigest()==h,file
    print('Verified all extracted files and their development sources.')
    assets=load(p['candidate']/'assets.json')
    assert assets['files']==install['files']
    checks=assets['checks']
    assert checks['release']['disabledConstant'] and not checks['rig']['errors']
    assert all(not t['issues'] for t in checks['browser']['cases'].values())
    neg=load(p['negative']/'negative.json')
    assert neg['production']=='FAIL' and neg['archive']['sha256']==sha
    assert {s['code'] for s in neg['issues']}>={'file-drift','unexpected-content','debug-file','development','placeholder-review'}
    for name in ['pre-release.zip','assets.py','assets-probe.cjs','matrix.py','measurements.py']:
        assert (ROOT/'dev/release'/name).is_file()
    saves=load(p['saves']/'results.json')
    assert all(s['exit']==0 for s in saves['checks']) and len(saves['checks'])==4
    for n,h in saves['runtime'].items():assert hashlib.sha256((ROOT/n).read_bytes()).hexdigest()==h,n
    counts={z['name']:len(z[next(k for k in ['tests','cases','suites'] if k in z)]) for z in saves['checks'][1:]}
    assert counts==dict(node=27,browser=13,regression=10),counts
    tap=(p['candidate']/'focused.tap').read_text(encoding='utf-8-sig')
    assert '# pass 32' in tap and '# fail 0' in tap
    device=load(p['devices']/'devices.json')['cases']
    assertions=[x['passCheck'] for r in device for x in r['checks']]
    assert all(assertions) and len(assertions)==54
    for r in load(p['recovery']/'recovery.json')['cases']:
        assert r['retryMs']['n']==10 and len(r['states'])==16 and not r['trace'] and not r['glWarnings']
        assert not r['errors'] and not r['external'] and all(q['gpuError']==0 for q in r['states'])
    for r in load(p['endings']/'endings.json')['cases']:
        assert r['availability']==dict(Shared=all(r['flags'].values()),Keeper=True,Silence=True)
    build(out,p)
    record(out,p)
    check(out,p)
    coverage=read(out/'matrix.csv')
    warm=[r for r in read(out/'timing.csv') if r['run']!='cold']
    assert len(warm)==12
    misses=[dict(scene=r['scene'],series=r['series'],run=r['run'],p95=r['p95'],over50=r['over50'])
        for r in warm if float(r['p50'])>16.7 or float(r['p95'])>18 or float(r['p99'])>25 or int(r['other_hitches'])]
    verdict={'archive':sha,'release':'HOLD','assetGate':assets['production'],'assetIssues':assets['issues'],
        'verifiedScriptedChapters':sum(r['scripted']=='PASS' for r in coverage),
        'untestedScriptedChapters':sum(r['scripted']=='Not run' for r in coverage),
        'witnessedHumanEndings':[],'physicalPeripheralTests':'unobserved',
        'warmRunsNeedingReview':misses,'saveSuites':counts,'deviceAssertions':len(assertions)}
    (out/'status.json').write_text(json.dumps(verdict,indent=2),encoding='utf8')
    print('Local QA evidence verified. Release HOLD. See status.json for unresolved gates.')
if __name__=='__main__':verify(*options())
