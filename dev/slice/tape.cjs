'use strict';
// Record only input edges against the real 60 Hz simulation, then play them back blind in Chromium.
// The browser uses an actual menu click to retry. No checkpoints are injected into the take.
const {gate,start,v,fs,path,assert}=require('../exchange/harness.cjs');
const {inputs}=require('../profile/inputs.json').arrival;
const root=path.resolve(process.argv[2]);
const m=start('moor','standard');
m.step(70);m.down('KeyW');m.step(104);m.up('KeyW');m.step(18);m.press('KeyJ');m.step(200);
assert(m.a.finished,'rope');
const s=gate({id:'arrival',difficulty:'standard'}),{a,p}=s,z=a.port;
const marks=[];
function mark(name){
  const row={name,t:s.ticks,state:z.id,wave:z.wave,position:p.pos.toArray(),yaw:p.yaw,
    camera:a.yaw,shoulder:a.shoulder,hp:p.hp,kills:a.stats.kills,opening:z.opening?.index};
  marks.push(row);console.log(name,row.t,row.state,row.kills,row.hp,row.opening);
}
function pan(angle,pitch,frames){
  const dx=Math.atan2(Math.sin(a.yaw-angle),Math.cos(a.yaw-angle))/.006,dy=(pitch-a.pitch)/.0047;
  const curve=t=>t*t*(3-2*t);
  for(let i=0;i<frames;i++){
    const f=curve((i+1)/frames)-curve(i/frames);
    s.turn(dx*f,dy*f);s.step();
  }
}
function move(x,y,range=.34){
  const goal=v(x,2.1,y);
  let walking=false;
  for(let i=0;i<140&&p.pos.distanceTo(goal)>range;i++){
    const next=a.world.space.steer(p.pos,goal);
    s.aim(next);if(!walking)s.down('KeyW');walking=true;s.step(4);
  }
  if(walking)s.up('KeyW');
  s.step(26);
  assert(p.pos.distanceTo(goal)<range+.95,JSON.stringify(p.pos));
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
  assert(done()&&!a.dead,'fight');
}
function arrow(){s.down('KeyL');s.step(53);s.up('KeyL');s.step(64);}
mark('Hurry');
for(const [t,key,d,y] of inputs){
  if(t>=2733)break;
  s.step(t-s.ticks);
  if(key==='pointer')s.turn(d,y);else if(d)s.down(key);else s.up(key);
}
s.step(2733-s.ticks);mark('gate');
assert.equal(z.wave,1);
fight(()=>z.wave===2);mark('second wave');
// First attempt. Backpedal facing the weapons, then shift shoulders and orbit.
s.until(()=>p.action.kind==='idle',110);
s.down('KeyQ');s.step(15);mark('back start');s.down('KeyS');s.step(43);s.up('KeyS');s.step(13);
assert.equal(p.action.kind,'guard');
assert(p.pos.z-marks.at(-1).position[2]>1.3&&Math.cos(p.yaw-a.yaw)>.9);
mark('back stop');s.up('KeyQ');s.press('KeyC');pan(a.yaw-.88,.32,47);mark('orbit');
pan(a.yaw+.88,.24,55);s.press('KeyC');
s.step(2400);mark('defeat');assert(a.dead&&!a.active);
const retry=s.ticks;
assert(z.retry());mark('retry');s.step(27);
fight(()=>z.spared);mark('sleeve');assert(z.safe&&a.stats.kills===5);
move(2.45,-8.97);
// A distinct, occluded shot at the register wall, then a clear vertical miss at the post.
const wall=v(-2.62,3.4,-7.3),bearing=q=>Math.atan2(p.pos.x-q.x,p.pos.z-q.z);
pan(bearing(wall),.24,74);s.step(22);mark('wall');arrow();
assert(s.report().events.some(e=>e[0]>s.ticks-75&&e[2]==='wood'),'world impact');
pan(bearing(z.target),.46,86);s.step(29);
if(!z.opening||((z.sleeveAge-.94)%5.84)>2.25){
  s.until(()=>!z.opening,360);s.until(()=>!!z.opening,100);
}
const missed=z.opening.index;
mark('miss');arrow();assert.equal(z.id,'gateFight');
s.until(()=>!z.opening,360);mark('fold');
pan(bearing(z.target),.24-Math.atan2(z.target.y-p.pos.y-1.15,Math.hypot(p.pos.x-z.target.x,p.pos.z-z.target.z))/1.35,56);
s.until(()=>!!z.opening,120);assert(z.opening.index>missed);
s.step(23);mark('pin retry');arrow();assert.equal(z.id,'twoKnocks');
s.step(136);mark('knocks');assert.equal(z.knocks,2);
move(1.91,-11.47);pan(bearing(v(2.32,0,-17)),.24,40);s.step(25);
s.press('KeyE');assert(z.scraped);mark('answer');
s.step(585);move(1,-15.22,.19);pan(bearing(v(1.42,0,-20)),.47,50);
s.step(115);assert(z.looked);mark('water');s.press('KeyE');assert.equal(a.end,'debt');
fs.writeFileSync(path.join(root,'tape.json'),JSON.stringify({rope:m.report().inputs,port:s.report().inputs,marks,retry,
  events:s.report().events,records:a.records.filter(e=>e.action||e.kind==='pin')}));
