// Local specimen review. Run the real game separately to test movement and contact.
(()=>{
  const $=id=>document.getElementById(id),{T,World,v}=Astra3D,canvas=document.querySelector('canvas');
  const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
  renderer.outputColorSpace=T.SRGBColorSpace;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
  const scene=new T.Scene(),cam=new T.PerspectiveCamera(33,1,.045,50);
  const group=new T.Group(),world={dynamic:group,release:World.prototype.release};
  const sky=new T.HemisphereLight(),key=new T.DirectionalLight(),rim=new T.DirectionalLight();
  key.position.set(3.1,5.8,-3.1);rim.position.set(-4,4,4);
  key.castShadow=true;key.shadow.mapSize.set(2048,2048);
  Object.assign(key.shadow.camera,{left:-3,right:3,bottom:-3,top:3,near:.01,far:16});
  key.shadow.camera.updateProjectionMatrix();key.shadow.bias=-.00024;key.shadow.normalBias=.009;
  const ground=new T.Mesh(new T.PlaneGeometry(60,60),new T.MeshStandardMaterial({color:0x243442,roughness:1}));
  ground.receiveShadow=true;ground.rotation.x=-Math.PI/2;
  scene.add(group,sky,key,rim,ground);
  const profiles={
    Neutral:[0xddefff,0xa69588,1.02,0xfff4de,1.91,0xbbe8ff,1.12,0x607382],
    Sunset:[0xffe8c9,0x8a7264,1.04,0xffd298,2.65*.86,0xffe6cb,1.04,0xc8af97],
    'First bell':[0xa9c6df,0x664d4a,.79,0xc0d4ff,1.92*.86,0xadc6ed,.78,0x63708b]
  };
  const lin=n=>new T.Color(n).convertSRGBToLinear();
  function light(){
    const [a,b,c,d,e,f,g,h]=profiles[$('light').value];
    sky.color=lin(a);sky.groundColor=lin(b);sky.intensity=c;
    key.color=lin(d);key.intensity=e;rim.color=lin(f);rim.intensity=g;
    scene.background=lin(h);scene.fog=new T.Fog(lin(h),4,12);
    ground.material.color=lin(h).multiplyScalar(.72);
    key.castShadow=$('shadows').checked;
  }
  const target=v(),clock=new T.Clock();
  let entries=[],lease,level,token=0,playing=true,phase=.3,yaw=0,tilt=.046,distance=4.67;
  function orient(){
    const view=$('view').value;
    yaw=({Front:0,Back:Math.PI,Side:Math.PI/2,Arun:-.39,Shell:.4})[view];
    const close=view==='Arun'||view==='Shell';
    const high=['overhead','wind','strike'].includes($('action').value);
    target.set(close?(view==='Arun'?.91:-.91):0,close?1.74:high?1.51:1.13,0);
    tilt=.046;distance=close?2.04:high?6.32:4.67;
    group.rotation.y=0;
    entries.forEach(({model},i)=>{
      model.root.position.set(i?-.91:.91,0,0);
      if(view==='Side')model.root.position.set(0,0,i?.91:-.91);
    });
  }
  function release(){
    for(const {model} of entries)model.dispose();
    entries=[];lease?.release();lease=null;
  }
  function setClip(){
    for(const e of entries){
      const r=e.model.rig;r.mixer.stopAllAction();
      e.action=r.mixer.clipAction(r.clips.get($('action').value));
      e.action.reset().setLoop(T.LoopOnce,1).play();e.action.clampWhenFinished=true;e.action.paused=true;
    }
  }
  async function load(){
    const stamp=++token;
    try{
      $('status').textContent='Opening local rigs…';
      const requested=+$('lod').value,next=await Astra3D.preloadRig(undefined,requested,true);
      if(stamp!==token){next.release();return;}
      release();lease=next;
      entries=['Arun','shade'].map((name,i)=>{
        const model=Astra3D.fighter(world,name,'sword',lease,i);
        if(!model.rig)throw Error('Cannot create '+name);
        model.pose({time:0});model.rig.blade.parent.rotation.set(0,0,0);
        const soles=[];
        model.rig.body.traverse(o=>{
          if(!o.isSkinnedMesh)return;
          const p=o.geometry.attributes.position;
          for(let i=0;i<p.count;i++)if(p.getY(i)<.04)soles.push([o,i]);
        });
        return {model,name,soles};
      });
      level=requested;
      setClip();orient();light();
      $('status').textContent=[...lease.actors.values()].map(k=>k.stats.triangles.toLocaleString('en-US')).join('  /  ')+' triangles · Drag to orbit';
      render();
    }catch(e){$('status').textContent='Unavailable · '+e.message;throw e;}
  }
  let w,h;
  const sole=v();
  function render(){
    if(w!==canvas.clientWidth||h!==canvas.clientHeight){
      w=canvas.clientWidth;h=canvas.clientHeight;renderer.setSize(w,h,false);
      cam.aspect=w/h;cam.updateProjectionMatrix();
    }
    for(const e of entries){
      const r=e.model.rig;
      e.action.time=phase*e.action.getClip().duration;r.mixer.update(0);
      // Inspection clips are rotations only. Seat the lowest boot vertex on
      // the studio plinth, including the full-flex diagnostic crouch.
      e.model.root.position.y=0;
      e.model.root.updateMatrixWorld(true);
      let min=Infinity;
      for(const [mesh,i] of e.soles)min=Math.min(min,mesh.getVertexPosition(i,sole).applyMatrix4(mesh.matrixWorld).y);
      if(Number.isFinite(min))e.model.root.position.y=-min;
      for(const prop of Object.values(r.props))prop.visible=$('gear').checked;
      r.blade.visible=$('gear').checked;
    }
    const d=distance*Math.max(1,1.22/cam.aspect);
    cam.position.set(Math.sin(yaw)*Math.cos(tilt)*d,Math.sin(tilt)*d,-Math.cos(yaw)*Math.cos(tilt)*d).add(target);
    cam.lookAt(target);renderer.render(scene,cam);
  }
  function play(value){playing=value;$('pause').textContent=playing?'Pause':'Play';}
  function frame(){
    const dt=Math.min(clock.getDelta(),.05);
    if(playing){phase=(phase+dt*.55)%1;$('seek').value=phase;}
    render();requestAnimationFrame(frame);
  }
  $('lod').onchange=load;
  $('action').onchange=()=>{setClip();orient();};$('light').onchange=$('shadows').onchange=light;
  $('view').onchange=orient;$('pause').onclick=()=>play(!playing);
  $('seek').oninput=()=>{play(false);phase=+$('seek').value;};
  canvas.onpointerdown=e=>canvas.setPointerCapture(e.pointerId);
  canvas.onpointermove=e=>{
    if(canvas.hasPointerCapture(e.pointerId)){
      yaw+=e.movementX*.008;tilt=Astra3D.clamp(tilt+e.movementY*.006,-.15,1.23);
    }
  };
  canvas.onwheel=e=>{e.preventDefault();distance=Astra3D.clamp(distance+e.deltaY*.003,1.4,8);};
  window.review={
    async shot(lod,view,lighting,clip,t,cast=true){
      play(false);phase=t;$('seek').value=t;
      $('view').value=view;$('light').value=lighting;$('action').value=clip;$('shadows').checked=cast;
      if(level!==lod){$('lod').value=lod;await load();}
      setClip();light();orient();render();
      return entries.map(e=>({name:e.name,props:Object.keys(e.model.rig.props),action:e.action.getClip().name}));
    },get ready(){return entries.length===2;},get entries(){return entries;}
  };
  window.addEventListener('pagehide',()=>{token++;release();renderer.dispose();},{once:true});
  load().then(frame);
})();
