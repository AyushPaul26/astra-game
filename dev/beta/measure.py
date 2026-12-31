"""Produce a small matched timing ledger from the raw Stage 19 probe."""
from pathlib import Path
import csv,json,gzip,sys,statistics
root=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(root/'dev/release'))
from measurements import interval
from soak import metrics
def load(p):return json.loads(p.read_bytes())
def write(path,rows):
    with path.open('w',newline='',encoding='utf8') as f:
        w=csv.DictWriter(f,list(rows[0]));w.writeheader();w.writerows(rows)
def report(control,final,out):
    out.mkdir(parents=True,exist_ok=True)
    data=[];gaps=[];extra=[];retries=[]
    baseline=load(control/'pacing.json')
    for series,folder in [('19',control),('19A',final)]:
        run=load(folder/'pacing.json')
        assert run['finished'] and run['preset']=='performance'
        assert all(run[k]==baseline[k] for k in ('sha','replayProbe','browserArgs','os'))
        if series=='19A':
            receipt='tmp/beta/final/install.json' if final.name=='measured' else 'docs/beta/package.json'
            assert run['build']==load(root/receipt)['sha256']
        else:assert run['build']==load(root/'tmp/release/patch3/install.json')['sha256']
        for k in ('arrival','burningPier','oniFight'):
            scene=run['scenes'][k]
            assert 'error' not in scene and scene['browser']==baseline['scenes'][k]['browser']
            assert len(scene['samples'])>1
            for sample in scene['samples']:
                stat,hitches=interval(out,series,k,sample,folder)
                data.append(stat);gaps+=hitches
                raw=json.loads(gzip.decompress((folder/k/sample['file']).read_bytes()))
                rows=raw['rows']
                m=dict(series=series,stage=k,run=raw['label'])
                for i,q in enumerate(raw['loads']):
                    p=q['passes']
                    retries.append({**m,'entry':i,'step':q['step'],'milliseconds':round(q['fromClick'],2),
                        'enter':round(q['enter'],2),'shaders':p['shaders'],'links':p['links'],'uploads':p['uploads'],
                        'geometries':q['geos'],'textures':q['textures'],'programs':q['programs']})
                for field in ('pose','ui','sim','draw','main','shadow','reflect','cpu','gpu','sound','upload'):
                    values=[r[field] for r in rows if r[field]!=None and (field not in ('main','shadow','reflect') or r[field+'N'])]
                    if not values:continue
                    extra.append({**m,'metric':field,**{q:round(t,3) for q,t in metrics(values).items()}})
                stat.update(median_draw_calls=statistics.median(r['mainCalls'] for r in rows if r['mainN']),
                    median_triangles=statistics.median(r['mainTris'] for r in rows if r['mainN']),
                    modulo_3_p95='/'.join(str(round(o['p95'],2)) for o in sample['phaseModulo3']),
                    skipped_seconds=round(raw['final']['skipped'],4),build=run['build'])
                print(series,k,raw['label'],*[stat[n] for n in ('p50','p95','p99','over33','over50','max_ms','load_ms','restart_max_ms','links','other_hitches')])
    for name,rows in [('timing',data),('hitches',gaps),('components',extra),('loads',retries)]:
        write(out/(name+'.csv'),rows)
if __name__=='__main__':
    final=Path(sys.argv[1]).resolve() if len(sys.argv)>1 else root/'tmp/beta/actual'
    out=Path(sys.argv[2]).resolve() if len(sys.argv)>2 else root/'docs/beta'
    report(root/'tmp/release/solo',final,out)
