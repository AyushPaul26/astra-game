// Browser observer + generator. Returns player actions to Playwright. The clock
// wrapper is confined to a fresh page. No save, input, actor or world edits.
document.addEventListener('DOMContentLoaded',()=>{
  const proto=AstraArena.prototype,advance=proto.tick,enter=proto.enter;
  let active,drive,driver;
  proto.enter=function(...args){const result=enter.apply(this,args);active=this;return result;};
  proto.tick=function(){}; // advance() is called on explicit fixed boundaries below.
  const fail=(ok,message)=>{if(!ok)throw Error(message);};
  const db=()=>JSON.parse(localStorage.getItem('astra-profile-02')).campaign;
  const gap=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z);
  function* play(id){
    const a=active,p=a.player,pos=p.pos,z=a.port,m=a.market;
    const story=a.settings.difficulty==='story';
    const held=new Set(),enqueue=[];
    let rendered=0,ticks=0;
    const stops=[],cursors=[],points=[],prices=[];
    const snap=label=>{
      points.push({label,ticks,t:a.time,hp:p.hp,pos:pos.toArray(),yaw:a.yaw,
       kills:a.stats.kills,parries:a.stats.parries,wave:z?.wave||a.wave});
    };
    const sample=()=>{
      const c=db().cursor;
      if(!cursors.length||cursors.at(-1)[1]!==c)cursors.push([ticks,c]);
    };
    function render(label){
      snap(label);
      if(!a.active||a.paused)return;
      a.present(1/60,1);rendered++;
    }
    const key=(code,on)=>{
      if(held.has(code)===on)return;
      if(on)held.add(code);else held.delete(code);
      enqueue.push([on?'down':'up',code]);
    };
    const tap=code=>{key(code,true);key(code,false);};
    function aim(q,pitch=.24){
      const yaw=a.yaw-Math.atan2(pos.x-q.x,pos.z-q.z);
      const dx=Math.atan2(Math.sin(yaw),Math.cos(yaw))/.006;
      const dy=(pitch-a.pitch)/.0047;
      if(Math.hypot(dx,dy)>1)enqueue.push(['look',dx,dy]);
    }
    function* flush(){
      if(enqueue.length)yield {ticks,events:enqueue.splice(0)};
    }
    function* step(n=1){
      yield* flush();
      for(let j=0;j<n&&a.active&&!a.paused;j++){
        // The next tick is later than all user events just delivered.
        advance.call(a,1/60,true,Math.max(a.wallTime,performance.now())+1000/60);
        ticks++;
        fail(!a.dead,id+' death @'+ticks);
        if(a.hitStop>0&&(!stops.length||ticks-stops.at(-1)>7))stops.push(ticks);
        if(a.port)sample();
      }
      sample();
    }
    function* until(test,limit=260,why='condition'){
      for(let j=0;j<limit&&a.active&&!a.paused&&!test();j++)yield* step();
      fail(test(),why+' failed at '+ticks);
    }
    function* click(label){
      fail(document.querySelector('dialog').open,'no menu for '+label);
      yield {ticks,events:[['option',label]]};sample();
    }
    function* walk(x,u,r=.6,steer=false){
      const target=Astra3D.v(x,2.1,u);
      if(gap(pos,target)<=r)return;
      let count=0;
      while(a.active&&gap(pos,target)>r&&count++<190){
        aim(steer?a.world.space.steer(pos,target):target);
        key('KeyW',true);
        yield* step(steer?4:gap(pos,target)>2?12:2);
      }
      key('KeyW',false);yield* step(steer?26:14);
      fail(!a.active||gap(pos,target)<r+.8,'walk '+x+','+u+' @'+ticks+' position '+pos.toArray());
    }
    function* shoot(target){
      aim(target);key('KeyL',true);yield* step(25);key('KeyL',false);yield* step(54);
    }
    function* fight(){
      let n=0,prior=0;
      for(let i=0;a.active&&i<280;i++){
        if(z?.spared||!z&&!a.foes.some(e=>e.hp>0)&&a.wave===a.node.waves.length)break;
        const goal=z?a.foes.filter(e=>e.hp>0).sort((x,y)=>pos.distanceTo(x.pos)-pos.distanceTo(y.pos))[0]:a.target(40);
        const walking=!!goal&&(z||a.summit?goal.pos.distanceTo(pos):gap(pos,goal.pos))>
          (z?1.95:a.summit?2.25:a.kit==='sword'?1.95:2.32);
        key('KeyW',walking);
        if(walking)aim(z?a.world.space.steer(pos,goal.pos):goal.pos);
        if(z&&!z.safe&&z.signalAt==null&&!z.landing.length&&a.foes.some(e=>e.hp<e.max)&&p.action.kind==='idle')tap('KeyE');
        if(goal&&!walking&&i%2===0)tap(++n%3===0?'KeyK':'KeyJ');
        yield* step(12);
        if((z?.wave||a.wave)!==prior){prior=z?.wave||a.wave;render('wave '+prior);}
      }
      key('KeyW',false);yield* step();
      fail(z?z.safe&&z.spared&&a.stats.kills===5:!a.foes.some(e=>e.hp>0),'uncleared wave');
    }
    function* harbor(){
      fail(z?.id==='arrival'&&p.model.motion&&a.world.shore,'resident port or motion missing');
      yield* step(622);
      key('KeyZ',true);key('KeyW',true);yield* step(466);key('KeyW',false);yield* step(16);
      // North up the gangway, right along the rack, left to the shrine.
      aim({x:pos.x+3,z:pos.z},.276);yield* step(62);
      key('KeyW',true);yield* step(228);key('KeyW',false);yield* step(17);
      aim({x:pos.x,z:pos.z-3},.177);yield* step(67);
      key('KeyW',true);yield* step(234);key('KeyW',false);yield* step(10);key('KeyZ',false);
      yield* step(72);render('lamp');tap('KeyE');
      yield* until(()=>z.id==='bellRings',150,'light lamp');
      // The recorded account of the first stroke takes longer than the caption-only performance.
      const voiced=a.hooks.voiceLength?.('bellRings-02')>0;
      yield* until(()=>z.id==='gateFight',voiced?1560:1250,'first stroke');
      fail(z.strokes===1&&z.lost,'shadow loss');
      yield* fight();render('sleeve');yield* walk(2.45,-8.97,.38,true);
      const pitch=.24-Math.atan2(z.target.y-pos.y-1.15,gap(pos,z.target))/1.35;
      aim(z.target,pitch);yield* step(26);
      if(!z.opening||((z.sleeveAge-.94)%5.84)>2.25){
        yield* until(()=>!z.opening,360,'fold cuff');
        yield* until(()=>!!z.opening,160,'open cuff');
      }
      if(story)tap('KeyE');
      else{key('KeyL',true);yield* step(33);key('KeyL',false);}
      yield* until(()=>z.id==='twoKnocks',140,'pin sleeve');
      yield* step(152);fail(z.knocks===2,'two knocks');render('knocks');
      yield* walk(1.91,-11.47,.38,true);aim({x:2.32,z:-17});yield* step(22);
      tap('KeyE');yield* step(551);fail(z.scraped,'answer');
      yield* walk(1,-15.22,.19,true);aim({x:1.42,z:-20},.47);
      yield* step(146);fail(z.looked,'look at water');render('look');tap('KeyE');
      yield* step(2);fail(db().cursor==='debt','enter debt');
    }
    function* kitchen(){
      fail(m&&a.hero==='Mira','kitchen unavailable');
      function* visit(name){
        const target=m.points[name];
        yield* walk(target.x+1.65*Math.sin(target.face),target.z+1.65*Math.cos(target.face));
        aim(target);yield* step(2);
        fail(m.closeStation()===name,'station '+name);
        tap('KeyE');yield* step();
      }
      yield* step(8);
      if(id==='paperGuard'){
        for(const [i,person] of Astra3D.Market.people.entries()){
          if(i===2){
            yield* walk(0,2.3);aim({x:0,z:-6});yield* step(2);
            key('KeyW',true);tap('ShiftLeft');yield* step(20);key('KeyW',false);
            fail(a.smokeOpen&&pos.z<1.5,'shutter plane');
            yield* step(22);render('shutter');
            for(let j=0;j<6&&a.foes.some(e=>e.hp>0);j++){
              tap('KeyJ');yield* step(85);
            }
            fail(a.stats.kills===2,'paper guards');
          }
          yield* walk(0,i===2?-4.8:6);
          yield* visit(person.key);
          yield* click('Back to the market');
          yield* walk(0,pos.z);
        }
        fail(m.state.heard===7,'missing statements');
        yield* walk(0,-9);yield* visit('safe');
        fail(m.beat?.kind==='hatch','safe not opened');
      }else{
        yield* walk(0,-9);yield* visit('book');
        for(const [witness,item,name] of [['Cricket','07','Kavi'],['Auntie Pickle','19','Fumi'],['Girl with a shell clip','36','Emi']]){
          yield* click(witness);yield* click('Token '+item);
          yield* click('Consult the ledger');yield* click('Turn back');yield* click(name);
        }
        fail(m.state.matched===7,'unmatched entries');
        yield* click('Back to the market');yield* walk(0,-9);yield* visit('exit');
        yield* click('Return to Arun');fail(m.beat?.kind==='seal','missing seal');
      }
      render('discovery');
    }
    function* hall(){
      const h=a.hall,e=h.captain;
      let attacks=0,prior=0;
      for(let i=0;i<2400&&a.active;i++){
        let q=false,w=false,j=false;
        if(e){
          const range=pos.distanceTo(e.pos);
          q=h.phase==='strike'||(h.phase==='wind'&&h.t>.966&&h.move!=='sweep');
          if(h.phase==='open'){
            if(i%3===0||range<1.38)aim(e.pos);
            w=range>1.35;j=!w&&p.action.kind==='idle';
          }else if(h.phase==='recover'&&i%12===0)aim(e.pos);
          if(h.cords!==prior){prior=h.cords;render('cord '+prior);}
        }else{
          const goal=a.target(35);
          if(goal){
            if(i%6===0)aim(goal.pos);
            w=pos.distanceTo(goal.pos)>1.84;
            j=!w&&p.action.kind==='idle';
          }
          if(a.stats.kills!==prior){prior=a.stats.kills;render('escort '+prior);}
        }
        key('KeyQ',q);key('KeyW',w);
        if(j)tap(!e&&++attacks%2?'KeyK':'KeyJ');
        yield* step();
      }
    }
    function* shore(){
      if(a.node.task==='fight'){
        yield* fight();
        if(!a.summit.safe)yield* walk(1,-7.3,.7);
        yield* until(()=>a.summit.safe,660,'Nao and roll');
      }else if(a.node.task==='oni'){
        key('KeyA',true);yield* step(55);key('KeyA',false);yield* step(25);
        for(const [i,marker] of a.markers.entries()){
          aim(marker.root.position);
          yield* until(()=>a.summit.slams>i,420,'club');
          const wave=a.effects.find(e=>e.damage&&!e.used);
          const arrival=wave.mesh.position.distanceTo(pos)*wave.time/wave.radius;
          yield* step(Math.max(1,Math.floor((arrival-.32)*60)));render('wave '+i);
          tap('Space');yield* step(25);
          key('KeyL',true);yield* step(20);key('KeyL',false);yield* step(54);
          fail(marker.done,'iron '+i);
        }
        fail(a.stats.kills===0&&a.summit.slams===3,'boss result');
      }else{
        for(const m of a.markers){
          yield* walk(m.root.position.x,m.root.position.z,1.26);
          tap('KeyE');yield* step();
          if(a.tide){
            fail(!!a.tide.beat,'tide beat');
            render(m.label);yield* until(()=>!a.tide?.beat,180,'beat end');
          }else{
            yield* step(40);key('KeyQ',true);yield* step(14);render(m.label);
            yield* until(()=>m.done,165,'lamp');key('KeyQ',false);yield* step(19);
          }
        }
      }
    }
    sample();render('entry');
    if(id==='arrival')yield* harbor();
    else if(id==='paperGuard'||id==='tokens')yield* kitchen();
    else if(id==='duel'||id==='escort')yield* hall();
    else if(a.tide||a.summit)yield* shore();
    else if(id==='moor'){
      yield* step(70);key('KeyW',true);yield* step(104);
      key('KeyW',false);yield* step(18);render('rope');tap('KeyJ');
    }else if(id==='rescueTower'){
      for(const marker of a.markers)yield* shoot(marker.root.position);
    }else if(id==='burningPier'||id==='rescueCrews'){
      yield* fight();
      for(const marker of a.markers){
        if(marker.root.position.x===-4.8){
          yield* walk(-1,-10.25);yield* walk(-4.8,-10);
        }else yield* walk(marker.root.position.x,marker.root.position.z,1.3);
        render(marker.label);tap('KeyE');yield* step(36);
      }
    }else throw Error('unexpected stage '+id);
    yield* until(()=>!a.active,330,'encounter transition');
    for(const code of held)key(code,false);
    yield* flush();
    sample();snap('exit');
    return {ticks,seconds:ticks/60,arenaSeconds:a.time,renders:rendered,points,cursors,stops,stats:a.stats};
  }
  window.routeProbe={
    start(id){drive=play(id);return drive.next();},
    reply(){return drive.next();},
    status(){const a=active;
      return {cursor:db().cursor,active:a?.active,paused:a?.paused,hp:a?.player.hp,
        position:a?.player.pos.toArray(),yaw:a?.yaw,action:a?.player.action.kind,
        port:a?.port?.id,wave:a?.port?.wave,signal:a?.port?.signalAt,
        market:a?.market?.state,guard:a?.hall?.phase,cords:a?.hall?.cords,
        task:a?.node.task,hint:a?.hint,actors:a?.foes.map(e=>[e.type,e.hp]),
        pending:a?.pending,modal:document.querySelector('dialog[open]')?.dataset.page};
    }
  };
});
