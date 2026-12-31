"""Summarize actual timing captures without dropping hitches or estimating human times."""
import gzip,json
from pathlib import Path
from matrix import options,origin,output,link,load
from soak import metrics

def spans(rows,get):
    values=[get(x) for x in rows]
    return min(values),max(values)
def rangeStr(rows,get):return '–'.join(map(str,spans(rows,get)))
def interval(out,series,scene,report,folder):
    path=folder/scene/report['file']
    raw=json.loads(gzip.decompress(path.read_bytes()))
    assert not any(raw['log'][k] for k in ['error','pageerror','external','failed'])
    assert not raw['fail'] and not raw['hidden'] and raw['info']['timer']=='EXT_disjoint_timer_query_webgl2'
    assert 'RTX 3050 A' in raw['info']['gpu'] and report['output']==[1920,1080] and report['internal']==[1152,648]
    cold=raw['label']=='cold'
    assert raw['step']>=(540 if cold else 5400)
    if not cold:
        if scene=='arrival':
            assert report['phase'][:6]==['arrival','lamp','bellRings','gateFight/1','gateFight/2','twoKnocks/2']
            assert report['restarts']==1
        else:assert report['restarts']==(9 if scene=='burningPier' else 7)
    rows=raw['rows']
    f=metrics([r['dt'] for r in rows if r['dt'] is not None])
    assert f==report['frames']
    hitches=[]
    first_draws={}
    for i,r in enumerate(rows):
        if r['mainN']:first_draws.setdefault(r['cycle'],i)
    assert len(first_draws)==1+report['restarts']
    first_draw=first_draws[0]
    for i,r in enumerate(rows):
        if not r['dt'] or r['dt']<=50:continue
        flag='other'
        if r.get('retry'):flag='restart'
        elif i<=first_draws[r['cycle']]:flag='after restart' if r['cycle'] else 'entry'
        hitches.append(dict(series=series,scene=scene,run=raw['label'],phase=r['phase'],frame=i,step=r['step'],
            category=flag,ms=round(r['dt'],2),cpu=round(r['cpu'],2),gpu=round(r['gpu'],2) if r['gpu'] else '',
            shaders=r['shaders'],links=r['links'],uploads=r['uploads'],trace=link(out,path)))
    assert len(hitches)==f['over50']
    frame=lambda k:round(f[k],2)
    def total(k):return sum(q[k] for q in rows)+sum(l['passes'][k] for l in raw['loads'])
    loads=raw['loads']
    assert len(loads)==report['restarts']+1
    gc=report['gpu']
    stat=dict(series=series,scene=scene,run=raw['label'],ticks=raw['step'],inputs=raw['inputs'],frames=f['n'],
        measured_s=round(sum(x['dt'] or 0 for x in rows)/1000,2),wall_s=round(report['wall'],2),
        p50=frame('p50'),p95=frame('p95'),p99=frame('p99'),over33=f['over33'],over50=f['over50'],max_ms=frame('worst'),
        first_draw_ms=round(rows[first_draw]['dt'],2),first_s_max=round(report['firstSecond']['worst'],2),
        restarts=report['restarts'],restart_hitches=sum(h['category']=='restart' for h in hitches),
        other_hitches=sum(h['category']=='other' for h in hitches),
        load_ms=round(loads[0]['fromClick'],2),restart_max_ms=round(max([l['fromClick'] for l in loads[1:]],default=0),2),
        cpu_p95=round(report['cpu']['p95'],2),sim_p95=round(report['sim']['p95'],2),draw_p95=round(report['submission']['p95'],2),
        gpu_n=gc['n'],gpu_invalid=raw['invalid'],gpu_pending=raw['unresolved'],gpu_p95=round(gc['p95'],2),
        main=total('mainN'),shadow=total('shadowN'),reflect=total('reflectN'),links=total('links'),uploads=total('uploads'),
        final_geometries=raw['final']['geos'],final_textures=raw['final']['textures'],final_programs=raw['final']['programs'],
        trace=link(out,path))
    return stat,hitches

def soak(label,path,install):
    result=load(path/'result.json')
    rows=list(map(json.loads,(path/'samples.ndjson').read_bytes().splitlines()))
    assert result['info']['app']==load(install/'install.json')['files']['engine/app.js']
    assert rows[-1]['wall']>=1800 and result['info']['seconds']==1800
    assert not result['errors'] and result['nodes']==['oni'] and not result['visibility'] and not result['hidden']
    assert not rows[-1]['loss'] and not rows[-1]['loops'] and rows[-1]['saved']==result['retries']
    assert len(rows)==181 and rows[-1]['maxVoices']<=19
    with gzip.open(path/'frames.ndjson.gz','rt') as f:
        values=[ms for line in f for ms in json.loads(line)]
    assert metrics(values)==result['pacing']
    retry=[json.loads(s)[1] for s in (path/'retry.ndjson').read_bytes().splitlines()]
    assert metrics(retry)==result['retryMs']
    minutes=[]
    for n in range(30):
        window=[r for r in rows if (n*60)<r['wall']<=(n+1)*60+.9 and r['wall']>=n*60+5]
        assert len(window)==6
        m={'build':label,'minute':n+1,'retries':window[-1]['saved']}
        for col,key in [('heap','usedSize'),('heap','backingStorageSize'),('memory','geometries'),
                        ('memory','textures'),('dom','nodes'),('dom','jsEventListeners')]:
            m[key+'_min'],m[key+'_max']=spans(window,lambda x:x[col][key])
        m['program_min'],m['program_max']=spans(window,lambda x:x['programs'])
        minutes.append(m)
    f=result['pacing'];q=result['retryMs']
    main=f"| {label} | {result['wall']:.1f} | {f['n']:,} | {f['p50']:.2f} / {f['p95']:.2f} / {f['p99']:.2f} | {f['over33']} / {f['over50']} | {f['worst']:.2f} | {q['n']} | {q['p50']:.1f} / {q['p95']:.1f} / {q['worst']:.1f} |"
    change=lambda k:' → '.join(f"{m[k+'_min']/1048576:.2f}" for m in (minutes[0],minutes[-1]))
    data=[rangeStr(rows,lambda r:r[c][k]) for c,k in [('memory','geometries'),('memory','textures'),('dom','nodes'),('dom','jsEventListeners')]]
    mem=f"| {label} | {change('usedSize')} | {change('backingStorageSize')} | {data[0]} / {data[1]} / {rangeStr(rows,lambda r:r['programs'])} | {data[2]} / {data[3]} | {rows[-1]['maxVoices']} |"
    return minutes,main,mem

def record(out,paths):
    sha=origin(paths)
    series=[]
    for name,folder,scenes,n in [('Concurrent','gate',['arrival'],4),('Concurrent','pacing',['burningPier','oniFight'],4),
                       ('Separate','solo',['arrival','burningPier','oniFight'],2)]:
        report=load(paths[folder]/'pacing.json')
        assert report['build']==sha and 'finished' in report
        for scene in scenes:
            s=report['scenes'][scene]
            assert not s.get('error') and len(s['samples'])==n
            for sample in s['samples']:
                series.append(interval(out,name,scene,sample,paths[folder]))
    output(out/'timing.csv',[r for r,_ in series])
    output(out/'hitches.csv',[h for _,lst in series for h in lst])
    soaks=[soak('Control',paths['baseline'],paths['candidate'].parent/'control'),
           soak('QA',paths['soak'],paths['candidate'])]
    output(out/'minutes.csv',[v for m,_,_ in soaks for v in m])
    deaths=load(paths['death']/'death.json')
    assert deaths['build']==sha and {x['cursor'] for x in deaths['cases']}=={'gateFight','burningPier','oniFight'}
    if 'deathGate' in paths:
        # Preserve the initial failed probe and require a passing gate-only recheck.
        before=next(x for x in deaths['cases'] if x['cursor']=='gateFight')
        assert before['status']=='FAIL' and {x['id'] for x in before['events']['overlap']}=={'wash'}
        assert before['events']['first']['hp']==100 and before['events']['first']['wave']==2
        after=load(paths['deathGate']/'death.json')
        assert after['build']==sha and [r['cursor'] for r in after['cases']]==['gateFight']
        deaths['cases']=[r for r in deaths['cases'] if r['cursor']!='gateFight']+after['cases']
    assert all(x['status']=='PASS' for x in deaths['cases'])
    table=[]
    for r,_ in series:
        table.append('| '+' | '.join([r['series'],r['scene'],r['run'],str(r['frames']),
           f"{r['p50']} / {r['p95']} / {r['p99']}",f"{r['over33']} / {r['over50']}",
           str(r['max_ms']),str(r['restart_hitches']),str(r['other_hitches']),str(r['load_ms']),
           str(r['first_s_max']),f"{r['cpu_p95']} / {r['gpu_p95']}"])+ ' |')
    dt=[]
    for x in deaths['cases']:
        last=next(h for h in x['events']['hits'] if h['hp']==0)
        source=' '.join(s for s in [last.get('from'),last['kind']] if s)
        dt.append(f"| {x['cursor']} | {source} | {x['contactToDialog']} | {x['retryToDraw']} | {x['events']['first']['hp']} |")
    dst=out.parent/'release-timing.md'
    template=Path(__file__).with_name('timing.md').read_text(encoding='utf8')
    for k,rows in [('PERF',table),('DEATH',dt),('SOAK',[x[1] for x in soaks]),('MEM',[x[2] for x in soaks])]:
        assert template.count('{{'+k+'}}')==1
        template=template.replace('{{'+k+'}}','\n'.join(rows))
    dst.write_text(template,encoding='utf8')
    print('Recorded',len(series),'samples,',sum(len(h) for _,h in series),'hitches and two complete 30-minute sessions')
if __name__=='__main__':
    record(*options())
