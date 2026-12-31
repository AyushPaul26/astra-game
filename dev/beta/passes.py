"""Supplemental first-use pass attribution, separate from the frame-budget runs."""
from pathlib import Path
import json,sys,statistics
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'release'))
import pacing as probe
from soak import metrics
watch="""(()=>{
const desc=Object.getOwnPropertyDescriptor(HTMLImageElement.prototype,'src');
const jobs=window.imageJobs=[];
Object.defineProperty(HTMLImageElement.prototype,'src',{...desc,set(v){
  const t=performance.now();
  desc.set.call(this,v);
  if(typeof v==='string'&&v.startsWith('data:image/'))
    jobs.push(this.decode().then(()=>[this.naturalWidth,this.naturalHeight,performance.now()-t],()=>[0,0,performance.now()-t]));
}});
})();"""
def run(game,out):
    out.mkdir(parents=True)
    results=[]
    with probe.sync_playwright() as pw:
        b=pw.chromium.launch(headless=True,args=probe.GPU_ARGS)
        for mode in ('off','local','mirror'):
            ctx,p,log=probe.open_page(b,1080)
            p.set_viewport_size(dict(width=1920,height=1080))
            opts=dict(quality='native',sound=True,difficulty='standard',motion=False,touch=False,coastalRoute=True,
                residentPort=True,reflections=mode,waterReflection=mode!='off')
            args=dict(id='arrival',variant='base',options=opts,tape=probe.data['arrival'],screening=False)
            p.add_init_script(watch+'('+ (probe.profile/'probe.js').read_text(encoding='utf8')+')('+json.dumps(args)+');')
            p.goto((game.resolve()/'index.html').as_uri())
            decode=p.evaluate('Promise.all(imageJobs)')
            assert all(i[0] for i in decode)
            raw=probe.sample(p,log,out,mode,480)
            rows=raw['rows'];first=raw['loads'][0]['passes']
            data={'mode':mode,'images':decode,'internal':[raw['final']['w'],raw['final']['h']],'renderer':raw['info']['gpu']}
            for k in ('mainN','shadowN','reflectN','reflectCalls','reflectTris','mainCalls','mainTris'):
                data[k]=first[k]+sum(r[k] for r in rows)
            for k in ('reflect','shadow','hero','attachment','blend','pose','sim','ui','gpu'):
                data[k]=metrics([r[k] for r in rows if r[k]!=None and (k not in ('reflect','shadow') or r[k+'N'])])
            print(mode,data['mainN'],data['reflectN'],data['reflectCalls'],data['reflectTris'],flush=True)
            results.append(data);(out/'pass.json').write_text(json.dumps(results,indent=2))
            assert not raw['fail'] and not any(log[k] for k in ('pageerror','error','external','failed'))
            ctx.close()
        b.close()
    assert results[0]['reflectN']==0 and all(r['reflectN'] for r in results[1:])
    assert results[2]['reflectTris']>results[1]['reflectTris']
if __name__=='__main__':run(Path(sys.argv[1]),Path(sys.argv[2]))
