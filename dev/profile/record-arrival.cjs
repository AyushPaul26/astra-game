'use strict';
// Re-record the Chapter I tape after an intended combat change. The walk up to the gate
// is replayed from the old tape. From the first wave a feedback bot plays on through the
// ordinary inputs. No position, health or state edits. Usage: node dev/profile/record-arrival.cjs
const fs=require('node:fs'),path=require('node:path');
const {gate,v,assert}=require('../exchange/harness.cjs');
const file=path.join(__dirname,'inputs.json'),doc=JSON.parse(fs.readFileSync(file,'utf8'));
const GATE=2733,s=gate({id:'arrival'}),{a,p}=s,z=a.port;
for(const [t,key,d,y] of doc.arrival.inputs){
  if(t>=GATE)break;
  s.step(t-s.ticks);
  if(key==='pointer')s.turn(d,y);else if(d)s.down(key);else s.up(key);
}
s.step(GATE-s.ticks);assert.equal(z.wave,1);
function pan(angle,pitch,frames){
  const dx=Math.atan2(Math.sin(a.yaw-angle),Math.cos(a.yaw-angle))/.006,dy=(pitch-a.pitch)/.0047;
  const curve=t=>t*t*(3-2*t);
  for(let i=0;i<frames;i++){const f=curve((i+1)/frames)-curve(i/frames);s.turn(dx*f,dy*f);s.step();}
}
function move(x,y,range=.34){
  const goal=v(x,2.1,y);let walking=false;
  for(let i=0;i<140&&p.pos.distanceTo(goal)>range;i++){
    s.aim(a.world.space.steer(p.pos,goal));if(!walking)s.down('KeyW');walking=true;s.step(4);
  }
  if(walking)s.up('KeyW');
  s.step(26);assert(p.pos.distanceTo(goal)<range+.95,JSON.stringify(p.pos));
}
function fight(done){
  let moving=false,n=0;
  for(let i=0;i<260&&a.active&&!done();i++){
    const goal=a.foes.filter(e=>e.hp>0).sort((x,y)=>p.pos.distanceTo(x.pos)-p.pos.distanceTo(y.pos))[0];
    const walk=!!goal&&p.pos.distanceTo(goal.pos)>1.95;
    if(walk!==moving){if(walk)s.down('KeyW');else s.up('KeyW');moving=walk;}
    if(walk)s.aim(a.world.space.steer(p.pos,goal.pos));
    if(!z.safe&&z.signalAt==null&&!z.landing.length&&a.foes.some(e=>e.hp<e.max)&&p.action.kind==='idle')s.press('KeyE');
    if(goal&&!walk&&i%2===0)s.press(++n%3===0?'KeyK':'KeyJ');
    s.step(12);
  }
  if(moving)s.up('KeyW');
  assert(done()&&!a.dead,'fight at '+s.ticks);
}
const bearing=q=>Math.atan2(p.pos.x-q.x,p.pos.z-q.z);
fight(()=>z.wave===2);fight(()=>z.spared);
assert(z.safe&&a.stats.kills===5);
move(2.45,-8.97);
pan(bearing(z.target),.24-Math.atan2(z.target.y-p.pos.y-1.15,Math.hypot(p.pos.x-z.target.x,p.pos.z-z.target.z))/1.35,56);
s.until(()=>!z.opening,360);s.until(()=>!!z.opening,360);s.step(12);
s.down('KeyL');s.step(53);s.up('KeyL');s.step(64);
assert.equal(z.id,'twoKnocks');s.step(136);assert.equal(z.knocks,2);
move(1.91,-11.47);pan(bearing(v(2.32,0,-17)),.24,40);s.step(25);
s.press('KeyE');assert(z.scraped);
const scraped=s.ticks+30;
s.step(585);move(1,-15.22,.19);pan(bearing(v(1.42,0,-20)),.47,50);
s.step(115);assert(z.looked);
doc.arrival={...doc.arrival,inputs:s.report().inputs,end:s.ticks,scraped};
fs.writeFileSync(file,JSON.stringify(doc));
console.log('Recorded arrival',doc.arrival.inputs.length,'edges to tick',s.ticks,'hp',p.hp,'parries',a.stats.parries);
