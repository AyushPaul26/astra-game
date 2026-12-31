// Shared Node/browser preflight for the bounded, uncompressed ASTRA actor profile.
(() => {
  'use strict';
  const check=(ok,reason)=>{if(!ok)throw new Error(reason);};
  const int=(n,lo=0,hi=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=lo&&n<=hi;
  const floats=(a,n,bound=100)=>Array.isArray(a)&&a.length===n&&a.every(x=>Number.isFinite(x)&&Math.abs(x)<=bound);
  function decode(bytes){
    check(bytes instanceof Uint8Array&&bytes.length>=28&&bytes.length<=32*1024**2,'Unsafe GLB size');
    const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
    const u=i=>view.getUint32(i,true);
    check(u(0)===0x46546c67&&u(4)===2&&u(8)===bytes.length,'Invalid GLB header');
    const end=20+u(12);
    check(u(16)===0x4e4f534a&&end%4===0&&end+8<=bytes.length&&end<4*1024**2,'Invalid JSON chunk');
    check(u(end+4)===0x004e4942&&end+8+u(end)===bytes.length&&u(end)%4===0,'Missing or incomplete BIN chunk');
    const doc=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(20,end)));
    return {doc,bin:bytes.subarray(end+8)};
  }
  function validate(meta,bytes){
    const {doc:g,bin}=decode(bytes);
    check(g.asset?.version==='2.0'&&!g.extensionsRequired?.length&&!g.extensionsUsed?.length,'Requires plain glTF 2.0');
    for(const key of ['id','file','version','source','permission','creator','intendedUse','root'])
      check(typeof meta[key]==='string'&&meta[key].trim(), 'Missing manifest field '+key);
    check(meta.units==='metres'&&meta.axisConversion?.up==='+Y'&&meta.axisConversion.forward==='-Z'&&
      meta.axisConversion.scale===1&&meta.axisConversion.handedness==='right'&&meta.axisConversion.toGame==='identity','Convert to game metres and axes first');
    check(meta.collision?.shape==='capsule'&&meta.collision.radius===.34&&meta.collision.height===1.9,'Invalid actor capsule');
    const study=meta.profile==='strait-v1';
    check(Array.isArray(meta.targets)&&meta.targets.length===1&&
      (meta.targets[0]==='shade'||(study&&meta.targets[0]==='Arun')),'Invalid encounter target');
    if(study)check(meta.proxy===true&&meta.id===(meta.targets[0]==='Arun'?'arun-':'drowned-')+meta.lods[0].level,'Invalid proxy identity');
    const buffer=g.buffers?.[0];
    check(g.buffers?.length===1&&buffer.uri===undefined&&int(buffer.byteLength,1,bin.length)&&bin.length-buffer.byteLength<4,'Missing or truncated buffer');
    const data=new DataView(bin.buffer,bin.byteOffset,bin.byteLength);
    check(Array.isArray(g.bufferViews)&&Array.isArray(g.accessors),'Missing buffer views or accessors');
    for(const b of g.bufferViews){
      const off=b.byteOffset??0;
      check(b.buffer===0&&int(off)&&int(b.byteLength,1,buffer.byteLength-off),'Buffer view exceeds BIN');
      if(b.byteStride!=null)check(int(b.byteStride,4,252)&&b.byteStride%4===0,'Invalid byte stride');
    }
    const sizes={5121:1,5123:2,5125:4,5126:4},widths={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16};
    const access=g.accessors.map(a=>{
      const b=g.bufferViews[a.bufferView],size=sizes[a.componentType],width=widths[a.type],off=a.byteOffset??0;
      check(b&&size&&width&&!a.sparse&&int(a.count,1,1500000)&&int(off),'Invalid accessor');
      const stride=b.byteStride??size*width,base=(b.byteOffset??0)+off;
      check(stride>=size*width&&base%size===0&&off+(a.count-1)*stride+width*size<=b.byteLength,'Accessor exceeds buffer');
      function read(i,j=0){
        const k=base+i*stride+j*size;
        if(a.componentType===5126)return data.getFloat32(k,true);
        const val=size===1?data.getUint8(k):size===2?data.getUint16(k,true):data.getUint32(k,true);
        return a.normalized?val/(2**(8*size)-1):val;
      }
      return {...a,width,read};
    });
    const attr=(i,type,types,count)=>{
      const a=access[i];
      check(a&&a.type===type&&types.includes(a.componentType)&&(count==null||a.count===count),'Missing or invalid '+type+' accessor');
      return a;
    };
    check((g.scene??0)===0&&g.scenes?.length===1&&g.scenes[0].nodes?.length&&int(g.nodes?.length,1,256),'Invalid scene or node count');
    const parents=new Map(),names=new Map();
    function visit(index,parent){
      const node=g.nodes[index];
      check(int(index)&&node&&!parents.has(index)&&typeof node.name==='string'&&/^[A-Za-z][A-Za-z0-9_]*$/.test(node.name)&&!names.has(node.name),'Invalid or duplicate node');
      check(!node.matrix&&floats(node.translation??[0,0,0],3,4)&&floats(node.rotation??[0,0,0,1],4,1.001)&&
        (!node.rotation||Math.abs(Math.hypot(...node.rotation)-1)<.001)&&
        (!node.scale||node.scale.length===3&&node.scale.every(n=>n===1)),'Unsafe dimensions or unapplied transform');
      names.set(node.name,index);parents.set(index,parent);
      for(const id of node.children||[])visit(id,index);
    }
    const root=g.scenes[0].nodes[0];
    for(const index of g.scenes[0].nodes)visit(index,null);
    check(names.get(meta.root)===root&&names.size===g.nodes.length,'Wrong root or unreachable nodes');
    const skin=g.skins?.[0];
    check(g.skins?.length===1&&int(skin.joints?.length,1,128)&&new Set(skin.joints).size===skin.joints.length&&
      skin.skeleton===names.get(meta.skeleton.root)&&skin.joints.length===meta.skeleton.joints.length&&
      skin.joints.every((n,i)=>names.get(meta.skeleton.joints[i])===n),'Skeleton mismatch');
    const bind=attr(skin.inverseBindMatrices,'MAT4',[5126],skin.joints.length);
    for(let i=0;i<bind.count;i++)for(let j=0;j<16;j++)check(Math.abs(bind.read(i,j))<=32,'Invalid bind matrix');
    for(const id of ['weapon','offhand']){
      const node=names.get(meta.sockets?.[id]);
      check(node!=null&&skin.joints.includes(parents.get(node)),'Missing socket '+id);
    }
    check(meta.sockets.weapon!==meta.sockets.offhand,'Duplicate socket');
    if(study){
      const expected=['Hips','Chest','Head','Scarf1','Scarf2','Pony','Cord'];
      for(const side of ['L','R'])for(const bone of ['Arm','Elbow','Hand','Thigh','Shin','Foot'])expected.push(bone+'_'+side);
      check(expected.every(k=>skin.joints.includes(names.get(k)))&&parents.get(names.get(meta.sockets.weapon))===names.get('Hand_R')&&
        parents.get(names.get(meta.sockets.offhand))===names.get('Hand_L'),'Incompatible humanoid or grip');
      for(const name of Object.values(meta.props))check(g.nodes[names.get(name)]?.skin===0,'Missing equipment node');
    }
    const ids=new Set();
    for(const action of meta.actions){
      check(typeof action.id==='string'&&typeof action.clip==='string'&&typeof action.loop==='boolean','Invalid action metadata');
      check(action.id&&!ids.has(action.id),'Duplicate action ID '+action.id);
      check(g.animations?.filter(x=>x.name===action.clip).length===1,'Missing or duplicate clip '+action.clip);
      ids.add(action.id);
    }
    for(const key of ['idle','stride','wind','strike','hit'])check(ids.has(key),'Missing action '+key);
    for(const anim of g.animations){
      check(anim.channels.length>0,'Empty clip');
      for(const c of anim.channels){
        const s=anim.samplers[c.sampler],path=c.target.path;
        check(s&&['rotation','translation'].includes(path)&&skin.joints.includes(c.target.node)&&
          ['LINEAR','STEP'].includes(s.interpolation||'LINEAR'),'Unsupported animation channel');
        const input=attr(s.input,'SCALAR',[5126]),output=attr(s.output,path==='rotation'?'VEC4':'VEC3',[5126],input.count);
        let last=-1;
        check(input.count<=3600,'Excessive keys');
        for(let i=0;i<input.count;i++){
          const t=input.read(i);check(t>=0&&t>last&&t<=120,'Invalid key time');last=t;
          let norm=0;
          for(let j=0;j<output.width;j++)norm+=output.read(i,j)**2;
          check(path==='rotation'?Math.abs(norm-1)<.002:norm<16,'Invalid animation values');
        }
      }
    }
    let triangles=0,vertices=0,drawCalls=0,textureBytes=0;
    const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
    const meshes=g.nodes.filter(n=>n.mesh!=null);
    check(meshes.length>0&&g.meshes?.length===meshes.length,'Invalid skinned mesh set');
    for(const node of meshes){
      check(node.skin===0&&g.meshes[node.mesh],'Invalid mesh binding');
      for(const p of g.meshes[node.mesh].primitives){
        check((p.mode??4)===4&&g.materials?.[p.material]&&!p.targets,'Expected material and triangle list');
        drawCalls++;
        const a=p.attributes,positions=attr(a.POSITION,'VEC3',[5126]),count=positions.count;
        vertices+=count;
        check(vertices<=250000,'Excessive vertices');
        const normals=attr(a.NORMAL,'VEC3',[5126],count),uv=attr(a.TEXCOORD_0,'VEC2',[5126],count);
        const weights=attr(a.WEIGHTS_0,'VEC4',[5121,5123,5126],count);
        const joints=attr(a.JOINTS_0,'VEC4',[5121,5123],count);
        check(!joints.normalized&&(weights.componentType===5126?!weights.normalized:weights.normalized)&&
          a.JOINTS_1==null&&a.WEIGHTS_1==null,'Use four joint influences and normalized weights');
        if(p.indices!=null){
          const index=attr(p.indices,'SCALAR',[5121,5123,5125]);
          check(!index.normalized&&index.count%3===0,'Invalid triangle list');
          for(let i=0;i<index.count;i++)check(index.read(i)<count,'Invalid index');
          triangles+=index.count/3;
        }else {check(count%3===0,'Invalid triangle list');triangles+=count/3;}
        for(let i=0;i<count;i++){
          let sum=0,norm=0;
          for(let j=0;j<4;j++){
            const weight=weights.read(i,j);
            check(weight>=0&&weight<=1&&joints.read(i,j)<skin.joints.length,'Invalid joint index or weight');
            sum+=weight;
            if(j<3){
              const x=positions.read(i,j);check(Math.abs(x)<=4,'Unsafe actor dimensions');
              min[j]=Math.min(min[j],x);max[j]=Math.max(max[j],x);norm+=normals.read(i,j)**2;
            }
            if(j<2)check(Number.isFinite(uv.read(i,j)),'Invalid texture coordinate');
          }
          check(Math.abs(sum-1)<.002,'Invalid weight sum');
          check(Math.abs(norm-1)<.02,'Invalid normal');
        }
      }
    }
    check(min[1]>=-.03&&min[1]<=.03&&max[1]>=1&&max[1]<=3&&
      [0,1,2].every(i=>Math.abs(meta.bounds.min[i]-min[i])<.001&&Math.abs(meta.bounds.max[i]-max[i])<.001),
      'Unsafe dimensions or incorrect bounds');
    check((meta.lods?.[0]?.level===0||study&&meta.lods[0].level===1)&&meta.lods[0].triangles===triangles&&meta.lods[0].mesh===g.meshes[0].name,'LOD mismatch');
    check(g.materials.length===meta.materialSlots.length&&g.materials.every((m,i)=>m.name===meta.materialSlots[i]),'Material slot mismatch');
    const uses=new Map();
    function use(key,tex){
      if(!tex)return;
      const index=g.textures?.[tex.index]?.source;
      check(g.images?.[index]&&(!uses.has(index)||uses.get(index)===key),'Invalid or mixed texture usage');
      uses.set(index,key);
    }
    for(const m of g.materials){
      const pbr=m.pbrMetallicRoughness;
      use('baseColor',pbr?.baseColorTexture);use('metallicRoughness',pbr?.metallicRoughnessTexture);
      use('emissive',m.emissiveTexture);use('normal',m.normalTexture);use('occlusion',m.occlusionTexture);
    }
    check((g.images||[]).length===meta.textures.length,'Texture count mismatch');
    for(const [i,img] of (g.images||[]).entries()){
      const view=g.bufferViews[img.bufferView],off=view?.byteOffset??0,info=meta.textures[i],slot=uses.get(i);
      check(view&&view.byteLength>=45&&img.uri===undefined&&img.mimeType==='image/png'&&data.getUint32(off)===0x89504e47&&
        data.getUint32(off+4)===0x0d0a1a0a&&data.getUint32(off+8)===13&&data.getUint32(off+12)===0x49484452&&
        data.getUint32(off+view.byteLength-8)===0x49454e44,'Missing embedded PNG');
      const w=data.getUint32(off+16),h=data.getUint32(off+20);
      check(int(w,1,4096)&&int(h,1,4096)&&w===info.size[0]&&h===info.size[1],'Unsafe texture dimensions');
      const space=['baseColor','emissive'].includes(slot)?'sRGB':'linear';
      check(slot&&info.name===img.name&&info.slot===slot&&info.space===space,'Texture usage mismatch');
      textureBytes+=Math.ceil(w*h*4*4/3);
    }
    check(triangles>0&&triangles<=meta.budget.triangles&&g.materials.length<=meta.budget.materials&&
      textureBytes<=Math.min(128*1024**2,meta.budget.textureBytes),'Asset budget exceeded');
    return {vertices,triangles,materials:g.materials.length,drawCalls,estimatedTextureBytes:textureBytes,
      joints:skin.joints.length,actions:[...ids],bounds:{min,max}};
  }
  const api={validate,decode};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else window.AstraRigCheck=api;
})();
