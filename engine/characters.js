// Optional sculpted characters. Put Mixamo-rigged .glb files (plain or Draco) in
// assets/models/characters/ and run `node dev/pack-assets.cjs`. Without them, or when
// one cannot be used, the built-in figure stays. Gameplay always runs on the built-in
// skeleton: an imported body follows it, so reach, timing and saves never change.
(() => {
  'use strict';
  const A=window.Astra3D;
  if(!A)return;
  const {T,v,clamp,damp}=A;
  const Q=()=>new T.Quaternion();
  const files={Arun:'arun',Mira:'mira',Nao:'nao',tomoe:'tomoe',oni:'kurogane',aunt:'aunt',child:'child',
    deckhand:'deckhand',shade:'shade',archer:'archer',ward:'ward',runner:'runner',paper:'paper'};
  const needed=['Hips','Spine','Head','LeftArm','LeftForeArm','LeftHand','RightArm','RightForeArm','RightHand',
    'LeftUpLeg','LeftLeg','LeftFoot','RightUpLeg','RightLeg','RightFoot'];
  // Clip names as Mixamo and most tools write them, in the order they are tried.
  const wording=[['strafeL',/strafe.*left|left.*strafe/],['strafeR',/strafe.*right|right.*strafe/],['backpedal',/back/],
    ['run',/run|sprint|jog/],['walk',/walk/],['jump',/jump|fall/],['dodge',/dodge|roll|dash/],['guard',/guard|block/],
    ['heavy',/heavy|power/],['attack',/attack|slash|swing|strike|stab|thrust/],['hit',/hit|react|impact|stagger/],['down',/death|die|dying|defeat|kneel/],
    ['aim',/aim|bow|draw/],['talk',/talk|speak/],['sit',/sit/],['ready',/ready|combat.*idle|sword.*idle/],['idle',/idle|breath|stand/]];
  const plain=name=>String(name).replace(/^.*mixamorig\d*[:_]?/i,'').replace(/[^a-z0-9]/gi,'').toLowerCase();
  const meaning=name=>wording.find(([,test])=>test.test(name.toLowerCase()))?.[0]||null;

  class CharacterAssetLoader {
    constructor(source=window.AstraAssets){this.source=source;this.ready=new Map();this.failed=new Set();this.waiting=null;}
    listed(){return Object.keys(window.AstraDropIn?.models||{});}
    // Reads every listed file once. Slow or broken files never hold up a launch.
    preload(limit=9000){
      const names=this.listed();
      if(!names.length)return Promise.resolve(false);
      this.waiting??=this.readAll(names);
      let timer;
      return Promise.race([this.waiting,new Promise(done=>{timer=setTimeout(()=>done(false),limit);})]).finally(()=>clearTimeout(timer));
    }
    async readAll(names){
      try{await A.modelTools();}
      catch(error){console.info('[ASTRA] '+error.message+'. The built-in characters stay.');return false;}
      const clips=[];
      await Promise.all(names.map(async name=>{
        try{
          const bytes=await this.source.load('models',name);
          if(!bytes)throw Error('it could not be read');
          const parsed=await this.parse(bytes);
          // `arun@run.glb` or `all@run.glb` adds one animation to a character.
          const at=name.indexOf('@');
          if(at>0)clips.push([name.slice(0,at).toLowerCase(),name.slice(at+1),parsed.animations]);
          else this.ready.set(name.toLowerCase(),this.study(parsed));
        }catch(error){
          this.failed.add(name);
          console.info('[ASTRA] '+name+'.glb was not used: '+(error.message||'unknown problem')+'. The built-in character stays.');
        }
      }));
      for(const [who,id,list] of clips)for(const [name,asset] of this.ready)
        if((who==='all'||who===name)&&list[0])this.adopt(asset,list[0],meaning(id)||id);
      return this.ready.size>0;
    }
    async parse(bytes){
      const head=new DataView(bytes);
      if(bytes.byteLength<20||head.getUint32(0,true)!==0x46546c67)throw Error('it is not a .glb file');
      const json=new TextDecoder().decode(new Uint8Array(bytes,20,head.getUint32(12,true)));
      const loader=new T.GLTFLoader();
      if(json.includes('KHR_draco_mesh_compression'))loader.setDRACOLoader(await this.draco());
      return new Promise((resolve,reject)=>loader.parse(bytes,'',resolve,reject));
    }
    // The decoder ships with the game and is read only when a file needs it.
    async draco(){
      if(!this.decoder){
        await A.script('vendor/draco-decoder.js',()=>window.AstraDraco);
        const {js,wasm}=window.AstraDraco,raw=atob(wasm),binary=new Uint8Array(raw.length);
        for(let i=0;i<raw.length;i++)binary[i]=raw.charCodeAt(i);
        delete window.AstraDraco;
        this.decoder=new T.DRACOLoader();
        this.decoder.setWorkerLimit(2);
        this.decoder._loadLibrary=(url,type)=>Promise.resolve(type==='text'?js:binary.buffer);
      }
      return this.decoder;
    }
    // Check the skeleton once and note its rest pose, before anyone wears it.
    study({scene,animations}){
      const bones=new Map(),meshes=[];
      scene.traverse(o=>{
        if(o.isBone&&!bones.has(plain(o.name)))bones.set(plain(o.name),o.name);
        if(o.isMesh)meshes.push(o);
      });
      if(!meshes.some(m=>m.isSkinnedMesh))throw Error('it has no skinned mesh');
      const missing=needed.filter(n=>!bones.has(plain(n)));
      if(missing.length)throw Error('its skeleton lacks '+missing.slice(0,3).join(', '));
      scene.updateMatrixWorld(true);
      const box=new T.Box3().setFromObject(scene,true),height=scene.getObjectByName(bones.get('head')).getWorldPosition(v()).y-box.min.y;
      if(!(height>0)||!Number.isFinite(height))throw Error('its size makes no sense');
      let triangles=0;
      for(const m of meshes){
        triangles+=(m.geometry.index?.count??m.geometry.attributes.position.count)/3;
        m.castShadow=m.receiveShadow=true;m.frustumCulled=false;
        for(const material of [].concat(m.material)){
          if(!material.isMeshStandardMaterial||material.userData.fitted)continue;
          material.userData.fitted=true;A.glint(A.cast.finish(material,{kind:'model'}));
        }
      }
      if(triangles>120000)console.info('[ASTRA] A character has '+Math.round(triangles)+' triangles. Under 40000 keeps Medium and High smooth.');
      const asset={scene,bones,height,floor:box.min.y,triangles,clips:new Map(),geometries:meshes.map(m=>m.geometry)};
      for(const clip of animations){const id=meaning(clip.name);if(id&&!asset.clips.has(id))this.adopt(asset,clip,id);}
      return asset;
    }
    // Clips from any Mixamo skeleton: match bones by name, turn in place.
    adopt(asset,clip,id){
      const tracks=[];
      for(const track of clip.tracks){
        const cut=track.name.lastIndexOf('.'),bone=asset.bones.get(plain(track.name.slice(0,cut)));
        if(!bone||!track.name.endsWith('.quaternion'))continue;
        const copy=track.clone();copy.name=bone+'.quaternion';tracks.push(copy);
      }
      if(tracks.length)asset.clips.set(id,new T.AnimationClip(id,clip.duration,tracks));
    }
    has(name){return this.ready.has(files[name]);}
    // Put the imported body over a built-in actor. Returns null to keep the original.
    dress(world,name,person){
      const asset=this.ready.get(files[name]);
      if(!asset)return null;
      let costume=null;
      try{costume=new Costume(asset,world,person);costume.update(0,world);return costume;}
      catch(error){costume?.remove();this.reject(name,error);return null;}
    }
    reject(name,error){
      this.ready.delete(files[name]);this.failed.add(files[name]);
      console.info('[ASTRA] '+files[name]+'.glb could not be worn: '+error.message+'. The built-in character stays.');
    }
  }

  // Joint on the imported body, the built-in joints that lead it, and how they mix.
  const follow=[['Hips','hips'],['Spine','hips','chest',.4],['Spine1','hips','chest',.75],['Spine2','chest'],['Neck','chest','head',.5],['Head','head'],
    ['LeftArm','arm',0],['LeftForeArm','elbow',0],['LeftHand','hand',0],['RightArm','arm',1],['RightForeArm','elbow',1],['RightHand','hand',1],
    ['LeftUpLeg','thigh',0],['LeftLeg','shin',0],['LeftFoot','foot',0],['RightUpLeg','thigh',1],['RightLeg','shin',1],['RightFoot','foot',1]];
  const limb={LeftArm:'LeftForeArm',LeftForeArm:'LeftHand',RightArm:'RightForeArm',RightForeArm:'RightHand',
    LeftUpLeg:'LeftLeg',LeftLeg:'LeftFoot',RightUpLeg:'RightLeg',RightLeg:'RightFoot'};
  class Costume {
    constructor(asset,world,person){
      this.asset=asset;this.person=person;
      const {body,actor}=person,rest=1.80;
      this.size=rest/asset.height;
      this.figure=T.SkeletonUtils.clone(asset.scene);
      this.stand=new T.Group();this.stand.name='Imported character';
      this.stand.rotation.y=Math.PI;this.stand.scale.setScalar(this.size);this.stand.position.y=-asset.floor*this.size;
      this.stand.add(this.figure);body.add(this.stand);
      if(person.spirit)this.figure.traverse(o=>{
        if(o.isMesh)o.material=Array.isArray(o.material)?o.material.map(m=>this.haunt(m)):this.haunt(o.material);
      });
      const get=(root,name)=>root.getObjectByName(asset.bones.get(plain(name)));
      // Rest directions, measured in the frame both skeletons share.
      body.updateWorldMatrix(true,false);this.stand.updateMatrixWorld(true);
      const toBody=body.getWorldQuaternion(Q()).invert(),at=o=>body.worldToLocal(o.getWorldPosition(v())),turnOf=o=>o.getWorldQuaternion(Q()).premultiply(toBody);
      this.joints=[];const align=new Map(),down=v(0,-1,0);
      for(const [name,first,...more] of follow){
        const bone=get(this.figure,name);if(!bone)continue;
        const lead=!more.length?[person[first]]:typeof more[0]==='number'?[person[first][more[0]]]:[person[first],person[more[0]],more[1]];
        let bend=Q();
        const next=limb[name]&&get(this.figure,limb[name]);
        if(next)bend.setFromUnitVectors(at(next).sub(at(bone)).normalize(),down);
        else if(name.endsWith('Hand'))bend=align.get(name.replace('Hand','ForeArm')).clone();
        align.set(name,bend);
        this.joints.push({name,bone,lead,rest:bend.clone().multiply(turnOf(bone))});
      }
      this.hips=get(this.figure,'Hips');this.hipRest=at(this.hips).y;
      this.ankleRest=at(get(this.figure,'LeftFoot')).y;
      this.bones=Object.fromEntries(['LeftUpLeg','LeftLeg','LeftFoot','RightUpLeg','RightLeg','RightFoot','LeftArm','LeftForeArm','LeftHand','RightArm','RightForeArm','RightHand'].map(n=>[n,get(this.figure,n)]));
      // Clips play on a bare copy of the skeleton, then mix into the visible one.
      if(asset.clips.size){
        const puppet=T.SkeletonUtils.clone(asset.scene),skins=[];
        puppet.traverse(o=>{if(o.isMesh)skins.push(o);});for(const o of skins)o.removeFromParent();
        this.clips=new A.animate.ClipMixer(puppet,asset.clips);
        for(const j of this.joints)j.clip=get(puppet,j.name);
      }
      actor.visible=false;
      if(person.pendant)person.pendant.visible=false;
      const fitted=world.fitted??=new Map();
      asset.geometries.forEach((g,i)=>fitted.set('import:'+asset.scene.uuid+i,g));
      this.weight=0;this.drop=0;
    }
    haunt(material){
      const m=material.clone();m.userData.fitted=true;
      if(m.isMeshStandardMaterial)A.glint(A.cast.finish(m,{kind:'model',spirit:this.person.spirit}));
      (this.own??=[]).push(m);return m;
    }
    clipFor(state,input){
      const speed=input?.speed||0,side=input?.lateral||0,has=id=>this.clips.has(id)?id:null;
      if(state==='wind'||state==='strike')return has(input.heavy?'heavy':'attack')||has('attack');
      if(state==='bow')return has('aim');
      if(state==='idle'||state==='recover'){
        if(speed>.25){
          if(Math.abs(side)>.62)return has(side<0?'strafeL':'strafeR')||has('walk');
          if((input.forward??1)<-.4)return has('backpedal')||has('walk');
          return speed>3.4?has('run')||has('walk'):has('walk')||has('run');
        }
        return input?.engaged&&has('ready')||has('idle');
      }
      return has(state);
    }
    update(dt,world){
      const {person}=this,{body,hips,foot,hand,elbow}=person,{reach,face,doing}=A.animate;
      if(!person.root.visible)return;
      const input=person.input,state=doing(input),free=!person.exact;
      let owned=0;
      if(this.clips){
        const want=free?this.clipFor(state,input):null,blow=state==='wind'||state==='strike';
        const at=blow?(state==='wind'?.45*(input.drive||0):.45+.55*(input.drive||0)):null;
        const pace=want==='run'?(input.speed||5)/5.4:want==='walk'?(input.speed||1.6)/1.7:1;
        owned=this.clips.update(dt,want,{rate:clamp(pace,.5,1.7),at});
      }
      body.updateWorldMatrix(true,true);
      const frame=body.getWorldQuaternion(Q()),back=frame.clone().invert(),goal=Q(),other=Q();
      for(const {name,bone,lead,rest,clip} of this.joints){
        lead[0].getWorldQuaternion(goal).premultiply(back);
        if(lead.length>1)goal.slerp(lead[1].getWorldQuaternion(other).premultiply(back),lead[2]);
        goal.multiply(rest);
        bone.parent.getWorldQuaternion(other).premultiply(back).invert();
        bone.quaternion.copy(other.multiply(goal));
        if(clip&&owned>0){
          // The weapon arm always follows the built-in skeleton, so steel lands where it is judged.
          const legs=name==='Hips'||/Leg|Foot/.test(name),arm=/Arm|Hand/.test(name);
          const part=legs?1:arm?name.startsWith('Right')||state!=='idle'?0:.8:state==='idle'?.6:.25;
          bone.quaternion.slerp(clip.quaternion,owned*part);
        }
        if(name==='Hips'){
          const p=hips.position.clone();p.y=this.hipRest+(p.y-1.04)*this.hipRest/1.04;
          bone.position.copy(bone.parent.worldToLocal(body.localToWorld(p)));
        }
        bone.updateWorldMatrix(false,false);
      }
      const b=this.bones,forward=v(0,0,-1).applyQuaternion(frame),lift=(this.ankleRest-.099)*body.scale.y;
      // Feet: the built-in ankles lead, or the clip's own steps settled on the floor.
      const led=1-owned,sides=['Left','Right'];
      if(led>.01)sides.forEach((s,i)=>{
        const turn=b[s+'Foot'].getWorldQuaternion(Q()),to=foot[i].getWorldPosition(v());to.y+=lift;
        if(led<1)to.lerp(b[s+'Foot'].getWorldPosition(v()),1-led);
        reach(b[s+'UpLeg'],b[s+'Leg'],b[s+'Foot'],to,forward);face(b[s+'Foot'],turn);
      });
      const ground=state!=='jump'&&state!=='dodge'&&state!=='down';
      if(owned>.01&&ground){
        const floor=person.root.position.y+this.ankleRest*body.scale.y;
        const low=Math.min(...sides.map(s=>b[s+'Foot'].getWorldPosition(v()).y))-floor;
        this.drop=damp(this.drop,low*owned,20,dt);
        this.hips.position.y-=this.drop/(this.hips.parent.getWorldScale(v()).y||1);
        this.hips.updateWorldMatrix(false,true);
      }
      // Hands close on whatever the built-in hands hold.
      const arms=owned>0&&state==='idle'?[1-.8*owned,1]:[1,1];
      sides.forEach((s,i)=>{
        const bones=[b[s+'Arm'],b[s+'ForeArm'],b[s+'Hand']],to=hand[i].getWorldPosition(v()),turn=bones[2].getWorldQuaternion(Q());
        if(arms[i]<1)to.lerp(bones[2].getWorldPosition(v()),1-arms[i]);
        const pole=elbow[i].getWorldPosition(v()).sub(bones[0].getWorldPosition(v()));
        reach(...bones,to,pole);face(bones[2],turn);
      });
      if(this.own&&person.spirit){const k=person.spirit.smoke;for(const m of this.own)m.emissive?.setRGB(.063*k,.49*k,.62*k);}
    }
    dispose(){this.clips?.dispose();this.own?.forEach(m=>m.dispose());}
    // Give the built-in figure back, for a file that loads but cannot move.
    remove(){
      this.dispose();this.stand.removeFromParent();
      this.person.actor.visible=true;if(this.person.pendant)this.person.pendant.visible=true;
    }
  }
  A.CharacterAssetLoader=CharacterAssetLoader;
  A.characters=new CharacterAssetLoader();
})();
