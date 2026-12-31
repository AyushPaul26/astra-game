'use strict';
// Geometry checks only. No Arena position edits, browser storage, renderer or human results.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {test,before}=require('node:test');
const root=path.resolve(__dirname,'../..');
const scripts=[...fs.readFileSync(path.join(root,'index.html'),'utf8').matchAll(/<script defer src="([^"]+)"/g)].map(m=>m[1]);
const {v}=require('../combat/harness.cjs')(root,scripts,assert);
let w,k,s;
before(()=>{
  w=new Astra3D.World(null);
  w.configure({quality:'performance',motion:false});
  w.load('market',false,false,false,true);
  k=w.kitchen;s=w.space;
  assert.equal(k.colliders,s.solids);
  assert.equal(new Set(s.solids.map(o=>o.id)).size,s.solids.length);
});
test('Seven unobstructed stations meet the same distance and facing test as player prompts',()=>{
  assert.equal(Object.keys(k.points).length,7);
  for(const [key,pt] of Object.entries(k.points)){
    const approach=d=>v(pt.x+Math.sin(pt.face)*d,1.34,pt.z+Math.cos(pt.face)*d);
    const near=approach(1.65);
    assert.ok(s.stand(near.x,near.z),key);
    assert.equal(s.trace(near,approach(.88)),null,key);
    assert.ok(s.canWalk(v(0,0,near.z),v(near.x,0,near.z)),key);
  }
});
test('A capsule can complete the kitchen alley loop in both directions',()=>{
  // The ledger sits at the back of the centre lane, so turn beside it.
  const path=[[0,-.5],[-7.85,-.5],[-7.85,-13.95],[-2,-13.95],[-2,-8.5],[0,-8.5],[0,-.5]];
  for(const seq of [path,[...path].reverse()]){
    const p=v(seq[0][0],0,seq[0][1]);
    for(const [x,z] of seq.slice(1)){
      const dx=x-p.x,dz=z-p.z;
      s.move(p,dx,dz);
      assert.ok(Math.hypot(p.x-x,p.z-z)<.005,JSON.stringify({p,x,z}));
      assert.equal(s.overlaps(p,.34),false);
    }
  }
});
test('Shutter sides, counter, shelves, safe and canal stop people, ring traces and the camera',()=>{
  for(const [id,x,z,dx,dz,h] of [
    ['front-left',-2.76,4,0,-5,1.3],['front-right',2.76,4,0,-5,1.3],
    ['pickles',-3,-5.85,-4,0,1.3],['alley-divider',-4,-3.36,-4,0,1.3],
    ['pots',3,-8.87,4,0,1.3],['book',0,-9,0,-5,.72],
    ['safe',-4.7,-8,0,-5,1.12],['canal-rail',1,10.9,0,4,1.02],
    ['carp',-2.6,8.8,-5,0,1.06],['window-sill',5.75,-4.7,1.9,0,.88]
  ]){
    const from=v(x,h,z),to=v(x+dx,h,z+dz);
    assert.equal(s.trace(from,to)?.id,id);
    assert.ok(w.shotDistance(from,to)<from.distanceTo(to),id);
    assert.equal(w.boomHit(from,to)?.id,id);
    const p=v(x,0,z);s.move(p,dx,dz);
    assert.ok(Math.hypot(p.x-x-dx,p.z-z-dz)>.56,id);
  }
  assert.equal(s.trace(v(0,1.25,-10),v(0,1.25,-14)),null,'over the ledger counter');
  assert.equal(s.trace(v(0,1,3),v(0,1,-1)),null,'the smoke plane is controlled by Arena');
});
test('The intact shutter retracts the orbit camera and blocks a throw until smoke crosses',()=>{
  const a=v(0,1.55,5),b=v(-1,2.61,1.11);
  k.open(false);
  assert.equal(w.boomHit(a,b)?.id,'shutter');
  assert.ok(w.shotDistance(a,b)<a.distanceTo(b));
  w.snap=true;w.follow(v(0,0,5),Math.PI,.24,1);
  assert.ok(w.camera.position.z>1.76);
  k.open(true);
  assert.equal(w.boomHit(a,b),null);
  assert.equal(w.shotDistance(a,b),Infinity);
  w.snap=true;w.follow(v(0,0,5),Math.PI,.24,1);
  assert.ok(w.camera.position.z<1.5);
});
test('The same room can reset its door and its visual state and unload into the legacy market',t=>{
  const before=w.scene.children.length;
  for(let i=0;i<10;i++){
    k.open(i%2===1);k.unlock(i%2===1);w.reduced=i%2===0;k.update(i/60);
    w.load('market',false,false,false,true);
    assert.equal(w.kitchen,k);
    assert.equal(w.scene.children.length,before);
  }
  let meshes=0,triangles=0;
  w.scene.traverse(o=>{
    if(!o.isMesh)return;
    meshes++;triangles+=(o.geometry.index?.count||o.geometry.attributes.position.count)*(o.count??1)/3;
  });
  t.diagnostic(JSON.stringify({meshes,triangles,boxes:k.colliders.length,method:'CPU scene inventory, all world meshes before Mira spawns'}));
  w.load('market');
  assert.equal(w.kitchen,null);
  assert.equal(w.space.solids.length,10);
});
