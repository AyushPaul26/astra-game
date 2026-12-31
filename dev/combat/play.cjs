'use strict';
// Feedback-driven keyboard and pointer, fresh entry per node. No state edits.
// Every actual edge (including frame, pointer delta and key release) is retained.
module.exports=({test,check,start,write})=>{
  function walk(s,x,z,stop=0.45){
    const target={x,z};
    s.aim(target);s.down('KeyW');
    for(let i=0;i<380&&s.a.active;i++){
      if(Math.hypot(x-s.p.pos.x,z-s.p.pos.z)<stop)break;
      if(i&&i%15===0)s.aim(target);
      s.step();
    }
    s.up('KeyW');s.step(12);
  }
  function fight(s){
    let walking=false,count=0;
    for(let i=0;s.a.active&&i<225;i++){
      const goal=s.a.target(40);
      const d=goal&&Math.hypot(goal.pos.x-s.p.pos.x,goal.pos.z-s.p.pos.z);
      const ring=s.a.kit==='ring',reach=ring?5.8:s.a.kit==='sword'?1.95:2.32;
      const go=!!goal&&d>reach;
      if(go!==walking){
        if(go)s.down('KeyW');else s.up('KeyW');
        walking=go;
      }
      if(go)s.aim(goal.pos);
      if(goal&&!go&&i%2===0)s.press(++count%3===0?'KeyK':'KeyJ');
      if(!goal&&s.a.wave===s.a.node.waves.length)break;
      s.step(12);
    }
    if(walking)s.up('KeyW');
  }
  function shoot(s,marker){
    s.aim(marker.root.position);s.down('KeyL');s.step(25);s.up('KeyL');s.step(54);
  }
  function boss(s){
    // Take an off-centre line so Kurogane cannot screen the middle clasp.
    s.down('KeyA');s.step(55);s.up('KeyA');s.step(25);
    for(let i=0;i<3;i++){
      const m=s.a.markers[i];
      s.aim(m.root.position);
      s.until(()=>s.slams===i+1);
      s.step(32);s.press('Space');s.step(39);
      shoot(s,m);
      check(m.done,'missed clasp '+(i+1));
      check(!s.a.claspsOpen,'opening was not spent');
    }
    check(s.slams===3&&s.shots===3&&s.report().exposures===3,'not three distinct slams');
  }
  function play(s,id){
    if(s.a.tide||s.a.summit)require('../tide/drive.cjs')(s);
    else if(s.a.hall)require('../hall/drive.cjs')(s,id==='duel'?'parry':'escort');
    else if(id==='oniFight')boss(s);
    else if(id==='rescueTower'){
      for(const m of s.a.markers)shoot(s,m);
    }else{
      if(id==='paperGuard'){
        s.down('KeyW');s.step(73);s.press('ShiftLeft');s.step(20);s.up('KeyW');
      }
      if(s.a.node.waves)fight(s);
      for(const m of s.a.markers){
        if(m.done)continue;
        if(m.root.position.x===-4.8&&s.a.node.stage==='fire'){
          walk(s,-1,-10.25);walk(s,-4.8,-10);
        }else walk(s,m.root.position.x,m.root.position.z,1.3);
        s.press(m.type==='rope'?'KeyJ':'KeyE');s.step(36);
      }
    }
    s.step(90);
  }
  function replay(trace){
    const s=start(trace.id,trace.difficulty);
    for(const [tick,key,x,y] of trace.inputs){
      s.step(tick-s.ticks);
      if(key==='pointer')s.turn(x,y);
      else if(x)s.down(key);
      else s.up(key);
    }
    s.step(trace.ticks-s.ticks);
    check(JSON.stringify(s.report())===JSON.stringify(trace),'input replay drift');
  }
  for(const difficulty of ['standard','story']){
    for(const [id,node] of Object.entries(AstraStory.nodes)){
      if(node.type!=='run')continue;
      const name=difficulty+'-'+id;
      test('input win '+name,()=>{
        const s=start(id,difficulty);
        try{
          play(s,id);
          check(s.a.finished&&!s.a.dead,'result '+s.report().result+' at '+s.p.pos.toArray().map(x=>x.toFixed(2)));
        }finally{write(name,s.report());}
        const {events,inputs,inputFormat,...summary}=s.report();
        replay(s.report());
        return {...summary,replayMatched:true};
      });
    }
  }
};
