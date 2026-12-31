"""Complement missing difficulty/preset pairs on one route in fresh contexts.
Keep these four reruns apart from the main 18 and report any outcome divergence.
"""
import argparse,csv,hashlib,json,tempfile
from pathlib import Path
from campaigns import BASE,HERE,campaign,dump,sync_playwright

def load(f):return json.loads(f.read_bytes())
def digest(f):return hashlib.sha256(f.read_bytes()).hexdigest()
def observations(trace):
    return [(run['id'],run['ticks'],run['cursors'],run['points'][-1]['hp'],run['stats']) for run in trace['runs']]
def verify(before,after):
    assert before['flags']==after['flags']==dict(crews=True,testimony=True)
    for key in ['difficulty','ending','allowed','advanceClicks','skips','gear','simTicks']:
        assert before[key]==after[key],key
    for key in ['campaign','lifetime']:
        assert before['profile'][key]==after['profile'][key],key
    for key,val in before['profile']['settings'].items():
        if key!='quality':assert after['profile']['settings'][key]==val,key
    assert observations(before)==observations(after)
    assert before['decisions']==after['decisions']
    assert not after['errors'] and not after['network'] and after['reload']
def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('game',type=Path)
    ap.add_argument('matrix',type=Path)
    args=ap.parse_args()
    game=args.game.resolve()
    install=load(game.parent/'install.json')
    main=load(args.matrix/'results.json')
    verification=load(args.matrix/'verification.json')
    assert verification['pass'] and verification['build']==install['sha256']==main['hash']
    for name,sha in install['files'].items():assert digest(game/name)==sha,name
    for name,sha in main['helperHashes'].items():assert digest(HERE/name)==sha,name
    folder=Path(tempfile.mkdtemp(dir=BASE,prefix='campaign-cross-'))
    print(folder,flush=True)
    rows=[];chapterRows=[]
    with (args.matrix/'chapters.csv').open(encoding='utf8') as f:matrix=list(csv.DictReader(f))
    with sync_playwright() as pw:
        b=pw.chromium.launch(headless=True,args=['--use-angle=d3d11','--force-high-performance-gpu'])
        assert b.version==main['chromium']
        result=dict(browser=b.version,archive=install['archive'],hash=main['hash'],source=args.matrix.name,
                    helper=digest(Path(__file__)),cases=rows)
        for d,preset in [('standard','performance'),('standard','auto'),('story','native'),('story','balanced')]:
            sub=folder/preset
            sub.mkdir()
            ref=load(args.matrix/(d+'-11-shared.json'))
            case=(d,True,True,'shared',preset,ref['muted'],bool(ref['skips']))
            r=campaign(b,game,sub,case)
            row=dict(name=r['name'],difficulty=d,quality=preset,muted=r['muted'],success=r['pass'],
                     trace=preset+'/'+r['name']+'.json')
            rows.append(row)
            if r['pass']:
                verify(ref,r)
                row.update(match=True,baseline=ref['quality'],reload=r['reload'],elapsed=r['finishSeconds'],
                           ticks=r['simTicks'],skips=len(r['skips']),retries=r['profile']['campaign']['record']['retries'],
                           warnings=len(r['warnings']))
                # Timing, cursor history, health and all encounter stats matched exactly.
                # Read route labels from the verified matrix, counters from this new trace.
                for src in matrix:
                    if src['route']!=r['name']:continue
                    nodes=src['checkpoints'].split()
                    runs=[stage for stage in r['runs'] if stage['id'] in nodes]
                    chapterRows.append(dict(route=r['name'],chapter=src['chapter'],checkpoints=src['checkpoints'],
                        difficulty=d,device='Playwright keyboard and mouse',preset=preset,profile='fresh v'+str(r['profile']['version']),
                        wall_clock='stepped',ticks=sum(stage['ticks'] for stage in runs),
                        seconds_60Hz=round(sum(stage['seconds'] for stage in runs),3),
                        renders=sum(stage['renders'] for stage in runs),skips=sum(k in r['skips'] for k in nodes),
                        retries=sum(stage['stats']['retries'] for stage in runs),end_hp=runs[-1]['points'][-1]['hp'],trace=row['trace']))
            dump(folder/'results.json',result)
            assert r['pass'],r.get('exception')
        b.close()
    assert len(rows)==4 and len(chapterRows)==28
    assert len({(r['difficulty'],r['preset']) for r in matrix+chapterRows})==8
    with (folder/'chapters.csv').open('w',newline='',encoding='utf8') as f:
        writer=csv.DictWriter(f,fieldnames=list(chapterRows[0].keys()))
        writer.writeheader();writer.writerows(chapterRows)
    print('PASS four additional routes, eight observed difficulty/preset pairings')
if __name__=='__main__':main()
