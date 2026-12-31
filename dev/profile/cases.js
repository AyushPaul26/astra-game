// Loaded only by lab.py. Each change is undone before re-entering the same scene.
(()=>{
  // file:// returned no Resource Timing entries in the long series. Observe
  // local requests at assignment and completion, including unattached images.
  // Never copy data URLs into the logs. The parser's request start is unknown.
  const loads=window.localLoads=[],starts=new WeakMap(),completed=new WeakSet();
  const timing=()=>Math.round(performance.now()*100)/100;
  function complete(event){
    const tag=event.target;
    if(!['SCRIPT','IMG','LINK','AUDIO'].includes(tag?.tagName)||completed.has(tag))return;
    completed.add(tag);
    const url=tag.src||tag.href||'',name=url.startsWith('data:')?url.slice(0,40).split(',')[0]+' ('+url.length+' chars)':url.split('/').pop();
    loads.push([tag.tagName,name,starts.get(tag)??null,timing(),event.type]);
  }
  for(const event of ['load','error'])document.addEventListener(event,complete,true);
  for(const ctor of [HTMLImageElement,HTMLScriptElement]){
    const proto=ctor.prototype,d=Object.getOwnPropertyDescriptor(proto,'src');
    Object.defineProperty(proto,'src',{...d,set(value){
      starts.set(this,timing());completed.delete(this);
      this.addEventListener('load',complete);this.addEventListener('error',complete);
      d.set.call(this,value);
    }});
  }
  if(window.AudioContext){
    const p=AudioContext.prototype,decode=p.decodeAudioData;
    p.decodeAudioData=function(data,...args){
      const t=timing(),bytes=data.byteLength,pending=decode.call(this,data,...args);
      pending?.then(()=>loads.push(['DECODE',bytes,t,timing(),'ok']),()=>loads.push(['DECODE',bytes,t,timing(),'error']));
      return pending;
    };
  }
  let undo=[];
  window.costCase=w=>{
    for(const fn of undo.reverse())fn();
    undo=[];
    const T=THREE,mode=window.testMode||'base';
    const info=window.caseInfo={mode,objects:0};
    const change=(obj,k,v)=>{
      const value=obj[k];
      obj[k]=v;
      undo.push(()=>{obj[k]=value;});
    };
    const nodes=[];
    w.scene.traverse(o=>{
      if(!o.isMesh)return;
      for(let p=o;p;p=p.parent)if(p===w.dynamic)return;
      nodes.push(o);
    });
    if(mode==='off'||mode==='mirror'||mode==='local')change(w,'reflections',mode);
    if(mode==='80%'||mode==='60%')change(w,'scale',parseInt(mode)/100);
    if(mode==='512'||mode==='1024'){
      change(w,'shadowSize',+mode);
      w.invalidateMaps(false);
    }
    if(mode==='halfRate'){
      // Preserve the full map and skip only alternate shadow updates.
      const sh=w.renderer.shadowMap,render=sh.render;
      change(sh,'render',function(...args){
        if(w.reflectionFrame%2===1&&w.keyLight.shadow.map)this.autoUpdate=false;
        return render.apply(this,args);
      });
    }
    if(mode==='noCulling'){
      for(const m of nodes)if(m.frustumCulled&&!m.isInstancedMesh){
        change(m,'frustumCulled',false);info.objects++;
      }
    }
    if(mode==='unbatch'){
      const src=nodes.filter(x=>x.isInstancedMesh&&x.visible&&x.count>=12&&!x.instanceColor)
        .sort((a,b)=>b.count-a.count)[0];
      if(!src)throw Error('No visible static batch');
      const group=new T.Group();
      src.parent.add(group);
      group.position.copy(src.position);group.quaternion.copy(src.quaternion);group.scale.copy(src.scale);
      for(let i=0;i<src.count;i++){
        const m=new T.Mesh(src.geometry,src.material);
        src.getMatrixAt(i,m.matrix);m.matrixAutoUpdate=false;
        m.frustumCulled=src.frustumCulled;m.layers.mask=src.layers.mask;
        m.castShadow=src.castShadow;m.receiveShadow=src.receiveShadow;
        group.add(m);
      }
      info.objects=src.count;
      change(src,'visible',false);undo.push(()=>group.parent.remove(group));
    }
    const materials=new Set(nodes.flatMap(o=>Array.isArray(o.material)?o.material:[o.material]));
    if(mode==='variants'){
      for(const m of materials){
        if(!m.isMeshStandardMaterial)continue;
        const key=m.customProgramCacheKey()+'-probe-'+info.objects;
        change(m,'customProgramCacheKey',()=>key);
        m.needsUpdate=true;undo.push(()=>{m.needsUpdate=true;});
        if(++info.objects===8)break;
      }
    }
    const maps=new Set();
    for(const m of materials){
      for(const k of ['map','normalMap','roughnessMap','metalnessMap','emissiveMap','alphaMap']){
        const tex=m[k];
        if(tex?.image?.width>=128&&!tex.isDataTexture)maps.add(tex);
      }
    }
    const bytes=t=>t.image.width*t.image.height*4*(t.generateMipmaps?4/3:1);
    info.maps=maps.size;
    if(mode==='smallMaps'){
      for(const tex of maps){
        const img=tex.image,c=document.createElement('canvas');
        c.width=Math.ceil(img.width*.5);c.height=Math.ceil(img.height*.5);
        c.getContext('2d').drawImage(img,0,0,c.width,c.height);
        tex.dispose();tex.image=c;tex.needsUpdate=true;
        undo.push(()=>{tex.dispose();tex.image=img;tex.needsUpdate=true;});
        info.objects++;
      }
    }
    info.estimatedMapBytes=Math.round([...maps].reduce((a,t)=>a+bytes(t),0));
    if(mode==='compile'){
      const render=w.draw;
      w.draw=function(...args){
        w.draw=render;
        const t=performance.now();
        w.renderer.compile(w.scene,w.camera);
        info.compileCPU=performance.now()-t;
        return render.apply(this,args);
      };
    }
  };
  // Same roster and bindings. Isolate geometry construction from animation and GL.
  window.armorCosts=()=>{
    const rows=[],waves=AstraStory.nodes.gateFight.waves;
    for(let i=0;i<6;i++){
      for(const warm of (i%2?[true,false]:[false,true])){
        const w={dynamic:new THREE.Group()};
        if(warm)Astra3D.prepareArmor(w,waves);
        const already=new Set(w.fitted?.values());
        const t=performance.now();
        for(const id of waves[0]){
          if(!warm)w.fitted=new Map();
          Astra3D.fighter(w,id,'sword');
        }
        const result={i,warm,ms:performance.now()-t,bytes:0};
        w.dynamic.traverse(o=>{
          if(!o.isSkinnedMesh||already.has(o.geometry))return;
          for(const a of [o.geometry.index,...Object.values(o.geometry.attributes)])result.bytes+=a.array.byteLength;
        });
        rows.push(result);
      }
    }
    return rows;
  };
})();
