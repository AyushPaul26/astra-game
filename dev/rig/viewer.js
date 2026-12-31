// Offline diagnostic scene using the same preload, fighter, pose and sample paths as the gate.
(async()=>{
  'use strict';
  const $=id=>document.getElementById(id),status=$('status');
  const controller=new AbortController(),models=[];
  let renderer,lease,frame;
  window.addEventListener('pagehide',()=>{
    controller.abort();cancelAnimationFrame(frame);
    for(const model of models)model.dispose();
    lease?.release();renderer?.dispose();
  },{once:true});
  try{
    const {T,World,v}=Astra3D,canvas=document.querySelector('canvas');
    renderer=new T.WebGLRenderer({canvas,antialias:true});
    renderer.outputColorSpace=T.SRGBColorSpace;
    renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
    renderer.setPixelRatio(Math.min(2,devicePixelRatio));
    const scene=new T.Scene(),camera=new T.PerspectiveCamera(37,1,.03,50);
    const world={dynamic:new T.Group(),release:World.prototype.release};
    scene.background=new T.Color(0x202e3a).convertSRGBToLinear();
    scene.fog=new T.Fog(scene.background,5,16);
    const key=new T.DirectionalLight(0xffe2b7,2.4),rim=new T.DirectionalLight(0x94d8ff,1.9);
    key.position.set(3,6,-3);key.castShadow=true;key.shadow.mapSize.set(2048,2048);key.shadow.bias=-.0003;
    rim.position.set(-3,4,3);
    const floor=new T.Mesh(new T.PlaneGeometry(30,30),new T.MeshStandardMaterial({color:0x101a23,roughness:1}));
    floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;
    const grid=new T.GridHelper(24,48,0x405b66,0x273943);
    grid.position.y=.003;grid.material.transparent=true;grid.material.opacity=.24;
    scene.add(world.dynamic,new T.HemisphereLight(0xe1f6ff,0xc7ab8a,1.16),key,rim,floor,grid);
    lease=await Astra3D.preloadRig(controller.signal);
    const stats=lease.stats;
    $('budget').textContent=stats.triangles.toLocaleString('en-US')+' triangles  ·  '+stats.joints+' joints  ·  '+stats.drawCalls+' body draw per actor';
    const helpers=[],markers=[],times=[0,.26];
    const pinGeometry=new T.SphereGeometry(.017,10,8);
    const jointTint=new T.MeshBasicMaterial({color:0x66efff,depthTest:false});
    const socketTint=new T.MeshBasicMaterial({color:0xff6248,depthTest:false});
    for(let i=0;i<2;i++){
      const m=Astra3D.fighter(world,'shade','sword',lease,i);
      if(!m.rig)throw Error('Actor creation failed');
      models.push(m);m.root.position.x=i?-.86:.86;
      const bones=new T.SkeletonHelper(m.rig.body);
      bones.material.depthTest=false;bones.material.transparent=true;bones.renderOrder=8;
      const pins=new T.Group();
      for(const name of [...lease.meta.skeleton.joints,...Object.values(lease.meta.sockets)]){
        const joint=m.rig.body.getObjectByName(name);
        const pin=new T.Mesh(pinGeometry,joint.isBone?jointTint:socketTint);
        if(!joint.isBone)pin.scale.setScalar(1.45);
        pin.renderOrder=joint.isBone?9:10;pin.userData.joint=joint;pins.add(pin);
      }
      const tip=new T.Mesh(new T.SphereGeometry(.033),new T.MeshBasicMaterial({color:0xffbb53,depthTest:false}));
      tip.renderOrder=9;
      helpers.push({bones,pins});markers.push(tip);scene.add(bones,pins,tip);
    }
    status.textContent='A + B   /   shared mesh   /   separate skeletons';
    $('bones').onchange=()=>{
      status.textContent=$('bones').checked?'Cyan joints   /   red sockets   /   gold blade samples':'A + B   /   shared mesh   /   separate skeletons';
    };
    let yaw,tilt,dist,playing=true;
    const reset=()=>{yaw=.15;tilt=.15;dist=4.12;};
    reset();$('reset').onclick=reset;
    $('play').onclick=()=>{playing=!playing;$('play').textContent=playing?'Pause':'Play';};
    canvas.onpointerdown=e=>canvas.setPointerCapture(e.pointerId);
    canvas.onpointermove=e=>{
      if(!canvas.hasPointerCapture(e.pointerId))return;
      yaw+=e.movementX*.008;tilt=Astra3D.clamp(tilt+e.movementY*.006,-.11,1.35);
    };
    canvas.onwheel=e=>{e.preventDefault();dist=Astra3D.clamp(dist+e.deltaY*.003,1.8,8);};
    const clock=new T.Clock();
    let width,height;
    function draw(){
      const dt=Math.min(.05,clock.getDelta()),phase=$('action').value;
      const w=canvas.clientWidth,h=canvas.clientHeight;
      if(w!==width||h!==height){
        width=w;height=h;
        renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();
      }
      const r=dist*Math.max(1,1.37/camera.aspect);
      camera.position.set(Math.sin(yaw)*Math.cos(tilt)*r,1.03+Math.sin(tilt)*r,-Math.cos(yaw)*Math.cos(tilt)*r);
      camera.lookAt(0,1.03,0);
      models.forEach((m,i)=>{
        if(playing&&(i||!$('freeze').checked))times[i]+=dt;
        const t=times[i],speed=phase==='stride'?3:0;
        // Re-enter the non-looping reaction between previews.
        const action=phase==='hit'&&t%1>.58?'idle':phase;
        m.pose({time:t,phase:action,speed,drive:t%1});
        const {bones,pins}=helpers[i];
        bones.visible=pins.visible=$('bones').checked;
        if(pins.visible)for(const pin of pins.children)pin.userData.joint.getWorldPosition(pin.position);
        markers[i].visible=$('tips').checked;
        markers[i].position.copy(m.sample(1.24));
      });
      $('times').textContent='A  '+times[0].toFixed(2)+' s    /    B  '+times[1].toFixed(2)+' s';
      renderer.render(scene,camera);frame=requestAnimationFrame(draw);
    }
    draw();
  }catch(e){status.textContent='Could not preview rig. '+e.message;}
})();
