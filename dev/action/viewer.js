// Pose and marker review only. World drift, damage and timing are tested in Arena.
(async()=>{
  'use strict';
  const $=id=>document.getElementById(id),canvas=document.querySelector('canvas');
  const {T,v,World,clamp,arunMotion}=Astra3D;
  if(!arunMotion)throw Error('Missing local Arun study or controller');
  const {clips}=arunMotion;
  const renderer=new T.WebGLRenderer({canvas,antialias:true});
  renderer.outputEncoding=T.sRGBEncoding;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  const scene=new T.Scene(),cam=new T.PerspectiveCamera(35,1,.03,60);
  const ground=new T.Mesh(new T.PlaneGeometry(42,42),new T.MeshStandardMaterial({color:0x070d13,roughness:1}));
  ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;
  const grid=new T.GridHelper(15,60,0x607e89,0x385064);grid.position.y=.002;
  const key=new T.DirectionalLight(0xffebce,2),rim=new T.DirectionalLight(0xc3e6ff,1.6);
  key.position.set(3,5,-4);rim.position.set(-3,3,3);key.castShadow=true;
  Object.assign(key.shadow.camera,{left:-3,right:3,top:3,bottom:-3,near:.1,far:12});
  key.shadow.camera.updateProjectionMatrix();key.shadow.normalBias=.011;key.shadow.mapSize.set(1024,1024);
  const world={dynamic:new T.Group(),release:World.prototype.release,space:{support:()=>({y:0,normal:v(0,1,0)})}};
  scene.background=new T.Color(0x162331);scene.fog=new T.Fog(0x162331,5,12);
  scene.add(ground,grid,key,rim,new T.HemisphereLight(0xe1f0ff,0xae9381,1.17),world.dynamic);
  let lease;
  window.AstraMaterials??={};
  try{lease=await Astra3D.preloadRig(undefined,0,false);}catch(e){console.warn(e.message);}
  const model=Astra3D.fighter(world,'Arun','sword',lease,0);
  world.dynamic.add(model.root);
  Astra3D.mountMotion(model,world);
  const m=model.motion;
  $('note').textContent=(model.rig?'Medium GLB':'Original rig')+' · Keyframe proxy · In place · Green marks a planted foot';
  const skeleton=new T.SkeletonHelper(model.root);
  skeleton.material.depthTest=false;skeleton.renderOrder=8;scene.add(skeleton);
  const markers=m.feet.map(()=>{
    const mark=new T.Mesh(new T.TorusGeometry(.12,.009,6,36),
      new T.MeshBasicMaterial({depthTest:false,transparent:true,opacity:.9}));
    mark.renderOrder=9;mark.rotation.x=-Math.PI/2;scene.add(mark);return mark;
  });
  const sweep=new T.LineSegments(new T.BufferGeometry(),new T.LineBasicMaterial({
    vertexColors:true,depthTest:false,transparent:true,opacity:.88}));
  sweep.frustumCulled=false;sweep.renderOrder=10;scene.add(sweep);
  let yaw=2.42,tilt=.16,radius=4.82,t=0,playing=true,clip=clips.light1,history=[];
  const view={Quarter:[2.42,.16],Front:[Math.PI,.06],Back:[0,.12],Side:[Math.PI/2,.09],Above:[Math.PI,1.48]};
  for(const name of Object.keys(clips))$('clip').add(new Option(name,name));
  function trail(){
    const positions=[],colors=[],e=clip.events||{};
    function edge(a,b,color){
      positions.push(...a.toArray(),...b.toArray());colors.push(...color,...color);
    }
    if($('trails').checked&&m.sword.visible){
      let prev;
      for(const [s,base,tip] of history){
        if(s>t||s<t-.275)continue;
        const active=s>=e.contact&&s<e.close;
        edge(base,tip,active?[1,.53,.14]:[.14,.45,.55]);
        if(prev)edge(prev,tip,[.96,.94,.76]);
        prev=tip;
      }
      edge(m.sample(.18),m.sample(1.24),[1,1,.96]);
    }
    if(!sweep.geometry.attributes.position){
      for(const attr of ['position','color'])sweep.geometry.setAttribute(attr,new T.BufferAttribute(new Float32Array(48*6),3));
    }
    for(const [attr,data] of [['position',positions],['color',colors]]){
      const buffer=sweep.geometry.attributes[attr];buffer.array.set(data);buffer.needsUpdate=true;
    }
    sweep.geometry.setDrawRange(0,positions.length/3);
  }
  const seconds=x=>x.toFixed(3)+' s';
  function render(){
    m.preview(clip.name,t);
    skeleton.visible=$('rig').checked;
    markers.forEach((obj,i)=>{
      const foot=m.feet[i];obj.visible=$('plants').checked;obj.position.copy(foot.point);obj.position.y+=.014;
      obj.material.color.setHex(foot.contact?0x5efac7:0xeb9e56);
    });
    trail();
    const h=canvas.clientHeight,w=canvas.clientWidth;
    if(canvas.width!==w||canvas.height!==h)renderer.setSize(w,h,false);
    cam.aspect=w/h;cam.updateProjectionMatrix();
    cam.position.set(Math.sin(yaw)*Math.cos(tilt)*radius,1+Math.sin(tilt)*radius,Math.cos(yaw)*Math.cos(tilt)*radius);
    cam.lookAt(0,1,0);renderer.render(scene,cam);
    $('scrub').value=t/clip.duration;
    $('time').textContent=seconds(t)+' / '+seconds(clip.duration)+'\nFrame '+Math.round(t*60)+' at 60 Hz';
    $('feet').textContent=m.feet.map(f=>f.side+' '+(f.contact?'plant':'free')).join('   ')+'\nPelvis '+Math.round(m.pelvis*1000)+' mm';
    const rows=Object.entries(clip.events||{}).sort((a,b)=>a[1]-b[1]);
    $('events').textContent=rows.map(([name,s])=>(t>=s?'● ':'○ ')+name.padEnd(9)+seconds(s)).join('\n')
      ||(clip.length?'Stride '+clip.length+' m':'Body study');
  }
  function select(name,at=0){
    clip=clips[name];$('clip').value=name;t=clamp(at,0,clip.duration);history=[];
    for(let n=0;n<=clip.duration*60;n++){
      m.preview(name,n/60);history.push([n/60,m.sample(.18),m.sample(1.24)]);
    }
    render();
  }
  function play(value){playing=value;$('play').textContent=value?'Pause':'Play';}
  const step=delta=>{play(false);t=clamp(t+delta/60,0,clip.duration);render();};
  $('play').onclick=()=>play(!playing);$('prev').onclick=()=>step(-1);$('next').onclick=()=>step(1);
  $('scrub').oninput=()=>{play(false);t=+$('scrub').value*clip.duration;render();};
  $('clip').onchange=()=>select($('clip').value);
  $('view').onchange=()=>{[yaw,tilt]=view[$('view').value];render();};
  for(const id of ['plants','trails','rig'])$(id).onchange=render;
  window.onkeydown=e=>{
    if(e.target.matches('select,input,button'))return;
    if(e.code==='Space'){play(!playing);e.preventDefault();}
    if(e.code==='ArrowLeft'||e.code==='ArrowRight')step(e.code==='ArrowRight'?1:-1);
  };
  canvas.onpointerdown=e=>canvas.setPointerCapture(e.pointerId);
  canvas.onpointermove=e=>{
    if(!canvas.hasPointerCapture(e.pointerId))return;
    yaw-=e.movementX*.009;tilt=clamp(tilt+e.movementY*.008,-.21,1.5);render();
  };
  canvas.onwheel=e=>{e.preventDefault();radius=clamp(radius+e.deltaY*.003,1.3,7);render();};
  window.onresize=render;
  select('light1');
  let last=performance.now();
  function loop(now){
    if(playing){t=(t+Math.min((now-last)/1000,.1)*+$('rate').value)%clip.duration;render();}
    last=now;requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
  window.studio={ready:true,show:(name,at)=>{play(false);select(name,at);},test(){
    let trails=0,plants=0;
    for(const c of Object.values(clips)){
      select(c.name,c.events?.impact??.12);
      trails+=sweep.geometry.drawRange.count/2;plants+=m.feet.filter(f=>f.contact).length;
      if(!model.transforms.every(o=>o.matrixWorld.elements.every(Number.isFinite)))throw Error(c.name);
    }
    return {clips:Object.keys(clips).length,trails,plants,rig:!!model.rig};
  }};
  window.addEventListener('pagehide',()=>{playing=false;model.dispose?.();lease?.release();renderer.dispose();},{once:true});
})().catch(e=>{document.getElementById('note').textContent=e.message;console.error(e);});
