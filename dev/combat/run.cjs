'use strict';
// node dev/combat/run.cjs [game root]. No save profile and no rendering.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {execFileSync}=require('node:child_process');
const root=path.resolve(process.argv[2]||path.join(__dirname,'../..'));
const base=path.resolve(__dirname,'../../tmp/combat-runs');
fs.mkdirSync(base,{recursive:true});
const out=fs.mkdtempSync(path.join(base,'run-'));
console.log('Evidence',out);
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const files=['index.html','style.css','engine/arena.js','engine/world.js','engine/places.js','engine/app.js','engine/story.js','engine/save.js'];
const hashes=Object.fromEntries(files.map(f=>[f,crypto.createHash('sha256').update(read(f)).digest('hex')]));
const write=(name,data)=>fs.writeFileSync(path.join(out,name+'.json'),JSON.stringify(data,null,2)+'\n');
const cases=[];
function test(name,fn){
  try{const data=fn();cases.push({name,ok:true,data});}
  catch(e){cases.push({name,ok:false,error:e.message,at:e.stack.split('\n').slice(1,3)});console.log('FAIL',name,e.message);}
}
function check(value,reason){if(!value)throw Error(reason);}
const traceDir=path.join(out,'original-inputs');
execFileSync(process.execPath,[path.join(__dirname,'../baseline/simulate.cjs'),root,traceDir]);
const actual=JSON.parse(fs.readFileSync(path.join(traceDir,'baseline.json')));
const reference=require('../baseline/expected.json');
const encounters=['gateFight','duel','escort','stairs','oniFight'];
for(const id of encounters.concat('rescueTower','towerTaps'))test('short draw '+id,()=>{
  const r=actual.checks[id];
  check(r.result!=='complete'&&r.shots===0,r.result+' with '+r.shots+' shots');
  return r;
});
for(const mode of ['none','held','timed'])test('floor fire '+mode,()=>{
  const r=actual.checks['fire-'+mode];
  check(r.insideFire&&r.damage===7&&!r.parries&&!r.focus,JSON.stringify([r.damage,r.parries,r.focus]));
  return r.contact;
});
for(const name of ['backwardSmoke','forwardSmoke'])test(name,()=>{
  const r=actual.checks[name],forward=name==='forwardSmoke';
  check(!r.openedOnPress&&r.smokeOpen===forward&&r.crossedPlane===forward&&r.wave===Number(forward),
    JSON.stringify([r.openedOnPress,r.smokeOpen,r.crossedPlane,r.wave]));
  return r;
});
test('original story, Three and exact startup order for this build',()=>{
  for(const k of ['graph','three'])check(JSON.stringify(actual[k])===JSON.stringify(reference[k]),k+' changed');
  const order=reference.scripts.slice();
  order.splice(order.indexOf('engine/world.js'),0,'engine/display.js');
  order.splice(order.indexOf('engine/story.js'),0,'engine/kitchen.js','engine/market.js');
  if(fs.existsSync(path.join(root,'engine/summit.js')))order.splice(order.indexOf('engine/story.js'),0,'engine/tide.js','engine/summit.js','engine/oath.js');
  if(fs.existsSync(path.join(root,'engine/hall.js')))order.splice(order.indexOf('engine/arena.js'),0,'engine/hall.js');
  if(fs.existsSync(path.join(root,'engine/presentation.js'))){
    order.splice(order.indexOf('engine/app.js'),0,'engine/controls.js','engine/save.js','engine/presentation.js',
      'assets/audio/strait.js','engine/audio.js');
  }
  if(fs.existsSync(path.join(root,'engine/music.js')))order.splice(order.indexOf('engine/audio.js'),0,'assets/audio/shrine.js','engine/music.js');
  check(JSON.stringify(actual.scripts)===JSON.stringify(order),'scripts changed');
  return order;
});
const {start,v}=require('./harness.cjs')(root,actual.scripts,check);
require('./mechanics.cjs')({test,check,start,v});
require('./play.cjs')({test,check,start,write});
const failed=cases.filter(c=>!c.ok);
write('report',{hashes,cases,failed:failed.map(c=>c.name),total:cases.length});
console.log(cases.length-failed.length,'passed,',failed.length,'failed');
process.exitCode=failed.length?1:0;
