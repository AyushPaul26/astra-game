"""One unchanged offline tab, normal clock. Use an empty evidence directory."""
from pathlib import Path
import json,sys,time,os,platform,math,hashlib,gzip
from playwright.sync_api import sync_playwright
cache=Path.home()/'AppData/Local/ms-playwright'
if cache.is_dir():os.environ.setdefault('PLAYWRIGHT_BROWSERS_PATH',str(cache))
def metrics(v):
    v=sorted(v)
    if not v:return {}
    return dict(n=len(v),p50=v[math.ceil(len(v)*.50)-1],p95=v[math.ceil(len(v)*.95)-1],p99=v[math.ceil(len(v)*.99)-1],
        over33=sum(x>33.3 for x in v),over50=sum(x>50 for x in v),worst=max(v))
def main():
    game=Path(sys.argv[1]).resolve()
    out=Path(sys.argv[2]).resolve()
    duration=int(sys.argv[3]) if len(sys.argv)>3 else 1800
    out.mkdir(parents=True)
    print(out,flush=True)
    def put(name,v):(out/name).write_text(json.dumps(v,indent=2))
    log=[];retry=[];errors=[];allframes=[]
    with sync_playwright() as pw:
        b=pw.chromium.launch(headless=True,args=['--use-angle=d3d11','--force-high-performance-gpu','--enable-precise-memory-info'])
        c=b.new_context(offline=True,viewport=dict(width=1280,height=720))
        p=c.new_page()
        cdp=c.new_cdp_session(p)
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.on('console',lambda m:errors.append(m.text) if m.type=='error' else None)
        p.on('crash',lambda _:errors.append('page crashed'))
        p.on('request',lambda r:errors.append(r.url) if r.url.startswith('http') else None)
        p.add_init_script("""(()=>{
          localStorage.setItem('astra-story-01',JSON.stringify({cursor:'oniFight',choices:{crews:true,testimony:true}}));
          localStorage.setItem('astra-settings-01',JSON.stringify({difficulty:'standard',quality:'balanced',sound:true,volume:.08}));
          const m=window.monitor={frames:[],events:[],calls:{},peak:0,loops:0,loss:0,count:0};
          let prev;
          document.addEventListener('visibilitychange',()=>m.events.push([performance.now(),document.visibilityState]));
          document.addEventListener('webglcontextlost',()=>m.loss++,true);
          document.addEventListener('DOMContentLoaded',()=>{
            const a=AstraArena.prototype,tick=a.tick,fx=GameAudio.prototype.fx,start=AudioBufferSourceNode.prototype.start;
            AudioBufferSourceNode.prototype.start=function(...args){if(this.loop)m.loops++;return start.apply(this,args)};
            GameAudio.prototype.fx=function(id,...args){window.waves=this;
              const r=fx.call(this,id,...args);
              m.calls[id]=(m.calls[id]||0)+1;m.peak=Math.max(m.peak,this.voices.length);
              return r;};
            a.tick=function(dt,...args){
              window.live=this;
              const before=performance.now(),playing=this.active&&!this.paused;
              const r=tick.call(this,dt,...args);
              if(playing){
                if(prev)m.frames.push(+(before-prev).toFixed(3));
                prev=before;m.count++;
              }else prev=null;
              return r;
            };
          });
        })()""")
        p.goto((game/'index.html').as_uri())
        p.click('#play')
        p.wait_for_function("window.live?.active&&live.summit")
        info=p.evaluate("""()=>{let r=live.world.renderer,g=r.getContext(),d=g.getExtension('WEBGL_debug_renderer_info');
          return {gpu:d?g.getParameter(d.UNMASKED_RENDERER_WEBGL):null,internal:r.getDrawingBufferSize(new THREE.Vector2()).toArray(),
          output:[innerWidth,innerHeight],preset:live.settings.quality,settings:live.settings.difficulty}}""")
        start=time.monotonic()
        info.update(startUTC=time.time(),runtime=b.version,os=platform.platform(),seconds=duration,app=hashlib.sha256((game/'engine/app.js').read_bytes()).hexdigest())
        put('start.json',info);print(info,flush=True)
        check=0;cycle=-1;key=None;end=0
        while True:
            t=time.monotonic()-start
            if t>=check or t>=duration:
                row=p.evaluate("""()=>{const r=live.world.renderer.info,a=window.waves;
                  return {frames:monitor.frames.splice(0),events:monitor.events.splice(0),calls:monitor.calls,
                    maxVoices:monitor.peak,loops:monitor.loops,loss:monitor.loss,framesTotal:monitor.count,
                    memory:r.memory,programs:r.programs.length,actors:live.world.dynamic.children.length,
                    tick:live.time,hp:live.player.hp,node:live.node.task,context:a?.context?.state,
                    voices:a?.voices?.length,hidden:document.hidden,dialog:document.querySelector('dialog[open]')?.dataset.page,
                    saved:JSON.parse(localStorage.getItem('astra-profile-02')).campaign.record.retries}}""")
                row.update(wall=t,utc=time.time(),heap=cdp.send('Runtime.getHeapUsage'),dom=cdp.send('Memory.getDOMCounters'))
                frames=row.pop('frames');row['pacing']=metrics(frames)
                with gzip.open(out/'frames.ndjson.gz','at') as f:f.write(json.dumps(frames)+'\n')
                allframes.extend(frames)
                if len(log)>1 and row['framesTotal']==log[-2]['framesTotal']:raise RuntimeError('Playback stalled for 20 s')
                log.append(row)
                with (out/'samples.ndjson').open('a') as f:f.write(json.dumps(row)+'\n')
                put('status.json',dict(elapsed=t,retries=len(retry),row=row,errors=errors))
                if check%120==0:print(round(t),row['framesTotal'],row['heap']['usedSize'],len(retry),flush=True)
                check+=10
                if t>=duration:break
            if p.evaluate("live.dead && document.querySelector('dialog[open]')?.dataset.page==='death'"):
                if key:p.keyboard.up(key);key=None
                mark=time.monotonic()
                p.locator('dialog .option').filter(has_text='Retry encounter').first.click()
                p.wait_for_function('live.active&&!live.dead&&!live.paused')
                retry.append([t,round(1000*(time.monotonic()-mark),2)])
                with (out/'retry.ndjson').open('a') as f:f.write(json.dumps(retry[-1])+'\n')
            if key and t>end:p.keyboard.up(key);key=None
            if int(t/3)>cycle and p.evaluate("live.active&&!live.paused"):
                cycle=int(t/3);key=['a','d','l','q','j','k','r','Space'][cycle%8]
                p.keyboard.down(key);end=t+.38
            p.wait_for_timeout(140)
        result=dict(info=info,wall=log[-1]['wall'],pacing=metrics(allframes),retries=len(retry),
            retryMs=metrics([x[1] for x in retry]),first=log[0],last=log[-1],errors=errors,
            hidden=sum(q['hidden'] for q in log),visibility=[x for q in log for x in q['events']],
            nodes=sorted(set(q['node'] for q in log)),audio=sorted(set(str(q.get('context')) for q in log)))
        put('result.json',result)
        print('completed',result['wall'],result['pacing'],errors,flush=True)
        c.close();b.close()
if __name__=='__main__':main()
