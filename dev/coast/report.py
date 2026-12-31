"""Assemble the offline review into the run directory. Recheck anchors and archive metrics."""
import sys,hashlib,shutil,math,html
sys.dont_write_bytecode=True
from review import read,lock
from preview import *
from PIL import Image,ImageStat,ImageChops

def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def quantile(values,q):return sorted(values)[math.ceil(q*len(values))-1]
def timing(frames,field):return [quantile([f[field] for f in frames],q) for q in [.5,.95]]
def main(out,movie,live,test,raf):
    check(all(BASE.resolve()==p.parent for p in (out,movie,live,test,raf)),'use tmp/coast-runs')
    source=read(out/'source.json')
    for base in (live,movie,raf):check(source==read(base/'source.json'),'mismatched sources')
    for name,value in source['files'].items():check(sha(ROOT/name)==value,name)
    for d,files in [(movie,['walk.json','Hurry.mp4']),(live,['default.json','default.png','missing.json','missing.png']),(test,['chapter.json'])]:
        for f in files:shutil.copyfile(d/f,out/f)
    load=lambda k:read(out/(k+'.json'))
    missing=load('missing')
    missing['log']['failed'][0][0]='file:///…/engine/shore.js'
    dump(out/'missing.json',missing)
    shutil.copyfile(raf/'cadence.json',out/'cadence.json')
    before,after,walk=map(load,['before','atmosphere','walk'])
    check(before['edges']==after['edges']==read(HERE.parent/'greybox/evidence/views/walk.json')['inputs'],'walk tape')
    check(load('foes')['edges']==read(HERE.parent/'greybox/evidence/views/pursuit.json')['inputs'],'pursuit tape')
    check(after['anchors']==before['anchors']==walk['anchors'],'03')
    check(walk['sight']['rays']==1200 and not walk['sight']['hits'] and walk['lamp'] and walk['maxGap']<.001,'walk')
    check(load('chapter')['after']==load('chapter')['before'],'encounters')
    prior=read(HERE.parent/'action/evidence/source.json')
    changed=[k for k,v in source['files'].items() if prior['files'].get(k)!=v]
    check(not set(prior['files'])-set(source['files']),'removed files')
    print('source',source['id'],source['count'],changed,flush=True)
    m=dict(source=source['id'],previous=prior['id'],changes=changed,backup=sha(HERE/'pre-coast.zip'),
           browser=walk['browser'],device=walk['device'],input=walk['internal'],output=walk['output'],
           walk={k:walk[k] for k in ['sight','stream','maxGap','passes','lamp','hud','log','tick','settings','currentPrints']},
           contacts=len(walk['contacts']),supports=list(dict.fromkeys(p['feet'] for p in walk['poses'])),
           neutral=load('neutral')['calibration']['samples'],stamps=[v['stamps'] for v in load('neutral')['views'].values()],
           contrast={},views={},profiles=[],logs={},oil=after['views']['atmosphere-398']['marker'])
    for n in ['01-original-lamp','01-original-gateFight','01-coast-lamp','01-coast-gateFight','before','geometry','materials','lights','atmosphere','off','sunset','foes','battle07','default','neutral','profile-dock','profile-court','profile-low']:
        d=load(n)
        check(not any(d['log'].values()),n)
        m['logs'][n]=d['log']
        if n.startswith('01-'):m['views'][n]=d['fixed01']
    for n in ['before','off','atmosphere','foes']:
        m['views'][n]=load(n)['views']
    m['missing']=load('missing')
    m['default']=load('default')
    m['cadence']=load('cadence')['summary']
    for n in ['wood','stone']:check(m['neutral'][n]['left']<m['neutral'][n]['right'],'wet/dry')
    for name in ['sunset','foes']:
        shots=load(name)
        lock(shots['views'][name+'-65'],load('foes')['views']['foes-65'])
        fg=Image.open(out/(name+'-65.png')).convert('L')
        bg=Image.open(out/(name+'-background.png')).convert('L')
        delta=ImageChops.difference(fg,bg)
        m['contrast'][name]=[]
        for x,y in shots['chests']:
            l=[round(ImageStat.Stat(im.crop((x-12,y-18,x+12,y+18))).mean[0],2) for im in (fg,bg,delta)]
            m['contrast'][name].append(dict(x=x,y=y,chest=l[0],background=l[1],meanAbsoluteDifference=l[2]))
    m['gates']={k:{f:v[f] for f in ['result','ticks','hp','kills','shots','markers']} for k,v in load('chapter')['after'].items()}
    rows=[]
    for name,title in [('dock','Dock'),('court','Bell'),('low','Low')]:
        d=load('profile-'+name)
        if name=='dock':
            v=d['views']
            for k in ['proxy','full']:lock(v['mirror-'+k],v['mirror-off'])
            check(v['mirror-off']['reflected']==0 and v['mirror-proxy']['reflected']>0,'skiff')
            m['mirror']=v
        trials=d['measurements']
        for variant in dict.fromkeys(t['summary']['variant'] for t in trials):
            frames=[frame for t in trials if t['summary']['variant']==variant for frame in t['frames']]
            entry=dict(view=name,variant=variant,frames=len(frames),submit=timing(frames,'submitMs'),
                       readback=timing(frames,'synchronizedMs'),passes={})
            for stage in ['main','shadow','water']:
                passes=[p for f in frames for p in f['passes'] if p['name']==stage]
                if not passes:
                    entry['passes'][stage]={'count':0}
                    continue
                size=' × '.join(map(str,passes[0]['size']))
                calls,tri=[quantile([v[key] for v in passes],.5) for key in ['calls','triangles']]
                cpu=timing(passes,'cpuMs')
                entry['passes'][stage]=dict(count=len(passes),size=size,calls=calls,triangles=tri,cpu=cpu)
                if name=='dock' and variant!='proxy' and stage!='water':continue
                label=title+' · '+(variant+' skiffs' if stage=='water' else stage)
                rows.append(f'<tr><td>{label}</td><td>{size}</td><td>{len(passes)} / {len(frames)}</td><td>{calls}</td><td>{tri:,}</td><td>{cpu[0]:.1f} / {cpu[1]:.1f}</td></tr>')
            print(entry,flush=True)
            m['profiles'].append(entry)
    water=[p['passes']['water'] for p in m['profiles']]
    check(water[0]['calls']<water[1]['calls'] and all(v['count']==0 for v in water[2:]),'pass budget')
    print('support',m['supports'],m['contacts'],'passes',m['walk']['passes'],'contrast',m['contrast'],'swatches',m['neutral'],flush=True)
    page=(HERE/'review.template.html').read_text(encoding='utf8').replace('@ROWS@',''.join(rows))
    page=page.replace('@BROWSER@',walk['browser']).replace('@DEVICE@',html.escape(walk['device']))
    c=m['cadence']
    cadence=(f"<p>The separate <a href='cadence.json'>live browser walk</a> averaged {c['averageHz']} callbacks/s. "
             f"Intervals were {c['p50']} ms at the median and {c['p95']} ms at p95. "
             f"{c['over20ms']} of {c['intervals']} intervals exceeded 20 ms. "
             "This measures the headless browser loop on the recorded device. It excludes display scanout and covers one walk.</p>")
    (out/'review.html').write_text(page.replace('</details>',cadence+'</details>'),encoding='utf8')
    m['hashes']={f.name:sha(f) for f in sorted(out.iterdir()) if f.suffix in ['.png','.mp4'] and not f.name.startswith('sheet')}
    dump(out/'metrics.json',m)
    print(out/'review.html',flush=True)

if __name__=='__main__':main(*(Path(x).resolve() for x in sys.argv[1:]))
