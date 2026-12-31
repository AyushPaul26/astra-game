import json,gzip,statistics,sys,re
from pathlib import Path
def profile(folder,kind):
    get=lambda f:json.loads(gzip.decompress((folder/(kind+f+'.json.gz')).read_bytes()))
    app=get('');trace=get('-trace');d=json.loads((folder/(kind+'-diag.json')).read_bytes())
    ev=trace['events'];rows=app['rows']
    names={e[2]:e[-1] for e in ev if e[3]=='thread_name'}
    marks=[e for e in ev if e[3].startswith('AS-')]
    main=marks[0][2]
    def offset(e):
        row=rows[int(e[3].split('-')[2])]
        return e[0]*.001-row['start']-row['cpu']
    base=statistics.median(offset(e) for e in marks if not rows[int(e[3].split('-')[2])].get('retry'))
    print(kind,'samples',len(rows),'marks',len(marks),'events',len(ev),'offset',round(base,3))
    candidates=[(e[0]*.001-base,e[4]*.001,names.get(e[2],str(e[2])),e[3],e[5]) for e in ev if e[4]>2000]
    gaps=[]
    for i,r in enumerate(rows):
        if r['dt']<40:continue
        lo=r['start'];hi=lo+r['dt']
        seen=set();top=[]
        for t,ms,thread,key,selfTime in sorted(candidates,key=lambda a:-a[1]):
            if t>=hi or t+ms<=lo:continue
            if key.startswith(('ThreadControllerImpl','ThreadPool_RunTask','CommandBuffer','v8.callFunction','GpuChannel')):continue
            if (thread,key) in seen:continue
            seen.add((thread,key))
            top.append([thread,key,round(t-lo,2),round(ms,2),round(selfTime/1000,2) if selfTime else None])
        gaps.append(dict(step=r['step'],dt=r['dt'],cpu=r['cpu'],gpu=r['gpu'],sim=r['sim'],retry=r.get('retry',0),top=top[:20]))
        print(r['step'],round(r['dt']),round(r['cpu']), 'retry' if r.get('retry') else '', ' '.join(f'{e[1]}:{round(e[3])}' for e in top[:5]))
    (folder/(kind+'-summary.json')).write_text(json.dumps(dict(events=trace['stats'],gaps=gaps,measurements=d),indent=1))
    print('main max',sorted([(round(t),round(s),k) for t,s,n,k,_ in candidates if n==names[main] and not k.startswith(('ThreadControllerImpl','v8.callFunction'))],key=lambda a:-a[1])[:6])
if __name__=='__main__':
    for arg in sys.argv[1:]:
        for kind in ['cold','warm']:
            if (Path(arg)/(kind+'-trace.json.gz')).exists():profile(Path(arg),kind)
