"""Audit the trace from campaigns.py against the required, ordered story beats.
This reads saved evidence only. It never modifies or replays game state.
"""
from pathlib import Path
import argparse,collections,csv,json
def plan(c,t,end):
    # Independent oracle for all seven chapters. Original in-world and quiz IDs
    # are populated from observed checkpoint changes, not from story.js links.
    return [
      'opening moor cut'.split(),
      'arrival lamp bellRings gateFight twoKnocks'.split(),
      ['debt','burningPier','harborTurn']+(['rescueCrews','crewsSafe'] if c else ['rescueTower','towerSafe'])+['blackWater'],
      'market paperGuard hatch tokens cricketToken fumiToken emiToken seal'.split(),
      'reckoning duel keyConfession testimony'.split()+(['escort','escortDone'] if t else ['signed']),
      'lowTide tidalSteps exchange astra oneMinute'.split(),
      'dawn stairs ironTalk oniFight names flame lowerBow lastChoice'.split()+[end,'end'+end.title()]
    ]
def report(folder):
    data=json.loads((folder/'results.json').read_bytes())
    counts=collections.Counter()
    expected={(difficulty,c,t,end)
       for difficulty in ('story','standard') for c in (False,True) for t in (False,True)
       for end in ('keeper','silence','shared') if end!='shared' or c and t}
    completed=set();allnodes=set();chapters=[];routes=[];errors=[]
    for r in data['cases']:
        name=r['name']
        v=json.loads((folder/(name+'.json')).read_bytes())
        if not v['pass']:
            errors.append([name,v.get('exception','unknown')])
            continue
        c,t,e,d=v['flags']['crews'],v['flags']['testimony'],v['ending'],v['difficulty']
        cases=(d,c,t,e);assert cases in expected and cases not in completed,cases
        completed.add(cases)
        planned=plan(c,t,e)
        stages={run['id']:run for run in v['runs']}
        boundaries=v['boundaries'];seq=[]
        for i,node in enumerate(boundaries):
            key=node['node']
            seq.append(key)
            if key in stages:
                cursor=[k for _,k in stages[key]['cursors']]
                assert cursor[0]==key and cursor[-1]==boundaries[i+1]['node'],(name,key,cursor)
                seq.extend(cursor[1:-1])
        assert seq==sum(planned,[]),(name,seq)
        allnodes.update(seq)
        assert not v['errors'] and not v['network'] and v['reload']
        assert v['allowed']==[c and t,True,True]
        assert v['profile']['campaign']['choices']==dict(crews=c,testimony=t)
        assert v['profile']['campaign']['cursor']=='end'+e.title()
        assert v['profile']['lifetime']['endings']==[e.title()]
        assert v['gear']['confession']==(not t) and v['gear']['tokens']==43 and v['gear']['seal']
        assert v['gear']['oathArrow']==('unused' if e=='silence' else 'spent')
        assert v['profile']['settings']['difficulty']==d and v['profile']['settings']['quality']==v['quality']
        assert v['profile']['settings']['sound']==(not v['muted'])
        events=v['events']
        for kind,n in events.items():
            assert n['synthetic']==0,(name,kind,n)
        assert events['keydown']['trusted']==events['keyup']['trusted']
        assert events['pointerdown']['trusted']==events['pointerup']['trusted']
        assert events['pointermove']['trusted']>0
        assert all(z['renders']>=1 and z['points'][-1]['hp']>0 for z in stages.values())
        for key in ('kills','parries','retries'):
            assert v['profile']['campaign']['record'][key]==sum(z['stats'][key] for z in stages.values())
        for cid,nodes in enumerate(planned):
            runs=[stages[k] for k in nodes if k in stages]
            chapters.append(dict(route=name,chapter=cid,checkpoints=' '.join(nodes),difficulty=d,
                     device='Playwright keyboard and mouse',preset=v['quality'],profile='fresh v'+str(v['profile']['version']),
                     wall_clock='stepped',ticks=sum(s['ticks'] for s in runs),
                     seconds_60Hz=round(sum(s['seconds'] for s in runs),3),
                     renders=sum(s['renders'] for s in runs),skips=sum(k in v['skips'] for k in nodes),
                     retries=sum(s['stats']['retries'] for s in runs),end_hp=runs[-1]['points'][-1]['hp'],
                     trace=name+'.json'))
        routes.append(dict(name=name,difficulty=d,harbor='crews' if c else 'tower',
            testimony='public' if t else 'signed',ending=e,quality=v['quality'],muted=v['muted'],
            ticks=v['simTicks'],seconds_60Hz=round(v['simTicks']/60,3),automation_s=v['finishSeconds'],
            retries=v['profile']['campaign']['record']['retries'],nodes=len(seq),skips=len(v['skips']),
            advanceClicks=v['advanceClicks'],locked=not v['allowed'][0],warnings=len(v['warnings']),
            renders=sum(s['renders'] for s in stages.values()),keyboard_down=events['keydown']['trusted'],
            pointer_moves=events['pointermove']['trusted'],reload=v['reload']))
        counts.update([e,d,v['quality'],'muted' if v['muted'] else 'sound enabled',
            'blocked' if not v['allowed'][0] else 'eligible'])
    for suffix,rows in [('routes',routes),('chapters',chapters)]:
        if not rows:continue
        with (folder/(suffix+'.csv')).open('w',encoding='utf8',newline='') as f:
            writer=csv.DictWriter(f,fieldnames=list(rows[0].keys()));writer.writeheader();writer.writerows(rows)
    summary=dict(build=data['hash'],archive=data['package'],browser=data['chromium'],runs=len(routes),
      cases=counts,chapters=len(chapters),nodes=len(allnodes),errors=errors,missing=sorted(expected-completed),
      totals={q:sum(x[q] for x in routes) for q in ('ticks','advanceClicks','skips','retries','warnings','renders','keyboard_down','pointer_moves')})
    if routes:
        summary['times']={k:[min(x[k] for x in routes),max(x[k] for x in routes)] for k in ['seconds_60Hz','automation_s']}
    summary['pass']=not errors and completed==expected and len(allnodes)==50
    print(json.dumps(summary,indent=2))
    (folder/'verification.json').write_text(json.dumps(summary,indent=2))
    return summary
if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('folder',type=Path)
    options=parser.parse_args()
    raise SystemExit(int(not report(options.folder)['pass']))
