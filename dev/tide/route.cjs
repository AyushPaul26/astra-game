'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const out=path.resolve(process.argv[2]),root=path.join(out,'game');
const scripts=[...fs.readFileSync(path.join(root,'index.html'),'utf8').matchAll(/<script defer src="([^"]+)"/g)].map(m=>m[1]);
const {start}=require('../combat/harness.cjs')(root,scripts,assert);
const drive=require('./drive.cjs');
const summary=[];
function save(name,s){
  const report=s.report(),{inputs,events,inputFormat,...stats}=report;
  fs.writeFileSync(path.join(out,name+'.json'),JSON.stringify(report,null,2));
  summary.push(stats);console.log(name,stats.result,stats.ticks,stats.hp,stats.kills,stats.shots,stats.slams);
}
for(const difficulty of ['standard','story']){
  for(const id of ['tidalSteps','astra','stairs','oniFight','flame']){
    const s=start(id,difficulty);
    drive(s);
    save(difficulty+'-'+id,s);
    assert(s.a.finished&&!s.a.dead);
    if(id==='stairs'){
      assert(s.a.summit.safe&&s.a.summit.nao.root.position.z<=-4.75);
      assert.equal(s.a.stats.kills,6);
    }
    if(id==='oniFight'){
      assert.equal(s.slams,3);assert.equal(s.shots,3);
      assert.equal(s.report().exposures,3);
      assert.equal(s.a.foes[0].hp,s.a.foes[0].max);
      assert(s.a.world.summit.tethers.every(t=>!t.rope.visible));
      assert.equal(s.a.stats.kills,0);
    }
    if(id==='flame'){
      const cues=s.report().events.filter(e=>/^voice/.test(e[2])).map(e=>e[2]);
      assert.deepEqual([...new Set(cues)],['voiceKavi','voiceFumi','voiceEmi']);
      assert.equal(new Set(s.a.summit.children.map(f=>f.root.position.toArray().join())).size,3);
    }
  }
}
for(const id of ['oniFight','flame']){
  const s=start(id,'story',{timingAssist:true,aimAssist:true});
  drive(s,{miss:true,gust:true});save('retry-'+id,s);
  assert(s.a.finished);
  if(id==='oniFight')assert(s.slams===4&&s.shots===4);
  else assert.equal(s.p.lamp,100);
}
// Original stationary bow input, full draw spam and a failed guard.
for(const id of ['stairs','oniFight']){
  for(const held of [5,22]){
    const s=start(id);
    for(let j=0;j<3000&&s.a.active;j++){
      if(j%30===0)s.down('KeyL');
      if(j%30===held)s.up('KeyL');
      s.step();
    }
    assert(!s.a.finished);
    if(id==='oniFight'){
      assert.equal(s.a.foes[0].hp,s.a.foes[0].max);
      assert.equal(s.report().markers,0);
    }
    save('stationary-'+id+'-'+held,s);
  }
}
const s=start('oniFight');
s.until(()=>s.p.focus>=100,700);s.until(()=>s.slams===3);
s.step(9);const hp=s.p.hp;
s.press('KeyR');s.step(52);
assert.equal(s.p.hp,hp);assert(s.p.focus<10);
assert.equal(s.a.foes[0].hp,s.a.foes[0].max);
assert.equal(s.report().markers,0);assert.equal(s.shots,0);
save('resonance',s);
fs.writeFileSync(path.join(out,'route.json'),JSON.stringify(summary,null,2));
