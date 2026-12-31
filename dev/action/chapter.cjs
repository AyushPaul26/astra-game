'use strict';
// Separate checkpoint plays. Reuse the Stage 02 input driver unchanged for both courts.
module.exports=({start,assert})=>{
  const evidence={};
  for(const greybox of [false,true]){
    const name=greybox?'raised':'original';
    const enter=(id,difficulty)=>{
      const s=start(id,difficulty,{greybox});
      assert(s.p.model.motion);
      return s;
    };
    const test=(id,fn)=>{
      if(id.endsWith('-gateFight')||!greybox&&id.endsWith('-lamp'))fn();
    };
    require('../combat/play.cjs')({start:enter,check:assert,test,write:(id,data)=>{
      evidence[name+'-'+id]=data;
    }});
    if(greybox)for(const difficulty of ['standard','story']){
      const s=enter('lamp',difficulty);
      const axis=(code,ticks)=>{s.down(code);s.step(ticks);s.up(code);s.step(18);};
      axis('KeyW',153);axis('KeyD',75);axis('KeyW',78);
      s.press('KeyE');s.step(60);
      evidence[name+'-'+difficulty+'-lamp']=s.report();
    }
  }
  assert.equal(Object.keys(evidence).length,8);
  for(const [id,r] of Object.entries(evidence)){
    assert.equal(r.result,'complete',id);
    if(r.id==='gateFight')assert.equal(r.kills,6,id);
    console.log('PASS',id,r.ticks,'ticks',r.hp,'HP');
  }
  return evidence;
};
