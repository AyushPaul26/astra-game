'use strict';
// Local rig checks. No WebGL, saves, network input or edits to gameplay position.
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {start,v}=require('../combat/harness.cjs')(
  require('node:path').resolve(__dirname,'../..'),require('../baseline/expected.json').scripts,assert);
const begin=()=>start('tokens');

test('Market Mira has an independent fitted rig, and the Chapter I cameo still uses the original actor',t=>{
  const run=begin(),a=run.a,model=run.p.model;
  const copy=Astra3D.fighter(a.world,'Mira','ring');
  const {actor,braid,drape}=model.stageRig,geometry=actor.geometry;
  assert.equal(braid.length,5);
  assert.equal(drape.length,3);
  assert.equal(actor.skeleton.bones.length,23);
  assert.equal(copy.stageRig.actor.geometry,geometry);
  assert.notEqual(copy.stageRig.actor.skeleton,actor.skeleton);
  assert.notEqual(copy.stageRig.actor.material[0],actor.material[0]);
  const weights=geometry.attributes.skinWeight;
  for(let i=0;i<weights.count;i++)
    assert.ok(Math.abs(weights.getX(i)+weights.getY(i)+weights.getZ(i)+weights.getW(i)-1)<1e-5);
  assert.ok(actor.castShadow&&actor.receiveShadow);
  t.diagnostic(JSON.stringify({triangles:geometry.index.count/3,vertices:geometry.attributes.position.count,
    materialGroups:geometry.groups.length,bodyBytes:Object.values(geometry.attributes)
      .reduce((n,attribute)=>n+attribute.array.byteLength,geometry.index.array.byteLength)}));
  let removed=0;
  for(const material of actor.material)material.addEventListener('dispose',()=>removed++);
  a.clear();
  assert.equal(removed,actor.material.length);
  const other=start('lamp');
  const cameo=Astra3D.fighter(other.a.world,'Mira','sword');
  assert.ok(cameo.stageRig.braid.length>0);
  assert.equal(typeof cameo.ringSocket,'function');
  other.a.clear();
});

test('The ring follows the hand. The drape clears the throwing wrist in sampled poses',t=>{
  const run=begin(),model=run.p.model;
  const {actor,drape,hand,tools}=model.stageRig;
  const slots=new Set(drape.map(link=>link.slot));
  const attr=actor.geometry.attributes.skinIndex,cloth=[];
  for(let i=0;i<attr.count;i++)if(slots.has(attr.getX(i)))cloth.push(i);
  assert.ok(cloth.length>100);
  let closest=Infinity,tick=0;
  const vertex=v(),wrist=v();
  for(const phase of ['idle','wind','strike','guard','dodge','jump','idle']){
    if(phase==='strike')model.setRingAway(true);
    if(phase==='guard')model.setRingAway(false);
    for(let i=0;i<=16;i++){
      model.pose({time:tick++/60,phase,drive:i/16,speed:phase==='idle'?4:0,forward:0,lateral:1});
      model.root.updateMatrixWorld(true);
      hand[1].getWorldPosition(wrist);
      assert.equal(tools.ring.visible,phase!=='strike');
      const center=model.ringSocket();
      assert.ok(center.distanceTo(wrist)>.18&&center.distanceTo(wrist)<.22);
      for(const index of cloth){
        actor.getVertexPosition(index,vertex).applyMatrix4(actor.matrixWorld);
        closest=Math.min(closest,vertex.distanceTo(wrist));
      }
    }
  }
  assert.ok(closest>.21);
  t.diagnostic('Nearest sampled drape vertex to throwing wrist '+closest.toFixed(3)+' m');
  run.a.clear();
});

test('A turn trails down the braid. Smoke resolves to the original material and the supporting feet',t=>{
  const run=begin(),model=run.p.model,{braid,actor,foot}=model.stageRig;
  for(let i=0;i<60;i++)model.pose({time:i/60});
  const resting=braid.map(b=>b.rotation.z);
  let first=0,last=0;
  for(let i=0;i<60;i++){
    model.root.rotation.y=Math.min(1,i/12)*Math.PI/2;
    model.pose({time:1+i/60});
    if(!first&&Math.abs(braid[0].rotation.z-resting[0])>.01)first=i;
    if(!last&&Math.abs(braid.at(-1).rotation.z-resting.at(-1))>.01)last=i;
  }
  assert.ok(first>0&&last>first);
  const rest=actor.material[0].emissive.clone();
  for(let i=0;i<=20;i++){
    model.pose({time:2+i/60,phase:'dodge',drive:i/20});
    if(i===10)assert.ok(actor.material[0].emissive.b>.5&&model.root.visible);
  }
  model.pose({time:2.35});
  assert.ok(rest.equals(actor.material[0].emissive));
  model.root.updateMatrixWorld(true);
  const sole=Math.min(...foot.flatMap(f=>[[.082,-.045],[-.065,-.064],[-.21,-.043]]
    .map(([z,y])=>f.localToWorld(v(0,y,z)).y)));
  assert.ok(Math.abs(sole-run.p.pos.y)<.001);
  t.diagnostic(JSON.stringify({firstLinkTick:first,finalLinkTick:last,returnHeight:sole}));
  run.a.clear();
});

test('The free palm covers the blank pendant, including a direct skip to its concealed state',t=>{
  for(const skip of [false,true]){
    const run=begin(),model=run.p.model,{hand,pendant}=model.stageRig;
    assert.ok(pendant.visible);
    for(let tick=skip?120:0;tick<=120;tick++){
      model.root.rotation.y=1.72;
      model.pose({time:tick/60});
      const right=model.ringSocket();
      model.conceal(tick/120);
      model.root.updateMatrixWorld(true);
      assert.ok(right.distanceTo(model.ringSocket())<1e-5);
      if(tick===60){
        assert.ok(pendant.visible);
        const palm=hand[0].localToWorld(v(0,-.041,-.009));
        const gap=palm.distanceTo(pendant.getWorldPosition(v()));
        assert.ok(gap<.05);
        t.diagnostic('Palm centre at cover '+gap.toFixed(3)+' m from token');
      }
    }
    assert.equal(pendant.visible,false);
    model.pose({time:2.1});
    assert.equal(pendant.visible,false);
    run.a.clear();
  }
});
