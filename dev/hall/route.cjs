'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../..');
const scripts=[...fs.readFileSync(path.join(root,'index.html'),'utf8').matchAll(/<script defer src="([^"]+)"/g)].map(m=>m[1]);
const {start}=require('../combat/harness.cjs')(root,scripts,assert);
const base=path.join(root,'tmp/hall');
fs.mkdirSync(base,{recursive:true});
const out=process.argv[2]||fs.mkdtempSync(path.join(base,'inputs-'));
console.log(out);
const write=(name,obj)=>fs.writeFileSync(path.join(out,name+'.json'),JSON.stringify(obj,null,1),{flag:'wx'});
for(const difficulty of ['standard','story'])for(const style of ['parry','feet','escort']){
  const id=style==='escort'?'escort':'duel',s=start(id,difficulty,{quality:'balanced',sound:false});
  const h=s.a.hall,state=require('./drive.cjs')(s,style);
  const report=s.report();
  assert.equal(report.result,'complete');
  assert.equal(s.a.wave,1);assert(!s.a.dead);
  const final={};
  if(h.captain){
    assert.equal(h.cords,0);assert.equal(h.captain.hp,h.captain.max);
    assert.equal(report.kills,0);assert.equal(report.hp,100);
    assert.equal(report.parries,style==='feet'?0:3);
    assert.equal(report.events.filter(x=>x[2]==='snap').length,3);
    assert.equal(state.filter(x=>x[1]==='open').length,3);
    final.captainAlive=h.captain.hp>0;
    final.cords=h.cords;
  }else{
    assert.equal(s.a.foes.length,3);
    assert.equal(h.witness.pos.y,1.44);
    assert(h.safe&&h.witness.pos.z<=-21.86);
    assert(state.some(x=>x[2]===-14&&x[1]<3),'witness must move while guards are alive');
    final.landing=h.witness.pos.toArray();
  }
  const again=start(id,difficulty,{quality:'balanced',sound:false});
  for(const [tick,k,x,y] of report.inputs){
    again.step(tick-again.ticks);
    if(k==='pointer')again.turn(x,y);
    else if(x)again.down(k);else again.up(k);
  }
  again.step(report.ticks-again.ticks);
  assert.deepEqual(again.report(),report,'drift after replay');
  const name=difficulty+'-'+style;
  write(name,{...report,phases:state,final,replay:true});
  console.log('PASS',name,report.ticks,'ticks',report.hp,'HP',report.parries,'parries',report.kills,'kills');
  s.a.clear();again.a.clear();
}
