"""Later-stage selection by actual multi-pass submission counts. Not a timing trace."""
from bench import *
out=BASE/'later-census.json'
game,ref=control()
assert all(hashlib.sha256((game/k).read_bytes()).hexdigest()==h for k,h in ref['files'].items())
with sync_playwright() as pw,pw.chromium.launch(headless=True,args=GPU_ARGS) as b:
    ctx,p,log=open_page(b,1080)
    p.set_viewport_size(dict(width=1920,height=1080))
    p.add_init_script("""localStorage.setItem('astra-settings-01',JSON.stringify({quality:'high',motion:false,sound:false,difficulty:'standard'}));
      localStorage.setItem('astra-story-01',JSON.stringify({cursor:'stairs'}));
      document.addEventListener('DOMContentLoaded',()=>{
        const proto=AstraArena.prototype,enter=proto.enter,step=proto.tick;
        proto.enter=function(...args){const r=enter.apply(this,args);window.ar=this;return r;};
        proto.tick=()=>{};
        window.survey=({id,tape})=>{
          const a=ar,w=a.world,r=w.renderer;
          r.info.autoReset=false;
          a.enter(AstraStory.nodes[id],a.settings);
          const samples=[];
          for(let j=0;j<tape.end-80&&a.active&&!a.dead;j++){
            for(const [t,k,v,y] of tape.inputs)if(t===j){
              if(k==='pointer')a.pointer(v,y);else a.input(k,v);
            }
            step.call(a,1/60,true);
            if(j%60<3&&a.active){
              r.info.reset();a.present(j%60?1/60:58/60,1);
              samples.push({j,calls:r.info.render.calls,triangles:r.info.render.triangles,foes:a.foes.filter(e=>e.hp>0).length,
                geos:r.info.memory.geometries,textures:r.info.memory.textures});
            }
          }
          return samples;
        };
      });""")
    p.goto((game/'index.html').as_uri())
    p.locator('#play').click()
    p.wait_for_function('!!window.ar',timeout=100000)
    counts={}
    for k,v in data.items():
        if k=='arrival':continue
        rows=p.evaluate('v=>survey(v)',dict(id=k,tape=v))
        def peak(key):
            return max(sum(i[key] for i in rows[j:j+3])/3 for j in range(0,len(rows)-2,3))
        counts[k]=dict(rows=rows,draws=peak('calls'),tris=peak('triangles'))
        print(k,round(counts[k]['draws']),round(counts[k]['tris']),flush=True)
    pick=max(counts,key=lambda k:counts[k]['draws'])
    write(out,dict(samples=counts,pick=pick,log=log))
    print('selected',pick,log,flush=True)
    assert not any(log.values())
    ctx.close()
