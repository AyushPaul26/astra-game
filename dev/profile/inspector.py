"""Build a stand-alone, offline trace reader with one-second buckets."""
from report import E,HERE,BASE,read,q
import json
data=[]
for d in read(E/'runs.json'):
    report=read(E/(d+'.json'))
    for k,r in report['samples'].items():
        if k=='retries':continue
        raw=read(BASE/d/(k+'.json.gz'))
        frames=[s for s in raw['rows'] if s['mainN']]
        t0=frames[0]['start']
        bins={}
        for i,s in enumerate(frames):
            end=frames[i+1]['start'] if i+1<len(frames) else raw['rows'][-1]['start']+raw['rows'][-1]['dt']
            bins.setdefault(int((s['start']-t0)/1000),[]).append([end-s['start'],s['gpu'],s['draw'],s['sim']])
        series=[[sec,*[q(values)[1] if q(values) else None for values in zip(*bucket)]] for sec,bucket in bins.items()]
        stats=r['full']
        name,scene,preset,_=d.split('-')
        data.append(dict(name=name,scene=scene,preset=preset,label=k,load=r['first'],stats=stats,
           size=[r['finish']['w'],r['finish']['h']],passes=r['passes'],bins=series,stalls=r['stalls'],
           head=r['excludingEdges']['over50'],pre=r['pre']['nvidia'],link=r['shaderCalls'][1]))
template=(HERE/'trace.html').read_text(encoding='utf8')
(E/'inspector.html').write_text(template.replace('/*data*/[]',json.dumps(data,separators=(',',':')).replace('</','<\\/')),encoding='utf8')
