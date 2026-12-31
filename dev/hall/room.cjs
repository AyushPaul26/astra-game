'use strict';
// World-only queries, no rendering or save access. Input-driven wins live in fight.cjs.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {test,before}=require('node:test');
const root=path.resolve(__dirname,'../..');
const scripts=[...fs.readFileSync(path.join(root,'index.html'),'utf8').matchAll(/<script defer src="([^"]+)"/g)].map(m=>m[1]);
const {v}=require('../combat/harness.cjs')(root,scripts,assert);
let w,space;
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
before(()=>{
  w=new Astra3D.World(null);
  w.configure({quality:'balanced'});
  w.load('hall');
  space=w.space;
  assert.equal(new Set(space.solids.map(b=>b.id)).size,space.solids.length);
});
test('The desk stops a capsule from four directions and permits both loops',()=>{
  for(const [x,z] of [[0,-11.1],[0,-15.3],[-3.6,-13.35],[3.6,-13.35]]){
    const from=v(x,.67,z),to=v(0,.67,-13.35);
    assert.equal(space.trace(from,to)?.id,'desk');
    assert.equal(w.boomHit(from,to)?.id,'desk');
    assert.ok(w.shotDistance(from,to)<from.distanceTo(to));
    const p=space.stand(x,z);
    space.move(p,-x,-13.35-z);
    assert.ok(Math.abs(p.distanceTo(v(0,0,-13.35))-(x?2.59:1.115))<.002,JSON.stringify(p));
    assert.equal(space.overlaps(p),false);
  }
  const path=[[0,-11.1],[3.08,-11.1],[3.08,-15.32],[-3.08,-15.32],[-3.08,-11.1],[0,-11.1]];
  for(const loop of [path,[...path].reverse()]){
    const p=space.stand(...loop[0]);
    for(const [x,z] of loop.slice(1)){
      space.move(p,x-p.x,z-p.z);
      assert.ok(p.distanceTo(v(x,0,z))<.001);
    }
  }
  assert.equal(w.shotDistance(v(0,1.31,-11),v(0,1.31,-16)),Infinity);
  assert.equal(space.trace(v(-1.62,1.22,-11),v(-1.62,1.22,-16))?.id,'brazier');
});
test('Both sides of the escort deploy without spawn correction. The ledge is reachable in either lane',()=>{
  const {player,witness,landing,guards}=w.level.escort;
  const occupied=[];
  for(const [x,z] of [player,witness,...guards]){
    const p=space.spawn(x,z,occupied);
    assert.equal(p.x,x);assert.equal(p.z,z);occupied.push(p);
  }
  for(const x of [3.62,4.84]){
    const p=space.stand(...witness);
    space.move(p,x-p.x,0);
    space.move(p,0,landing-p.z);
    assert.ok(p.distanceTo(v(x,1.44,landing))<1e-5);
  }
});
test('Navigation finds an aisle from behind the desk and all the way up and down',()=>{
  const itinerary=[[0,-15.35],[0,-4.5],[-6,-15.35],[4,-21.9],[6,-15.35],[0,-10.7],[4,-21.9],[0,-15.35]];
  const p=space.stand(...itinerary[0]);
  for(const [x,z] of itinerary.slice(1)){
    const target=space.stand(x,z);
    for(let i=0;i<850&&dist(p,target)>.07;i++){
      const goal=space.steer(p,target);
      const d=dist(goal,p);
      assert.ok(d>1e-6,'stalled '+JSON.stringify({p,target}));
      const f=Math.min(1,.05/d);
      space.move(p,(goal.x-p.x)*f,(goal.z-p.z)*f);
      assert.equal(space.overlaps(p),false);
    }
    assert.ok(p.distanceTo(target)<.09,'unreachable '+JSON.stringify({p,target}));
  }
});
test('Treads support feet, camera and projectile sweeps. Side walls prevent escape',()=>{
  const p=space.spawn(4,-16.5);
  const rises=[];
  for(let i=0;i<60;i++){
    const y=p.y;
    space.move(p,0,-.1);
    if(p.y!==y)rises.push(p.y-y);
  }
  assert.equal(rises.length,8);
  assert.ok(rises.every(d=>Math.abs(d-.18)<1e-6));
  assert.equal(p.y,1.44);
  const shot=v(4,.82,-16.6),end=v(4,.82,-22);
  assert.equal(space.trace(shot,end)?.id,'riser-5');
  assert.ok(Math.abs(w.shotDistance(shot,end)-2.4)<1e-7);
  assert.equal(w.boomHit(shot,end)?.id,'riser-4');
  for(const sign of [-1,1]){
    const q=space.spawn(4,-18.8);
    space.move(q,sign*5,0);
    assert.ok(Math.abs(q.x-4)<1.161);
    assert.ok(Math.abs(q.x-4)>1.15);
  }
  space.move(p,0,-2.5);
  assert.ok(p.z>=-22.66);
  for(const z of [-15.8,-18,-21.9])for(let i=0;i<12;i++){
    const q=space.stand(4,z);
    w.snap=true;
    w.follow(q,i*Math.PI/6,.21,1/60,0,'combat');
    const pivot=v(q.x,q.y+1.55,q.z);
    assert.equal(w.boomHit(pivot,w.camera.position,.19),null);
  }
});
test('Reset restores one ledger and hides the loose key. Other rooms unload both',t=>{
  const hall=w.hall,room=w.level;
  w.setOverlay(true);w.setOverlay(false);
  const count=w.scene.children.length;
  for(let i=0;i<10;i++){
    assert.equal(hall.ledger.visible,true);
    assert.equal(hall.sealKey.visible,false);
    hall.key(true);assert.equal(hall.sealKey.visible,true);
    hall.carry(true);
    assert.equal(hall.ledger.visible,false);
    assert.equal(hall.sealKey.visible,false);
    w.load('hall');
    assert.equal(hall,w.hall);
    assert.equal(w.scene.children.length,count);
  }
  let meshes=0,triangles=0;
  w.scene.traverse(m=>{
    if(!m.isMesh||m.parent===w.overlay)return;
    meshes++;
    triangles+=(m.geometry.index?.count||m.geometry.attributes.position.count)*(m.count??1)/3;
  });
  t.diagnostic(JSON.stringify({meshes,triangles,colliders:space.solids.length,points:space.points.length,method:'World CPU inventory, no fighters'}));
  w.load('river');
  assert.equal(w.hall,null);
  // Chapter V has its own level now, so the hall's must be replaced, not kept.
  assert.notEqual(w.level,room);assert.equal(w.level.escort,undefined);
});
