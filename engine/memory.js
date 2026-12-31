// Scene cleanup, developer memory counts and a small on-device graphics log.
// Nothing here leaves the browser.
(() => {
  'use strict';
  const LOG='astra-graphics-log',LIVE='astra-live-part',KEEP=12;
  const list=value=>Array.isArray(value)?value:value?[value]:[];
  function texturesOf(m,out=new Set()){
    // Environment captures belong to a render target, which World retires.
    for(const [key,value] of Object.entries(m))if(key!=='envMap'&&value?.isTexture)out.add(value);
    for(const u of Object.values(m.uniforms||{}))if(u?.value?.isTexture)out.add(u.value);
    return out;
  }
  // One owner for everything a departing group put on the graphics card.
  // `shared` names what outlives a scene. Disposing those too would compile
  // the same shaders and upload the same stone again in the next fight.
  class SceneDisposer {
    constructor(shared){this.shared=shared;this.pending=new Set();this.freed={geometries:0,materials:0,textures:0};}
    release(root,{defer=false,textures=false}={}){
      const keep=this.shared(),geometry=new Set(),material=new Set(),maps=new Set(),extra=new Set();
      root.traverse(o=>{
        if(o.geometry&&!keep.geometries.has(o.geometry))geometry.add(o.geometry);
        for(const m of [...list(o.material),...list(o.customDepthMaterial),...list(o.customDistanceMaterial)]){
          if(textures)texturesOf(m,maps);
          // Skinned character materials are cached by the actor builder.
          if(!keep.materials.has(m)&&!m.userData.fitted)material.add(m);
        }
        if(o.isSkinnedMesh)o.skeleton?.boneTexture?.dispose();
        if(o.isInstancedMesh)extra.add(o);
      });
      for(const o of extra)o.dispose();
      for(const g of geometry)g.dispose();
      for(const m of material){
        if(defer)this.pending.add(m);
        else{m.dispose();this.freed.materials++;}
      }
      // A disposed image stays in memory and uploads again if a later scene uses it.
      for(const t of maps)if(!keep.textures.has(t)){t.dispose();this.freed.textures++;}
      this.freed.geometries+=geometry.size;
    }
    // Deferred materials wait until their replacements have drawn once.
    flush(scene){
      if(!this.pending.size)return;
      const old=this.pending;this.pending=new Set();
      scene?.traverse(o=>{for(const m of list(o.material))old.delete(m);});
      for(const m of old)m.dispose();
      this.freed.materials+=old.size;
    }
  }

  // Counts for ?dev=1. Heap is Chrome only and moves with garbage collection.
  const rows=[];
  function mark(label,renderer){
    const info=renderer?.info;
    const row={label,at:Math.round(performance.now()),geometries:info?.memory.geometries??0,textures:info?.memory.textures??0,
      programs:info?.programs?.length??0,heapMB:performance.memory?+(performance.memory.usedJSHeapSize/1e6).toFixed(1):null};
    rows.push(row);if(rows.length>400)rows.shift();
    console.info('[ASTRA memory] '+label,row);
    return row;
  }

  const read=()=>{try{const v=JSON.parse(localStorage.getItem(LOG));return Array.isArray(v)?v:[];}catch{return [];}};
  function note(kind,detail={}){
    const entry={kind,when:new Date().toISOString(),...detail};
    try{localStorage.setItem(LOG,JSON.stringify([...read(),entry].slice(-KEEP)));}catch{}
    console.warn('[ASTRA graphics] '+kind,entry);
    return entry;
  }
  function describe(renderer){
    if(!renderer)return {};
    const info=renderer.info;
    return {geometries:info.memory.geometries,textures:info.memory.textures,programs:info.programs?.length??0};
  }
  // sessionStorage survives a crashed tab's reload but not a closed tab. A part
  // still marked live at startup therefore means the page ended without leaving.
  function live(part){
    try{part?sessionStorage.setItem(LIVE,JSON.stringify(part)):sessionStorage.removeItem(LIVE);}catch{}
  }
  function interrupted(){
    let part=null;
    try{part=JSON.parse(sessionStorage.getItem(LIVE));sessionStorage.removeItem(LIVE);}catch{}
    if(!part||typeof part!=='object')return null;
    return note('page ended early',{part});
  }
  window.addEventListener?.('pagehide',()=>live(null));

  window.AstraMemory={SceneDisposer,mark,note,describe,live,interrupted,rows,log:read};
})();
