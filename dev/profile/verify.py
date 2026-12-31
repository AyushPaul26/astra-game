"""Verify evidence and evaluate budgets separately. Failing the budget is a result."""
from report import E,BASE,HERE,ROOT,read,write
import hashlib
from zipfile import ZipFile
ref=read(HERE.parent/'presentation/evidence/source.json')
ids=set()
proof=[]
for name in read(E/'runs.json'):
    build,id,preset,_=name.split('-')
    data=read(E/(name+'.json'))
    source=read(BASE/name/'source.json')
    if build=='control':assert source['id']==ref['id']
    else:
        ids.add(source['id'])
        differences=[k for k,h in source['files'].items() if hashlib.sha256((ROOT/k).read_bytes()).hexdigest()!=h]
        with ZipFile(HERE/'timed.zip') as z,ZipFile(HERE/'before-shot.zip') as s:
            for k in differences:
                saved=s if k in s.namelist() else z
                assert k in saved.namelist() and hashlib.sha256(saved.read(k)).hexdigest()==source['files'][k],k
        if differences:print('Earlier timing fixture. Current changes',differences)
        if build=='primed':assert not differences
    assert len(data['samples'])==5
    assert data['webgl']['output']==[1920,1080] and data['webgl']['dpr']==1
    assert 'RTX 3050 A Laptop GPU' in data['webgl']['gpu'] and 'D3D11' in data['webgl']['gpu']
    assert data['webgl']['timer']=='EXT_disjoint_timer_query_webgl2'
    pixels={'high':[1580,889],'performance':[1152,648],'native':[1920,1080]}[preset]
    record=dict(folder=name,internal=pixels,budgets=[],route=[],signals=[])
    for k,r in data['samples'].items():
        raw=BASE/name/(k+'.json.gz')
        assert hashlib.sha256(raw.read_bytes()).hexdigest()==r['sha256']
        assert [r['finish'][x] for x in ('w','h')]==pixels
        assert not any(r['issues'].values()),r['issues']
        if preset=='performance':assert r['passes']['reflect'][0]==r['entryPasses']['reflect'][0]==0
        if k=='retries':
            assert len(r['resources'])>=11
            record['matchedRetries']=[x[:3] for x in r['resources'][:11]]
            record['flatCounts']=len(set(map(tuple,record['matchedRetries'])))==1
            continue
        if k=='cold':continue
        assert r['ticks']>=5400 and r['full']['elapsed']>=90
        orbit=[e[0] for e in r['steps'] if e[1]=='quick orbit']
        phases=[e[2]['phase'] for e in r['steps'] if e[1]=='phase']
        if id=='arrival':
            assert orbit==[4550] and len(r['retryLoads'])==1
            assert phases==['arrival','lamp','bellRings','gateFight/1','gateFight/2','twoKnocks/2','twoKnocks']
            assert r['finish']['kills']==5
            if preset=='native':
                trace=read(raw)
                cues=[[t,v] for _,t,kind,v in trace['events'] if kind=='sound' and v in ('bell','loose','knock','scrape')]
                assert [x[1] for x in cues]==['bell','loose','knock','knock','scrape'],cues
                shot=next(x for x in trace['rows'] if x['step']<=cues[1][0]<x['step']+x['ticks'])
                record['signals'].append(dict(run=k,cues=cues,shot={key:shot[key] for key in ['step','dt','draw','links','gpu']}))
                if build=='primed':assert shot['links']==0
        else:
            assert len(orbit)==10 and len(r['retryLoads'])==9 and r['finish']['phase']=='burningPier'
        record['route'].append(dict(run=k,ticks=r['ticks'],orbits=orbit,inputs=r['inputs'],phases=phases))
        p50,p95,p99,top=r['full']['ms']
        budget=dict(run=k,median=p50<=16.7,p95=p95<=18,p99=p99<=25,
            gameplayOver50=r['excludingEdges']['over50'],allOver50=r['full']['over50'])
        record['budgets'].append(budget)
    print(name,record['flatCounts'],[(r['p95'],r['p99'],r['gameplayOver50']) for r in record['budgets']])
    proof.append(record)
assert len(ids)<=2 and len(ids)>=1
write(E/'verification.json',proof)
