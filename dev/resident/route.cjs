// Emit a replay of real key and pointer edges on the running Stage 09 arena.
// Only use the application entry flag and the local input harness. No teleports.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../..');
const {start,v}=require('../combat/harness.cjs')(root,require('../baseline/expected.json').scripts,assert);
require('../../assets/animations/arun-study.js');require('../../engine/motion.js');
require('../../engine/shore.js');require('../../engine/port.js');require('../coast/walk.js');
const base=path.join(root,'tmp/resident-runs');
fs.mkdirSync(base,{recursive:true});
const out=fs.mkdtempSync(path.join(base,'test-'));
console.log(out);
const dump=(k,data)=>fs.writeFileSync(path.join(out,k+'.json'),JSON.stringify(data,null,2));
let resume;
const enter=AstraArena.prototype.enter;
AstraArena.prototype.enter=function(node,settings){
  const snaps=this.snaps=[];
  return enter.call(this,AstraStory.nodes.lamp,settings,null,true,true,{
    id:resume?.id||'arrival',save:resume,objective(){},caption(){},
    boundary:s=>snaps.push({...s,t:this.time}),
    finish:()=>{this.end='debt';this.active=false;}
  });
};
function action(s,stop=()=>false){
  const {a,p}=s,z=a.port;let moving=false,n=0;
  for(let i=0;i<260&&a.active&&!z.spared&&!stop();i++){
    const list=a.foes.filter(e=>e.hp>0);
    const goal=list.sort((x,y)=>p.pos.distanceTo(x.pos)-p.pos.distanceTo(y.pos))[0];
    const walk=!!goal&&p.pos.distanceTo(goal.pos)>1.95;
    if(walk!==moving){if(walk)s.down('KeyW');else s.up('KeyW');moving=walk;}
    if(goal&&walk)s.aim(a.world.space.steer(p.pos,goal.pos));
    if(!z.safe&&z.signalAt==null&&!z.landing.length&&a.foes.some(e=>e.hp<e.max)&&p.action.kind==='idle')s.press('KeyE');
    if(goal&&!walk&&i%2===0)s.press(++n%3===0?'KeyK':'KeyJ');
    s.step(12);
  }
  if(moving)s.up('KeyW');
  console.log('fight',s.ticks,p.pos.toArray(),z.wave,a.stats.kills,z.safe,p.hp,z.spared?.root.name,a.foes.map(f=>f.hp));
}
function move(s,x,z,range=.38){
  let moving=false;const p=s.p.pos,a=s.a,target=v(x,2.1,z);
  for(let i=0;i<96&&p.distanceTo(target)>range;i++){
    const next=a.world.space.steer(p,target);
    s.aim(next);if(!moving){s.down('KeyW');moving=true;}s.step(4);
  }
  if(moving)s.up('KeyW');
  s.step(26);console.log('walk',s.ticks,p.toArray(),x,z);
}
function take(difficulty){
  resume=null;
  const s=start('lamp',difficulty),{a,p}=s,z=a.port;
  const scene=a.world.scene,root=p.model.root;
  const tag={},mark=k=>{tag[k]=s.ticks;};
  s.step(622);mark('leave');
  for(const [t,key,val] of shoreWalk){
    s.step(t+tag.leave-s.ticks);
    if(key==='look')s.turn(...val);else if(val)s.down(key);else s.up(key);
  }
  for(let i=0;i<90&&z.id==='lamp';i++)s.step();
  mark('wick');
  console.log('lamp',p.pos.toArray(),z.id,z.argued,a.snaps.map(q=>q.id));
  assert.equal(z.id,'bellRings');assert(a.markers[0].done);
  s.step(917);mark('fight');
  assert.equal(z.id,'gateFight');assert.equal(z.strokes,1);
  action(s);
  dump(difficulty+'-debug',{tag,...s.report(),boundaries:a.snaps});
  assert(z.spared&&z.safe&&a.stats.kills===5);
  mark('last');move(s,2.45,-8.97);
  s.aim(z.target);s.step(26);mark('draw');
  if(difficulty==='standard'){
    const height=z.target.y-p.pos.y-1.15;
    s.turn(0,-Math.atan2(height,Math.hypot(p.pos.x-z.target.x,p.pos.z-z.target.z))/1.35/.0047);
    s.down('KeyL');s.step(33);s.up('KeyL');
  }else s.press('KeyE');
  s.step(51);mark('knocks');
  console.log('shot',s.ticks,z.id,z.knocks,z.opening,p.action.kind);
  assert.equal(z.id,'twoKnocks');
  s.step(109);move(s,1.91,-11.47);s.aim(v(2.32,0,-17));s.step(22);mark('scrape');
  s.press('KeyE');assert(z.scraped);
  s.step(551);mark('water');
  move(s,1,-15.22,.19);
  if(difficulty==='standard'){s.aim(v(1.42,0,-20));s.turn(0,49);}else s.press('KeyE');
  s.step(146);assert(z.looked);s.press('KeyE');assert.equal(a.end,'debt');
  assert.equal(scene,a.world.scene);assert.equal(root,p.model.root);
  assert.deepEqual([...new Set(a.snaps.map(s=>s.id))],['arrival','lamp','bellRings','gateFight','twoKnocks']);
  dump(difficulty,{tag,...s.report(),end:a.end,boundaries:a.snaps});
  console.log('PASS',difficulty,tag);
}
function boundaries(){
  const tape=JSON.parse(fs.readFileSync(path.join(out,'standard.json'),'utf8')),checks=[];
  for(const point of tape.boundaries){
    resume=point;
    const s=start('lamp','standard'),a=s.a,z=a.port;
    assert.equal(z.id,point.id);assert.equal(z.lost,point.lost);
    assert.equal(a.markers[0].done,['bellRings','gateFight','twoKnocks'].includes(z.id));
    assert.equal(z.carry,!a.markers[0].done);assert.equal(z.knocks,point.knocks);
    assert.equal(z.scraped||false,point.scraped);
    const roles=a.world.dynamic.children.filter(o=>o.name.startsWith('Festival · ')).map(o=>o.name);
    assert.equal(roles.length,z.id==='twoKnocks'||point.pinReady?4:3);
    assert.equal(!!z.spared,z.id==='twoKnocks'||!!point.pinReady);
    assert.equal(new Set(roles).size,roles.length);
    assert(z.festival.crowd.length===42);
    const old=z.id;s.press('KeyN');s.step(8);
    if(old==='arrival')assert.equal(z.id,'lamp');
    if(old==='lamp'){
      assert(z.argued);
      assert.equal(a.markers[0].done,!!point.queuedLight);
      assert.equal(z.id,point.queuedLight?'bellRings':'lamp');
    }
    if(old==='gateFight')assert.equal(a.wave,point.wave);
    if(old==='bellRings')assert(z.id==='gateFight'&&z.strokes===(point.lost?0:1));
    if(old==='twoKnocks')assert(z.knocks===2&&!!z.scraped===point.scraped);
    checks.push({saved:point,after:z.id,strokes:z.strokes,knocks:z.knocks,lit:a.markers[0].done});
    a.clear();
  }
  dump('skip-reload',checks);console.log('PASS',checks.length,'checkpoint restores and skips');
  resume=tape.boundaries.find(o=>o.id==='gateFight'&&o.wave===2);
  const s=start('lamp','standard'),a=s.a,z=a.port,p=s.p,scene=a.world.scene,hero=p.model;
  s.step(4200);assert(a.dead&&!a.active);const death=s.report();
  console.log('death',s.ticks);
  assert(z.retry());assert(z.safe&&a.wave===2&&a.stats.kills===3&&!a.dead&&p.hp===100);
  assert(z.lost&&z.marker.done&&!z.strokes&&a.foes.length===0&&scene===a.world.scene&&hero===p.model);
  s.step(45);action(s);assert(z.spared);
  move(s,2.45,-8.97);
  s.aim(z.target);s.step(34);
  assert(z.opening);a.settings.aimAssist=false;
  const miss=z.opening.index;
  s.turn(0,60);s.down('KeyL');s.step(24);s.up('KeyL');s.step(32);
  assert.equal(z.id,'gateFight');
  s.until(()=>!z.opening,420);s.press('KeyE');s.step(20);assert.equal(z.id,'gateFight');
  s.until(()=>z.opening?.index>miss,240);
  s.press('KeyE');s.step(160);
  assert.equal(z.id,'twoKnocks');assert.equal(z.knocks,2);assert.equal(a.stats.kills,5);
  dump('retry',{death,recovered:s.report(),miss,retry:z.windowCount,stats:a.stats});
  console.log('PASS wave-two death, same scene and hero, vertical miss, closed cuff and fresh opening');
}
take('standard');take('story');boundaries();
