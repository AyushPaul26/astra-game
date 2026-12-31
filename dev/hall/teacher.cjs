'use strict';
// Isolated rig samples. These checks never award progress or count as wins.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../..');
const scripts=[...fs.readFileSync(path.join(root,'index.html'),'utf8').matchAll(/<script defer src="([^"]+)"/g)].map(m=>m[1]);
const {v}=require('../combat/harness.cjs')(root,scripts,assert);
const world={stage:'hall',dynamic:new THREE.Group()};
const create=(name='tomoe',w=world)=>Astra3D.fighter(w,name,'naginata');
const moves=['sweep','thrust','check'];
function pose(m,move,phase,t,cords=3,speed=0){
  m.pose({time:(m.clock=(m.clock||0)+1/60),teacher:{move,phase,t,cords},speed});
  m.root.updateMatrixWorld(true);
}
function gripMiss(m,arun=false){
  const grips=m.stageRig.hand.map(h=>m.staff.worldToLocal(h.localToWorld(v(0,-.052,arun?-.020:-.032))));
  assert.ok(grips[0].y-grips[1].y>.23);
  for(const p of grips)assert.ok(p.y>-.72&&p.y<1.53);
  return Math.max(...grips.map(p=>Math.hypot(p.x,p.z)));
}

test('The teacher owns the hall skeleton, equipment and laces without replacing her earlier cameo',t=>{
  const one=create(),two=create(),earlier=create('tomoe',{stage:'gate',dynamic:new THREE.Group()});
  assert.equal(earlier.edge,undefined);
  assert.equal(earlier.stageRig.laces,undefined);
  assert.equal(one.stageRig.laces.length,3);
  assert.equal(one.stageRig.actor.geometry,two.stageRig.actor.geometry);
  assert.notEqual(one.stageRig.actor.skeleton,two.stageRig.actor.skeleton);
  assert.notEqual(one.staff,two.staff);
  pose(two,'thrust','wind',1);
  const fixed=two.edge().tip;
  for(let j=0;j<3;j++){
    pose(one,'sweep','open',.68,3-j);
    assert.ok(one.cord().distanceTo(one.stageRig.laces[j].getWorldPosition(v()))<1e-5);
    one.stageRig.laces.forEach((b,i)=>assert.equal(b.scale.x,i<j?.0001:i===j?1.52:1));
    assert.equal(two.edge().tip.distanceTo(fixed),0);
  }
  const g=one.stageRig.actor.geometry;
  t.diagnostic(JSON.stringify({triangles:g.index.count/3,vertices:g.attributes.position.count,
    materialGroups:g.groups.length,bodyBytes:Object.values(g.attributes)
      .reduce((n,a)=>n+a.array.byteLength,g.index.array.byteLength)}));
});

test('Rear elbow and hand lead the shaft. Measured contacts agree with the rendered steel and ferrule',t=>{
  const result={};
  for(const move of moves){
    const m=create(),rig=m.stageRig;
    const elbow=()=>rig.elbow[1].getWorldPosition(v());
    const wrist=()=>rig.hand[1].getWorldPosition(v());
    pose(m,move,'wind',0);
    const before=[elbow(),wrist(),m.edge().tip];
    pose(m,move,'wind',.23);
    const lead=[elbow(),wrist(),m.edge().tip].map((p,i)=>p.distanceTo(before[i]));
    assert.ok(lead[0]>.14&&lead[1]>.07&&lead[2]<1e-6);
    pose(m,move,'wind',1);
    pose(m,move,'strike',move==='thrust'?.62:.5);
    const {base,tip}=move==='check'?m.haft():m.edge();
    const blade=rig.tools.naginata.children.at(-1);
    const point=(j)=>blade.localToWorld(v().fromBufferAttribute(blade.geometry.attributes.position,j));
    // Two opposite points on each blade cross-section locate its centre.
    assert.ok(m.edge().tip.distanceTo(point(20).lerp(point(22),.5))<.001);
    assert.ok(m.edge().base.distanceTo(point(0).lerp(point(2),.5))<.001);
    const ferrule=m.staff.children[1];
    assert.ok(m.haft().tip.distanceTo(ferrule.localToWorld(v(0,-.5,0)))<.001);
    const range={sweep:[1.76,2.43],thrust:[2.23,2.90],check:[.68,1.39]}[move];
    assert.ok(Math.abs(base.z+range[0])<.025&&Math.abs(tip.z+range[1])<.025);
    assert.ok(Math.abs(tip.x)<.13&&tip.y>1.1&&tip.y<1.5);
    result[move]={lead,base:base.toArray(),tip:tip.toArray()};
  }
  t.diagnostic(JSON.stringify(result));
});

test('Both hands remain on one staff through all measured turns, attacks and the player handoff',t=>{
  const m=create(),player=create('Arun');
  let max=0,samples=0;
  for(const move of moves)for(const phase of ['rest','wind','strike','open','recover','deflect']){
    for(let i=0;i<=40;i++){
      m.root.rotation.y=.75+Math.sin(i*.2);
      pose(m,move,phase,i/40);
      max=Math.max(max,gripMiss(m));samples++;
    }
  }
  for(const combo of [0,1])for(const heavy of [true,false])for(const phase of ['idle','wind','strike','guard','dodge']){
    for(let i=0;i<=30;i++){
      player.pose({time:samples/60,phase,combo,heavy,drive:i/30,speed:1.7});
      player.root.updateMatrixWorld(true);
      max=Math.max(max,gripMiss(player,true));samples++;
      assert.ok(player.sample(1.36).distanceTo(player.edge().tip)<1e-5);
      assert.ok(player.sample(.43).distanceTo(player.edge().base)<1e-5);
    }
  }
  player.pose({time:samples/60,phase:'bow',weapon:'bow'});
  assert.ok(!player.staff.visible&&player.stageRig.tools.bow.visible);
  assert.ok(max<.001);
  t.diagnostic(JSON.stringify({samples,maxGripErrorMetres:max}));
});

test('Interrupted actions return from their live poses. Surrender drops the staff and opens the marked hand',()=>{
  const m=create();
  for(const [source,target] of [['strike','open'],['open','recover'],['wind','recover'],['deflect','wind']]){
    pose(m,'thrust',source,.45);
    const p=m.edge().tip;
    pose(m,'thrust',target,0);
    assert.ok(m.edge().tip.distanceTo(p)<1e-5);
  }
  pose(m,'sweep','open',.53,1);
  pose(m,'sweep','surrender',.46,0);
  const dropped=m.edge().tip;
  pose(m,'sweep','surrender',1,0);
  assert.ok(m.root.getObjectByName('Impression').visible&&m.root.getObjectByName('Customs key').visible);
  assert.ok(dropped.distanceTo(m.edge().tip)<1e-5&&Math.abs(dropped.y-.081)<.001);
  assert.ok(m.root.visible);
  pose(m,'sweep','escort',0,0,1);
  assert.ok(!m.root.getObjectByName('Impression').visible&&!m.root.getObjectByName('Customs key').visible);
  assert.ok(!m.staff.visible&&m.root.getObjectByName('Kitchen ledger').visible);
});
