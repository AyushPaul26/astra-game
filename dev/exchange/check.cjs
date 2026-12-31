'use strict';
const {gate,v,base,dump,assert,fs,path}=require('./harness.cjs');
const out=fs.mkdtempSync(path.join(base,'checks-')),cases=[];
console.log(out);
function test(name,run){
  try{const result=run();cases.push({name,pass:true,result});console.log('PASS',name);}
  catch(e){cases.push({name,pass:false,error:e.stack});console.log('FAIL',name,e.message.slice(0,145));process.exitCode=1;}
}
test('An early follow-up expires instead of causing a second swing',()=>{
  const s=gate();s.press('KeyJ');s.step(7);s.press('KeyJ');s.step(23);
  assert.equal(s.p.action.kind,'idle');
});
test('A late evade fires at the legal cancel without waiting out the animation',()=>{
  const s=gate();s.press('KeyJ');s.step(15);s.press('ShiftLeft');
  assert.equal(s.p.action.kind,'melee');s.step(6);assert.equal(s.p.action.kind,'dodge');
});
test('Releasing a queued guard and pausing discard the pending input',()=>{
  const s=gate();s.press('KeyJ');s.step(16);s.press('KeyQ');s.step(5);
  assert.notEqual(s.p.action.kind,'guard');
  s.press('KeyJ');s.a.paused=true;
  const pos=s.p.pos.clone(),time=s.a.time;s.step(45);
  assert.equal(s.a.time,time);assert(s.p.pos.equals(pos));s.a.paused=false;s.step(31);
  assert.equal(s.p.action.kind,'idle');
});
test('Three lights commit to a longer finishing cut',()=>{
  const s=gate();s.press('KeyJ');s.step(18);s.press('KeyJ');s.step(21);s.press('KeyJ');s.step(7);
  assert.equal(s.p.action.move.id,'light3');assert(s.p.action.hitAt>.19);
});
test('No unseen windup if the player turns away at the rail',()=>{
  const s=gate();s.turn(Math.PI/.006);s.step(210);
  assert(s.a.combat);assert.equal(s.p.hp,100);
});
// Geometry fixtures start from a supported save and spawn regular fighters. They
// isolate contacts from the orchestration. The victory traces use no fixtures.
const court=(x=1,z=-5.65,yaw=0,opts={})=>gate({...opts,id:'lamp',save:{x,z,yaw}});
test('The recorded buffer accepts six ticks early and drops eight',()=>{
  const rows=[];
  for(const bufferMs of [67,100,133])for(const early of [4,6,8]){
    const s=court(1,-6,0,{bufferMs});s.press('KeyJ');s.step(21-early);
    s.press('KeyJ');s.step(14);
    const starts=s.a.records.filter(x=>x.kind==='start');
    assert.equal(starts.length,early<=Math.round(bufferMs*.06)?2:1);
    rows.push({bufferMs,early,edges:s.report().inputs,startSteps:starts.map(x=>x.step)});
  }
  return rows;
});
test('Miss, grazes either side of the blade radius, two bodies, no repeated damage',()=>{
  const s=court(6,-8.1),a=s.a;
  const hit=a.spawn('runner',6.54,-9.6),miss=a.spawn('shade',5.44,-10.74),other=a.spawn('shade',6,-12.1);
  // Synthetic perpendicular offsets isolate the .55 m radial boundary. The
  // production sword sweep and damage function run on the unmodified bodies.
  const ray={base:v(6,3.1,-9.2),tip:v(6,3.1,-12.3)};
  const stick={kit:'sword',model:{sample:t=>t<1?ray.base.clone():ray.tip.clone()},combo:0,pos:s.p.pos};
  const attack={struck:new Set(),move:Astra3D.gateMoves.light1};
  a.bladeContact(stick,attack,true);a.bladeContact(stick,attack,true);
  assert.deepEqual([hit.hp,miss.hp,other.hp],[13,48,26]);assert.equal(attack.struck.size,2);
  return {hp:[hit.hp,miss.hp,other.hp],struck:attack.struck.size};
});
test('Plaster stops a swung blade and an aimed arrow',()=>{
  const s=court(-1.87,-6.32,Math.PI/2),a=s.a;
  const foe=a.spawn('shade',-3.32,-6.32);
  assert(a.coverBetween(s.p.pos,foe.pos));
  const attack={struck:new Set(),move:Astra3D.gateMoves.light1};
  const stick={kit:'sword',pos:s.p.pos,model:{sample:t=>v(t<1?-2:-3.63,3.24,-6.32)}};
  a.bladeContact(stick,attack,true);assert.equal(attack.struck.size,0);
  s.aim(foe.pos);s.down('KeyL');s.step(19);s.up('KeyL');s.step(11);
  assert.equal(s.shots,1);assert.equal(foe.hp,48);assert.equal(a.arrows.length,0);
  return s.report().events;
});
test('Archer finds a firing lane around the register and fires once visible',()=>{
  const s=court(.15,-6.2,Math.PI/2),a=s.a,e=a.spawn('archer',-4.68,-6.2);
  const start=e.pos.clone();assert(!a.combat.line(e));
  let released=false;
  for(let i=0;i<600&&!released;i++){
    if(i%8===0)s.aim(e.pos);
    s.step();
    if(e.mode==='wind')assert(!a.coverBetween(e.pos,s.p.pos));
    released=a.records.some(r=>r.kind==='release');
  }
  assert(released);assert(start.distanceTo(e.pos)>2);
  return {from:start.toArray(),to:e.pos.toArray(),events:a.records};
});
test('Committed aim cannot follow a late sidestep',()=>{
  const s=court(1,-10.8,Math.PI/2),a=s.a,e=a.spawn('archer',-3.3,-10.8);
  s.until(()=>e.mode==='wind'&&e.elapsed>.74);
  const old=e.aim.clone();
  s.down('KeyD');s.step(26);s.up('KeyD');
  assert(old.equals(e.aim));
  assert(a.records.some(r=>r.kind==='release'));s.step(15);assert.equal(s.p.hp,100);
  return {original:old.toArray(),player:s.p.pos.toArray(),events:a.records};
});
test('Lock swap leaves a committed cut on its original bearing',()=>{
  const s=gate(),a=s.a;s.step(202);s.press('KeyF');
  const one=a.lockedEnemy;assert(one);
  s.press('KeyK');s.step(14);
  const facing=s.p.yaw,aim=s.p.action.aim;s.press('KeyX');s.step(5);
  assert(one!==a.lockedEnemy);assert(s.p.action.aim===aim);
  assert.equal(s.p.yaw,facing);
  return {first:one.uid,second:a.lockedEnemy.uid,facing};
});
test('Late shoulder sidestep evades the runner and leaves its side exposed',()=>{
  const s=court(4,-5.7),e=s.a.spawn('runner',4,-9.45);
  s.until(()=>e.mode==='wind'&&e.elapsed>.29);
  const yaw=e.yaw;
  s.down('KeyD');s.step(16);s.up('KeyD');s.step(9);
  assert.equal(e.yaw,yaw);
  s.until(()=>e.mode==='rest',65);
  assert(e.exposed);assert.equal(s.p.hp,100);
  return {yaw,runner:e.pos.toArray(),player:s.p.pos.toArray(),remaining:e.ready};
});
test('Heavy caught in anticipation staggers and cannot leak a buffer',()=>{
  const s=gate();s.step(264);s.press('KeyK');s.step(10);s.press('KeyJ');s.step(6);
  assert.equal(s.p.action.kind,'stun');assert.equal(s.p.action.reaction,'stagger');assert(!s.a.combat.buffer);
  s.step(16);assert.equal(s.p.action.kind,'idle');
  assert.equal(s.a.records.filter(x=>x.kind==='start').length,1);
  return s.a.records;
});
test('Story gives longer anticipation, recovery and draw support',()=>{
  const result={};
  for(const difficulty of ['standard','story']){
    const s=court(1,-6,0,{difficulty});
    const e=s.a.spawn('shade',1,-10);
    s.turn(.145/.006);s.step(12);
    const {active,end}=e.move;
    result[difficulty]={wind:active[0],rest:end-active[1],assist:s.a.aimBow().assisted};
  }
  assert(result.story.wind>result.standard.wind&&result.story.rest>result.standard.rest);
  assert(result.story.assist&&!result.standard.assist);
  return result;
});
test('Only one attacker commits, no offscreen chain, death clears actions',()=>{
  const s=gate();let max=0;
  while(s.ticks<1600&&s.a.active){
    s.step();
    const busy=s.a.foes.filter(e=>e.hp>0&&['wind','strike'].includes(e.mode));
    max=Math.max(max,busy.length);
  }
  assert.equal(max,1);assert(s.a.dead);assert.equal(s.a.keys.size,0);assert(!s.a.combat.buffer);
  return {max,ticks:s.ticks,hp:s.p.hp};
});
test('Stationary L at the resident gate cannot fire',()=>{
  const s=gate();
  for(let i=0;i<3000&&s.a.active;i++){
    if(i%30===0)s.down('KeyL');if(i%30===5)s.up('KeyL');s.step();
  }
  const r=s.report();assert(!r.shots&&!r.kills&&!s.a.end);
  return r;
});
test('A seed reproduces spacing and changing it changes the waiting slot',()=>{
  const sample=seed=>{
    const s=gate({seed});s.step(227);
    return s.a.foes.map(e=>e.pos.toArray());
  };
  const first=sample(90741),second=sample(153);
  assert.deepEqual(sample(90741),first);assert.notDeepEqual(first,second);
  return {first,second};
});
test('A shot already in flight stops at the gatepost',()=>{
  const s=court(3.52,-11.73,0),a=s.a,p=s.p;
  // Projectile fixture, using the ordinary ballistic path and live post box.
  a.launch(v(3.52,2.1,-15.4),Math.PI,12,'arrow',p,null,false);
  s.step(23);assert.equal(p.hp,100);assert.equal(a.arrows.length,0);
  assert(s.report().events.some(row=>row[2]==='wood'));
  return s.report().events;
});
test('Repeated fixed ticks cannot start a second overlapping windup',()=>{
  const s=gate();let high=0;
  for(let i=0;i<720&&s.a.active;i++){
    if(i===278)s.down('KeyQ');if(i===437)s.up('KeyQ');
    s.step();
    high=Math.max(high,s.a.foes.filter(e=>e.hp>0&&e.stagger<=0&&['strike','wind'].includes(e.mode)).length);
    for(const e of s.a.foes)if(e.hp>0&&e.mode==='wind')assert(e.move);
  }
  assert.equal(high,1);
  return high;
});
test('Opting out of the keyframe study keeps the gate and parry playable',()=>{
  const s=gate({authored:false});
  assert(!s.p.model.motion);
  s.step(269);s.down('KeyQ');s.step(18);s.up('KeyQ');
  assert.equal(s.a.stats.parries,1);s.press('KeyJ');s.step(28);
  assert(s.a.records.some(e=>e.kind==='start'&&e.move==='riposte'));
  return s.a.records;
});
dump(out,'checks',cases);
