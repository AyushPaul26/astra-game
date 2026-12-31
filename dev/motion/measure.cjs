'use strict';
// node dev/motion/measure.cjs [root]   Compare the same wall-clock input at three presentation rates.
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const root=path.resolve(process.argv[2]||path.join(__dirname,'../..'));
const {start,v}=require('../combat/harness.cjs')(root,require('../baseline/expected.json').scripts,assert);
require('./tape.js');
const base=path.resolve(__dirname,'../../tmp/motion-runs');
fs.mkdirSync(base,{recursive:true});const out=fs.mkdtempSync(path.join(base,'run-'));
console.log(out);
const write=(n,o)=>fs.writeFileSync(path.join(out,n+'.json'),JSON.stringify(o,null,2)+'\n');
const round=x=>+x.toFixed(6),xyz=p=>p.toArray().map(round);
const {duration,edges}=motionTape;
const fixed=!!AstraArena.prototype.queueInput;
const traces={};
const distances=(a,b)=>a.map((n,i)=>(n-b[i])**2).reduce((n,x)=>n+x,0)**.5;
function trial(fps,motion=false){
  const {a,p}=start('gateFight','standard',{greybox:true,motion}),w=a.world;
  const frames=[],steps=[],calls=[],stride=60/fps;
  const boots=[];
  p.model.root.traverse(o=>{if(o.isBone&&o.position.y===-.445)boots.push(o);});
  assert.equal(boots.length,2);
  let frame=0,clock=0,display=null,integrations=0,read=0;
  const observe=()=>{
    const cam=w.camera,pivot=p.pos.clone().add(v(0,1.55,0));
    cam.updateMatrixWorld();
    const projected=point=>point.clone().project(cam).toArray().map(round);
    const soles=boots.flatMap(bone=>{
      bone.updateWorldMatrix(true,false);
      return [-.235,.09].map(z=>projected(bone.localToWorld(v(0,-.064,z))));
    });
    const target=a.lock?a.lockedEnemy:a.lead;
    const blade=target&&a.bladePath(target);
    const hit=w.space.trace(pivot,cam.position,.16);
    display={feet:xyz(p.pos),camera:xyz(cam.position),orientation:cam.quaternion.toArray().map(round),
      soles,projectedFeet:projected(p.pos),tip:blade?projected(blade.tip):null,
      base:blade?projected(blade.base):null,target:target?a.foes.indexOf(target):-1,
      targetRange:target?round(p.pos.distanceTo(target.pos)):null,enemyAction:target?.mode,
      obstruction:hit?.id||null,boom:round(pivot.distanceTo(cam.position)),limit:w.contact?.id||null,
      horizon:round(v(1,0,0).applyQuaternion(cam.quaternion).y),
      facing:round(p.model.root.rotation.y),lift:round(p.model.root.children[0].position.y)};
  };
  // Observe the scene at the actual draw boundary, including any interpolated values.
  a.draw=()=>{observe();};
  const follow=w.follow.bind(w),update=a.playerTick.bind(a),apply=a.input.bind(a);
  w.follow=(...args)=>{integrations++;return follow(...args);};
  a.input=(code,down,...args)=>{calls.push([clock,code,down]);return apply(code,down,...args);};
  a.playerTick=dt=>{steps.push(round(dt));return update(dt);};
  observe();
  const initial=display;
  for(let t=0;t<duration;t+=stride){
    clock=t;frame++;
    while(read<edges.length&&edges[read][0]<=t+1e-7){
      const [when,code,value,dy]=edges[read++];
      if(code==='pause'){a.paused=value;if(!fixed)a.resetKeys();}
      else if(code==='look'){
        if(fixed)a.queueLook(value,dy,when*1000/60);else a.pointer(value,dy);
      }else if(fixed)a.queueInput(code,value,false,when*1000/60);
      else a.input(code,value);
    }
    const prev=display;
    a.tick(stride/60,false,(t+stride)*1000/60);
    const floor=w.space.support(p.pos.x,p.pos.z);
    frames.push({t:t+stride,frame,sim:xyz(p.pos),yaw:round(a.yaw),pitch:round(a.pitch),time:round(a.time),
      action:p.action.kind,mode:p.moveMode||'legacy',surface:floor?.surface.id,grounded:p.grounded,hp:p.hp,
      lock:a.lock,locked:a.foes.indexOf(a.lockedEnemy),paused:a.paused,draw:display!==prev,...display});
  }
  const active=frames.filter(f=>!f.paused);
  const first=frames.find(f=>distances(f.feet,initial.feet)>.00001);
  const at=t=>frames.find(f=>f.t===t);
  const inView=p=>p&&p.every(x=>Math.abs(x)<=1);
  const fight=active.filter(f=>f.lock&&f.locked>=0);
  const feet=fight.filter(f=>!f.soles.every(inView)),tip=fight.filter(f=>!inView(f.tip)||!inView(f.base));
  const orbit=active.filter(f=>f.t>=166&&f.t<266);
  const response=(time,predicate)=>{
    const idx=frames.findIndex(f=>f.t>time),n=frames.slice(idx).findIndex(f=>predicate(f,frames[idx-1]));
    return n<0?null:n+1;
  };
  const result={fps,renderFrames:frame,draws:active.filter(f=>f.draw).length,simulationSteps:steps.length,
    integrations,elapsed:frames.at(-1).time,position:frames.at(-1).sim,displacement:round(distances(initial.feet,frames.at(-1).sim)),
    distanceTravelled:round(active.reduce((sum,f,i)=>sum+distances(f.feet,(active[i-1]||initial).feet),0)),
    actions:calls.length,slowTicks:steps.filter(n=>n<(fixed?1/60:Math.min(1/fps,1/60))*.8).length,hp:p.hp,
    responses:{start:first.frame,turn:response(42,(f,b)=>distances(f.orientation,b.orientation)>.0001),
      shoulder:fixed?response(170,(f,b)=>distances(f.camera,b.camera)>.004):null,
      dodge:response(296,(f,b)=>f.action==='dodge'&&distances(f.feet,b.feet)>.01),
      jump:response(328,(f,b)=>f.feet[1]>b.feet[1]+.001)},
    blocked:active.filter(f=>f.obstruction).length,compressed:orbit.filter(f=>f.limit).length,
    minBoom:Math.min(...orbit.map(f=>f.boom)),maxBoom:Math.max(...orbit.map(f=>f.boom)),
    roll:Math.max(...active.map(f=>Math.abs(f.horizon))),fighting:fight.length,feetOutside:feet.length,weaponOutside:tip.length,
    targetBefore:at(286).locked,targetAfter:at(296).locked,pausedFrames:frames.filter(f=>f.paused).length,
    dodgeYaw:round(Math.max(...frames.filter(f=>f.action==='dodge').map(f=>f.yaw))-Math.min(...frames.filter(f=>f.action==='dodge').map(f=>f.yaw)))};
  if(!motion){write('frames-'+fps,{fps,initial,frames,calls,steps});traces[fps]=frames;}
  return result;
}
const results=[30,60,120].map(n=>trial(n));
for(const row of results){
  const frames=traces[row.fps],reference=traces[60];
  const diff=field=>Math.max(...frames.filter(f=>f.t%2===0).map(f=>distances(f[field],reference[f.t-1][field])));
  row.maxCommonDelta=round(diff('sim'));row.maxViewDelta=round(diff('feet'));row.maxCameraDelta=round(diff('camera'));
  console.log(row.fps,'Hz',row.maxCommonDelta,'m',JSON.stringify(row.responses),'contacts',row.blocked,'combat',row.fighting,row.feetOutside,row.weaponOutside);
}
const hashes=Object.fromEntries(['engine/app.js','engine/actors.js','engine/arena.js','engine/world.js','engine/places.js'].map(f=>[f,crypto.createHash('sha256').update(fs.readFileSync(path.join(root,f))).digest('hex')]));
write('result',{fixed,hashes,results});
write('inputs',motionTape);
if(fixed)require('./checks.cjs')({assert,start,v,write,results,traces,round,xyz});
