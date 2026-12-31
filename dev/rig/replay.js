// Installed only in an isolated Playwright context. Keep real rendering, pose and combat.
({preview,slow})=>{
  const study=window.study={events:[],frame:0,states:[],hits:[]};
  localStorage.setItem('astra-story-01',JSON.stringify({cursor:'gateFight'}));
  localStorage.setItem('astra-settings-01',JSON.stringify({quality:'high',difficulty:'standard',
    sound:false,motion:false,touch:false,greybox:true,rigTest:preview}));
  const check=(v,m)=>{if(!v)throw Error(m);};
  document.addEventListener('DOMContentLoaded',()=>{
    const proto=AstraArena.prototype,{enter,tick,takeDamage}=proto;
    let a;
    proto.tick=()=>{}; // advance only via step() below
    proto.enter=function(...args){
      a=this;
      const result=enter.apply(a,args);
      study.start=a.player.pos.toArray();
      const gl=a.world.renderer.getContext(),info=gl.getExtension('WEBGL_debug_renderer_info');
      study.device=gl.getParameter(info?info.UNMASKED_RENDERER_WEBGL:gl.RENDERER);
      study.resolution=[gl.drawingBufferWidth,gl.drawingBufferHeight];
      return result;
    };
    proto.takeDamage=function(damage,from,...args){
      const hp=this.player.hp;
      const result=takeDamage.call(this,damage,from,...args);
      if(this.player.hp!==hp)study.hits.push([study.frame,from?.type,hp,this.player.hp]);
      return result;
    };
    if(slow){
      const preload=Astra3D.preloadRig;
      Astra3D.preloadRig=async signal=>{
        study.loading=true;
        signal.addEventListener('abort',()=>study.aborted=true);
        await new Promise(resolve=>study.resume=resolve);
        try{return await preload(signal);}
        finally{study.settled=true;}
      };
    }
    const tape=new Map([[2,'+KeyW'],[24,'-KeyW'],[43,'+KeyF'],[46,'-KeyF'],
      [184,'+KeyJ'],[190,'-KeyJ'],[210,'+KeyJ'],[216,'-KeyJ']]);
    const advance=(n,draw=true)=>{
      for(let i=0;i<n;i++)tick.call(a,1/60,!draw||i<n-1);
    };
    const shades=()=>a.foes.filter(e=>e.type==='shade');
    const relative=(m,p)=>m.root.worldToLocal(p);
    function sample(f){
      const m=f.model,r=m.rig,tip=a.bladePath(f).tip;
      const hand=relative(m,r.grip.getWorldPosition(Astra3D.v()));
      return {state:r.state,time:r.time,hand:hand.toArray(),q:r.grip.parent.quaternion.toArray(),
        error:r.grip.worldToLocal(tip.clone()).distanceTo(Astra3D.v(0,1.165,.015)),tip:relative(m,tip).toArray()};
    }
    study.step=()=>{
      for(let i=0;i<2;i++){
        const edge=tape.get(++study.frame);
        if(edge){
          a.input(edge.slice(1),edge[0]==='+');
          study.events.push([study.frame,edge]);
        }
        advance(1,i===1);
        if(shades()[0]?.model.rig)study.states.push(shades().map(sample));
      }
    };
    study.report=()=>({
      device:study.device,resolution:study.resolution,quality:a.world.quality,
      settings:a.settings,originalScripts:[...document.scripts].map(s=>s.src.split('/').pop()),
      hud:!document.querySelector('#hud').hidden,mission:document.querySelector('#mission-text').innerText,
      foes:a.foes.map(f=>[f.type,!!f.model.rig,f.hp,typeof f.model.pose,typeof f.model.sample,!!f.model.ring]),
      frames:study.frame,events:study.events,hits:study.hits,hp:a.player.hp,start:study.start,pos:a.player.pos.toArray(),
      samples:study.states.length,actions:[...new Set(study.states.flat().map(x=>x.state))],
      maxTipError:Math.max(0,...study.states.flat().map(x=>x.error)),pool:Astra3D.rigs?.stats()||null
    });
    const counts=()=>{const r=a.world.renderer;return {...r.info.memory,programs:r.info.programs.length,
      children:a.world.dynamic.children.length,pool:Astra3D.rigs.stats()};};
    const skin=m=>{let mesh;m.rig.body.traverse(o=>{if(o.isSkinnedMesh)mesh=o;});return mesh;};
    const distance=(p,q)=>Math.hypot(...p.map((x,i)=>x-q[i]));
    study.prove=async()=>{
      const {node,settings,world}=a;
      const restart=async()=>{
        const lease=await Astra3D.preloadRig();
        a.enter(node,settings,lease);advance(54);
      };
      const clear=()=>{a.clear();world.draw(0);return counts();};
      const proof={};
      clear();await restart();
      const [e,f]=shades(),m=e.model,n=f.model;
      const s=skin(m),t=skin(n),material=s.material;
      check(s.geometry===t.geometry&&material===t.material,'resources must share');
      check(s.skeleton!==t.skeleton&&s.skeleton.bones.every((b,i)=>b!==t.skeleton.bones[i])&&
        m.rig.grip!==n.rig.grip&&m.rig.mixer!==n.rig.mixer,'skeletons and mixers must be independent');
      check(m.rig.grip.parent.name==='Hand_R'&&m.rig.blade.parent.parent===m.rig.grip,'socket hierarchy');
      check(material.map.colorSpace===THREE.SRGBColorSpace&&material.roughnessMap.colorSpace===THREE.NoColorSpace
        &&!material.map.flipY&&!material.roughnessMap.flipY,'material encoding');
      proof.identity={shared:['geometry','material','maps'],separate:['bones','skeletons','sockets','mixers'],
        color:material.map.encoding,data:material.roughnessMap.encoding};
      const start=[sample(e),sample(f)];
      m.rig.mixer.timeScale=0;
      advance(8);
      const end=[sample(e),sample(f)];
      proof.freeze={start,end,motion:start.map((p,i)=>({hand:distance(p.hand,end[i].hand),tip:distance(p.tip,end[i].tip),
        rotation:distance(p.q,end[i].q)}))};
      const [still,moving]=proof.freeze.motion;
      check(still.hand<1e-6&&still.tip<1e-6&&moving.hand>.001&&moving.tip>.001&&moving.rotation>.001,'independent hand motion '+JSON.stringify(proof.freeze.motion));
      m.rig.mixer.timeScale=1;
      const disposed={geometry:0,material:0,texture:0};
      for(const [id,item] of Object.entries({geometry:s.geometry,material,texture:material.map}))
        item.addEventListener('dispose',()=>disposed[id]++);
      a.rig.release();m.dispose();m.dispose();
      check(counts().pool.refs===1&&!Object.values(disposed).some(Boolean),'early release');
      world.draw(0);clear();
      check(Object.values(disposed).every(n=>n===1),'shared disposal exactly once');
      proof.disposed=disposed;
      const ctl=new AbortController(),p=Astra3D.rigs.acquire(ctl.signal),q=Astra3D.preloadRig();
      ctl.abort();
      const [aborted,other]=await Promise.allSettled([p,q]);
      check(aborted.status==='rejected'&&aborted.reason.name==='AbortError'&&other.status==='fulfilled','single waiter cancellation');
      check(counts().pool.refs===1,'unbalanced concurrent refs');
      other.value.release();
      proof.cancelOne=counts().pool;
      const solo=new AbortController(),late=Astra3D.rigs.acquire(solo.signal);
      solo.abort();
      await late.then(()=>check(false,'stale acquire'),err=>check(err.name==='AbortError','abort reason'));
      for(let i=0;i<100&&counts().pool.unloads<counts().pool.loads;i++)await new Promise(r=>setTimeout(r,20));
      proof.cancelAll=counts().pool;
      check(proof.cancelAll.refs===0&&proof.cancelAll.unloads===proof.cancelAll.loads,'late parse disposal');
      proof.cycles=[];
      for(let i=0;i<10;i++){
        await restart();
        advance(30); // sample after the last randomized spawn particle has expired
        const loaded=counts(),unloaded=clear();
        proof.cycles.push({loaded,unloaded});
        check(loaded.pool.refs===3&&loaded.pool.actors===2&&loaded.pool.entries===1,'loaded pool');
        check(!unloaded.pool.refs&&!unloaded.pool.actors&&!unloaded.pool.entries&&!unloaded.children&&
          unloaded.pool.loads===unloaded.pool.unloads,'unloaded pool');
      }
      return proof;
    };
  });
}
