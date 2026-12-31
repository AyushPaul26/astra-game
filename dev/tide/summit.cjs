'use strict';
// node --test dev/tide/summit.cjs
const {test}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs');
const root=path.resolve(__dirname,'../..');
const scripts=[...fs.readFileSync(path.join(root,'index.html'),'utf8').matchAll(/<script defer src="([^"]+)"/g)].map(m=>m[1]);
const {start}=require('../combat/harness.cjs')(root,scripts,assert);
const drive=require('./drive.cjs');
test('arrival at the terrace requires both waves and Nao carrying the roll',()=>{
  const s=start('stairs');
  const nao=s.a.summit.nao,roll=s.a.summit.roll;
  s.step(37);
  assert(nao.root.position.z>11&&!s.a.summit.safe);
  assert(roll.position.distanceTo(nao.palm(0))<.4);
  drive(s);
  assert(s.a.finished&&s.a.summit.safe);
  assert.equal(s.a.stats.kills,6);
  assert.equal(nao.root.position.y,0);
  assert(nao.root.position.z<-4.75);
});
test('resonating across the third impact defends without firing or reducing body HP',()=>{
  const s=start('oniFight');
  s.until(()=>s.slams===3,700);
  const hp=s.p.hp,e=s.a.foes[0];
  assert.equal(s.p.focus,100);
  s.press('KeyR');
  assert.equal(s.p.focus,0);
  s.step(60);
  assert.equal(s.p.hp,hp);assert.equal(e.hp,e.max);
  assert(s.p.focus>0&&s.p.focus<10);
  assert.equal(s.shots,0);assert.equal(s.report().markers,0);
  assert.equal(AstraStory.inventory(s.a.node).oathArrow,'reserved');
});
test('three active lines, distinct waves, a real miss and fresh re-entry',()=>{
  const s=start('oniFight'),a=s.a;
  const waves=[],shock=a.shock.bind(a);
  a.shock=(...args)=>{
    if(args[4])waves.push({time:a.time,speed:args[2]/args[3]});
    return shock(...args);
  };
  drive(s,{miss:true});
  assert(s.a.finished);assert.equal(s.shots,4);assert.equal(s.slams,4);
  assert.deepEqual(waves.map(q=>+q.speed.toFixed(5)),[11,11,14,12,12]);
  assert(Math.abs(waves[4].time-waves[3].time-1.03)<.02);
  assert.equal(s.a.stats.kills,0);
  assert(a.effects.every(e=>!e.damage));
  assert(a.world.summit.tethers.every(t=>!t.shadow.visible&&!t.rope.visible));
  a.enter(AstraStory.nodes.oniFight,a.settings);
  assert(a.world.summit.tethers.every(t=>t.shadow.visible&&t.rope.visible));
  assert(a.markers.length===3&&a.markers.every(m=>!m.done)&&a.foes.length===1);
  assert(!a.opening&&!a.summit.echo);
});
test('three voices arrive from different world sources, a gust can fail and recover on Story',()=>{
  const s=start('flame','story',{timingAssist:true,sound:false});
  const spoken=[],a=s.a;
  const sound=a.hooks.sound;
  a.hooks.sound=(id,pan,distance)=>{
    if(id.startsWith('voice'))spoken.push([id,pan,distance,a.summit.voice.source.toArray()]);
    sound(id);
  };
  drive(s,{gust:true});
  assert(a.finished);
  assert.equal(new Set(spoken.map(e=>e[3].join())).size,3);
  assert.notEqual(spoken[0][1],spoken.find(e=>e[0]==='voiceFumi')[1]);
  assert.equal(spoken.filter(e=>e[0]==='voiceKavi').length,3);
  assert.equal(s.p.lamp,100);
  assert.equal(a.summit.index,3);
  assert.equal(a.summit.bowl.position.distanceTo(a.player.model.palm(0)),0);
});
test('all VI handoffs survive direct entry, the reply has two knocks then one scrape',()=>{
  const s=start('oniFight'),a=s.a;
  for(const id of ['dawn','ironTalk','names','lowerBow']){
    a.clear();a.world.load('bell');
    const d=Astra3D.Summit.scene(a,id);
    for(const index of AstraStory.nodes[id].lines.keys()){
      d.line(index);
      for(let j=0;j<142;j++)d.tick(1/60);
      assert(a.world.camera.matrixWorld.elements.every(Number.isFinite));
    }
    d.finish();
  }
  assert.deepEqual(s.report().events.map(e=>e[2]).filter(x=>['knock','scrape'].includes(x)),['knock','knock','scrape']);
  a.clear();
});
