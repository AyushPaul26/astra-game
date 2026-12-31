'use strict';
const {gate,fs,path,assert}=require('../../exchange/harness.cjs');
const {inputs}=require('../../profile/inputs.json').arrival;
const save=require('./before.json').checkpoints[0].state;
const {createHash}=require('node:crypto');
const build={};
for(const file of Object.keys(require('./before.json').build)){
  build[file]=createHash('sha256').update(fs.readFileSync(path.resolve(__dirname,'../../..',file))).digest('hex');
}
const last=s=>({tick:s.ticks,hp:s.p.hp,cause:s.a.combat.lastHit,response:s.a.combat.lastResponse,
  hit:s.a.records.findLast(e=>e.action),parries:s.a.stats.parries});
function parry(){
  const s=gate();
  s.step(360);
  const before=last(s);
  s.down('KeyQ');s.step(25);
  const after=last(s);
  assert.equal(after.hit.kind,'deflect');
  assert.equal(after.parries,1);
  assert.equal(before.hp,after.hp);
  assert.match(before.cause,/shade/i);
  assert.equal(before.cause,after.cause);
  assert.equal(before.response,after.response);
  s.a.clear();
  return {before,after};
}
function guarded(difficulty){
  const s=gate({id:save.id,save,difficulty});
  s.a.settings.combatHints=false;
  s.down('KeyQ');
  const hits=[];
  for(const expected of ['rush','arrow']){
    const hp=s.p.hp;
    s.until(()=>s.p.hp<hp,450);
    const record=last(s);
    hits.push(record);
    assert.equal(record.hit.kind,'block');
    assert.equal(record.hit.attack,expected);
    assert.match(record.cause,new RegExp(expected,'i'));
    assert(record.cause.includes(record.hit.direction));
    assert.match(record.cause,/guard.*reduced/i);
  }
  s.a.clear();
  return {difficulty,hits};
}
function lateSignal(difficulty){
  const s=gate({id:'arrival',difficulty});
  for(const [tick,key,x,y] of inputs){
    if(tick>3280)break;
    if(tick===2990&&key==='KeyE')continue;
    s.step(tick-s.ticks);
    if(key==='pointer')s.turn(x,y);
    else if(x)s.down(key);
    else s.up(key);
  }
  s.step(3400-s.ticks);
  const z=s.a.port;
  const capture=()=>({tick:s.ticks,wave:z.wave,hp:s.p.hp,safe:z.safe,kills:s.a.stats.kills,signalAt:z.signalAt??null});
  const before=capture();
  assert(before.kills===3&&!before.safe&&before.wave===1&&before.signalAt===null);
  s.press('KeyE');s.step(280);
  const after=capture();
  assert(after.safe&&after.wave===2&&after.signalAt!==null);
  s.a.clear();
  return {difficulty,before,after};
}
const modes=['standard','story'];
const report={build,method:'Node CPU only at 60 Hz, seed 90741, no WebGL or player observations.',
  inputs:'Gate wave one Standard, Q at tick 360. Gate wave two from before.json, hints off and Q held from tick 0. Separate profile arrival inputs to 3280, defer E from 2990 to 3400, sample at 3680.',
  parry:parry(),guarded:modes.map(guarded),lateSignal:modes.map(lateSignal)};
const json=JSON.stringify(report,null,2)+'\n';
if(process.argv[2]==='--record')fs.writeFileSync(path.join(__dirname,'cases.json'),json,{flag:'wx'});
process.stdout.write(json);
