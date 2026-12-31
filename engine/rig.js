// Optional actor adapter. A level holds one preload lease, each actor holds its own.
(() => {
  'use strict';
  const A=window.Astra3D,{T,v}=A;
  if(T.REVISION!=='188'||!T.GLTFLoader||!T.SkeletonUtils)throw Error('The r188 actor tools are unavailable');
  const entries=new Map();
  let live=0,loads=0,unloads=0;
  function resources(scene){
    const geometry=new Set(),materials=new Set(),textures=new Set();
    scene.traverse(o=>{
      if(!o.isMesh)return;
      geometry.add(o.geometry);
      for(const m of [].concat(o.material)){
        materials.add(m);
        for(const item of Object.values(m))if(item?.isTexture)textures.add(item);
      }
    });
    return {geometry,materials,textures};
  }
  function free(scene){
    const {geometry,materials,textures}=resources(scene);
    const images=new Set();
    scene.traverse(n=>n.skeleton?.dispose());
    for(const t of textures){images.add(t.image);t.dispose();}
    for(const image of images)image?.close?.();
    for(const m of materials)m.dispose();
    for(const g of geometry)g.dispose();
  }
  async function parse(bundle){
    const {meta,base64}=bundle;
    if(typeof base64!=='string'||base64.length>45*1024**2)throw Error('Missing or oversized model');
    const raw=atob(base64),bytes=new Uint8Array(raw.length);
    for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
    const stats=AstraRigCheck.validate(meta,bytes);
    const manager=new T.LoadingManager();
    // The loader revokes embedded image URLs on success. Also clean up a failed decode.
    manager.onError=url=>{if(url.startsWith('blob:'))URL.revokeObjectURL(url);};
    const {scene,animations}=await new Promise((resolve,reject)=>{
      new T.GLTFLoader(manager).parse(bytes.buffer,'',resolve,reject);
    });
    try{
      for(const material of resources(scene).materials){
        for(const key of ['map','emissiveMap','normalMap','roughnessMap','metalnessMap','aoMap']){
          const t=material[key];if(!t)continue;
          t.colorSpace=key==='map'||key==='emissiveMap'?T.SRGBColorSpace:T.NoColorSpace;
          t.flipY=false;t.needsUpdate=true;
        }
      }
      scene.traverse(n=>{if(n.isSkinnedMesh){n.castShadow=true;n.receiveShadow=true;n.frustumCulled=false;}});
      for(const name of Object.values(meta.sockets))if(!scene.getObjectByName(name))throw Error('Missing socket '+name);
      const clips=new Map(meta.actions.map(a=>[a.id,T.AnimationClip.findByName(animations,a.clip)]));
      for(const clip of clips.values())if(!clip||clip.duration<=0||!clip.validate())throw Error('Invalid actor clip');
      return {meta,scene,clips,stats};
    }catch(e){free(scene);throw e;}
  }
  function retain(entry){
    entry.refs++;
    let done=false;
    return ()=>{
      if(done)return;
      done=true;
      if(--entry.refs===0){
        entries.delete(entry.bundle);
        if(entry.asset){free(entry.asset.scene);unloads++;}
      }
    };
  }
  function instance(entry,world,kit,slot){
    const {meta,scene,clips}=entry.asset;
    const root=new T.Group(),body=T.SkeletonUtils.clone(scene),mixer=new T.AnimationMixer(body);
    const grip=body.getObjectByName(meta.sockets.weapon),held=new T.Group();
    grip.add(held);root.add(body);
    const tools={};
    for(const id of new Set([kit,'bow']))tools[id]=A.weapon(held,id,{gold:0xd6a458,dark:0x302627});
    const ring=new T.Mesh(new T.RingGeometry(.46,.482,40),new T.MeshBasicMaterial({
      color:0xf2c387,opacity:0,transparent:true,depthWrite:false,side:T.DoubleSide}));
    ring.rotation.x=-Math.PI/2;ring.position.y=.036;root.add(ring);
    const transforms=[root,body,held],skeletons=new Set(),bones=[];
    let shared;
    body.traverse(o=>{
      if(o.isBone){transforms.push(o);bones.push(o);}
      if(o.isSkinnedMesh){
        // One bind and palette per actor, even when its props use separate primitives.
        shared??=o.skeleton;
        if(o.skeleton.bones.every((b,i)=>shared.bones[i]===b))o.skeleton=shared;
        skeletons.add(o.skeleton);
      }
    });
    const byName=name=>body.getObjectByName(name);
    const pair=name=>['L','R'].map(s=>byName(name+'_'+s));
    const hero=meta.targets[0]==='Arun';
    const poseRig=(hero||meta.id.startsWith('drowned-'))&&A.humanoidPose({
      root,body,bones,kit,tools,held,side:[-1,1],hips:byName('Hips'),chest:byName('Chest'),head:byName('Head'),
      arm:pair('Arm'),elbow:pair('Elbow'),thigh:pair('Thigh'),shin:pair('Shin'),foot:pair('Foot'),
      scarf1:byName('Scarf1'),scarf2:byName('Scarf2'),pony:byName('Pony')
    });
    const props={};
    for(const [key,name] of Object.entries(meta.props||{}))props[key]=byName(name);
    const actions=new Map();
    for(const spec of meta.actions){
      const action=mixer.clipAction(clips.get(spec.id));
      if(!spec.loop){action.setLoop(T.LoopOnce,1);action.clampWhenFinished=true;}
      actions.set(spec.id,action);
    }
    let state='',last=null,active,disposed=false;
    function select(id){
      if(id===state)return;
      const previous=active;
      active=actions.get(id);state=id;
      active.reset().setEffectiveWeight(1).setEffectiveTimeScale(1).play();
      if(active.loop===T.LoopRepeat)active.time=((slot*.37)%1)*active.getClip().duration;
      if(previous)previous.fadeOut(.065);
      if(previous)active.fadeIn(.065);
    }
    function pose(input){
      if(disposed)return;
      const {time,phase='idle',speed=0,life=1,drive=0,weapon=kit,sideHit=0}=input;
      if(hero||poseRig&&input.threat==='shade'){
        state=phase==='idle'&&speed>.25?'stride':phase;return poseRig(input);
      }
      const dt=last==null?0:A.clamp(time-last,0,.1);last=time;
      const id=phase==='wind'||phase==='strike'||phase==='hit'?phase:speed>.25?'stride':'idle';
      select(id);
      if(id==='wind'||id==='strike'){
        active.paused=true;
        active.time=A.clamp(drive,0,1)*active.getClip().duration;
      }else if(id==='stride')active.timeScale=A.clamp(speed/3,.62,1.6);
      mixer.update(dt);
      for(const [key,tool] of Object.entries(tools))tool.visible=weapon===key;
      root.visible=life>0;
      body.rotation.x=(1-life)**1.25*1.42;body.rotation.z=sideHit*(1-life)*.45;
      body.position.y=-(1-life)*.26;
    }
    function sample(distance){
      const blade=tools[kit];
      blade.updateWorldMatrix(true,false);
      return blade.localToWorld(v(0,distance,.015));
    }
    const release=retain(entry);
    world.dynamic.add(root);live++;
    function dispose(){
      if(disposed)return;
      disposed=true;
      mixer.stopAllAction();mixer.uncacheRoot(body);
      for(const s of skeletons)s.dispose();
      // Only the weapon and telegraph are instance-owned. Never traverse
      // shared glTF geometry in the world's general disposal pass.
      root.remove(body);root.add(held);root.parent?.remove(root);
      world.release(root);release();live--;
    }
    return {root,transforms,pose,sample,ring,scale:1,dispose,
      motionRig:hero?{hips:byName('Hips'),chest:byName('Chest'),head:byName('Head'),arm:pair('Arm'),elbow:pair('Elbow'),
        hand:pair('Hand'),thigh:pair('Thigh'),shin:pair('Shin'),foot:pair('Foot'),scarf1:byName('Scarf1'),scarf2:byName('Scarf2'),
        pony:byName('Pony'),held,tools}:null,
      rig:{body,mixer,grip,blade:tools[kit],skeletons,props,clips,get state(){return state;},get time(){return active?.time||0;}}};
  }
  async function acquire(signal,bundle=window.AstraRigBundle){
    if(signal?.aborted)throw signal.reason;
    if(!bundle)throw Error('Missing model bundle');
    let entry=entries.get(bundle);
    if(!entry){
      entry={bundle,refs:0};entries.set(bundle,entry);loads++;
      entry.ready=parse(bundle).then(asset=>{
        if(!entry.refs){free(asset.scene);unloads++;}
        else entry.asset=asset;
        return asset;
      });
    }
    const release=retain(entry);
    let cancel,closed=false;
    try{
      const jobs=[entry.ready];
      if(signal)jobs.push(new Promise((_,reject)=>{
        cancel=()=>reject(signal.reason);signal.addEventListener('abort',cancel,{once:true});
      }));
      const asset=await Promise.race(jobs);
      if(signal?.aborted)throw signal.reason;
      return {meta:asset.meta,stats:asset.stats,
        create(world,kit,slot=0){
          if(closed)throw Error('Expired actor lease');
          return instance(entry,world,kit,slot);
        },
        release(){closed=true;release();}};
    }catch(e){release();throw e;}
    finally{if(cancel)signal.removeEventListener('abort',cancel);}
  }
  A.rigs={acquire,stats:()=>({entries:entries.size,actors:live,
    refs:[...entries.values()].reduce((n,e)=>n+e.refs,0),loads,unloads})};
})();
