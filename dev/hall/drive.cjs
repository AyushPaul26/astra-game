// Feedback-driven keyboard and pointer edges. No world or combat state writes.
function play(s,style){
  const a=s.a,p=s.p,h=a.hall,e=h.captain;
  const watched=[],held=new Set();
  let count=0,prior='',lastYaw=0;
  function key(k,down){
    if(held.has(k)===down)return;
    if(down){s.down(k);held.add(k);}else{s.up(k);held.delete(k);}
  }
  for(let i=0;i<2400&&a.active;i++){
    let w=false,q=false,d=false,b=false,j=false;
    if(e){
      const range=p.pos.distanceTo(e.pos);
      const state=[h.phase,h.move,h.cords];
      if(prior!==state.join()){
        watched.push([s.ticks,...state,+range.toFixed(2),a.stats.parries,p.hp]);
        prior=state.join();
        lastYaw=e.yaw;
      }
      if(h.phase==='strike'&&Math.abs(e.yaw-lastYaw)>1e-8)throw Error('rotation after commitment');
      if(style==='parry')q=h.phase==='strike'||(h.phase==='wind'&&h.t>.966&&h.move!=='sweep');
      else if(h.phase==='wind'||h.phase==='strike'){
        const late=h.phase==='strike'||h.t>.55;
        if(h.move==='sweep')w=late&&range>1.19;
        if(h.move==='thrust')d=late&&Math.abs(p.pos.x-e.pos.x)<1.34;
        if(h.move==='check')b=late&&range<2.15;
      }
      if(h.phase==='open'){
        if(i%3===0||range<1.38)s.aim(e.pos);
        w=range>1.35;
        j=!w&&p.action.kind==='idle';
      }else if(h.phase==='recover'&&i%12===0)s.aim(e.pos);
    }else{
      const goal=a.target(35);
      if(goal){
        if(i%6===0)s.aim(goal.pos);
        w=p.pos.distanceTo(goal.pos)>1.84;
        j=!w&&p.action.kind==='idle';
      }
      const state=[a.stats.kills,Math.round(h.witness.pos.z)];
      if(prior!==state.join()){
        watched.push([s.ticks,...state,p.hp]);
        prior=state.join();
      }
    }
    key('KeyQ',q);key('KeyW',w);key('KeyD',d);key('KeyS',b);
    if(j)s.press(!e&&++count%2?'KeyK':'KeyJ');
    s.step();
  }
  return watched;
}
module.exports=play;
