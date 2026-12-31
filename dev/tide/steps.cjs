'use strict';
// node --test dev/tide/steps.cjs
// No browser storage. The encounter driver uses Arena.input + pointer at 60 Hz.
// Scene cursors use the same director methods as the application's dialogue UI.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs');
const root=path.resolve(__dirname,'../..');
const scripts=[...fs.readFileSync(path.join(root,'index.html'),'utf8').matchAll(/<script defer src="([^"]+)"/g)].map(m=>m[1]);
const {start,v}=require('../combat/harness.cjs')(root,scripts,assert);

function walk(s,index,inspect=()=>{}){
  const marker=s.a.markers[index],goal=marker.root.position;
  s.aim(goal);
  s.down('KeyW');
  s.until(()=>{inspect();return s.p.pos.distanceTo(goal)<1.28;},320);
  s.up('KeyW');s.step(14);inspect();
  const cue=s.a.tide.objective();
  assert.equal(cue.key,'use');
  assert.equal(cue.label,marker.label);
  s.press('KeyE');s.step();
  const beat=s.a.tide.beat;
  assert(beat?.line&&beat.speaker);
  assert.equal(beat.m,marker);
}
const wait=s=>s.until(()=>!s.a.tide.beat,150);
function arrowCount(w){
  let count=0;
  w.scene.traverseVisible(obj=>{if(obj.name==='Oath arrow')count++;});
  return count;
}
for(const difficulty of ['story','standard']){
  test(difficulty+' • the tide falls, both stair flights support each step and the wax precedes the offer',()=>{
    const s=start('tidalSteps',difficulty,{sound:false});
    const {a,p}=s,w=a.world,t=w.tide;
    const heights=new Set(),treads=new Set();
    let previous=Infinity;
    function footing(){
      const h=w.space.support(p.pos.x,p.pos.z);
      assert.equal(p.grounded,true);
      assert(Math.abs(h.y-p.pos.y)<.0001);
      heights.add(Math.round(h.y*100));treads.add(h.surface.id);
      assert(t.surface.position.y<=previous);
      assert(h.y>t.surface.position.y);
      previous=t.surface.position.y;
    }
    assert(t.surface.position.y>1);
    assert(!t.glow.visible&&!t.scroll.offer.visible&&!t.scroll.name.visible);
    s.press('KeyE');s.step();
    assert(!a.tide.beat);
    walk(s,0,footing);
    assert.equal(p.pos.y,1.62);
    s.step(14);
    const before=a.tide.beat.elapsed;
    a.paused=true;s.step(30);a.paused=false;
    assert.equal(a.tide.beat.elapsed,before);
    wait(s);
    assert(t.glow.visible&&!t.scroll.stamp.visible);
    walk(s,1,footing);
    assert.equal(p.pos.y,0);
    wait(s);
    assert.deepEqual([...heights],Array.from({length:18},(_,i)=>(17-i)*18));
    assert.equal([...treads].filter(id=>/^(upper|lower)-/.test(id)).length,17);
    assert(Math.abs(t.surface.position.y+.24)<1e-5);
    assert(t.scroll.stamp.visible&&!t.scroll.offer.visible&&!t.scroll.name.visible);
    assert.equal(arrowCount(w),0);
    assert(a.finished&&!a.active);
    assert.equal(s.report().markers,2);
    a.clear();
  });
  test(difficulty+' • the ledger comes first, then Nao opens the striker and hands over one arrow',()=>{
    const s=start('astra',difficulty,{sound:false});
    const {a,p}=s,w=a.world,t=w.tide;
    assert(t.glow.visible&&t.scroll.stamp.visible&&!t.scroll.name.visible);
    assert.equal(arrowCount(w),0);
    walk(s,0);
    s.step(49);
    assert(!t.scroll.name.visible);
    assert(a.tide.tools.brush.visible);
    wait(s);
    assert(t.scroll.name.visible);
    assert(!a.tide.tools.brush.visible);
    assert.equal(arrowCount(w),0);
    walk(s,1);
    assert.equal(t.lid.rotation.x===0,true);
    s.step(51);
    assert(t.lid.rotation.x<-.8);
    assert.equal(arrowCount(w),1);
    const rest=t.arrow.position.clone();
    wait(s);
    assert(a.finished&&!a.active);
    assert.equal(arrowCount(w),1);
    assert(t.arrow.position.distanceTo(rest)>.1);
    for(const i of [0,1]){
      const grip=t.handle.getWorldPosition(new THREE.Vector3());
      grip.x+=i?-.236:.236;
      assert(a.tide.cast.nao.palm(i).distanceTo(grip)<.04);
    }
    assert(t.arrow.position.distanceTo(p.model.palm(0).lerp(p.model.palm(1),.5))<.001);
    assert.equal(s.report().shots,0);
    assert.equal(s.report().markers,2);
    a.clear();
  });
}
test('A side approach cannot write through the roll and the indicated side works',()=>{
  const s=start('astra'),a=s.a;
  function approach(goal){
    s.aim(goal);s.down('KeyW');
    s.until(()=>s.p.pos.distanceTo(goal)<.34,80);
    s.up('KeyW');s.step(14);
    return a.tide.objective();
  }
  const side=approach(v(-.42,0,-6.8));
  assert.equal(side.key,null);
  assert.match(side.label,/stair side/);
  s.press('KeyE');s.step(59);
  assert(!a.tide.beat&&!a.world.tide.scroll.name.visible);
  assert.equal(approach(v(.57,0,-5.451)).key,'use');
  s.press('KeyE');s.step(59);
  assert(a.tide.tools.brush.visible);
  wait(s);
  assert(a.world.tide.scroll.name.visible);
  a.clear();
});
test('Rapid Skip completes each E action once and re-entry restores the checkpoint',()=>{
  for(const id of ['tidalSteps','astra']){
    const s=start(id,'story',{motion:true});
    for(const i of [0,1]){
      walk(s,i);
      s.press('KeyN');s.press('KeyN');s.step(2);
      assert.equal(s.report().markers,i+1);
      assert.equal(s.a.tide.beat,null);
    }
    const a=s.a,w=a.world;
    assert(a.finished);
    a.enter(AstraStory.nodes[id],a.settings);
    assert(!a.finished&&a.active);
    assert.equal(s.report().markers,0);
    assert(!w.tide.scroll.name.visible&&!w.tide.scroll.offer.visible);
    assert.equal(w.tide.scroll.stamp.visible,id==='astra');
    assert.equal(w.tide.glow.visible,id==='astra');
    assert.equal(arrowCount(w),0);
    a.clear();
  }
});
test('Performances • Arun offers, Mira declines, the signal sounds twice before consent',()=>{
  const s=start('tidalSteps'),a=s.a,w=a.world;
  function stage(id){
    a.clear();w.load('river');
    const scene=Astra3D.Tide.scene(a,id,{});
    return (i,dt)=>{scene.line(i);scene.tick(dt);return scene;};
  }
  const low=stage('lowTide'),t=w.tide;
  const tide=low(0,.1);
  assert(t.surface.position.y>1);
  tide.tick(3);
  assert(t.surface.position.y<0);
  low(1,1);low(2,1);tide.finish();
  a.enter(AstraStory.nodes.tidalSteps,a.settings);
  assert(t.surface.position.y<0,'do not re-flood an exposed staircase');
  const exchange=stage('exchange');
  exchange(0,.99);
  assert(t.scroll.offer.visible&&!t.scroll.name.visible);
  exchange(1,.96);
  assert(!t.scroll.offer.visible&&!t.scroll.name.visible);
  for(const i of [2,3,4,5,5,6,7]){
    exchange(i,1.14);
    assert(!t.scroll.name.visible);
    assert.equal(arrowCount(w),0);
  }
  assert.equal(s.report().events.filter(e=>e[2]==='knock').length,2);
  const last=stage('oneMinute');
  for(let i=0;i<6;i++){
    last(i,1.14);
    assert(!t.scroll.offer.visible&&t.scroll.name.visible);
    assert.equal(arrowCount(w),1);
    assert(w.camera.matrixWorld.elements.every(Number.isFinite));
  }
  a.clear();
});
