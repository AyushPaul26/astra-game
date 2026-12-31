// Dev-only offline recorder. Real inputs and transforms, only the display clock is scheduled.
({id,tier=4,mode='coast',reflections=true,preset='high',detail='medium',sunset=false})=>{
  const run=window.trip={tick:0,poses:[],cuts:{},edges:[],contacts:[],views:{},markers:[]};
  localStorage.setItem('astra-story-01',JSON.stringify({cursor:id}));
  localStorage.setItem('astra-settings-01',JSON.stringify({characterStudy:detail,difficulty:'standard',quality:preset,
    sound:false,motion:false,greybox:mode==='grey',coastalRoute:mode==='coast',touch:false,waterReflection:reflections}));
  document.addEventListener('DOMContentLoaded',()=>{
    const proto=AstraArena.prototype,{tick,enter}=proto;
    proto.tick=()=>{};
    proto.enter=function(...args){
      if(Astra3D.shore)Astra3D.shore.review={tier,sunset};
      // Same enemies, same combat clock. Only this diagnostic asks for the earlier light.
      if(sunset){
        const load=this.world.load;
        this.world.load=function(stage,...args){return load.call(this,'gate',...args);};
      }
      const result=enter.apply(this,args),a=this,w=a.world,c=w.camera,p=a.player;
      const r=w.renderer,gl=r.getContext(),info=gl.getExtension('WEBGL_debug_renderer_info');
      run.device=gl.getParameter(info?info.UNMASKED_RENDERER_WEBGL:gl.RENDERER);
      run.internal=[gl.drawingBufferWidth,gl.drawingBufferHeight];
      run.route=w.level?.id||'old';run.tier=w.shore?.tier??0;run.settings={...a.settings};
      run.stage=a.node.stage;run.rig=!!p.model.rig;run.study=!!p.model.motion;
      run.anchors=JSON.parse(JSON.stringify(w.level||{}));
      window.gameArena=a;
      const rounded=n=>+n.toFixed(6),pos=o=>o.toArray().map(rounded);
      function pose(){return {tick:run.tick,camera:pos(c.position),rotation:pos(c.quaternion),
        target:pos(w.camTarget),zoom:rounded(c.zoom),fov:c.fov,player:pos(p.pos),
        feet:w.space.support(p.pos.x,p.pos.z)?.surface?.id,foes:a.foes.map(e=>[e.type,...pos(e.pos),e.hp])};}
      const steps=a.footstep;
      a.footstep=function(v,side){run.contacts.push([run.tick,...pos(v),side]);return steps.apply(this,arguments);};
      run.edges=id==='gateFight'?[[0,'KeyS',true],[76,'KeyS',false]]:
        [[0,'KeyW',true],[153,'KeyW',false],[171,'KeyD',true],[246,'KeyD',false],
         [264,'KeyW',true],[341,'KeyW',false],[359,'KeyE',true],[359,'KeyE',false]];
      run.start=pose();
      run.advance=(n,draw=true)=>{
        const then=run.tick;
        while(run.tick<n){
          for(const [t,key,val] of run.edges)if(t===run.tick){
            if(key==='look')a.pointer(...val);
            else a.input(key,val);
          }
          tick.call(a,1/60,true);run.tick++;
          const floor=w.space.support(p.pos.x,p.pos.z);
          run.maxGap=Math.max(run.maxGap||0,Math.abs(p.pos.y-floor.y));
          if(run.tick%10===0)run.poses.push(pose());
        }
        if(draw)a.draw((n-then)/60);
      };
      run.bookmark=(tag,side=false)=>{
        if(side){
          const camera=new THREE.OrthographicCamera(-11,11,6.1875,-6.1875,.1,110);
          camera.position.set(p.pos.x-28,17.5,p.pos.z+12);
          camera.lookAt(p.pos.x,1.5,p.pos.z-3);
          const u=w.shore?.reflection,prev=u?.value;
          if(u)u.value=0;r.render(w.scene,camera);if(u)u.value=prev;
        }else a.draw(0);
        const hit=w.space.support(p.pos.x,p.pos.z);
        run.views[tag]={...pose(),side,shadow:w.keyLight.shadow.mapSize.toArray(),calls:r.info.render.calls,
          triangles:r.info.render.triangles,skiffPasses:w.shore?.passes,reflected:w.shore?.reflection.value,
          stamps:w.shore?.prints.count,shadowInstances:w.shore?.feet.count,
          soleGaps:p.model.motion?.feet.map(f=>{
            const q=f.bone.localToWorld(new THREE.Vector3(0,-p.model.motion.sole,0));
            return rounded(q.y-(w.space.support(q.x,q.z)?.y??-10));
          }),
          marker:a.markers.map(m=>({core:m.core.visible,ring:m.stand.visible,done:m.done})),
          gap:p.pos.y-hit.y,sky:w.scene.fog?.density??0};
      };
      run.original=bookmark=>{
        const old=c.clone(),target=w.camTarget.clone();
        c.position.fromArray(bookmark.camera);c.zoom=1;c.fov=bookmark.fov;
        w.camTarget.fromArray(bookmark.target);c.lookAt(w.camTarget);c.updateProjectionMatrix();
        a.draw(0);run.fixed01=pose();
        c.copy(old);w.camTarget.copy(target);
      };
      run.report=()=>JSON.parse(JSON.stringify(run));
      return result;
    };
  });
}
