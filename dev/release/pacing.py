"""Replay the existing profile tapes in the extracted candidate, preserving real RAF.
Usage python -Bu dev/release/pacing.py <game> <new-output> [warm-runs] [preset]
"""
import sys,time,os,json,hashlib,platform,gzip,statistics
from pathlib import Path
from soak import metrics
ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'dev/profile'))
from bench import GPU_ARGS,sync_playwright,sample,page,open_page,data
profile=ROOT/'dev/profile'
def digest(path):return hashlib.sha256(path.read_bytes()).hexdigest()
def analyse(path):
    d=json.loads(gzip.decompress(path.read_bytes()))
    rows=d['rows']
    def stat(field,subset=rows):return metrics([r[field] for r in subset if r.get(field)!=None])
    spills=[dict(t=r['t'],dt=r['dt'],step=r['step'],phase=r['phase'],retry=bool(r.get('retry')),
                 cpu=r['cpu'],gpu=r.get('gpu'),links=r['links'],shaders=r['shaders'],uploads=r['uploads'])
            for r in rows if r.get('dt')!=None and r['dt']>50]
    stages=[e[3]['phase'] for e in d['events'] if e[2]=='phase']
    final=d.get('final') or {}
    return dict(file=path.name,quality=d['info']['quality'],renderer=d['info']['gpu'],timer=d['info']['timer'],
        gpu=stat('gpu'),unresolved=d['unresolved'],invalid=d['invalid'],output=d['info']['output'],
        internal=[final.get('w'),final.get('h')],wall=d['wall'],ticks=d['step'],rendered=d['rendered'],inputs=d['inputs'],
        phase=stages,hidden=d['hidden'],fail=d['fail'],log=d['log'],restarts=len(d['retries']),frames=stat('dt'),
        firstSecond=stat('dt',[r for r in rows if r['t']<=rows[0]['t']+1000]),
        cpu=stat('cpu'),submission=stat('draw'),sim=stat('sim'),hitches=spills,
        counts={k:sum(r.get(k,0) for r in rows) for k in ['mainN','shadowN','reflectN','links','uploads','shaders']},
        loads=[dict(ms=q['fromClick'],enter=q['enter'],firstCompile=q['passes']['compile'],
                    shaders=q['passes']['shaders'],uploads=q['passes']['uploads']) for q in d['loads']],
        phaseModulo3=[stat('dt',[r for r in rows if r.get('mod3')==j]) for j in range(3)],post=d['post'],pre=d['pre'])
def replay_page(browser,game,quality,info):
    # The Chapter I warm fixture returns to title from Chronicle replay.
    # Its exit button was renamed after the original measurement.
    ctx,p,log=open_page(browser,1080)
    p.set_viewport_size(dict(width=1920,height=1080))
    p.set_default_timeout(50000)
    opts=dict(quality=quality,sound=True,volume=.66,combatSeed=90741,touch=False,difficulty='standard',
              motion=False,residentPort=True,coastalRoute=True,waterReflection=True)
    args=dict(id='arrival',variant='base',options=opts,tape=data['arrival'],screening=False)
    probe=(profile/'probe.js').read_text(encoding='utf8')
    old="o.innerText.startsWith('Main menu')"
    assert probe.count(old)==1
    probe=probe.replace(old,"/^(Main menu|Leave replay)/.test(o.innerText)")
    info['replayProbe']=hashlib.sha256(probe.encode()).hexdigest()
    p.add_init_script('('+probe+')('+json.dumps(args)+');')
    p.goto((game/'index.html').as_uri())
    return ctx,p,log

def measure(game,out,repeats=3,quality='performance',scenes=None):
    out.mkdir(parents=True)
    info=dict(build=json.loads((game.parent/'install.json').read_bytes())['sha256'],os=platform.platform(),
              sha={n:digest(profile/n) for n in ('probe.js','inputs.json','bench.py')},browserArgs=GPU_ARGS,
              preset=quality,scenes={},started=time.time(),cpuname=os.getenv('PROCESSOR_IDENTIFIER'))
    def store():(out/'pacing.json').write_text(json.dumps(info,indent=2))
    store()
    with sync_playwright() as pw:
        for id in scenes or ('arrival','burningPier','oniFight'):
            assert id in ('arrival','burningPier','oniFight')
            folder=out/id;folder.mkdir()
            t=time.monotonic()
            b=pw.chromium.launch(headless=True,args=GPU_ARGS)
            series=info['scenes'][id]=dict(browser=b.version,boot=time.monotonic()-t,samples=[])
            try:
                ctx,p,log=replay_page(b,game,quality,info) if id=='arrival' else page(b,game,id,quality)
                for i in range(repeats+1):
                    label='cold' if i==0 else 'warm'+str(i)
                    ticks=540 if not i else 5400
                    print(id,label,flush=True)
                    r=sample(p,log,folder,label,ticks)
                    report=analyse(folder/(label+'.json.gz'))
                    series['samples'].append(report);store()
                    assert report['ticks']>=ticks and report['rendered']>0
                    assert not any(log[k] for k in ('pageerror','error','external','failed')),log
                    if i and id=='arrival':
                        assert any(ph.startswith('twoKnocks') for ph in report['phase']) and report['restarts']==1
                    if i and id!='arrival':assert report['restarts']>0
                ctx.close()
            except Exception as ex:
                series['error']=repr(ex)[:1000]
                print(id,series['error'],flush=True)
                store()
            finally:b.close()
    info['finished']=time.time();store()
    return any('error' in suite for suite in info['scenes'].values())
if __name__=='__main__':
    sys.exit(measure(Path(sys.argv[1]).resolve(),Path(sys.argv[2]).resolve(),int(sys.argv[3]) if len(sys.argv)>3 else 3,
                     sys.argv[4] if len(sys.argv)>4 else 'performance',sys.argv[5:]))
