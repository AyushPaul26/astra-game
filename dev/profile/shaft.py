"""Dev-only isolated first-shot study. Accelerated traversal is not an FPS trace."""
from bench import *
out=Path(tempfile.mkdtemp(prefix='shaft-',dir=BASE))
print(out,flush=True)
game=source('study',out)
# The only change shared by both copies is a test reference to the real material and geometry.
file=game/'engine/arena.js'
anchor='  const thrownRing='
s=file.read_text(encoding='utf8')
assert s.count(anchor)==1
file.write_text(s.replace(anchor,'  window.testShaft=()=>new T.Mesh(arrowGeometry,shaftMaterial);\n'+anchor),encoding='utf8')
hook="""warm=>{
  window.proof={warm,rows:[]};
  document.addEventListener('DOMContentLoaded',()=>{
    const W=Astra3D.World.prototype,draw=W.draw;
    let first=true;
    W.draw=function(...args){
      const r=this.renderer,g=r.getContext(),t=performance.now();
      const before=r.info.programs.map(p=>p.id);
      let shaft;
      if(first&&warm){
        shaft=testShaft();
        shaft.frustumCulled=false;
        shaft.position.set(0,10000,0);
        this.scene.add(shaft);
      }
      try{return draw.apply(this,args);}
      finally{
        if(shaft)this.scene.remove(shaft);
        const ms=performance.now()-t;
        const dbg=g.getExtension('WEBGL_debug_renderer_info');
        if(first)proof.gpu=dbg&&g.getParameter(dbg.UNMASKED_RENDERER_WEBGL);
        const record={tick:film.at,ms,programs:r.info.programs.length,
          added:r.info.programs.filter(p=>!before.includes(p.id)).map(p=>[p.id,p.name]),
          flying:window.act?.arrows?.length||0,gl:g.getError()};
        if(first)proof.load=record;else proof.rows.push(record);
        first=false;
      }
    };
  });
}"""
def trial(pw,warm):
    with pw.chromium.launch(headless=True,args=GPU_ARGS) as b:
        ctx,p,log=open_page(b,1080)
        p.set_viewport_size(dict(width=1920,height=1080))
        p.set_default_timeout(70000)
        init=(HERE.parent/'resident/take.js').read_text(encoding='utf8')
        opt=dict(quality='native',difficulty='standard',motion=False,sound=False,combatSeed=90741,touch=False)
        p.add_init_script(';('+init+')('+json.dumps([dict(cursor='arrival'),opt])+');('+hook+')('+json.dumps(warm)+');')
        p.goto((game/'index.html').as_uri())
        p.locator('#play').click()
        p.wait_for_function('!!window.act?.port')
        p.evaluate('edges=>film.events=edges',data['arrival']['inputs'])
        # Keep identical real input edges and steps. Draw surrounding poses to
        # separate the first arrow from other first-use programs.
        p.evaluate("""()=>{
          for(let t=60;t<3660;t+=60)film.advance(t);
          for(let t=3660;t<3700;t++)film.advance(t);
        }""")
        r=p.evaluate('()=>({...proof,id:act.port.id,hp:act.player.hp,stats:act.stats})')
        r['log']=log
        write(out/('primed.json' if warm else 'original.json'),r)
        ctx.close()
        assert not any(log.values()) and '3050' in r['gpu'] and not any(x['gl'] for x in r['rows'])
        assert r['id']=='gateFight'
        r['firstShot']=next(x for x in r['rows'] if x['flying'])
        print(warm,r['load']['ms'],r['firstShot'],flush=True)
        return r
with sync_playwright() as pw:
    a=trial(pw,False)
    b=trial(pw,True)
    assert a['firstShot']['tick']==b['firstShot']['tick'] and a['hp']==b['hp'] and a['stats']==b['stats']
    write(HERE/'evidence/shaft.json',dict(folder=out.name,original=a,primed=b))
    print('PASS',flush=True)
