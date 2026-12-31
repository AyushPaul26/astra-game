// Optional upgrade files placed in assets/. The game is complete without them.
// `node dev/pack-assets.cjs` lists what is there in assets/drop-in.js and makes
// a script copy of each file, because a page opened by double-click may not read raw files.
(() => {
  'use strict';
  const base=window.document?.currentScript?.src||window.location?.href||'',waiting=new Map();
  const listed=window.AstraDropIn||{},bytes=window.AstraDropInData??={};
  const entry=(kind,name)=>Object.hasOwn(listed[kind]||{},name)?listed[kind][name]:null;
  function decode(path){
    const raw=atob(bytes[path]),out=new Uint8Array(raw.length);
    for(let i=0;i<raw.length;i++)out[i]=raw.charCodeAt(i);
    delete bytes[path];
    return out.buffer;
  }
  function script(path){
    return new Promise((resolve,reject)=>{
      const s=document.createElement('script');
      s.src=new URL('../assets/'+path+'.js',base).href;
      s.onload=()=>{s.remove();bytes[path]?resolve(decode(path)):reject(Error('Empty '+path));};
      s.onerror=()=>{s.remove();reject(Error('Cannot read '+path));};
      document.head.append(s);
    });
  }
  // Resolves to an ArrayBuffer, or null when the file is absent or unreadable.
  function load(kind,name){
    const path=entry(kind,name);
    if(!path)return Promise.resolve(null);
    if(!waiting.has(path)){
      const work=location.protocol==='file:'?script(path):
        fetch(new URL('../assets/'+path,base)).then(r=>{if(!r.ok)throw Error('Cannot read '+path);return r.arrayBuffer();});
      waiting.set(path,work.catch(error=>{if(kind!=='voice')console.info('[ASTRA] '+error.message+'. Using the built-in version.');return null;})
        .finally(()=>waiting.delete(path)));
    }
    return waiting.get(path);
  }
  window.AstraAssets={has:(kind,name)=>!!entry(kind,name),load,
    voiceSeconds:name=>entry('voice',name)?listed.voiceSeconds?.[name]||0:0};
})();
