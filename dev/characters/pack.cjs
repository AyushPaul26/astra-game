'use strict';
// Validate the complete set before replacing any previously playable output.
const fs=require('node:fs'),path=require('node:path'),hash=require('node:crypto'),assert=require('node:assert/strict');
const {validate,decode}=require('../../engine/rig-check.js');
const {readAsset,bundle}=require('../rig/pack.cjs');
const root=path.resolve(__dirname,'../..'),dest=path.join(root,'assets/models/strait');
const write=process.argv.includes('--write');
const src=write||process.argv.includes('--compare-export')?path.join(root,'tmp/character-runs/exports'):dest;
const sha=b=>hash.createHash('sha256').update(b).digest('hex');
const files={},report={};let skeleton,actions;
for(const name of ['arun','drowned'])for(const lod of [0,1]){
  const id=name+'-'+lod;
  const json=fs.readFileSync(path.join(src,id+'.json')),meta=JSON.parse(json);
  assert.equal(meta.id,id);assert.equal(meta.file,id+'.glb');
  const bytes=readAsset(path.join(src,meta.file));
  const stats=validate(meta,bytes),{doc:g}=decode(bytes);
  assert.deepEqual(meta.skeleton,skeleton??=meta.skeleton);
  assert.deepEqual(meta.actions,actions??=meta.actions);
  assert.equal(stats.actions.length,7);
  assert.ok(meta.props[name==='arun'?'Ferry':'Crest']);
  assert.ok(g.animations.every(c=>c.channels.length===stats.joints));
  if(lod===1)assert.ok(stats.triangles<report[name+'-0'].triangles*.6);
  const code=bundle(meta,bytes).replace('window.AstraRigBundle=',"window.Astra3D.strait['"+id+"']=");
  const js=Buffer.from(code);
  files[meta.file]=bytes;files[id+'.json']=json;files[id+'.js']=js;
  report[id]={...stats,meshes:g.meshes.length,sha256:sha(bytes),glbBytes:bytes.length,offlineBytes:js.length,
    materialsBySlot:meta.materialSlots,dimensions:meta.textures.map(t=>t.size),props:meta.props};
}
if(write)fs.mkdirSync(dest,{recursive:true});
for(const [name,data] of Object.entries(files)){
  const p=path.join(dest,name);
  if(write)fs.writeFileSync(p,data);
  else assert.ok(fs.readFileSync(p).equals(data),'Stale offline asset '+name);
}
console.log(JSON.stringify(report,null,2));
