'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..');
const {start}=require('../combat/harness.cjs')(root,require('../baseline/expected.json').scripts,assert);
require('../../assets/animations/arun-study.js');
require('../../engine/motion.js');
require('./tapes.js');
require('./probe.js');
const {clips}=ArunStudy,{tapes,probe}=MotionQA;
const results={format:'Input edges before zero-based tick, outcomes at completed tick. Distances in m, time in s.',
  clips:{},runs:{},inputs:tapes};
for(const c of Object.values(clips)){
  assert.ok(c.frames.length>=2);
  if(c.loop)assert.deepEqual(c.frames[0].slice(1),c.frames.at(-1).slice(1),c.name);
  for(const t of Object.values(c.events||{}))assert(t>=0&&t<=c.duration,c.name);
  if(c.lunge){
    const e=c.events;assert(e.buffer<e.contact&&e.contact<e.impact&&e.impact<e.close&&e.close<=e.cancel&&e.cancel<=e.recovery);
    assert.equal(c.lunge.at(-1)[0],c.duration);
  }
  results.clips[c.name]={keys:c.frames.length,duration:c.duration,events:c.events,stride:c.length};
}
function test(name,tape,fps,trace){
  const {a,p}=start(tape.stage,'standard',{greybox:tape.greybox});
  const motion=p.model.motion,finish=probe(a,tape,trace);
  let deaths=0;a.hooks.death=()=>deaths++;
  for(let i=0;i<tape.ticks*fps/60&&a.active;i++)a.tick(1/fps);
  const d=finish(),states=d.states.map(s=>s[1]);
  const expect=(...ids)=>ids.forEach(id=>assert(states.includes(id),name+' missing '+id));
  assert(d.motion&&d.drawChecks>0&&d.grip<1e-5&&d.blade<1e-5&&d.nock<1e-5,name+' socket');
  assert.equal(d.airLocks+d.outsideTick,0);assert(d.minPelvis>=-.22);
  assert(d.flatSim.drift<.03&&d.flatDisplay.drift<.03);
  assert.equal(new Set(d.hits.map(x=>x.strike+'/'+x.target)).size,d.hits.length);
  if(name==='flat'){
    expect('start','walk','pivot90R','pivot180L','stopR','idle');
    assert(d.flatDisplay.intervals>=7&&d.flatDisplay.samples>50);
  }else if(name==='steps'){
    expect('walk','run','stopL','stopR','pivot90R');
    assert.deepEqual(d.steps.map(x=>x[3]),[1.7,1.9,2.1]);assert.equal(d.pos[1],2.1);
    assert(d.steps.every(x=>Math.abs(x[3]-x[4])<.001));
  }else if(name==='wall'){
    expect('heavy');assert(d.sweeps>0&&d.wall.length>40&&Math.min(...d.wall)>-7.836&&Math.max(...d.wall)<-7.833);
  }else if(name==='air')expect('jump','land','dodge');
  else if(name==='strafe')expect('strafeR','backpedal');
  else if(name==='combo'){
    assert.deepEqual(d.hits.map(h=>[h.clip,h.target,h.after]),[['light1',1,26],['light2',1,4],['light3',1,0]]);
    for(const hit of d.hits){
      const e=clips[hit.clip].events;assert(hit.time>=e.contact&&hit.time<e.close+1/60);
    }
    assert.equal(d.kills,1);
    // Follow-ups leave through the shared cancel window, before each clip's own recovery.
    for(const cue of ['contact','impact','close'])
      assert.deepEqual(d.cues.filter(row=>row[2]===cue&&row[1].startsWith('light')).map(row=>row[1]),['light1','light2','light3']);
  }else if(name==='heavy'){
    expect('heavy');assert.equal(d.hits.length,1);assert.equal(d.hits[0].after,7);
  }else if(name==='counter'){
    expect('heavy','stagger','ready');assert.equal(d.hits.length,0);assert.equal(d.hp,87);
  }else if(name==='rear'){
    expect('hitBack');assert.equal(d.hp,87);
  }else if(name==='left'){
    expect('strafeL');
  }else if(name==='turn'){
    expect('pivot90L','pivot180R');
  }else if(name==='aim'){
    expect('draw','hold','release');assert(d.aimGaits.includes('strafeL'));
    assert.equal(d.shots.length,1);assert(d.stringChecks>5);
  }else if(name==='bow'){
    expect('draw','hold','release');assert(d.stringChecks>5&&d.shots.length===1&&d.shots[0][4]<1e-6);
    assert.equal(d.cues.filter(row=>row[2]==='release').length,1);
    assert.equal(d.hits[0].after,21);assert(!motion.nocked&&!motion.shaft.visible);
  }else if(name==='interrupt'){
    expect('draw','hitFront');assert(d.hp<100&&d.shots.length===0&&!motion.nocked&&!motion.bow.visible);
  }else if(name==='parry'){
    expect('guard','deflect');assert(d.parries===1&&d.hp===100);
  }else if(name==='defeat'){
    expect('defeat');assert(d.dead&&!d.active&&deaths===1&&motion.clock>=.78);
    a.enter(AstraStory.nodes.gateFight,{difficulty:'standard',quality:'high',greybox:false});
    d.reset={state:a.player.model.motion.state,hp:a.player.hp,keys:a.keys.size,arrows:a.arrows.length};
    assert(a.active&&!a.dead&&motion!==a.player.model.motion);
    assert.deepEqual(d.reset,{state:'idle',hp:100,keys:0,arrows:0});
  }
  return d;
}
for(const [name,tape] of Object.entries(tapes)){
  const runs=results.runs[name]={};
  let control;
  for(const fps of [60,30,120]){
    const trace=[],d=runs[fps]=test(name,tape,fps,trace);
    if(!control)control=trace;
    assert.equal(trace.length,control.length);
    trace.forEach((row,i)=>assert.deepEqual(row,control[i],name+' @ '+fps+' Hz tick '+(i+1)));
    assert.deepEqual(d.hits,runs[60].hits);assert.deepEqual(d.shots,runs[60].shots);
    d.matchedTicks=trace.length;
  }
  console.log('PASS',name,runs[60].ticks,'ticks matched at 30/60/120 Hz');
}
const played=new Set(Object.values(results.runs).flatMap(r=>r[60].states.map(s=>s[1])));
assert.deepEqual([...played].sort(),Object.keys(clips).sort());
console.log('PASS all',played.size,'actions reached by input');
for(const [id,opts] of [['gateFight',{authoredMotion:false}],['moor',{}],['duel',{}]]){
  const s=start(id,'standard',opts);s.down('KeyW');s.step(30);assert(!s.p.model.motion);
}
const folder=path.join(__dirname,'evidence');fs.mkdirSync(folder,{recursive:true});
const chapter=require('./chapter.cjs')({start,assert});
fs.writeFileSync(path.join(folder,'chapter.json'),JSON.stringify(chapter,null,2)+'\n');
fs.writeFileSync(path.join(folder,'checks.json'),JSON.stringify(results,null,2)+'\n');
console.log('PASS original pose opt-out, prologue, duel');
