"""Render the measurements without hand-editing percentile or threshold cells."""
import csv,json
from pathlib import Path
root=Path(__file__).resolve().parents[2]
docs=root/'docs'
names={'arrival':'Gate','burningPier':'Pier','oniFight':'Bell'}
def text(f):return (docs/'beta'/f).read_text(encoding='utf8')
def read(f):return list(csv.DictReader(text(f+'.csv').splitlines()))
def table(keys,rows):
    def line(a):return '| '+' | '.join(map(str,a))+' |'
    return '\n'.join([line(keys),line(['---']*len(keys))]+[line(r) for r in rows])
def report():
    current=json.loads(text('package.json'))['sha256']
    timing=read('timing');gaps=read('hitches');loads=read('loads')
    assert {r['build'] for r in timing if r['series']=='19A'}=={current}
    assert len(timing)==12
    warm=[r for r in timing if r['run']=='warm1']
    cold=[r for r in timing if r['run']=='cold']
    release=[r for r in warm if r['series']=='19A']
    total=lambda rows,k:sum(int(r[k]) for r in rows)
    def results(rows,first=False):
        return table(['Scene','Build','p50','p95','p99','>33.3','>50','Worst','Entry ms' if first else 'Longest restart ms'],
          [[label,r['series']]+[r[k] for k in ['p50','p95','p99','over33','over50','max_ms','load_ms' if first else 'restart_max_ms']]
             for scene,label in names.items() for r in rows if r['scene']==scene])
    work=table(['Scene','Build','CPU p95','Sim p95','Submit p95','GPU p95','Main','Shadow','Reflection','Links'],
          [[label,r['series']]+[r[k] for k in ('cpu_p95','sim_p95','draw_p95','gpu_p95','main','shadow','reflect','links')]
           for scene,label in names.items() for r in warm if r['scene']==scene])
    brief=table(['Scene','Valid GPU queries','Invalid / pending','Median main calls','Median triangles','p95 by frame mod 3','Dropped sim time (s)'],
          [[names[r['scene']],r['gpu_n'],r['gpu_invalid']+' / '+r['gpu_pending'],r['median_draw_calls'],r['median_triangles'],
             r['modulo_3_p95'],r['skipped_seconds']]for r in release])
    hitches=[r for r in gaps if r['series']=='19A']
    assert len(hitches)==sum(int(r['over50']) for r in timing if r['series']=='19A')
    stall=table(['Scene','Run','Step','Timing category','Gap','CPU','GPU','Links'],
        [[names[r['scene']],r['run'],r['step'],r['category'],r['ms'],r['cpu'],r['gpu'] or 'unknown',r['links']]for r in hitches]) if hitches else 'No interval above 50 ms was recorded in these runs.'
    passed=[names[r['scene']] for r in release if float(r['p50'])<=16.7 and float(r['p95'])<18 and float(r['p99'])<25 and not int(r['over50'])]
    first=[r for r in loads if r['series']=='19A' and r['run']=='cold']
    matched=lambda r:next(x for x in cold if x['scene']==r['stage'] and x['series']=='19A')
    assert len(first)==3
    coldlinks=table(['Scene','Entry including load','Arena.enter','Load links','Subsequent links'],
        [[names[q['stage']],q['milliseconds'],q['enter'],q['links'],int(matched(q)['links'])-int(q['links'])] for q in first])
    summary=f"Warm intervals over 50 ms fell from **{total(warm,'over50')-total(release,'over50')} to {total(release,'over50')}**. The slowest measured warm interval changed from {max(float(t['max_ms']) for t in warm if t['series']=='19')} to {max(float(t['max_ms']) for t in release)} ms. These results cover 17 restarts per build."
    summary+=f" {len(passed)} of 3 final runs met all timing thresholds, including zero gaps over 50 ms" + (" ("+', '.join(passed)+")." if passed else ".")
    values={'WARM':results(warm),'COLD':results(cold,True),'CAUSES':stall,'WORK':work,'DETAIL':brief,'LOAD':coldlinks,'SUMMARY':summary,'HASH':current}
    source=Path(__file__).with_suffix('.md').read_text('utf8')
    for key,value in values.items():
        assert source.count('[['+key+']]')==1
        source=source.replace('[['+key+']]',value)
    assert '[[' not in source
    (docs/'performance-optimization-report.md').write_text(source,encoding='utf8')
    print(summary)
if __name__=='__main__':report()
