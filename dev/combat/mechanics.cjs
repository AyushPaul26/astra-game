'use strict';
module.exports=({test,check,start,v})=>{
  const draw=(s,n=14)=>{s.down('KeyL');s.step(n);s.up('KeyL');};
  const done=s=>s.a.markers.filter(m=>m.done).length;
  test('draw threshold and recovery',()=>{
    const s=start();
    draw(s,13);check(!s.shots,'released before 0.22 s');
    s.down('KeyL');s.step(13);s.down('KeyL');s.step();
    check(s.a.bowHUD()?.ready,'ready signal missing');
    s.up('KeyL');s.up('KeyL');
    check(s.shots===1&&s.p.action.kind==='release','one shot per edge');
    s.step(22);s.down('KeyL');s.step(5);s.up('KeyL');
    check(s.shots===1&&s.p.action.kind==='idle','recovery / held key rearmed');
    draw(s);check(s.shots===2,'fresh draw unavailable');
    return s.report();
  });
  test('optional Story tap waits, cancels on interruption',()=>{
    const s=start('rescueTower','story',{bowTap:'assist'});
    s.press('KeyL');s.step(13);check(!s.shots,'instant launch');
    s.step();check(s.shots===1,'assisted release missing');s.step(30);
    s.press('KeyL');s.a.resetKeys();s.step(20);check(s.shots===1,'stale assisted release');
    return s.report();
  });
  test('pause, blur, dodge, stun and death discard inputs',()=>{
    const s=start();
    s.down('KeyL');s.step(20);s.a.paused=true;s.a.resetKeys();s.up('KeyL');s.step(20);
    s.a.paused=false;s.up('KeyL');
    s.down('KeyL');s.step(15);s.a.resetKeys();s.up('KeyL');
    s.down('KeyL');s.step(15);s.press('ShiftLeft');s.up('KeyL');s.step(30);
    s.down('KeyL');s.step(16);
    // A blow staggers and cancels the draw. Fire only burns, see shared.cjs.
    s.a.takeDamage(7,{type:'shade',pos:s.p.pos.clone().add(v(0,0,-1))},'melee');s.up('KeyL');s.down('KeyL');
    s.step(40);s.up('KeyL');
    check(s.shots===0,'stale launch');
    s.press('KeyJ');s.step(6);s.press('KeyK');s.a.resetKeys();s.step(42);
    check(s.p.action.kind==='idle','combo survived reset');
    s.down('KeyL');s.step(16);
    for(let i=0;i<16&&s.a.active;i++){s.a.takeDamage(7,null,'hazard');s.step(36);}
    s.up('KeyL');check(s.a.dead&&!s.shots&&!s.a.keys.size&&s.p.action.kind==='dead','death cleanup');
  });
  test('shutter requires crossing inside width',()=>{
    const s=start('paperGuard');s.down('KeyD');s.step(22);s.up('KeyD');
    s.down('KeyW');s.step(78);s.press('ShiftLeft');s.step(28);
    check(s.p.pos.x>2&&!s.a.smokeOpen&&s.p.pos.z>=1.5,'passed outside shutter');
    return s.report();
  });
  test('guard cannot cover committed melee or bow recovery',()=>{
    for(const first of [true,false,'bow']){
      const s=start();
      if(first===true)s.down('KeyQ');
      if(first==='bow')draw(s);else s.press('KeyJ');
      if(first!==true)s.down('KeyQ');
      s.step(3);s.a.takeDamage(10,{pos:v(0,0,5),impulse:v()},'melee');
      check(s.p.hp===90&&s.p.focus===0,'held Q protected '+first);
    }
  });
  for(const [kind,behind,hp,parries] of [
    ['melee',false,100,1],['melee',true,90,0],['projectile',false,97.8,0],['projectile',true,90,0],
    ['wave',false,90,0],['hazard',false,90,0]
  ])test(kind+(behind?' behind':' in front')+' at impact',()=>{
    const s=start();s.down('KeyQ');s.step(3);
    const src={pos:s.p.pos.clone().add(v(0,0,behind?1.7:-4.3)),impulse:v()};
    s.a.takeDamage(10,src,kind);
    check(s.p.hp===hp&&s.a.stats.parries===parries&&s.p.focus===25*parries,'hp '+s.p.hp+' focus '+s.p.focus);
    if(kind==='melee'&&!behind)check(src.stagger>0,'melee parry reaction');
  });
  test('repeat guard does not refresh perfect window',()=>{
    const s=start();s.down('KeyQ');s.step(25);s.down('KeyQ');
    s.a.takeDamage(10,{pos:v(0,0,5),impulse:v()},'melee');
    check(s.p.hp===97.8&&!s.p.focus,'repeat granted parry');
  });
  for(const [name,dx,dy] of [['high',0,-90],['low',0,110],['turned away',500,0],['outside assist',-28,0]])
    test('manual miss '+name,()=>{
      const s=start();s.aim(s.a.markers[0].root.position);s.turn(dx,dy);draw(s,25);s.step(55);
      check(s.shots===1&&done(s)===0,'snapped to objective');
    });
  test('tower covered, then clear',()=>{
    const s=start(),m=s.a.markers[0];
    s.aim(m.root.position);const half=s.p.pos.clone().lerp(m.root.position,.5);
    s.a.world.obstacles.push({x:half.x,z:half.z,height:4,radius:.28});
    draw(s,22);s.step(45);check(!done(s),'passed through cover');
    s.a.world.obstacles.pop();draw(s,22);s.step(45);check(done(s)===1,'clear target missed');
  });
  test('camera-visible target closer to reticle beats nearest enemy',()=>{
    const s=start('gateFight');s.step(38);
    const chosen=s.a.foes[0];s.aim(chosen.pos);s.down('KeyL');s.step(16);s.aim(chosen.pos);
    s.up('KeyL');s.step(19);
    check(chosen.hp<chosen.max&&s.a.foes[1].hp===s.a.foes[1].max,'incorrect target');
  });
  // Isolated flight tests use real launch and synthetic shot origins / cover. No actor is moved.
  test('steep arrow above objective misses vertically',()=>{
    const s=start(),m=s.a.markers[0];
    s.a.launch(v(-3.2,4,2),0,20,'arrow',null,null,true);
    s.step(20);check(!m.done,'vertical miss counted');
  });
  test('manual long shot with elevation, no assistance',()=>{
    const s=start('oniFight','standard',{aimAssist:false});
    s.down('KeyS');s.down('KeyD');s.step(102);s.up('KeyS');s.up('KeyD');
    s.until(()=>s.slams===1);
    const m=s.a.markers[0];
    // The bottom of the new staircase is 1.44 m below the target terrace.
    s.aim(m.root.position);s.turn(0,s.a.summit?-13:-6);
    s.down('KeyL');s.step(28);
    const range=m.root.position.distanceTo(s.p.pos);
    check(range>24&&!s.a.bowHUD().assisted,'missing manual range');
    s.up('KeyL');s.step(58);check(m.done,'manual long shot missed');
    return {range,...s.report()};
  });
  test('no aim correction with assist off',()=>{
    for(const aimAssist of [true,false]){
      const s=start('rescueTower','standard',{aimAssist});
      s.aim(s.a.markers[0].root.position);s.turn(10);draw(s,28);s.step(58);
      check(!!done(s)===aimAssist,'aim toggle ignored');
    }
  });
  test('high shot passes above actor',()=>{
    const s=start('duel');s.step(35);const foe=s.a.foes[0];
    s.aim(foe.pos);s.turn(0,-80);draw(s,28);s.step(58);
    check(foe.hp===foe.max&&s.shots===1,'high arrow hit actor');
  });
  test('real projectile block uses incoming direction',()=>{
    for(const z of [5,12]){
      const s=start();s.down('KeyQ');
      s.a.launch(s.p.pos.clone().add(v(0,0,z-9.3)),0,10,'arrow',s.p,null,false);s.step(24);
      check(s.p.hp===(z===5?97.8:90)&&!s.p.focus&&!s.a.stats.parries,'incoming arrow guard');
    }
  });
  for(const diff of ['standard','story'])for(const choice of ['guard','dodge','release']){
    test('first gate windup '+diff+' '+choice,()=>{
      const s=start('gateFight',diff);
      s.until(()=>s.a.foes.some(e=>e.mode==='wind'));
      s.aim(s.a.foes.find(e=>e.mode==='wind').pos);s.down('KeyL');
      if(choice==='release'){
        s.step(14);s.up('KeyL');s.step(26);s.down('KeyQ');
      }else{
        // Answer the warning glint, at the opening of the deflect window.
        s.until(()=>s.a.foes.some(e=>e.mode==='wind'&&e.elapsed>=e.move.active[0]-.03));
        if(choice==='guard')s.down('KeyQ');else s.press('ShiftLeft');
        s.up('KeyL');
      }
      s.step(28);
      check(s.shots===Number(choice==='release')&&s.p.hp===100&&s.a.stats.parries===Number(choice!=='dodge'),
        'windup timing missed '+JSON.stringify(s.report().events));
      return s.report();
    });
  }
  test('first cover or target within one substep wins',()=>{
    for(const before of [true,false]){
      const s=start(),m=s.a.markers[0];
      s.a.world.obstacles.push({x:-3.2,z:m.root.position.z+(before?.60:.12),height:2,radius:.025});
      s.a.launch(v(-3.2,0,-2.2),0,20,'arrow',null,m,true);
      s.step(5);check(m.done===!before,'wrong contact ordering '+before);
    }
  });
  test('enemy in front of clasp intercepts arrow',()=>{
    const s=start('oniFight');s.until(()=>s.slams===1);
    const m=s.a.markers[1],e=s.a.foes[0];
    s.a.launch(s.p.pos,0,20,'arrow',null,m,true);s.step(46);
    check(!m.done&&(s.a.summit?e.hp===e.max&&s.a.summit.interceptions===1:e.hp<e.max),'pierced boss or credited inactive clasp');
  });
  test('covered clasp rejects shot',()=>{
    const s=start('oniFight');s.until(()=>s.slams===1);
    s.a.world.obstacles.push({x:-2.4,z:-1.75,radius:.5,height:3});
    s.a.launch(s.p.pos,0,20,'arrow',null,s.a.markers[0],true);s.step(38);
    check(done(s)===0&&s.a.claspsOpen>0,'covered shot scored or spent opening');
  });
  test('clasp expires during flight, retry next slam',()=>{
    const s=start('oniFight');s.until(()=>s.slams===1&&s.a.claspsOpen<.12);
    const m=s.a.markers[0];s.a.launch(s.p.pos,0,20,'arrow',null,m,true);s.step(42);
    check(!done(s),'late impact scored');
    s.until(()=>s.slams===2);s.aim(m.root.position);draw(s,15);s.step(40);
    check(done(s)===1&&!s.a.claspsOpen,'retry failed');
  });
  test('pre-fired shot cannot claim a new opening',()=>{
    const s=start('oniFight');s.step(110);
    s.a.launch(s.p.pos,0,20,'arrow',null,s.a.markers[0],true);s.step(38);
    check(s.slams===1&&done(s)===0,'pre-fired shot scored');
  });
  test('duplicate and out-of-order impacts within one slam',()=>{
    const s=start('oniFight');s.until(()=>s.slams===1);
    const [first,second,third]=s.a.markers;
    s.a.launch(v(5,0,-5),0,20,'arrow',null,third,true);s.step(10);
    check(!done(s),'wrong marker scored');
    for(const m of [first,first,second])s.a.launch(v(-4,0,-5),0,20,'arrow',null,m,true);
    s.step(38);check(first.done&&done(s)===1&&!s.a.claspsOpen,'opening reused');
    s.a.launch(v(.4,0,-10),0,20,'arrow',null,second,true);s.step(18);
    check(done(s)===1,'next marker armed before slam');
  });
};
