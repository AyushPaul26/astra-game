'use strict';
// No browser, DOM, game storage or renderer. Capture the data sent to the
// death dialog and the objectives the Port supplies on Continue.
const {gate,fs,path}=require('../../exchange/harness.cjs');
const {createHash}=require('node:crypto');
const {inputs,scraped}=require('../../profile/inputs.json').arrival;
const root=path.resolve(__dirname,'../../..');
const files=['engine/arena.js','engine/app.js','engine/port.js','dev/profile/inputs.json'];
const build=Object.fromEntries(files.map(f=>[f,createHash('sha256').update(fs.readFileSync(path.join(root,f))).digest('hex')]));
const checks=[];
function check(name,ok){checks.push({name,ok:!!ok});}
function start(){return gate({id:'arrival',difficulty:'standard',seed:90741});}
function play(s,stop){
  for(const [tick,code,value,y] of inputs){
    if(tick>stop)break;
    s.step(tick-s.ticks);
    if(code==='pointer')s.turn(value,y);
    else if(value)s.down(code);
    else s.up(code);
  }
  s.step(stop-s.ticks);
}
function lethalBlock(){
  const s=start(),a=s.a;
  play(s,2733);
  s.step(3840-s.ticks);
  const before={tick:s.ticks,hp:s.p.hp,cause:a.combat.lastHit};
  s.down('KeyQ');s.step(250);
  const hits=a.records.filter(e=>e.action).slice(-2);
  const cause=a.combat.lastHit;
  const after={tick:s.ticks,hp:s.p.hp,cause,hits};
  check('Runner hit followed by lethal blocked shade cut',before.hp===2&&a.dead&&s.p.hp===0&&
    hits[0]?.who==='runner'&&hits[1]?.who==='shade'&&hits[1]?.kind==='block'&&hits[1]?.attack==='arc');
  check('Death cause describes the blocked blade',cause!==before.cause&&/block|guard/i.test(cause)&&
    /shade|blade|cut|swing|arc|sword/i.test(cause)&&!/runner/i.test(cause));
  const saved=a.port.checkpoint;
  const ok=a.port.retry();
  const retry={ok,hp:s.p.hp,cause:a.combat.lastHit,state:a.port.snapshot()};
  check('Retry restores wave one without a stale cause',ok&&s.p.hp===100&&!a.combat.lastHit&&
    a.port.wave===1&&a.port.marker.done&&a.port.lost&&!a.port.safe&&s.p.pos.x===saved.x&&s.p.pos.z===saved.z);
  a.clear();
  return {before,after,retry};
}
function boundaries(){
  const s=start();play(s,scraped);
  const saves=s.a.snaps.filter(p=>p.id==='gateFight'&&p.wave===2||p.id==='twoKnocks'&&p.scraped);
  check('Wave two, sleeve and scrape reached from Hurry',saves.length===3&&
    saves[0].wave===2&&!saves[0].pinReady&&saves[1].pinReady&&saves[2].scraped);
  s.a.clear();
  return saves.map(({t,...state})=>{
    const q=gate({id:state.id,save:JSON.parse(JSON.stringify(state))}),z=q.a.port;
    let objective;
    z.hooks.objective=line=>objective=line;
    z.refresh();q.step(1);
    const restored=q.a.snaps[0],changed=Object.keys(state).filter(k=>JSON.stringify(state[k])!==JSON.stringify(restored[k]));
    check(state.id+' preserves all saved fields',changed.length===0);
    check(state.id+' objective reflects the current beat',state.scraped?
      /Mira|water/i.test(objective):state.pinReady?/pin.*sleeve/i.test(objective):
      /hold|armou?r|attack|second|wave|defend/i.test(objective));
    q.a.clear();
    return {time:t,state,objective,changed,restored};
  });
}
const evidence={build,method:'Node CPU only, Standard seed 90741, 60 Hz, no rendering. No player observations.',
  inputs:'profile arrival tape through tick 2733, then hold Q at 3840 until death. Separate unmodified tape through the scrape for checkpoint round trips.',
  death:lethalBlock(),checkpoints:boundaries(),checks};
const json=JSON.stringify(evidence,null,2)+'\n';
if(process.argv[2]==='--record'){
  const name=process.argv[3];
  if(!['before','after'].includes(name))throw Error('Use before or after');
  fs.writeFileSync(path.join(__dirname,name+'.json'),json,{flag:'wx'});
}
process.stdout.write(json);
if(checks.some(c=>!c.ok))process.exitCode=1;
