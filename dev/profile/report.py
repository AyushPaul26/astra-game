"""Summarise the raw, untrimmed offline renderer captures. Python 3, standard library."""
import sys, json, math, gzip, hashlib, statistics
from pathlib import Path

HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]
BASE=ROOT/'tmp/profile'
E=HERE/'evidence'
E.mkdir(exist_ok=True)

def read(f):
    return json.loads(gzip.decompress(f.read_bytes()) if f.suffix=='.gz' else f.read_bytes())
def write(f,d):
    f.write_text(json.dumps(d,ensure_ascii=False,indent=1)+'\n',encoding='utf8')
def q(values):
    s=sorted(x for x in values if x is not None)
    if not s:return None
    return [round(s[math.ceil(len(s)*p)-1],3) for p in (.5,.95,.99,1)]
def intervals(rows):
    a=[v['ms'] for v in rows]
    return dict(n=len(a),ms=q(a),over33=sum(t>33.30001 for t in a),over50=sum(t>50.00001 for t in a),
                elapsed=round(sum(a)*.001,3),gpu=q(v['gpu'] for v in rows),validGPU=sum(v['gpu']!=None for v in rows))
def passes(rows):
    return {key:[sum(x[key+'N'] for x in rows),sum(x[key+'Calls'] for x in rows),sum(x[key+'Tris'] for x in rows),
                 q(x[key] for x in rows if x[key+'N'])] for key in ('main','reflect','shadow')}
def summary(r):
    assert not r['fail'] and not r['hidden'] and not r['log']['pageerror'],(r['label'],r['fail'],r['log'])
    rows=r['rows']
    frames=[v.copy() for v in rows if v['mainN']]
    assert frames and r['rendered']==len(frames)
    assert all(v['mainN']==1 and v['calls']==sum(v[k+'Calls'] for k in ('main','reflect','shadow')) and
               v['tris']==sum(v[k+'Tris'] for k in ('main','reflect','shadow')) for v in frames)
    # Adjacent draws, not synthetic 1/60 ticks or zero-delta callbacks.
    # The next rAF boundary closes the last interval.
    end=rows[-1]['start']+rows[-1]['dt']
    for i,x in enumerate(frames):
        x['ms']=(frames[i+1]['start'] if i+1<len(frames) else end)-x['start']
        x['at']=x['start']-frames[0]['start']
        x['edge']='retry' if x.get('retry') else 'entry' if not i or frames[i-1].get('retry') else ''
    first90=[v for v in frames if v['at']<90000]
    live=[v for v in frames if not v['edge']]
    stalls=[{key:round(v[key],3) if isinstance(v[key],float) else v[key]
        for key in ('at','step','phase','edge','ms','cpu','sim','pose','draw','main','reflect','shadow','links','uploads','gpu','calls')}
        for v in frames if v['ms']>50.00001]
    costs=['cpu','draw','sim','pose','input','sound','ui','main','reflect','shadow','compile','upload','calls','tris','programs','textures','geos']
    if r.get('extended'):costs+=['hero','attachment','blend','spawn']
    def bucket(vs):
        return [len(vs),*[q(x[k] for x in vs) for k in ('ms','draw','gpu','calls')]]
    snap=lambda s:[s[k] for k in ('textures','geos','programs','usedHeap')]
    loads=[v['passes'] for v in r['loads']]
    res=dict(full=intervals(frames),first90=intervals(first90),excludingEdges=intervals(live),
        callbacks=len(rows),ticks=r['step'],durationToStop=round(r['final']['ms'],2),inputs=r['inputs'],
        first=round(r['loads'][0]['fromClick'],2),enter=round(r['loads'][0]['enter'],2),
        initialDraw=round(loads[0]['draw'],2),retryLoads=[round(v['fromClick'],2) for v in r['loads'][1:]],
        passes=passes(frames),entryPasses=passes(loads),rawRAF=q(x.get('rafDelta') for x in rows),
        shaderCalls=[sum(v[2]==k for v in r['shader']) for k in ('compileShader','linkProgram')],
        glCompileLinkMs=round(sum(v[3] for v in r['shader']),3),assetEntries=len(r['assets']),
        gpuInvalid=r['invalid'],gpuPending=r['unresolved'],finish=r['final'],
        sub={k:q(v[k] for v in frames) for k in costs},stalls=stalls,
        phase={ph:intervals([x for x in frames if x['phase']==ph]) for ph in dict.fromkeys(x['phase'] for x in frames)},
        byThird=[bucket([v for v in live if v['mod3']==i]) for i in range(3)],
        byMirror=[bucket([v for v in live if bool(v['reflectN'])==x]) for x in (False,True)],
        byShadow=[bucket([v for v in live if bool(v['shadowN'])==x]) for x in (False,True)],
        waveSamples=[[j,q(v['sim'] for v in frames if v['step']<=j<v['step']+v['ticks'])] for j in [2757,3323]],
        resources=[snap(v) for v in r['retries']]+[snap(r['final'])],
        steps=[v[1:] for v in r['events'] if v[2] in ('phase','quick orbit')],issues=r['log'])
    return res
def fmt(stats):
    p=stats['ms']
    return ' | '.join(map(str,[stats['n'],*p[:3],stats['over33'],stats['over50'],p[3]]))
def collect(d):
    src=read(d/'source.json')
    run=dict(build=src['id'],runtime=read(d/'runtime.json'),relative=str(d.relative_to(ROOT).as_posix()),samples={})
    for label in ('cold','warm1','warm2','warm3','retries'):
        f=d/(label+'.json.gz')
        if not f.exists():continue
        r=read(f)
        if not run.get('webgl'):run['webgl']=r['info']
        s=summary(r)
        s.update(sha256=hashlib.sha256(f.read_bytes()).hexdigest(),pre=r['pre'],post=r['post'])
        run['samples'][label]=s
        print(d.name,label,fmt(s['full']),s['excludingEdges']['over50'],'GPU',s['full']['gpu'],'load',s['first'],flush=True)
        if label=='retries':print('resources',s['resources'][0],s['resources'][-1])
    write(E/(d.name+'.json'),run)
    return run
def title_for(name):
    build,id,quality,_=name.split('-')
    room='Chapter I' if id=='arrival' else 'Burning Pier'
    preset='Stage 11 High' if build=='control' else quality.title()
    if build=='primed':preset+=' · primed'
    return f'{room} · {preset}'
def tables(runs):
    lines=['# Renderer traces','',
        'Intervals in ms, nearest rank. The full route includes entry and retry stalls. Each cold sample begins after the first submission. The first load is reported separately. GPU values use only completed elapsed queries.','']
    for key,title in [('full','Full replay'),('first90','First 90 wall seconds'),('excludingEdges','Gameplay sensitivity check')]:
        lines+=['## '+title,'','| Scene and build | Run | Frames | p50 | p95 | p99 | >33.3 | >50 | Max | GPU p50 / p95 | Load ms |',
            '|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|']
        for run in runs:
            name=run['relative'].split('/')[-1]
            label=title_for(name)
            for k,r in run['samples'].items():
                if (key=='first90' and not k.startswith('warm')) or k=='retries':continue
                s=r[key]
                gpu=' / '.join(map(str,s['gpu'][:2])) if s['gpu'] else 'unknown'
                lines+=[f"| [{label}](../dev/profile/evidence/{name}.json) | {k} | {fmt(s)} | {gpu} | {r['first']} |"]
        lines+=['']
    lines+=['## Submission totals and CPU timings','',
            'Each pass cell gives pass count, draw calls in total and p95 CPU submission time when active. Frame timing excludes the entry render, which is accounted for in its own column. Full details and all stalls above 50 ms are in the linked data.','',
            '| Scene and build | Run | Main | Shadow | Reflection | Entry draws | Simulation p95 | Pose p95 | UI p95 | Retry loads p50 / max |',
            '|---|---|---|---|---|---:|---:|---:|---:|---|']
    for run in runs:
        name=run['relative'].split('/')[-1]
        label=title_for(name)
        for k,r in run['samples'].items():
            if k=='retries':continue
            def count(x):return f'{x[0]} / {x[1]} / {x[3][1]}' if x[0] else 'off'
            totals=' | '.join(count(r['passes'][key]) for key in ['main','shadow','reflect'])
            e=sum(x[1] for x in r['entryPasses'].values())
            sub=' | '.join(map(str,[r['sub'][x][1] for x in ['sim','pose','ui']]))
            t=q(r['retryLoads'])
            times=f'{t[0]} / {t[-1]}' if t else '—'
            lines+=[f'| {label} | {k} | {totals} | {e} | {sub} | {times} |']
    (ROOT/'docs/renderer-tables.md').write_text('\n'.join(lines)+'\n',encoding='utf8')
if __name__=='__main__':
    names=sys.argv[1:]
    if not names:names=read(E/'runs.json')
    runs=[collect(BASE/n) for n in names]
    if len(runs)>=4 and all(len(d['samples'])==5 for d in runs):
        tables(runs)
        write(E/'runs.json',names)
