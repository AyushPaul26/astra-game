// Ending rehearsals, from the runtime's own scripts and rig joints, without rendering.
// Run from the game root with node --test dev/tide/oath.cjs
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../..');
const scripts=[...fs.readFileSync(path.join(root,'index.html'),'utf8').matchAll(/<script defer src="([^"]+)"/g)].map(m=>m[1]);
const {v}=require('../combat/harness.cjs')(root,scripts,assert);
const {nodes,inventory,available}=AstraStory;
const director=Astra3D.Oath;
const board={shared:7,keeper:6,silence:5};
const after={shared:8,keeper:7,silence:7};
const within=(p,q,d=.001)=>assert.ok(p.distanceTo(q)<d,'distance '+p.distanceTo(q)+' to '+q.toArray());
const hands=m=>m.palm(0).lerp(m.palm(1),.5);
const events=[];
const arena=new AstraArena(null,{sound:id=>events.push(id)});
const w=arena.world;
function start(id,flags={}){
  events.length=0;
  w.load('bell');
  w.camera.zoom=.94;w.camera.fov=49;
  assert.ok(w.summit.root.visible);
  const s=director.scene(arena,id,flags);
  assert.equal(w.summit.root.visible,false);
  return s;
}
function close(s){
  s.finish();s.finish();
  const n=events.length,clock=s.clock;
  s.line(1);s.tick(4);
  assert.equal(events.length,n);
  assert.equal(s.clock,clock);
  assert.equal(w.summit.root.visible,true);
  assert.equal(w.camera.zoom,.94);
  assert.equal(w.camera.fov,49);
  assert.equal(s.eclipse.value,1);
  assert.equal(s.root.visible,false);
  w.clearDynamic();
  assert.equal(w.dynamic.children.length,0);
}
test('All nine eligible endings stage every line without writing flags, skipping Mira’s crossing or duplicating sound',()=>{
  let routes=0;
  for(const crews of [false,true])for(const testimony of [false,true]){
    const flags=Object.freeze({crews,testimony});
    for(const item of nodes.lastChoice.options){
      if(!available(item,flags))continue;
      const id=item.next,s=start(id,flags);
      routes++;
      const node=nodes[id];
      assert.equal(node.lines[board[id]][0],'Mira');
      for(let i=0;i<node.lines.length;i++){
        s.line(i);s.tick(.02);
        if(i===board[id]){
          assert.ok(s.actors.mira.root.position.x<4);
          assert.equal(s.plank.visible,true);
          s.tick(1.05);
          assert.ok(s.actors.mira.root.position.x>4.4&&s.actors.mira.root.position.x<5.32);
          s.tick(1.4);
          assert.ok(s.actors.mira.root.visible);
          assert.ok(Math.abs(s.actors.mira.root.position.x-s.ferry.position.x)<.6);
          assert.ok(Math.abs(s.actors.mira.root.position.y-s.ferry.position.y)<.01);
        }
        // Advancing the transcript while drawing the same line must not replay it.
        s.tick(3.5);
        const count=events.length;
        s.line(i);s.tick(.35);
        assert.equal(events.length,count);
        assert.ok(Object.values(s.actors).some(m=>m.root.visible));
        s.root.updateMatrixWorld(true);
        s.root.traverseVisible(o=>assert.ok(o.matrixWorld.elements.every(Number.isFinite),id+' line '+i));
        assert.ok(w.camera.projectionMatrix.elements.every(Number.isFinite));
        assert.equal(s.gantry.visible,i<after[id]);
        if(i>=after[id])assert.equal(s.eclipse.value,0);
      }
      assert.equal(events.filter(k=>k==='bow').length,id==='silence'?0:1);
      assert.equal(events.filter(k=>k==='bell').length,id==='silence'?0:1);
      assert.equal(inventory(node.next,flags).oathArrow,id==='silence'?'unused':'spent');
      if(id!=='keeper')assert.deepEqual(events.filter(k=>['knock','scrape'].includes(k)),['knock','knock','scrape']);
      assert.equal(events.filter(k=>k==='stepWood').length,1);
      close(s);
    }
  }
  assert.equal(routes,9);
});
test('Shared crews take the rope, a single shaft crosses the scroll, and Mira takes the better bowl',()=>{
  const s=start('shared',{crews:true,testimony:true});
  s.line(3);s.tick(1);
  for(const k of ['port','starboard','nao','tomoe'])assert.ok(s.actors[k].root.visible);
  assert.ok(s.ropes.every(o=>o.visible&&o.scale.y>0));
  s.line(4);s.tick(.44);
  within(s.arrow.position,s.actors.arun.palm(0));
  s.tick(.85);
  s.striker.updateWorldMatrix(true,false);
  within(s.actors.nao.palm(0),s.striker.localToWorld(v(.112,0,0)),.002);
  within(s.actors.nao.palm(1),s.striker.localToWorld(v(.309,0,0)),.002);
  const rim=s.striker.localToWorld(v(-.74,0,0)).sub(s.post.position);
  assert.ok(Math.abs(Math.hypot(rim.x,rim.z)-1.16)<.002);
  assert.ok(s.binding.children.every(loop=>loop.visible));
  s.tick(.17);
  assert.ok(s.binding.visible&&s.striker.visible&&s.home.visible);
  assert.equal(s.home.count,43);
  s.arrow.updateWorldMatrix(true,false);
  s.scroll.updateWorldMatrix(true,false);
  const tip=s.scroll.worldToLocal(s.arrow.localToWorld(v(0,.937,0)));
  assert.ok(Math.abs(tip.x)<.32&&Math.abs(tip.y)<.56&&tip.z<0&&tip.z>-.18);
  s.line(9);
  for(const dt of [.37,.495]){
    s.tick(dt);
    within(s.actors.arun.palm(1),v(6.03,.648,-.291));
  }
  const spoon=s.bowls[1].spoon.position.x;
  s.tick(.93);
  assert.ok(s.bowls[1].spoon.position.x>spoon+.18);
  s.line(10);s.tick(1.3);
  within(s.bowls[1].position,hands(s.actors.mira));
  assert.ok(s.bowls[0].visible);
  close(s);
});
test('Keeper’s tether follows his moving ankle through recoil, both palms reach and the older witness reads',()=>{
  const s=start('keeper');
  s.line(1);s.tick(1.49);
  const a=s.actors.arun;
  assert.ok(s.cuff.visible&&s.ray.visible);
  const outward=a.root.position.x;
  within(s.cuff.position,a.stageRig.shin[1].localToWorld(v(0,-.353,0)));
  s.tick(.5);
  assert.ok(a.root.position.x<outward-.69);
  within(s.cuff.position,a.stageRig.shin[1].localToWorld(v(0,-.353,0)));
  s.line(3);s.tick(.98);
  for(const i of [0,1])within(s.actors.mira.palm(i),a.stageRig.head.localToWorld(v(i?-.129:.129,-.034,-.092)));
  s.line(7);s.tick(1);
  assert.ok(s.scroll.visible&&s.actors.nao.root.visible&&!a.root.visible);
  s.line(8);s.tick(1);
  assert.ok(s.paddle.visible&&a.root.visible&&s.actors.mira.root.visible&&!s.cuff.visible);
  close(s);
});
test('Silence joint strike reaches the shell before the split, then the crossing, hinges and handover',()=>{
  const s=start('silence');
  assert.equal(s.arrow,undefined);
  s.line(2);
  const {iron,arun}=s.actors;
  for(let i=0;i<75;i++){
    s.tick(1.59/100);
    within(arun.palm(0),iron.clubPoint(-.133),.002);
    within(arun.palm(1),iron.clubPoint(-.053),.002);
    assert.equal(Math.abs(s.shell[0].position.x),0);
  }
  within(iron.clubPoint(1),s.post.position.clone().add(v(0,1.79,.932)),.015);
  s.tick(1);
  assert.ok(s.shell[1].position.x-s.shell[0].position.x>1.62);
  assert.equal(events.filter(k=>k==='crack').length,1);
  s.line(6);
  for(const dt of [.37,.495]){
    s.tick(dt);
    within(s.shell[1].worldToLocal(arun.palm(1)),v(.20,1.386,.93));
  }
  s.tick(2.36);
  assert.ok(s.ferry.position.z<-6);
  assert.ok(s.actors.mira.root.visible&&iron.root.visible);
  s.line(7);s.tick(2);
  assert.ok(s.doors[0].rotation.y>1.4&&s.doors[1].rotation.y< -1.4);
  s.line(9);s.tick(1.55);
  within(s.bowls[0].position,hands(s.actors.boy));
  close(s);
});
test('Skip or reopen a scene at any dialogue index, including half-way through a strike',()=>{
  for(const id of Object.keys(board))for(const i of nodes[id].lines.keys()){
    const s=start(id);
    s.line(i);s.tick(.232);
    assert.equal(s.index,i);
    if(i>=after[id])assert.ok(!s.shell[0].visible&&!s.ray.visible&&!s.home.visible);
    close(s);
  }
});
