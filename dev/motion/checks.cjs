'use strict';
// Extra integration checks run after the three presentation schedules in measure.cjs.
module.exports=({assert,start,v,write,results,traces,round,xyz})=>{
  const checks=[];
  function test(name,run){
    try{checks.push({name,pass:true,measurements:run()});}
    catch(e){checks.push({name,pass:false,error:e.stack});console.log('FAIL',name,e.message);process.exitCode=1;}
  }
  const fresh=(opts={})=>start('lamp','standard',{greybox:true,...opts});
  const near=(a,b,eps=1e-6)=>assert.ok(Math.abs(a-b)<=eps,a+' differs from '+b);
  for(const r of results)test(r.fps+' Hz input, simulation and presentation',()=>{
    const frames=traces[r.fps],paused=frames.filter(f=>f.paused);
    assert.equal(r.integrations,540);assert.equal(r.simulationSteps,540);
    assert.equal(r.actions,motionTape.edges.filter(e=>!['look','pause'].includes(e[1])).length);
    assert.ok(r.maxCommonDelta<=.05&&r.maxViewDelta<=.05&&r.maxCameraDelta<=.05);
    assert.ok(Object.values(r.responses).every(n=>n&&n<=2));
    assert.ok(r.targetBefore>=0&&r.targetAfter>=0&&r.targetBefore!==r.targetAfter);
    assert.ok(frames.some(f=>f.t===46&&f.surface==='step2'));
    assert.ok(r.compressed>0&&r.maxBoom-r.minBoom>.5&&r.blocked===0&&r.roll<.0001);
    assert.equal(r.dodgeYaw,0);assert.ok(r.fighting>0&&!r.weaponOutside&&!r.feetOutside);
    assert.ok(paused.length===r.fps*.6&&paused.every(f=>!f.draw&&f.time===paused[0].time));
    assert.ok(r.slowTicks>0);assert.equal(r.slowTicks,results[0].slowTicks);
    assert.ok(['travel','combat','lock'].every(mode=>frames.some(f=>f.mode===mode)));
    // This L press occurs inside committed melee. It must not cancel the strike.
    assert.equal(frames.find(f=>f.t===476).action,'melee');
    return {lockedSamples:r.fighting,paused:paused.length,integrations:r.integrations};
  });
  test('interpolated half tick, no double step or stale pose',()=>{
    const {a,p}=fresh(),start=p.pos.clone(),samples=[];
    a.draw=()=>samples.push(p.pos.clone());
    a.queueInput('KeyW',true);
    a.tick(1/120);const end=p.pos.clone();
    a.tick(1/120);assert.ok(samples[0].distanceTo(start.clone().lerp(end,.5))<1e-7);
    assert.ok(samples[1].equals(end)&&p.pos.equals(end));near(a.time,1/60);
    return samples.map(xyz);
  });
  test('free draw and aimed release at all three display rates',()=>{
    const reports=[30,60,120].map(fps=>{
      const {a,p}=fresh();
      const saved=a.world.range;
      a.queueInput('KeyL',true);a.queueLook(6,-3,25);
      for(let i=0;i<fps*.5;i++)a.tick(1/fps);
      assert.equal(p.moveMode,'aim');assert.ok(a.bowHUD().ready&&a.world.range<saved-.35);
      const view=xyz(a.world.camera.position);
      a.queueInput('KeyL',false,false,500);
      for(let i=0;i<fps/30;i++)a.tick(1/fps);
      assert.equal(a.arrows.length,1);
      return {view,arrow:xyz(a.arrows[0].pos)};
    });
    assert.deepEqual(reports[0],reports[1]);assert.deepEqual(reports[1],reports[2]);return reports;
  });
  test('delayed events and six-step hitch cap',()=>{
    const {a,p}=fresh();let presses=0,steps=0;
    const old=a.requestStrike.bind(a),sim=a.simulate.bind(a);
    a.requestStrike=(...args)=>{presses++;return old(...args);};
    a.simulate=()=>{steps++;return sim();};
    a.queueInput('KeyJ',true,false,11);a.queueInput('KeyJ',true,false,12);a.queueInput('KeyJ',false,false,13);
    a.tick(0);assert.equal(steps,0);
    a.tick(.4);assert.equal(steps,6);assert.equal(presses,1);assert.equal(a.keys.size,0);
    assert.equal(p.action.kind,'melee');near(a.droppedTime,.30);near(a.time,.10);
    return {steps,presses,discardedSeconds:round(a.droppedTime)};
  });
  test('timestamps inside render frames',()=>{
    const paths=[];
    for(const fps of [30,60,120]){
      const {a,p}=fresh();
      const tape=[[7,'KeyW',true],[121,'KeyD',true],[207,'KeyW',false],[278,'KeyD',false],
        [324,'KeyC',true],[329,'KeyC',false],[333,'Space',true],[341,'Space',false]];
      const track=[];
      for(let n=1;n<=fps;n++){
        const now=n*1000/fps;
        while(tape.length&&tape[0][0]<=now){
          const [at,code,down]=tape.shift();a.queueInput(code,down,false,at);
        }
        a.tick(1/fps,false,now);
        if(n%(fps/30)===0)track.push([a.shoulder,...xyz(p.pos)]);
      }
      paths.push(track);
    }
    assert.deepEqual(paths[0],paths[1]);assert.deepEqual(paths[1],paths[2]);
    return paths.map(arr=>arr.at(-1));
  });
  test('subframe keydown reaches the first visible movement within two displays',()=>{
    const responses={};
    for(const fps of [30,60,120]){
      const row=responses[fps]=[];
      for(const offset of [.1,7.9,8.6,15.4]){
        const {a,p}=fresh(),z=p.pos.z;
        let frames=0,sent=false,seen=false;
        a.draw=()=>{if(sent){frames++;seen=p.pos.z<z-.001;}};
        for(let n=1;n<9&&!seen;n++){
          const now=1000*n/fps;
          if(now>=offset&&!sent){a.queueInput('KeyW',true,false,offset);sent=true;}
          a.tick(1/fps,false,now);
        }
        assert.ok(seen&&frames<=2,fps+' Hz at '+offset+' ms took '+frames+' frames');
        row.push(frames);
      }
    }
    return responses;
  });
  test('pause flushes a queued release and held commands',()=>{
    const {a,p}=fresh();a.queueInput('KeyL',true);for(let i=0;i<16;i++)a.tick(1/60);
    a.queueInput('KeyL',false);a.queueInput('KeyW',true);a.paused=true;
    const time=a.time,pos=p.pos.clone();
    a.tick(12);a.queueInput('ShiftLeft',true);a.paused=false;a.tick(1/60);
    near(a.time-time,1/60);assert.ok(!a.arrows.length&&!a.keys.size&&p.pos.equals(pos)&&p.action.kind==='idle');
    return {arrows:a.arrows.length,held:a.keys.size};
  });
  test('independent axes, fine aim, jitter filter and cancelled drag',()=>{
    const {a}=fresh({lookX:.5,lookY:1.5,aimScale:.5,lookDeadZone:2});
    a.queueLook(.9,.9);a.tick(1/60);near(a.yaw,0);near(a.pitch,.24);
    a.resetLook();a.queueLook(10,10);a.tick(1/60);near(a.yaw,-.03);near(a.pitch,.3105);
    a.queueInput('KeyL',true);a.queueLook(10,10);a.tick(1/60);
    near(a.yaw,-.045);near(a.pitch,.34575);
    a.queueLook(90,10);a.resetKeys();a.tick(1/60);near(a.yaw,-.045);
    return {yaw:round(a.yaw),pitch:round(a.pitch)};
  });
  test('braking, pivot and combat strafe',()=>{
    const s=fresh();s.down('KeyW');s.step(26);
    const run=s.p.velocity.z;
    s.up('KeyW');s.down('KeyS');s.step(2);const reverse=s.p.velocity.z;
    assert.ok(run< -6&&reverse>0);
    s.up('KeyS');s.step(14);assert.ok(s.p.velocity.length()<.1);
    const l=start('gateFight','standard',{greybox:true});
    l.step(50);l.press('KeyF');l.down('KeyD');l.step(7);
    assert.equal(l.p.moveMode,'lock');assert.ok(l.p.velocity.x>3&&Math.abs(l.p.yaw)<1);
    return {run:round(run),reverse:round(reverse),braked:round(s.p.velocity.length()),side:round(l.p.velocity.x)};
  });
  test('resting against post, input noise and arm recovery',()=>{
    const s=fresh(),w=s.a.world;
    for(const [key,n] of [['KeyW',143],['KeyD',24]]){
      s.down(key);s.step(n);s.up(key);s.step(18);
    }
    s.step(100);assert.equal(w.contact?.id,'post');
    const radii=[];
    for(let n=0;n<120;n++){
      s.a.queueLook(n%2?.3:-.3,0);s.step();radii.push(w.boom);
    }
    const spread=Math.max(...radii)-Math.min(...radii);
    assert.ok(spread<.002);
    s.turn(175);
    const release=[];
    for(let n=0;n<90;n++){s.step();if(!w.contact)release.push(w.boom);}
    assert.ok(release.length>60&&release.at(-1)-release[0]>.7);
    assert.ok(release.every((v,i)=>!i||(v>=release[i-1]-.001&&v-release[i-1]<.2)));
    return {spread:round(spread),firstClear:round(release[0]),after15:round(release[14]),settled:round(release.at(-1))};
  });
  test('height-aware camera sweep at cover and a legacy cylinder',()=>{
    const w=fresh().a.world;
    assert.equal(w.boomHit(v(-2,2.4,-9),v(-5,2.4,-9))?.id,'lowCover');
    assert.equal(w.boomHit(v(-2,3.7,-9),v(-5,3.7,-9)),null);
    const old=start('moor').a.world,o=old.obstacles[0],span=y=>old.boomHit(v(o.x-1,y,o.z),v(o.x+1,y,o.z));
    assert.ok(span(.3));assert.equal(span(8),null);return {height:o.height};
  });
  test('reduced motion leaves attacks, hit stop and quality intact',()=>{
    const run=motion=>{
      const {a,p}=start('gateFight','standard',{greybox:true,motion});
      let n=0,trail=0,kick=0;
      for(let t=0;t<motionTape.duration;t++){
        while(n<motionTape.edges.length&&motionTape.edges[n][0]===t){
          const [,key,value,dy]=motionTape.edges[n++];
          if(key==='pause')a.paused=value;else if(key==='look')a.queueLook(value,dy);else a.queueInput(key,value);
        }
        a.tick(1/60,true);
        if(a.effects.some(e=>e.type==='edge'))trail++;
        kick=Math.max(kick,a.world.kick.length());
      }
      return {pos:xyz(p.pos),hp:p.hp,clock:round(a.time),quality:a.world.quality,trail,kick:round(kick)};
    };
    const normal=run(false),reduced=run(true);
    assert.ok(normal.kick>0&&normal.trail>0);assert.deepEqual(reduced,{...normal,kick:0});
    return {normal,reduced};
  });
  console.log(checks.filter(c=>c.pass).length,'/',checks.length,'motion checks passed');
  write('checks',checks);
};
