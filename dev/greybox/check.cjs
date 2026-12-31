'use strict';
// node dev/greybox/check.cjs. Inputs and fixed 60 Hz ticks, disposable Node arena.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..');
const {start,v}=require('../combat/harness.cjs')(root,require('../baseline/expected.json').scripts,assert);
const base=path.join(root,'tmp','greybox-runs');
fs.mkdirSync(base,{recursive:true});
const out=fs.mkdtempSync(path.join(base,'run-'));
console.log(out);
const write=(name,obj)=>fs.writeFileSync(path.join(out,name+'.json'),JSON.stringify(obj,null,2)+'\n');
const checks=[];
function test(name,fn){
  try{const result=fn();checks.push({name,pass:true,result});console.log('PASS',name);}
  catch(e){checks.push({name,pass:false,error:e.stack});console.log('FAIL',name,e.message.slice(0,110));}
}
const round=x=>+x.toFixed(4);
const point=p=>p.toArray().map(round);
function run(node='lamp',difficulty='standard',observe=null){
  const s=start(node,difficulty,{greybox:true}),w=s.a.world;
  assert.ok(w.level&&w.space,'Chapter I greybox absent');
  const sample=()=>{
    const p=s.p.pos,h=w.space.support(p.x,p.z);
    assert.ok(h,'outside the land');
    const floor=w.space.footing(p);
    if(s.p.grounded)assert.ok(Math.abs(p.y-floor.y)<1e-5,'lost ground '+p.toArray());
    return [s.ticks,...point(p),floor.surface.id,s.p.grounded];
  };
  const trace=[];
  const move=(count)=>{for(let i=0;i<count&&s.a.active;i++){s.step();trace.push(sample());observe?.(s,w.space);}};
  function axis(code,ticks){s.down(code);move(ticks);s.up(code);move(18);}
  function to(x,z){
    const p=s.p.pos;
    if(Math.abs(z-p.z)>.24)axis(z<p.z?'KeyW':'KeyS',Math.round(Math.abs(z-p.z)/6.13*60)+1);
    if(Math.abs(x-p.x)>.24)axis(x<p.x?'KeyA':'KeyD',Math.round(Math.abs(x-p.x)/6.13*60)+1);
    assert.ok(Math.hypot(p.x-x,p.z-z)<.28,'missed '+[x,z]+' at '+point(p));
  }
  function up(alt=false){
    to(-6.6,2.05);to(alt?8:1,2.05);
    to(alt?8:1,-5.75);to(1,-5.75);
  }
  function down(alt=false){
    to(alt?8:1,-5.75);to(alt?8:1,2.05);to(-6.6,2.05);to(-6.6,17.55);
  }
  return {...s,w,q:w.space,trace,move,axis,to,climb:up,back:down};
}
test('desk',()=>{
  const s=start('duel');s.down('KeyW');s.step(270);
  assert.ok(s.p.pos.z>=-12.24&&s.p.pos.z< -12,'deck-level desk overlap at '+point(s.p.pos));
  return {...s.report(),feet:point(s.p.pos)};
});
test('counter',()=>{
  const s=start('tokens');s.down('KeyW');s.step(30);s.up('KeyW');s.down('KeyD');s.step(125);
  assert.equal(s.a.hero,'Mira');assert.ok(s.p.pos.x<=8.37&&s.p.pos.x>8.25,'counter overlap '+point(s.p.pos));
  return {...s.report(),feet:point(s.p.pos)};
});
for(const alt of [false,true])test(alt?'lower path and stairs back':'stairs and lower path back',()=>{
  const s=run();
  s.climb(alt);assert.ok(Math.abs(s.p.pos.y-2.1)<.001);
  const floors=[...new Set(s.trace.map(r=>r[4]))];
  assert.ok(floors.includes(alt?'sideRamp':'step2'));
  s.back(!alt);s.climb(alt);
  const lamp=s.a.markers[0].root.position;
  assert.equal(lamp.y,2.1);s.press('KeyE');s.move(60);
  assert.ok(s.a.finished,'lamp not reached');
  write(alt?'ramp':'stairs',{...s.report(),frames:s.trace});
  return {floors,lamp:point(lamp),ticks:s.report().ticks};
});
test('sweep and wall slide',()=>{
  const s=run();s.to(-5.45,14.4);
  s.down('KeyD');s.down('KeyW');s.move(22);const a=point(s.p.pos);s.move(15);
  const b=point(s.p.pos);
  assert.ok(a[0]<-4.5&&Math.abs(b[0]-a[0])<.01&&b[2]<a[2]-.9,'wall did not slide');
  return {a,b};
});
test('diagonal dash and edge jump',()=>{
  const s=run();s.to(-6.6,14.3);
  s.down('KeyA');s.down('KeyW');s.press('ShiftLeft');s.move(23);
  assert.ok(s.p.pos.x>=-8.67&&s.p.pos.z<11.9,'dash tunneled');
  s.up('KeyW');s.press('Space');s.move(53);
  assert.ok(s.p.grounded&&s.p.pos.x>=-8.67);
  assert.ok(s.trace.some(row=>!row[5]&&row[2]>1.1));
  return point(s.p.pos);
});
test('balustrade and jump on the court',()=>{
  const s=run();s.climb();s.to(4,-5.75);s.to(4,-8);s.down('KeyD');s.move(75);s.press('Space');s.move(56);
  assert.ok(s.p.pos.x<=9.67&&s.p.pos.x>=9.4&&s.p.grounded&&s.p.pos.y===2.1);
  return point(s.p.pos);
});
test('height of the low screen',()=>{
  const s=run();
  const segment=y=>s.q.trace(v(-2,y,-9),v(-6,y,-9));
  const low=segment(2.44),high=segment(3.45);
  assert.equal(low?.id,'lowCover');assert.notEqual(high?.id,'lowCover');
  return {low,high};
});
test('old layout selectable',()=>{
  const s=start('lamp');assert.ok(!s.a.world.level);assert.equal(s.p.pos.z,9.3);
  s.down('KeyW');s.step(108);s.up('KeyW');s.press('KeyE');s.step(60);
  assert.ok(s.a.finished);
});
test('spawns, support normal, graph and recovery',()=>{
  const {q,w}=run(),level=w.level;
  write('level',level);
  const {gate,gateNight,waves}=level.spawns;
  for(const slot of [gate,gateNight,...waves.flat()])assert.ok(q.stand(...slot),'blocked spawn '+slot);
  assert.ok(q.cost.every(row=>row.every(Number.isFinite)),'disconnected path');
  const fallback=q.spawn(1,-7.25);
  assert.ok(!q.stand(1,-7.25)&&q.stand(fallback.x,fallback.z));
  assert.throws(()=>q.spawn(100,100),/No free spawn/);
  const shared=q.spawn(...gate,[q.spawn(...gate)]);
  assert.ok(shared.distanceTo(q.spawn(...gate))>=1.35);
  const ramp=q.support(-6.6,7.5);
  assert.ok(Math.abs(ramp.y-.975)<1e-6&&ramp.normal.distanceTo(v(0,1,.21).normalize())<1e-6);
  assert.ok(!q.walkable({normal:v(0,1,1).normalize()}));
  assert.ok(!q.passable(q.support(1,.5),q.support(1,-1.5)));
  assert.ok(q.passable(q.support(1,.5),q.support(1,-.5)));
  // These are isolated query vectors. The player and simulation are untouched.
  const feet=v(-6.6,.45,12);
  q.move(feet,.1,0);
  const safe=feet.clone();feet.set(99,-6,70);q.move(feet,0,0);
  assert.ok(feet.equals(safe));
  const fast=v(1,2.1,-8.6);
  q.move(fast,35,0);assert.ok(fast.x>=9.5&&fast.x<=9.59);
  return {surfaces:level.surfaces.length,boxes:q.solids.length,points:q.points.length,
    links:level.navigation.links.length,normal:point(ramp.normal),fallback:point(fallback),safe:point(feet),fast:point(fast)};
});
test('foreground occlusion and gate reveal',()=>{
  const s=run(),rays={};
  const measure=()=>{
    rays[s.trace.length]=[-2.75,-1,1,3,4.75].map(x=>s.q.trace(s.w.camera.position,v(x,6.28,-13))?.id);
  };
  s.down('KeyW');s.move(1);measure();s.move(111);measure();s.move(41);s.up('KeyW');s.move(18);
  s.down('KeyD');s.move(31);measure();s.move(44);s.up('KeyD');s.move(18);s.down('KeyW');s.move(40);measure();
  assert.equal(rays[1][2],'gateLintel');
  assert.ok(rays[112].every(x=>x==='post'));
  for(const t of [202,304])assert.ok(rays[t].every(x=>x==='gateLintel'));
  return rays;
});
test('orbit and shortened camera boom',()=>{
  const s=run();s.climb();s.to(-1.52,-5.75);s.to(-1.52,-11.6);
  const pivot=s.p.pos.clone().add(v(0,1.55,0));
  let shortest=Infinity,longest=0;
  for(let i=0;i<24;i++){
    s.turn(Math.PI/12/.006,0);
    for(let j=0;j<15;j++){
      s.move(1);
      const camera=s.w.camera.position;
      assert.equal(s.q.trace(pivot,camera,.16),null,'camera boom penetrated solid');
      const distance=pivot.distanceTo(camera);
      shortest=Math.min(distance,shortest);longest=Math.max(distance,longest);
    }
  }
  assert.ok(shortest<1.5&&longest>3.5);
  return {shortest:round(shortest),longest:round(longest)};
});
for(const low of [false,true])test(low?'arrow strikes angled cover':'arrow clears angled cover',()=>{
  const s=run();s.climb();s.to(-2,-5.75);s.to(-2,-9);
  s.turn(-Math.PI/2/.006,low?100:0);s.down('KeyL');s.move(24);s.up('KeyL');
  const arrow=s.a.arrows[0],flight=[];
  let hit=null;
  for(let i=0;i<150&&s.a.arrows.length;i++){
    const old=arrow.pos.clone();s.move(1);
    hit=s.q.trace(old,arrow.pos);
    flight.push([s.trace.length,...point(arrow.pos),hit?.id]);
    if(hit)assert.equal(s.a.arrows.length,0,'arrow passed through contact');
  }
  const report=s.report();
  assert.equal(report.shots,1);
  assert.equal(report.events.some(row=>row[2]==='wood'),low);
  if(low)assert.equal(hit?.id,'lowCover');
  else assert.ok(arrow.pos.x< -6&&!hit);
  write(low?'blocked':'clear',{...report,flight});
  return {contact:hit,elapsedTicks:flight.length,last:point(arrow.pos)};
});
test('pursuit down three treads, around rack and back to Hurry',()=>{
  const logs=new Map(),steps=['step3','step2','step1'];
  let maxRise=0;
  const s=run('gateFight','standard',({a,ticks},q)=>{
    for(const e of a.foes){
      const p=e.pos,h=q.support(p.x,p.z);
      assert.ok(h&&Math.abs(h.y-p.y)<1e-6&&!q.overlaps(p),'lost enemy support '+ticks+' '+point(p));
      if(!logs.has(e))logs.set(e,[]);
      const rows=logs.get(e),previous=rows.at(-1);
      if(previous)maxRise=Math.max(maxRise,Math.abs(p.y-previous[2]));
      rows.push([ticks,...p.toArray(),h.surface.id]);
    }
  });
  // Only the attacker closes in. The others hold their berths until their turn.
  s.back();s.move(420);
  const paths=[...logs.values()].map(rows=>[...new Set(rows.map(r=>r[4]))]);
  const report=s.report();
  assert.equal(paths.length,3);
  assert.ok(paths.every(ids=>steps.every(id=>ids.includes(id))&&ids.includes('jetty')));
  assert.ok(maxRise<=.20001&&paths.some(ids=>ids.includes('Hurry'))&&report.hp<100);
  write('pursuit',{...report,feet:s.trace,foes:[...logs.values()]});
  return {paths,maxRise:round(maxRise),ticks:report.ticks,hp:report.hp};
});
for(const difficulty of ['standard','story'])test('greybox gate fight on '+difficulty,()=>{
  const s=run('gateFight',difficulty),{a,p}=s;
  let walk=false,j=0;
  for(let i=0;i<220&&a.active;i++){
    const e=a.target(40),go=e&&e.pos.distanceTo(p.pos)>1.98;
    if(go&&!walk){s.down('KeyW');walk=true;}
    if(!go&&walk){s.up('KeyW');walk=false;}
    if(go)s.aim(e.pos);
    if(e&&!go&&i%2===0)s.press(++j%3===0?'KeyK':'KeyJ');
    s.move(12);
  }
  const report=s.report();
  write('gate-'+difficulty,report);
  assert.equal(report.result,'complete');
  assert.equal(report.kills,6);
  return {hp:report.hp,ticks:report.ticks,kills:report.kills};
});
test('desk lip rejects a jump below desk height',()=>{
  const s=start('duel');s.down('KeyW');s.step(253);
  s.press('Space');
  const feet=[];
  for(let i=0;i<49;i++){
    s.step();feet.push(point(s.p.pos));
    assert.ok(!s.a.world.space.overlaps(s.p.pos),'desk penetration at '+s.ticks+' '+point(s.p.pos));
  }
  assert.ok(s.p.grounded&&s.p.pos.z>=-12.24);
  return {maxHeight:Math.max(...feet.map(p=>p[1])),land:point(s.p.pos)};
});
test('Mira vaults onto the low counter and steps back down',()=>{
  const s=start('tokens');s.down('KeyW');s.step(30);s.up('KeyW');s.down('KeyD');s.step(125);
  s.press('Space');s.step(40);
  const top=point(s.p.pos);
  assert.ok(s.p.grounded&&top[1]===.845);
  s.up('KeyD');s.down('KeyA');
  for(let i=0;i<58;i++){
    s.step();
    assert.ok(!s.a.world.space.overlaps(s.p.pos),'counter penetration at '+s.ticks+' '+point(s.p.pos));
  }
  assert.ok(s.p.grounded&&s.p.pos.y===0);
  return {top,land:point(s.p.pos)};
});
test('angled cover supports a landing without edge clipping',()=>{
  const s=run();s.climb();s.to(-2,-5.75);s.to(-2,-9);
  s.down('KeyA');s.move(20);s.press('Space');s.move(11);s.up('KeyA');
  s.move(35);
  const top=point(s.p.pos);
  assert.ok(s.p.grounded&&top[1]===2.87,'missing top '+top);
  s.down('KeyD');
  for(let i=0;i<38;i++){
    s.move(1);
    assert.ok(!s.q.overlaps(s.p.pos),'screen penetration at '+s.trace.length+' '+point(s.p.pos));
    assert.ok(s.p.pos.x>=top[0]-.02,'incorrect recovery');
  }
  assert.ok(s.p.grounded&&s.p.pos.y===2.1);
  return {top,land:point(s.p.pos)};
});
test('switch layout and toggle overlay during the same session',()=>{
  const s=run(),{a,w}=s,p=s.p.pos.clone();
  s.press('KeyG');assert.ok(w.overlay.visible&&s.p.pos.equals(p));
  s.press('KeyG');assert.ok(!w.overlay.visible);
  const stages=[];
  for(const [id,on,count] of [['lamp',true,66],['lamp',false,0],['lamp',true,66],['gateFight',true,66],
      ['tokens',true,10],['duel',true,11],['oniFight',true,0]]){
    a.enter(AstraStory.nodes[id],{...a.settings,greybox:on});s.step();
    assert.equal(w.space.solids.length,count);
    assert.equal(!!w.level,count===66||id==='duel');
    stages.push([id,on,point(a.player.pos)]);
  }
  return stages;
});
for(const side of ['KeyD','KeyS'])test('pursuit to the rail '+side,()=>{
  const s=run('gateFight');s.back();s.axis(side,20);
  const rail=point(s.p.pos);
  s.move(460);
  assert.ok(s.p.hp<100,'no enemy reached the rail at '+rail);
  assert.ok(!s.q.overlaps(s.p.pos));
  return {rail,hp:s.p.hp,ticks:s.trace.length,foes:s.a.foes.map(e=>point(e.pos))};
});
test('graph access from supported floor samples and approach to occupied cover',()=>{
  const s=run(),q=s.q;
  let count=0;
  // Exact 0.1 m lattice plus a sample a rounding error away from a gate post.
  for(let ix=-90;ix<=100;ix++)for(let iz=-160;iz<=198;iz++){
    const feet=q.stand(ix/10,iz/10);
    if(!feet)continue;
    assert.ok(q.points.some(p=>q.canWalk(p,feet)),'no link at '+point(feet));
    count++;
  }
  const post=q.stand(4.2-1e-14,-13);
  assert.ok(q.points.some(p=>q.canWalk(p,post)),'roundoff at the gate');
  // Pure geometry check. No actor positions are assigned.
  const feet=q.stand(1,-11),top=v(-4.4,2.87,-9);
  for(let i=0;i<150&&feet.distanceTo(top)>1.5;i++){
    const dir=q.steer(feet,top).clone().sub(feet).normalize();
    q.move(feet,.09*dir.x,.09*dir.z);
    assert.ok(!q.overlaps(feet));
  }
  assert.ok(feet.distanceTo(top)<1.5,'no approach to occupied cover');
  return {count,approach:point(feet)};
});
const failures=checks.filter(c=>!c.pass);
write('checks',{checks,failed:failures.length});
process.exitCode=failures.length?1:0;
