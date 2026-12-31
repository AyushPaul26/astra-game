"""Measure actual renderer settings with menu input, a fixed camera and controlled clock."""
from pathlib import Path
import json,sys
from localweb import serve,prefix
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'release'))
from faults import setup,db,option,sync_playwright
args=['--use-angle=d3d11','--force-high-performance-gpu']
measure="""()=>{
const w=a.world,r=w.renderer,gl=r.getContext(),canopy=[];
const draw=r.render;let draws=0;
r.render=function(...args){draws++;return draw.apply(this,args)};
a.draw(0);r.render=draw;
w.scene.traverse(o=>{if(o.material?.userData?.canopy)canopy.push([o.geometry.drawRange.count,o.geometry.index.count])});
const mat=AstraMaterials.stone.map;
const px=new Uint8Array(4*16*16);
gl.readPixels(r.domElement.width>>1,r.domElement.height>>1,16,16,gl.RGBA,gl.UNSIGNED_BYTE,px);
return {cfg:w.display,shadow:w.keyLight.shadow.mapSize.x,canopy,water:w.reflections,
resolution:[r.domElement.width,r.domElement.height],draws,ao:w.finish?.u.useAO.value,
post:w.finish?.u.detailGain.value,edge:w.finish?.u.useAA.value,ms:w.finish?.ms,aa:gl.getContextAttributes().antialias,
tex:[mat?.image?.width,mat?.anisotropy],weather:w.weatherPoints.geometry.drawRange.count,
shake:w.shakeScale,fov:w.camera.fov,pixel:Math.max(...px.filter((_,i)=>i%4!==3)),error:gl.getError()}
}"""
def run(game,out,legacy=False):
    out.mkdir(parents=True)
    data=dict(errors=[],failed=[],observations={})
    with serve(game) as (url,missing),sync_playwright() as pw:
        b=pw.chromium.launch(headless=True,args=args)
        p=b.new_page(viewport=dict(width=1280,height=720))
        p.on('pageerror',lambda e:data['errors'].append(str(e)))
        p.on('console',lambda m:data['errors'].append(m.text[:450]) if m.type=='error' else None)
        p.on('requestfailed',lambda q:data['failed'].append(q.url))
        setup(p,'gateFight',{'quality':'performance','sound':False},manual=True)
        try:
            p.goto(url+prefix[1:]+'?dev=1')
            p.click('#play');p.wait_for_function("window.a?.active",timeout=30000)
            p.evaluate("a.draw(0)")
            p.wait_for_timeout(450)
            def shot(name):
                row=p.evaluate(measure)
                data['observations'][name]=row;print(name,row['resolution'],row['pixel'],row['error'],row['tex'],len(row['canopy']),flush=True)
                p.screenshot(path=out/(name+'.png'))
            shot('low')
            if legacy:return
            def change(name,options):
                p.keyboard.press('Escape')
                option(p,'Settings').click()
                assert not p.locator('text=Test GLB').count()
                for k,v in options.items():
                    knob=p.locator('[data-option='+k+']')
                    if type(v)==bool:knob.set_checked(v)
                    elif type(v)==int:knob.press('End' if v else 'Home')
                    else:knob.select_option(v)
                if name=='ultra':p.screenshot(path=out/'settings.png')
                option(p,'Done').click()
                if p.locator('dialog[open]').count():p.keyboard.press('Escape')
                p.wait_for_timeout(180)
                shot(name)
            change('medium',{'quality':'balanced'})
            change('high',{'quality':'native'})
            change('ultra',{'quality':'ultra'})
            change('custom',dict(quality='custom',renderScale='0.7',texture='compact',shadow='standard',reflections='mirror',
                                 aa='edge',ao='on',particles='light',vegetation='sparse',post='detail',fov=1,fps='30',shake=0))
            saved=db(p)['settings']
            p.reload();p.click('#play');p.wait_for_function('window.a?.active')
            shot('reload')
            assert saved==db(p)['settings']
            change('off',dict(ao='off',post='off',aa='off',shake=1,motion=True))
            change('restore',dict(quality='performance',fps='0',motion=False))
            obs=data['observations']
            assert all(r['pixel']>0 and not r['error'] for r in obs.values())
            assert [obs[k]['shadow'] for k in ('low','medium','high','ultra')]==[512,1024,1536,2048]
            assert obs['ultra']['ao']==1 and obs['ultra']['ms'] and obs['ultra']['post']>0
            r=obs['reload']
            assert r['resolution']==[896,504] and r['edge']==1 and r['fov']==75 and r['shake']==0 and r['cfg']['fps']==30
            assert obs['off']['shake']==0 and obs['restore']['shake']==1 and obs['off']['edge']==0 and not obs['off']['ms']
            assert r['tex'][0]*2==obs['low']['tex'][0] and obs['restore']['tex']==obs['low']['tex']
            assert r['weather']<obs['low']['weather'] and r['canopy'] and all(n<m for n,m in r['canopy'])
            assert not missing and not data['errors'] and not data['failed']
            data['pass']=True
        finally:
            data['missing']=missing
            print(str(data['errors'])[:400],missing)
            (out/'settings.json').write_text(json.dumps(data,indent=2))
            b.close()
if __name__=='__main__':run(Path(sys.argv[1]),Path(sys.argv[2]),'--legacy' in sys.argv)
