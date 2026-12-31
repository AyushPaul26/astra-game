'use strict';
// One input at a time, always through the same interface as the browser.
module.exports=function drive(s,opts={}){
  const {a,p}=s;
  function reach(pos,stop){
    s.aim(pos);s.down('KeyW');
    s.until(()=>p.pos.distanceTo(pos)<stop,360);
    s.up('KeyW');s.step(14);
  }
  if(a.tide){
    for(const m of a.markers){
      reach(m.root.position,1.28);
      s.press('KeyE');s.step();
      if(opts.skip)s.press('KeyN');
      s.until(()=>!a.tide.beat,180);
    }
  }else if(a.node.task==='fight'){
    let walking=false,n=0;
    for(let i=0;a.active&&i<260;i++){
      const goal=a.target(40);
      if(!goal&&a.wave===a.node.waves.length)break;
      const go=!!goal&&goal.pos.distanceTo(p.pos)>2.25;
      if(go!==walking){if(go)s.down('KeyW');else s.up('KeyW');walking=go;}
      if(go)s.aim(goal.pos);
      if(goal&&!go&&!(i%2))s.press(++n%3===0?'KeyK':'KeyJ');
      s.step(12);
    }
    if(walking)s.up('KeyW');
    if(!a.summit.safe)reach({x:1,y:0,z:-7.3},.7);
    s.until(()=>a.summit.safe,660);
  }else if(a.node.task==='flame'){
    for(const m of a.markers){
      reach(m.root.position,1.25);
      if(opts.gust&&!a.summit.index){s.press('KeyE');s.step(153);}
      s.press('KeyE');s.step(41);
      s.down('KeyQ');s.until(()=>m.done,165);s.up('KeyQ');s.step(19);
    }
  }else{
    s.down('KeyA');s.step(55);s.up('KeyA');s.step(25);
    let slam=0;
    for(let i=0;i<3;i++){
      const m=a.markers[i];
      for(let retry=opts.miss&&!i?1:0;retry>=0;retry--){
        s.aim(m.root.position);s.until(()=>s.slams>slam);slam++;
        const wave=a.effects.find(e=>e.damage&&!e.used);
        const arrival=wave.mesh.position.distanceTo(p.pos)*wave.time/wave.radius;
        s.step(Math.max(1,Math.floor((arrival-.32)*60)));s.press('Space');
        s.step(25);
        if(retry)s.turn(178);
        s.down('KeyL');s.step(20);s.up('KeyL');s.step(54);
        if(retry&&m.done)throw Error('miss scored');
        if(!retry&&!m.done)throw Error('missed clasp '+(i+1));
      }
    }
  }
  s.until(()=>!a.active,270);
};
