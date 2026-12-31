"""Package-specific regression ledger. Deliberately independent of production approval."""
import json,csv,re,shutil
from pathlib import Path
root=Path(__file__).resolve().parents[2]
base=root/'tmp/beta'
docs=root/'docs/beta'
def read(p):return json.loads(p.read_bytes())
def main():
    sha=read(docs/'package.json')['sha256']
    checks=base/'checksB'
    control=read(checks/'results.json')
    assert control['build']==sha and all(v['status']==0 for v in control['tests'].values())
    rows=[]
    for host in [checks/'site',base/'edge-verify']:
        suite=read(host/'report.json')
        assert len(suite['cases'])==6 and not suite['unexpected404'] and suite['package']==sha
        for t in suite['cases']:
            assert t['pass'] and not t['external']
            rows.append(dict(browser=t['channel'],version=t['version'],case=t['case'],passed=t['pass'],
                induced_failure=t['case'] in ('missing','startup','storage','webgl'),failed_events=len(t['failed']),
                console_errors=len(t['errors']),environment_requests=len(t['environment']),note=t.get('notice','').strip().replace('\n',' ')))
    with (docs/'web.csv').open('w',encoding='utf8',newline='') as f:
        w=csv.DictWriter(f,list(rows[0]));w.writeheader();w.writerows(rows)
    for group,report,key,total in [('graphics','recovery','sha256',3),('endings','endings','build',9),('faults','faults','build',10)]:
        file=checks/group/(report+'.json')
        if not file.exists():file=next((checks/group).glob('*.json'))
        data=read(file)
        assert data[key]==sha and len(data['cases'])==total and all(t['status']=='PASS' for t in data['cases'])
        if group=='graphics':
            for t in data['cases']:assert len(t['latencyMs'])==10 and not t['trace']
    assert read(base/'ultra/ultra.json')['pass'] and read(checks/'after/settings.json')['pass']
    assert read(docs/'integrity.json')['package']==sha
    for suite in ('draws','readyDraws'):
        for level in ('burningPier','oniFight'):
            rows=read(base/suite/(level+'.json'))
            assert len([r for r in rows if r['step']>0])==(1 if suite=='draws' else 0)
    tests={name:len([s for s in (checks/(name+'.log')).read_text('utf8').splitlines() if 'PASS' in s]) for name in ('devices','saves')}
    for path,name in [(base/'display-retest.log','display'),(checks/'node.log','node')]:
        tests[name]=int(re.search(r'# pass (\d+)',path.read_text('utf8')).group(1))
    assert tests=={'devices':6,'saves':13,'node':59,'display':3}
    folder=base/'retested/fresh'
    records=read(folder/'results.json')
    summary=read(folder/'verification.json')
    assert summary['build']==sha and summary['pass'] and summary['runs']==18 and summary['nodes']==50
    for c in records['cases']:
        assert c['pass'] and c['reload'] and c['http']['local'] and not c['http']['failures']
    for f in ('routes.csv','chapters.csv'):shutil.copyfile(folder/f,docs/f)
    upgraded=read(base/'retested/upgraded/continuity.json')
    assert upgraded['build']==sha and len(upgraded['cases'])==9
    assert all(c['status']=='PASS' and c['reloaded'] and not c['retries'] for c in upgraded['cases'])
    result=dict(package=sha,tests=tests,upgrades=upgraded['cases'],campaign=summary,
        requests=sum(c['http']['local'] for c in records['cases']),human_runs=0)
    (docs/'regressions.json').write_text(json.dumps(result,indent=1))
    print('Verified',tests,'18 campaigns, 9 upgrades, 9 decisions, 10 fault cases, 12 browser scenarios')
if __name__=='__main__':main()
