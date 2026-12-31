"""Build the offline release matrix from completed local runs. Separates fixtures and full chapters."""
import argparse,csv,hashlib,itertools,json,os
from pathlib import Path
from campaign_report import plan
HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]
def load(path):return json.loads(path.read_bytes())
def read(path):
    with path.open(encoding='utf8') as f:return list(csv.DictReader(f))
def output(path,rows):
    with path.open('w',newline='',encoding='utf8') as f:
        w=csv.DictWriter(f,fieldnames=rows[0].keys())
        w.writeheader()
        w.writerows(rows)
def options():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--manifest',type=Path,default=HERE/'evidence.json')
    ap.add_argument('--out',type=Path,default=ROOT/'docs/release')
    args=ap.parse_args()
    folders={k:ROOT/'tmp'/('saves' if k=='saves' else 'release')/v for k,v in load(args.manifest).items()}
    args.out.mkdir(exist_ok=True,parents=True)
    return args.out.resolve(),folders
def origin(paths):
    game=paths['candidate']/'game'
    install=load(game.parent/'install.json')
    hashes=install['files']
    assert set(hashes)=={f.relative_to(game).as_posix() for f in game.rglob('*') if f.is_file()}
    for k,v in hashes.items():assert hashlib.sha256((game/k).read_bytes()).hexdigest()==v,k
    assert hashlib.sha256((game.parent/install['archive']).read_bytes()).hexdigest()==install['sha256']
    return install['sha256']
def link(out,path):
    assert path.is_file(),path
    return Path(os.path.relpath(path,out)).as_posix()
def branch(c,t):return ('crews' if c else 'tower')+' / '+('public' if t else 'signed')
def build(out,paths):
    sha=origin(paths)
    assets=load(paths['candidate']/'assets.json')
    assert assets['archive']['sha256']==sha
    v=load(paths['campaign']/'verification.json')
    assert v['pass'] and v['build']==sha and v['runs']==18 and v['nodes']==50 and not v['errors']
    cross=load(paths['cross']/'results.json')
    assert cross['hash']==sha and cross['source']==paths['campaign'].name and len(cross['cases'])==4
    assert all(r['success'] and r['match'] and r['reload'] for r in cross['cases'])
    cont=load(paths['continuity']/'continuity.json')
    assert cont['build']==sha and len(cont['cases'])==9 and cont['reference']==paths['campaign'].name
    # A matrix cell requires complete observed chapter coverage on THIS build.
    # A menu probe, a checkpoint, an earlier version or a graph walk cannot fill it.
    chapters=['Prologue','I','II','III','IV','V','VI']
    fresh='Fresh v2'
    upgrade='Stage 17 v2 to QA v2'
    km='Keyboard + mouse'
    axes={'chapter':chapters,'branch':[branch(c,t) for c,t in itertools.product(range(2),repeat=2)],
          'ending':['Shared','Keeper','Silence'],'difficulty':['story','standard'],
          'device':[km,'Gamepad','Touch'],'preset':['auto','balanced','native','performance'],
          'save':[fresh,upgrade,'Legacy 01 to v2']}
    tested={}
    def add(trace,cid,source,kind,save):
        c,t=trace['flags']['crews'],trace['flags']['testimony']
        nodes=plan(c,t,trace['ending'])[cid]
        runs=[r for r in trace['runs'] if r['id'] in nodes]
        assert runs and all(r['renders'] and r['points'][-1]['hp']>0 for r in runs)
        key=(chapters[cid],branch(c,t),trace['ending'].title(),trace['difficulty'],km,trace['quality'],save)
        assert key not in tested,key
        ticks=sum(r['ticks'] for r in runs)
        tested[key]=dict(scripted='PASS',human='Unobserved',set=kind,ticks=ticks,seconds_60Hz=round(ticks/60,3),
           skips=len(set(nodes)&set(trace['skips'])),retries=sum(r['stats']['retries'] for r in runs),
           hp=runs[-1]['points'][-1]['hp'],muted=trace['muted'],sequence=' '.join(nodes),trace=link(out,source))
    for k,label,count in [('campaign','Primary',126),('cross','Preset repeat',28)]:
        recorded=read(paths[k]/'chapters.csv')
        assert len(recorded)==count
        for row in recorded:
            src=paths[k]/row['trace']
            trace=load(src)
            assert trace['pass'] and trace['reload'] and not trace['network'] and not trace['errors']
            assert trace['difficulty']==row['difficulty'] and trace['quality']==row['preset']
            add(trace,int(row['chapter']),src,label,fresh)
    for row in cont['cases']:
        assert row['status']=='PASS' and row['reloaded']
        src=paths['continuity']/row['trace']
        trace=load(src)
        ref=load(paths['campaign']/row['trace'])
        assert trace['stage17']==trace['resumed'] and trace['resumed']['campaign']['cursor']=='debt'
        assert trace['profile']==ref['profile'] and trace['boundaries']==[b['node'] for b in ref['boundaries']]
        assert not trace['errors'] and not trace['external']
        assert trace['decisions']==ref['decisions']
        trace.update(flags=trace['profile']['campaign']['choices'],ending=row['ending'],difficulty=row['difficulty'],
                     quality=row['quality'],muted=not trace['profile']['settings']['sound'])
        for cid in range(2,7):add(trace,cid,src,'In-place upgrade',upgrade)
    empty={k:'' for k in next(iter(tested.values()))}
    empty.update(scripted='Not run',human='Unobserved')
    matrix=[]
    for key in itertools.product(*axes.values()):
        if key[2]=='Shared' and key[1]!=branch(1,1):continue
        row=dict(zip(axes,key))
        row.update(tested.get(key,empty))
        matrix.append(row)
    assert len(matrix)==4536 and sum(r['scripted']=='PASS' for r in matrix)==len(tested)==199
    extra=[]
    for k,file in [('devices','devices'),('endings','endings'),('faults','faults'),('recovery','recovery')]:
        path=paths[k]/(file+'.json')
        doc=load(path)
        assert doc.get('build',doc.get('sha256'))==sha
        assert len(doc['cases'])==dict(devices=6,endings=9,faults=10,recovery=3)[k]
        for r in doc['cases']:
            assert r.get('status',r.get('result'))=='PASS'
            s=r.get('published',r.get('settings',{}))
            node=r.get('cursor') or r.get('fixture') or 'lastChoice'
            ch={'new game':0,'moor':0,'gateFight':1,'burningPier':2,'exchange':5,
                'lastChoice':6,'stairs':6,'flame':6,'oniFight':6}[node]
            where='Unspecified'
            if k=='endings':
                where=branch(r['flags']['crews'],r['flags']['testimony'])+' / '+r['ending']
            if k=='devices' and ch==6:where=branch(1,1)
            if k=='faults' and r['id']=='upgrade':where='crews / public / Shared'
            extra.append(dict(chapter=chapters[ch],fixture=node,branch=where,
              difficulty=s.get('difficulty','standard'),device=r.get('input','Browser UI'),
              preset=s.get('quality',r.get('quality','balanced')),
              save=r.get('profile',upgrade if k=='endings' or r.get('id')=='upgrade' else 'Legacy 01 to v2'),
              suite=k,check=r.get('name',r.get('id',r.get('ending','loss + 10 restarts'))),
              result='PASS',trace=link(out,path)))
    output(out/'matrix.csv',matrix)
    output(out/'fixtures.csv',extra)
    payload=dict(axes=axes,cells=[x for x in matrix if x['scripted']=='PASS'],fixtures=extra,
        sha=sha,assets=assets['production'],issues=assets['issues'],verified=v,
        human=link(out,HERE/'campaign-observer.html'),primary=link(out,paths['campaign']/'routes.csv'),
        continued=link(out,paths['continuity']/'continuity.json'),audit=link(out,paths['candidate']/'assets.json'))
    html=(HERE/'matrix.html').read_text(encoding='utf8')
    assert html.count('/*DATA*/')==1
    (out/'index.html').write_text(html.replace('/*DATA*/',json.dumps(payload,ensure_ascii=False).replace('<','\\u003c')),encoding='utf8')
    print(len(tested),'complete candidate chapter cells of',len(matrix),len(extra),'additional fixtures')
if __name__=='__main__':build(*options())
