"""Single-factor probes. Short repeated entry views, never acceptance replays."""
from report import q,summary
from bench import *
out=Path(tempfile.mkdtemp(prefix='lab-',dir=BASE))
print(out,flush=True)
game=source('study',out)
details=dict(source=out.name,pre=status(),runs=[])
def case(p,log,label,mode,ticks=180):
    p.evaluate("""([label,mode,ticks])=>{
      window.testMode=mode;
      if(profile.a){
        profile.a.settings.characterStudy=['medium','reduced'].includes(mode)?mode:'off';
      }
      profile.beginRun(label,ticks);
    }""",[label,mode,ticks])
    p.wait_for_function('profile.done||profile.fail',polling=150,timeout=80000)
    r=p.evaluate("""()=>({...profile.take(),infoCase:caseInfo,rig:!!profile.a.rig,localLoads,shaderKeys:profile.a.world.renderer.info.programs.map(p=>p.name)})""")
    r['log']=log
    write(out/(label+'.json.gz'),r)
    assert '3050' in r['info']['gpu'] and not any(log.values()),(log,r['info'])
    s=summary(r)
    # Keep first-use costs in the raw file and summary, then compare the
    # steady view separately. No frame removal within this part.
    a=[v for v in r['rows'] if v['step']>=30 and v['mainN']]
    scale=r['final']
    d=dict(label=label,pixels=[scale['w'],scale['h']],shadow=scale['shadow'],rig=r['rig'],info=r['infoCase'],
           first=s['first'],enter=s['enter'],initialDraw=s['initialDraw'],links=s['shaderCalls'][1],full=s['full'],
           gpuInvalid=s['gpuInvalid'],passes=s['passes'],entryPasses=s['entryPasses'],programs=scale['programs'],samples=len(a),
           averageCalls=round(sum(v['calls'] for v in a)/len(a),1),averageTris=round(sum(v['tris'] for v in a)/len(a)),
           meanMirrorCalls=round(sum(v['reflectCalls'] for v in a)/len(a),1),
           **{k:q(v[k] for v in a) for k in ('dt','draw','gpu','main','shadowN','calls','tris')})
    print(label,d['pixels'],d['averageCalls'],d['programs'],d['dt'],d['gpu'],d['info'],flush=True)
    details['runs'].append(d)
    if label.startswith('fresh-') or label=='pier-condition':
        details.setdefault('localLoads',{})[label]=r['localLoads']
    write(out/'summary.json',details)
    return d

with sync_playwright() as pw,pw.chromium.launch(headless=True,args=GPU_ARGS) as b:
    # Use the same driver and offline app. A new page does not clear the GPU driver's shader cache.
    details['version']=b.version
    for mode in ['base','compile']:
        ctx,p,log=page(b,game,'arrival','native','lab')
        case(p,log,'fresh-'+mode,mode,90)
        ctx.close()
    ctx,p,log=page(b,game,'arrival','native','lab')
    case(p,log,'condition','base',90)
    for m in ('base','off','mirror','512','1024','halfRate','80%','60%','smallMaps','unbatch','noCulling','variants','repeat','medium','reduced'):
        d=case(p,log,m,m)
        if m in ('medium','reduced'):assert d['rig']
        if m in ('smallMaps','unbatch','noCulling','variants'):assert d['info']['objects']>0
    details['allocations']=p.evaluate('armorCosts()')
    ctx.close()
    ctx,p,log=page(b,game,'burningPier','native','lab')
    case(p,log,'pier-condition','base',120)
    for mode in ('base','off','repeat'):
        case(p,log,'pier-'+mode,mode,240)
    ctx.close()
    details['post']=status()
    write(out/'summary.json',details)
    write(HERE/'evidence/lab.json',details)
    print('PASS',out,flush=True)
