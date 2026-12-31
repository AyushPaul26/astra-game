'use strict';
// No transforms or damage overrides. Observe the same events sent to GameAudio.
const {gate,dump,fs,path,assert}=require('../exchange/harness.cjs');
const output=path.resolve(__dirname,'../../tmp/presentation');
fs.mkdirSync(output,{recursive:true});
const out=fs.mkdtempSync(path.join(output,'foley-'));
console.log(out);
function observe(s){
  const audio=[],fx=s.a.hooks.sound;
  s.a.hooks.sound=(id,pan,range)=>{
    audio.push({tick:s.ticks,id,pan,range,pos:s.p.pos.toArray()});fx(id);
  };
  return audio;
}
{
  const s=gate({id:'arrival'}),fx=observe(s);
  s.down('KeyZ');s.down('KeyA');s.step(37);s.up('KeyA');s.step(12);
  s.down('KeyW');s.step(437);s.up('KeyW');s.step(25);
  const materials=[...new Set(fx.filter(e=>e.id.startsWith('step')).map(e=>e.id))];
  console.log('feet',materials,s.p.pos.toArray());
  dump(out,'footsteps',{report:s.report(),fx});
  for(const name of ['stepWood','stepStone','stepWater'])assert(materials.includes(name));
  for(const name of ['surf','boat','cloth'])assert(fx.some(e=>e.id===name&&Math.abs(e.pan)>.01));
  s.a.clear();
}
for(const assist of [false,true]){
  const s=gate(),fx=observe(s);
  s.a.settings.timingAssist=assist;
  s.step(262);s.down('KeyQ');s.step(24);s.up('KeyQ');
  const hit=fx.filter(e=>['guard','parry','hurt'].includes(e.id));
  console.log('guard',assist,hit.map(o=>[o.tick,o.id]),s.p.hp);
  dump(out,'guard-'+assist,{report:s.report(),fx});
  assert.deepEqual(hit.map(o=>o.id),[assist?'parry':'guard']);
  s.a.clear();
}
{
  const s=gate(),fx=observe(s);
  s.step(123);s.down('KeyL');s.step(24);s.up('KeyL');
  const atRelease=fx.filter(e=>e.id==='bow').length;
  s.step(8);
  const shot=fx.filter(e=>e.id==='bow');
  console.log('nock',atRelease,shot.map(e=>e.tick));
  assert.equal(atRelease,0);assert.equal(shot.length,1);assert.equal(s.a.arrows.length,1);
  dump(out,'bow',{report:s.report(),fx});
  s.a.clear();
}
console.log('PASS contact sounds');
