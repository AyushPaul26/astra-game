"""Normal-time lethal contacts. Observe browser click through the first live draw.
Prepared 01 checkpoints, standard difficulty, no HP, position, time or input edits.
"""
from faults import setup,db,option,boot,capture,sync_playwright,Path,sys,time,json
from matrix import origin
probe="""document.addEventListener('DOMContentLoaded',()=>{
  const d=window.afterDeath={hits:[],overlap:[],soundEvents:[],loops:0,starts:0,ends:0,voices:0,draws:0};
  const now=()=>performance.now();
  let cycle=0;
  for(const k of [AudioBufferSourceNode,OscillatorNode]){
    const start=k.prototype.start;
    k.prototype.start=function(...args){
      if(this.loop)d.loops++;
      d.starts++;
      this.addEventListener('ended',()=>d.ends++,{once:true});
      return start.apply(this,args);
    }
  }
  const A=AstraArena.prototype,take=A.takeDamage,draw=Astra3D.World.prototype.draw,fx=GameAudio.prototype.fx;
  A.takeDamage=function(amount,from,kind,...more){
    const hp=this.player.hp;
    const result=take.call(this,amount,from,kind,...more);
    if(hp>this.player.hp){
      d.hits.push({at:now(),cycle,from:from?.type,kind:kind||(from?'melee':'hazard'),
        hp:this.player.hp,t:this.time,x:this.player.pos.x,z:this.player.pos.z});
      if(this.dead&&!d.lethal)d.lethal=now();
    }
    return result;
  };
  GameAudio.prototype.fx=function(id,...args){
    const r=fx.call(this,id,...args);
    d.voices=Math.max(d.voices,this.voices.length);
    if(id==='boat'||id==='surf'||id==='wash'){
      const t=window.a?.time;
      // Port.prepare plays a centered one-shot at spawn. A different, spatial wash
      // comes from Nao. Compare cadence per emitter, even across retries.
      const emitter=id==='wash'?(args[1]>0?'Nao':'landing'):id;
      const prior=d.soundEvents.slice().reverse().find(x=>x.emitter===emitter);
      if(prior&&t-prior.t<1)d.overlap.push({id,cycle,t,prior});
      d.soundEvents.push({id,emitter,range:args[1],cycle,t,at:now()});
    }
    return r;
  };
  document.addEventListener('click',e=>{
    if(!e.target.closest('dialog .option')?.innerText.includes('Retry encounter'))return;
    d.click=now();d.trusted=e.isTrusted;cycle++;
  },true);
  Astra3D.World.prototype.draw=function(...args){
    const r=draw.apply(this,args);d.draws++;
    if(d.click&&!d.first&&window.a?.active&&!a.dead&&!a.paused)
      d.first={at:now(),hp:a.player.hp,wave:a.port?.wave,actors:a.foes.length};
    return r;
  };
  new MutationObserver(()=>{
    if(!d.dialog&&document.querySelector("dialog[open]")?.dataset.page==='death')
      d.dialog=now();
  }).observe(document.querySelector('dialog'),{attributes:true,attributeFilter:['open']});
});"""
def attempt(browser,game,out,row):
    ctx=browser.new_context(offline=True,viewport=dict(width=1920,height=1080))
    p=ctx.new_page();p.set_default_timeout(15000)
    node=row['cursor']
    setup(p,node,dict(quality='performance'))
    p.add_init_script(probe)
    p.on('pageerror',lambda e:row['errors'].append(str(e)))
    p.on('console',lambda m:row['errors'].append(m.text) if m.type=='error' else None)
    p.on('request',lambda r:row['errors'].append(r.url) if r.url.startswith('http') else None)
    try:
        boot(p,game)
        assert p.evaluate('a.active&&!a.dead')
        row['before']=db(p)['campaign']
        if node=='burningPier':
            p.keyboard.down('a');p.keyboard.down('w')
            p.wait_for_function('a.player.pos.z<6.5',timeout=5000)
            p.keyboard.up('w');p.keyboard.up('a')
        p.wait_for_function('afterDeath.dialog&&sound.context.state==="suspended"',timeout=70000)
        row['message']=p.locator('#modal-content').inner_text()
        capture(p,out,node+'-death')
        p.wait_for_timeout(500)
        option(p,'Retry encounter').click()
        p.wait_for_function('afterDeath.first&&sound.context.state==="running"')
        p.wait_for_timeout(3200)
        capture(p,out,node+'-retry')
        row['after']=db(p)['campaign']
        d=row['events']=p.evaluate('afterDeath')
        row['contactToDialog']=round(d['dialog']-d['lethal'],2)
        row['retryToDraw']=round(d['first']['at']-d['click'],2)
        assert d['trusted'] and d['first']['hp']==100 and not d['loops'] and not d['overlap']
        assert d['starts']>0 and d['ends']>0 and d['voices']<=19
        assert any(h['hp']==0 for h in d['hits'])
        assert row['after']['cursor']==node and row['after']['choices']==row['before']['choices']
        assert row['after']['record']==dict(row['before']['record'],retries=row['before']['record']['retries']+1)
        if node=='gateFight':
            assert d['first']['wave']==row['after']['port']['wave']==2
            assert row['after']['port']['stats']==row['before']['port']['stats']
            assert sum(s['id']=='surf' for s in d['soundEvents'])>1
            for cycle in [0,1]:
                sources=[s['emitter'] for s in d['soundEvents'] if s['cycle']==cycle]
                assert sources.count('landing')==1 and 'Nao' in sources
        assert not row['errors']
    finally:
        row['events']=p.evaluate('afterDeath')
        ctx.close()
def run(game,out,only):
    sha=origin({'candidate':game.parent})
    out.mkdir(parents=True)
    suite=dict(build=sha,cases=[])
    with sync_playwright() as pw:
        b=pw.chromium.launch(headless=True,args=['--use-angle=d3d11','--force-high-performance-gpu'])
        suite['browser']=b.version
        for id in only or ['burningPier','oniFight','gateFight']:
            row=dict(cursor=id,errors=[])
            suite['cases'].append(row)
            try:
                attempt(b,game,out,row)
                row['status']='PASS'
            except Exception:
                import traceback
                row.update(status='FAIL',failure=traceback.format_exc()[-700:])
            print(id,row['status'],row.get('retryToDraw'),row.get('failure',''),flush=True)
            (out/'death.json').write_text(json.dumps(suite,indent=2))
        b.close()
    return any(r['status']!='PASS' for r in suite['cases'])
if __name__=='__main__':sys.exit(run(Path(sys.argv[1]).resolve(),Path(sys.argv[2]).resolve(),sys.argv[3:]))
