"""Local diagnostic tape. Browser trace and extra hooks are never shipped."""
import sys,os,json,gzip,collections,time,re
from pathlib import Path
root=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(root/'dev/release'))
import pacing as p
from soak import metrics
extra=r"""
  const D=P.diag={heap:[],long:[],images:[],marks:[],cost:{},disposal:0};
  const hist=(k,t)=>{
    const h=D.cost[k]??={n:0,ms:0,max:0};
    h.n++;h.ms+=t;h.max=Math.max(h.max,t);
    if(t>14)D.marks.push([P.run,P.step,k,t]);
  };
  const wrap=(obj,k,key=k)=>{
    const fn=obj?.[k];if(!fn||fn.measured)return;
    obj[k]=function(...args){const t=now();try{return fn.apply(this,args)}finally{hist(key,now()-t)}};
    obj[k].measured=true;
  };
  const src=Object.getOwnPropertyDescriptor(HTMLImageElement.prototype,'src');
  Object.defineProperty(HTMLImageElement.prototype,'src',{...src,set(url){
    const t=now();this.addEventListener('load',()=>D.images.push([url.slice(0,55),this.naturalWidth,this.naturalHeight,now()-t]),{once:true});
    return src.set.call(this,url);
  }});
  if(PerformanceObserver.supportedEntryTypes.includes('long-animation-frame'))
    new PerformanceObserver(ls=>{for(const e of ls.getEntries())D.long.push([e.startTime,e.duration,e.blockingDuration,e.scripts.map(s=>[s.sourceFunctionName,s.duration,s.forcedStyleAndLayoutDuration])])}).observe({type:'long-animation-frame'});
  document.addEventListener('DOMContentLoaded',()=>{
    const A=AstraArena.prototype,W=Astra3D.World.prototype;
    for(const k of ['playerTick','updateArrows','updateEffects','crowd','move','advanceEnemy','spawn','checkObjective','clear','groundRing','pickLead'])wrap(A,k);
    for(const k of ['release','size','follow','tick','update','advance','createWeather','load','makeMirror'])wrap(W,k);
    for(const k of ['render','caption'])wrap(AstraPresentation.prototype,k,'HUD.'+k);
    for(const k of ['commit'])wrap(Storage.prototype,'setItem','save');
    for(const k of ['setup','fx'])wrap(GameAudio.prototype,k,'audio.'+k);
    for(const C of [THREE.Texture,THREE.Material,THREE.BufferGeometry])wrap(C.prototype,'dispose','dispose');
    const load=W.load;
    W.load=function(...args){
      const r=load.apply(this,args);
      for(const k of ['sweep','steer','support','trace','move','overlaps'])wrap(this.space,k,'terrain.'+k);
      return r;
    };
    const tick=A.tick;
    A.tick=function(...args){
      const t=now(),index=P.rows.length;
      if(index%60===0&&P.run&&P.step<5400){
        D.heap.push([P.run,P.step,performance.memory?.usedJSHeapSize]);
      }
      const result=tick.apply(this,args);
      if(P.rows.length>index){
        const r=P.rows.at(-1);
        if(index%120===0||r.retry||r.gap>35||r.cpu>25)performance.mark('AS-'+P.run+'-'+index+'-'+r.start);
      }
      return result;
    };
  });
"""
def trace(game,out,preset='performance',ticks=5400,scene='arrival'):
    out.mkdir(parents=True)
    with p.sync_playwright() as pw:
        browser=pw.chromium.launch(headless=True,args=p.GPU_ARGS+['--enable-precise-memory-info'])
        ctx,page,log=p.open_page(browser,1080)
        page.set_viewport_size(dict(width=1920,height=1080))
        opts=dict(quality=preset,sound=True,volume=.66,combatSeed=90741,touch=False,difficulty='standard',
                  motion=False,residentPort=True,coastalRoute=True,waterReflection=True)
        args=dict(id=scene,variant='base',options=opts,tape=p.data[scene],screening=False)
        probe=(p.profile/'probe.js').read_text(encoding='utf8').replace("o.innerText.startsWith('Main menu')","/^(Main menu|Leave replay)/.test(o.innerText)")
        probe=probe.replace("const extended=options.quality==='native';","const extended=true;")
        page.add_init_script('('+probe.rsplit('}',1)[0]+extra+'})('+json.dumps(args)+');')
        c=ctx.new_cdp_session(page)
        events=[];done=[];names=collections.defaultdict(lambda:[0,0,0])
        def batch(params):
            for e in params['value']:
                n=e['name'];d=e.get('dur',0)
                if e['ph']=='M':events.append([e['ts'],e['pid'],e['tid'],n,0,e.get('args',{}).get('name')])
                elif n.startswith('AS-'):events.append([e['ts'],e['pid'],e['tid'],n,0,None])
                elif d:
                    a=names[n];a[0]+=1;a[1]+=d;a[2]=max(d,a[2])
                    if d>=300 or n in ('FireAnimationFrame','MinorGC','MajorGC'):
                        events.append([e['ts'],e['pid'],e['tid'],n,d,e.get('tdur')])
        c.on('Tracing.dataCollected',batch);c.on('Tracing.tracingComplete',lambda _:done.append(1))
        def begin():
            events.clear();done.clear();names.clear()
            c.send('Tracing.start',{'categories':'-*,devtools.timeline,blink.user_timing,v8,gpu,disabled-by-default-v8.gc,disabled-by-default-devtools.timeline.frame,toplevel','options':'record-as-much-as-possible','transferMode':'ReportEvents'})
        def end(label):
            c.send('Tracing.end')
            while not done:page.wait_for_timeout(100)
            with gzip.open(out/(label+'-trace.json.gz'),'wt',compresslevel=2) as f:json.dump({'events':events,'stats':names},f)
            (out/(label+'-diag.json')).write_text(json.dumps(page.evaluate('profile.diag'),indent=1))
            print('events',len(events),flush=True)
        for i,label in enumerate(['cold','warm']):
            begin()
            if not i:page.goto((game/'index.html').as_uri())
            p.sample(page,log,out,label,540 if not i else ticks)
            end(label)
        browser.close()
if __name__=='__main__':trace(Path(sys.argv[1]).resolve(),Path(sys.argv[2]).resolve(),sys.argv[3] if len(sys.argv)>3 else 'performance',int(sys.argv[4]) if len(sys.argv)>4 else 5400,sys.argv[5] if len(sys.argv)>5 else 'arrival')
