// One combat controller for every chapter: player attacks, opponents' attacks, the
// input buffer, deflects and counters, warnings and the weight of each hit.
(()=>{
  'use strict';
  const A=window.Astra3D;
  if(!A)return;
  const {v,clamp}=A;
  const STEP=1/60;
  const faceDirection=(a,b)=>Math.atan2(-(b.x-a.x),-(b.z-a.z));
  const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
  const angleNear=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
  const rotate=(a,b,k)=>a+angleNear(a,b)*k;
  // Seconds in simulation time and metres of constrained root travel. 'active' is
  // a half-open interval. Each row owns its tracking, sounds, cancel opportunities
  // and response, so every chapter plays windup, active, recovery and cancel alike.
  const attackRows={
    // Katana. Short, crisp and quick to cancel. The third cut and the punish commit.
    light1:{clip:'light1',active:[.14,.31],end:.42,track:.105,travel:.43,damage:22,
      cancel:{melee:.35,dodge:.31,guard:.32,draw:.36},reaction:'cut',sounds:[[.114,'swing']]},
    light2:{clip:'light2',active:[.14,.31],end:.42,track:.105,travel:.43,damage:22,
      cancel:{melee:.35,dodge:.31,guard:.32,draw:.36},reaction:'cut',sounds:[[.112,'swing']]},
    light3:{clip:'light3',active:[.225,.438],end:.64,track:.14,travel:.56,damage:34,
      cancel:{dodge:.51,guard:.53},reaction:'finish',sounds:[[.177,'finishSwing']]},
    heavy:{clip:'heavy',active:[.39,.625],end:.94,track:.19,travel:.77,damage:41,
      cancel:{guard:.855,dodge:.84},reaction:'break',sounds:[[.075,'grip'],[.332,'finishSwing']]},
    riposte:{clip:'light2',active:[.108,.286],end:.48,track:.085,travel:.69,damage:51,
      cancel:{guard:.34,dodge:.34,melee:.41},reaction:'riposte',sounds:[[.065,'counter']]},
    // Naginata. Two sweeps set up a long thrust. The heavy arc clears a circle.
    pole1:{active:[.17,.37],end:.52,track:.12,travel:.36,damage:25,
      cancel:{melee:.42,dodge:.38,guard:.39,draw:.43},reaction:'cut',sounds:[[.135,'swing']]},
    pole2:{active:[.17,.37],end:.52,track:.12,travel:.36,damage:25,
      cancel:{melee:.42,dodge:.38,guard:.39,draw:.43},reaction:'cut',sounds:[[.135,'swing']]},
    pole3:{active:[.25,.44],end:.72,track:.17,travel:1.32,damage:37,thrust:true,
      cancel:{dodge:.56,guard:.58},reaction:'finish',sounds:[[.19,'finishSwing']]},
    poleHeavy:{active:[.39,.68],end:1.04,track:.2,travel:.5,damage:47,wide:.34,
      cancel:{guard:.93,dodge:.9},reaction:'sweep',sounds:[[.075,'grip'],[.33,'finishSwing']]},
    poleRiposte:{active:[.12,.30],end:.54,track:.09,travel:1.16,damage:55,thrust:true,
      cancel:{guard:.38,dodge:.38,melee:.46},reaction:'riposte',sounds:[[.07,'counter']]},
    // Brass ring. The throw leaves her hand as 'active' opens.
    ring1:{active:[.15,.32],end:.43,track:.14,travel:0,damage:43,
      cancel:{dodge:.24,guard:.28},reaction:'finish',sounds:[[.12,'swing']]},
    ringHeavy:{active:[.275,.51],end:.74,track:.25,travel:0,damage:54,
      cancel:{dodge:.45,guard:.5},reaction:'break',sounds:[[.05,'grip'],[.24,'finishSwing']]},
    ringCaught:{active:[.11,.28],end:.40,track:.10,travel:0,damage:82,empowered:true,
      cancel:{dodge:.2,guard:.24},reaction:'riposte',sounds:[[.05,'counter']]},
    // Opponents.
    shade:{active:[.69,.974],end:1.83,track:.36,travel:.44,range:1.84,damage:13,
      reaction:'arc',sounds:[[0,'brace'],[.625,'finishSwing']],story:{delay:.19,rest:.16}},
    runner:{active:[.65,1.06],end:2.08,track:.25,travel:2.83,range:4.22,damage:11,
      reaction:'rush',sounds:[[0,'scuff'],[.46,'rush']],story:{delay:.2,rest:.25}},
    archer:{active:[1.04,1.20],end:2.16,track:.71,travel:0,range:10.4,damage:12,
      reaction:'arrow',sounds:[[0,'bend'],[.71,'drawCreak']],story:{delay:.26,rest:.18}},
    ward:{active:[.76,1.03],end:2.04,track:.46,travel:.48,range:2.12,damage:15,
      reaction:'arc',sounds:[[0,'ready'],[.66,'finishSwing']],story:{delay:.19,rest:.2}},
    paper:{active:[.56,.82],end:1.78,track:.33,travel:.46,range:1.58,damage:10,
      reaction:'arc',sounds:[[0,'cloth'],[.5,'swing']],story:{delay:.16,rest:.2}}
  };
  const arsenal={
    // 'edge' is where the blade bites best. A stroke steps in up to 'step' to get there.
    sword:{light:['light1','light2','light3'],heavy:'heavy',riposte:'riposte',reach:3.06,edge:1.72,step:.95},
    naginata:{light:['pole1','pole2','pole3'],heavy:'poleHeavy',riposte:'poleRiposte',reach:3.94,edge:2.15,step:.8},
    ring:{light:['ring1','ring1','ring1'],heavy:'ringHeavy',riposte:'ringCaught',reach:9.6,step:0}
  };
  // One deflect window in every chapter, plus the player's own longer window.
  const PARRY={standard:.235,story:.36},ASSIST=.12;
  // Seconds between the warning glint and the blow.
  const LEAD={standard:.27,story:.36};
  const responses={
    cut:{pause:.022,stagger:.25,kick:1.75,sound:'hit'},finish:{pause:.050,stagger:.43,kick:5.2,sound:'heavy'},
    break:{pause:.060,stagger:.58,kick:5.5,sound:'crack'},riposte:{pause:.065,stagger:.63,kick:5.9,sound:'counterHit'},
    sweep:{pause:.056,stagger:.62,kick:7.4,sound:'crack'},
    glance:{pause:.012,stagger:0,kick:.52,sound:'glance'},pierce:{pause:.018,stagger:.19,kick:2,sound:'hit'},
    interrupt:{pause:.045,stagger:.69,kick:3.3,sound:'snap'},
    arc:{pause:.047,sound:'hurt'},rush:{pause:.034,sound:'rushHit'},arrow:{pause:.022,sound:'shaftHit'},
    block:{pause:.025,sound:'guard'},deflect:{pause:.062,sound:'parry'},
    surge:{pause:.05,sound:'hurt'}
  };
  const commands={KeyJ:'melee',KeyK:'melee',KeyL:'draw',KeyQ:'guard',ShiftLeft:'dodge',ShiftRight:'dodge'};
  const sat=n=>clamp(n,0,1);
  const easing=n=>sat(n)**2*(3-2*sat(n));
  function profile(id,story){
    const row=attackRows[id],extra=story&&row.story;
    if(!extra)return {id,...row};
    return {id,...row,active:row.active.map(x=>x+extra.delay),end:row.end+extra.delay+extra.rest,
      sounds:row.sounds.map(([t,fx])=>[t?t+extra.delay:0,fx])};
  }
  // Retiming preserves the authored hilt path, strike keys and clips. Animation
  // and collision read the same mapped time. One pass applies the lunge.
  function clipTime(a,t){
    const {contact,close,recovery}=a.motion.events;
    const [open,shut]=a.move.active;
    if(t<open)return t/open*contact;
    if(t<shut)return contact+(close-contact)*(t-open)/(shut-open);
    return close+(recovery-close)*sat((t-shut)/(a.end-shut));
  }
  // What each blow is called, and the answer to it, worded for ControlsMap.prompt.
  const blows={
    arc:{shade:'Shade’s swing',ward:'Guard’s sweep',paper:'Paper soldier’s cut',tomoe:'Tomoe’s blade'},
    rush:'Runner’s rush',arrow:'Archer’s arrow',surge:'Kurogane’s surge'
  };
  class CombatController{
    constructor(a){
      this.a=a;this.seed=(a.settings.combatSeed??90741)>>>0;
      this.bufferTicks=clamp(Math.round((a.settings.combatBufferMs??150)*.06),0,10);
      this.random=A.rng(this.seed);this.fx=A.rng(this.seed^0xb47);
      this.step=0;this.serial=0;this.sequence=0;this.log=[];this.reset();
    }
    get story(){return this.a.settings.difficulty==='story';}
    get mode(){return this.story?'story':'standard';}
    get assist(){return this.a.settings.timingAssist?ASSIST:0;}
    get parryTime(){return PARRY[this.mode]+this.assist;}
    get lead(){return LEAD[this.mode]+this.assist*.5;}
    get counterTime(){return this.story?1.09:.77;}
    // The four stages every attack goes through. Cancels open during recovery.
    stage(action=this.a.player.action){
      const m=action.move;
      if(!m)return action.kind;
      const [open,close]=m.active,t=action.t;
      return t<open?'windup':t<close?'active':Object.values(m.cancel||{}).some(at=>t>=at)?'cancel':'recovery';
    }
    reset(){
      this.buffer=this.riposte=this.advice=this.lastHit=this.lastResponse=this.sweet=null;
      this.quietUntil=0;
    }
    event(kind,e,detail={}){
      const row={step:this.step,time:+this.a.time.toFixed(4),kind,who:e?.type||'Arun',uid:e?.uid??0,...detail};
      this.log.push(row);if(this.log.length>12)this.log.shift();
      this.a.hooks.combat?.(row);
    }
    cue(action,e,elapsed){
      const fx=action.move.sounds;
      while(action.nextSound<fx.length&&elapsed>=fx[action.nextSound][0]){
        const sound=fx[action.nextSound++][1];
        this.a.sound(sound,e.pos);this.event('cue',e,{sound});
      }
    }
    // Accept a single fresh edge. Taps work for strikes and rolls. Held actions
    // additionally require their key to be down when the window opens.
    request(code,queued=false){
      const a=this.a,p=a.player,active=p.action,kind=commands[code];
      if(kind==='draw'&&a.hero==='Mira')return;
      if(!queued)this.buffer=null;
      let wait=0;
      if(active.kind==='melee')wait=(active.move.cancel[kind]??active.end)-active.t;
      else if(active.kind==='recovery')wait=active.until-a.time-(kind==='dodge'?.065:0);
      else if(!a.canStart(kind))return;
      if(kind==='dodge')wait=Math.max(wait,p.dodgeCD);
      if(wait>1e-6){
        if(!queued&&wait<=this.bufferTicks*STEP+1e-6){
          this.buffer={code,expires:this.step+this.bufferTicks+1};
          this.event('buffer',null,{code,wait:+wait.toFixed(4)});
        }
        return;
      }
      this.buffer=null;
      if(active.kind==='melee'||active.kind==='recovery'){
        this.event('cancel',null,{from:active.move?.id||'bow',to:kind,age:+(active.t??a.time-active.start).toFixed(4)});
        a.setAction('idle');
      }
      if(kind==='melee')a.requestStrike(code==='KeyK');
      else if(kind==='dodge')a.dodge();
      else a.setAction(kind);
    }
    tick(){
      this.step++;
      const b=this.buffer,a=this.a;
      if(b){
        if(this.step>b.expires)this.buffer=null;
        else this.request(b.code,true);
      }
      if(this.riposte&&(a.time>this.riposte.until||this.riposte.e.hp<=0))this.riposte=null;
    }
    strike(heavy,aim){
      const a=this.a,p=a.player;
      const target=this.riposte?.e,kit=arsenal[a.kit]||arsenal.sword;
      const counter=!heavy&&target&&target.hp>0&&this.riposte.until>=a.time&&dist(p.pos,target.pos)<kit.reach&&
        (!a.lock||a.lockedEnemy===target)&&!a.coverBetween(p.pos,target.pos);
      const caught=a.kit==='ring'&&this.sweet!=null&&this.sweet>=a.time;this.sweet=null;
      if(counter){aim=target;p.yaw=faceDirection(p.pos,target.pos);}
      this.riposte=null;
      p.combo=!heavy&&!counter&&p.comboClock>0?(p.combo+1)%3:0;
      p.comboClock=heavy||counter||p.combo===2?0:.81;
      const move=profile(counter||caught?kit.riposte:heavy?kit.heavy:kit.light[p.combo],this.story);
      const [hitAt,close]=move.active;
      // A cut opponent gives ground, so a follow-up must take that ground back.
      if(kit.step&&aim)move.travel+=clamp(dist(p.pos,aim.pos)-kit.edge-move.travel,0,p.combo||counter?kit.step:kit.step*.4);
      a.setAction('melee',{t:0,move,motion:p.model.motion?.clips[move.clip],hitAt,active:close-hitAt,
        end:move.end,heavy,done:false,struck:new Set(),aim,nextSound:0,number:++this.sequence});
      this.event('start',null,{move:move.id,target:aim?.uid,number:this.sequence});
    }
    // Visibility is evaluated at the actual shoulder camera. Require time on
    // screen before a new commitment, then allow a player to turn or dodge.
    visible(e){
      const cam=this.a.world.camera;
      cam.updateMatrixWorld();
      const spot=e.pos.clone().add(v(0,1.24,0));
      const q=spot.clone().project(cam);
      return Math.abs(q.x)<.96&&Math.abs(q.y)<.94&&Math.abs(q.z)<1&&
        !this.a.world.space.trace(cam.position,spot);
    }
    line(e,from=e.pos.clone().add(v(0,1.47,0)),spot=this.a.player.pos.clone().add(v(0,1.06,0))){
      const ray=spot.clone().sub(from);
      return this.a.worldEntry(from,spot,ray)>1&&!this.a.foes.some(o=>o!==e&&o.hp>0&&this.a.bodyEntry(from,ray,o)<=1);
    }
    // Look for a real firing lane on either side of cover, then feed it to the
    // same walk graph as the melee formation. Never move along a sight ray.
    lane(e){
      const a=this.a,p=a.player.pos;
      if(e.lane&&a.time<e.laneUntil)return e.lane;
      const yaw=faceDirection(p,e.pos);
      let score=Infinity,lane=null;
      for(const r of [6.4,4.3,8.2])for(const offset of [0,.5,-.5,1,-1,1.55,-1.55,2.1,-2.1]){
        const angle=yaw+offset;
        const site=this.stand(p.x-r*Math.sin(angle),p.z-r*Math.cos(angle),.42);
        if(!site||!this.line(e,site.clone().add(v(0,1.47,0))))continue;
        const cost=site.distanceTo(e.pos)+Math.abs(angleNear(a.yaw,angle))*2+Math.abs(r-6.4)*.23;
        if(cost<score){score=cost;lane=site;}
      }
      e.laneUntil=a.time+.36;
      return e.lane=lane||p;
    }
    // Open decks have no walk graph. Keep the old arena edge there.
    stand(x,z,r){
      return this.a.level?this.a.world.space.stand(x,z,r):v(clamp(x,-9.8,9.8),0,clamp(z,-15.9,12.1));
    }
    // One glint per attack, a fixed moment before the blow. A four-point star can
    // be deflected. A broken ring cannot be, so step clear or take cover.
    warn(e,left,at,clear=false){
      if(e.glinted||left>this.lead||left<=0)return;
      e.glinted=true;
      const a=this.a;
      if(a.settings.threatRings!==false)a.flare(at,clear?'clear':'star',Math.max(.16,left));
      a.sound(clear?'warn':'glint',e.pos);
      this.event('glint',e,{left:+left.toFixed(4),answer:clear?'evade':'deflect'});
    }
    commit(e){
      const m=e.move;
      this.advice=null;
      e.mode='wind';e.glinted=false;e.elapsed=0;e.nextSound=0;e.duration=e.timer=m.active[0];
      e.stroke=null;e.waiting=0;e.yaw=faceDirection(e.pos,this.a.player.pos);
      e.aim=null;e.count++;
      this.event('wind',e,{move:m.id,wind:e.duration,track:m.track});
      this.cue(e,e,0);
    }
    recover(e,why){
      e.mode='rest';e.ready=e.move.end-e.move.active[1];e.timer=0;
      e.restDuration=e.ready;e.exposed=e.type==='runner';e.lane=null;
      this.a.turnDelay=this.story?.40:.27;
      this.event(why,e,{rest:+e.ready.toFixed(3)});
    }
    flank(e,seen){
      const a=this.a,p=a.player.pos;
      // Prefer the flank on which the fighter landed. The middle slot hangs
      // back beyond the light chain. Invalid berths never collapse to Arun.
      const side=(e.slot%3)-1;
      const base=(seen?a.formationYaw:a.yaw)-side*1.04+.13*Math.sin(a.time*.73+e.bias);
      const radius=side?3.84:4.75;
      const away=side>=0?-1:1;
      for(const offset of [0,.29,-.29,.57,-.57,1.03,-1.03,1.49,-1.49]){
        const yaw=base+offset*away;
        const q=this.stand(p.x-Math.sin(yaw)*radius,p.z-Math.cos(yaw)*radius,.44);
        if(!q||a.lead&&a.lead!==e&&dist(q,a.lead.pos)<1.65)continue;
        if(a.port&&!a.port.safe&&Math.hypot(q.x-2,q.z+8.4)<1.23)continue;
        return q;
      }
      return e.pos;
    }
    update(e,dt){
      const a=this.a,p=a.player,m=e.move,[open,close]=m.active;
      const distance=dist(e.pos,p.pos),facing=faceDirection(e.pos,p.pos);
      let phase='idle',drive=0,vx=0,vz=0;
      const seen=this.visible(e);
      e.seen=seen?(e.seen||0)+dt:0;
      if(e.stagger>0)return {phase:'hit',drive,vx,vz};
      if(e.mode==='wind'||e.mode==='strike'){
        const before=e.elapsed;
        e.elapsed+=dt;
        if(e.elapsed<=m.track)e.yaw=rotate(e.yaw,facing,1-Math.exp(-14*dt));
        if(before<=m.track&&e.elapsed>m.track){
          e.aim=p.pos.clone().add(v(0,1.06,0));
          this.event('commit',e,{yaw:e.yaw});
        }
        this.cue(e,e,e.elapsed);
        if(e.mode==='wind'&&e.elapsed>=open){
          e.mode='strike';e.duration=close-open;
          e.stroke={struck:new Set(),last:a.bladePath(e),heavy:false};
          this.event('active',e);
          if(e.ranged){
            const from=e.model.nock?.()||e.model.stageRig?.hand[1].getWorldPosition(v())||e.pos.clone().add(v(0,1.47,0));
            if(!seen||!this.line(e,from,e.aim)){
              this.recover(e,'holdFire');return {phase:'idle',drive,vx,vz};
            }
            a.launch(from,e.yaw,m.damage,'arrow',null,null,false,e.aim,true);
            a.sound('loose',e.pos);this.event('release',e,{from:from.toArray(),aim:e.aim.toArray()});
          }
        }
        if(e.mode==='wind'){
          this.warn(e,open-e.elapsed,()=>e.ranged?e.model.nock?.()||e.pos.clone().add(v(0,1.45,0)):a.bladePath(e).tip,e.ranged);
          phase=e.ranged?'bow':'wind';drive=e.elapsed/open;e.timer=open-e.elapsed;
        }else{
          phase=e.ranged?'bow':'strike';drive=sat((e.elapsed-open)/(close-open));e.timer=Math.max(0,close-e.elapsed);
          const step=m.travel*(easing(drive)-easing((before-open)/(close-open)))/dt;
          if(!e.ranged&&(e.type==='runner'||distance>1.02)){
            vx=-Math.sin(e.yaw)*step;vz=-Math.cos(e.yaw)*step;
          }
          if(e.elapsed>=close)this.recover(e,'recover');
        }
      }else if(e.mode==='rest'&&e.ready>0){
        phase='recover';drive=1-e.ready/e.restDuration;
        if(e.exposed)e.yaw+=dt*1.63*(1-drive);
        else e.yaw=rotate(e.yaw,facing,1-Math.exp(-3*dt));
        if(e.type==='shade'&&drive>.34){
          vx=Math.sin(e.yaw)*1.44;vz=Math.cos(e.yaw)*1.44;
        }
      }else{
        e.exposed=false;e.mode='seek';
        e.yaw=rotate(e.yaw,facing,1-Math.exp(-9*dt));
        const leader=e===a.lead;
        const blocked=e.ranged?!this.line(e):a.coverBetween(e.pos,p.pos);
        if(leader&&e.ready===0&&a.turnDelay<=0&&e.seen>=.18&&distance<=m.range&&
            !blocked&&a.time>=this.quietUntil&&!a.arrows.some(o=>!o.friendly)){
          this.commit(e);phase=e.ranged?'bow':'wind';
        }else{
          e.waiting+=dt;
          let goal;
          if(e.ranged)goal=blocked||distance<3.3||!seen||distance>m.range?this.lane(e):e.pos;
          else if(leader&&(seen||distance>5.5))goal=p.pos;
          else goal=this.flank(e,seen);
          const space=a.world.space;
          // At a narrow corner the next link can still be blocked when the
          // graph considers us close to a node. Finish the approach first.
          let next=goal;
          if(a.level&&!space.canWalk(e.pos,goal)){
            const wp=e.waypoint;
            next=wp&&dist(e.pos,wp)>.025&&space.canWalk(e.pos,wp)?wp:space.steer(e.pos,goal);
          }
          e.waypoint=next!==goal&&next!==e.pos?next:null;
          const d=dist(e.pos,next),stop=next!==goal?.018:goal===p.pos?1.24:.18;
          if(d>stop){
            const speed=Math.min(e.speed,d*(e.waypoint?6.4:3.35));
            vx=(next.x-e.pos.x)/d*speed;vz=(next.z-e.pos.z)/d*speed;
          }
        }
      }
      return {phase,drive,vx,vz};
    }
    hit(e,attack,amount,point){
      const a=this.a,p=a.player;
      const front=Math.abs(angleNear(e.yaw,faceDirection(e.pos,p.pos)))<1.48;
      const braced=e.type==='shade'&&e.mode==='wind'&&front;
      const interrupt=attack==='arrow'&&e.ranged&&e.mode==='wind';
      const cracks=braced&&(attack==='ring'||['heavy','poleHeavy'].includes(attack?.move?.id));
      const glance=braced&&!cracks;
      const id=glance?'glance':interrupt?'interrupt':attack==='arrow'?'pierce':
        attack==='ring'?(amount>=80?'riposte':amount>=54?'break':'finish'):attack?.move?.reaction||'cut';
      const response=responses[id];
      const exposed=e.exposed&&e.mode==='rest';
      // A harbor guard's plate holds through light cuts while he swings.
      const plate=e.armor&&e.mode==='wind'&&!attack?.heavy&&!['finish','riposte','break'].includes(id)&&attack!=='ring';
      if(glance)amount=Math.min(4,amount);
      else if(exposed)amount=Math.round(amount*1.5);
      else if(cracks)amount+=4;
      const effect=glance?'glance':interrupt?'interrupt':cracks?'breakBrace':exposed?'punish':'contact';
      this.event(effect,e,{move:attack?.move?.id||'arrow',number:attack?.number,hp:Math.max(0,e.hp-amount),
        age:attack?.t,point:point?.toArray(),reaction:id,amount});
      if(glance)this.hint(a.kit==='ring'?'Braced · K throws through the guard':'Braced · K breaks the guard',1.1);
      if(interrupt)this.hint('Bow interrupted',1);
      if(cracks)this.hint('Guard broken',.72);
      if(plate)this.hint('Plate holds · K breaks his swing',1.1);
      if(!glance&&!plate){
        const committed=e.mode==='wind'||e.mode==='strike';
        if(committed)a.turnDelay=Math.max(a.turnDelay,.26);
        e.stagger=response.stagger;
        // A runner stays punishable through the whole stumble.
        if(!exposed){e.mode='seek';e.ready=Math.max(e.ready,response.stagger+.16);}
      }
      return {amount,response,glance};
    }
    hint(line,seconds){
      this.advice={line,until:this.a.time+seconds};
    }
    contact(kind,source,blocked,parry=false){
      const a=this.a,p=a.player,arc=kind==='projectile'?'arrow':kind==='wave'?'surge':source.move?.reaction||'arc';
      const teacher=source===a.hall?.captain;
      const id=parry?'deflect':blocked?'block':arc,r=responses[id];
      this.quietUntil=a.time+(this.story?.78:.57);
      a.hitStop=Math.max(a.hitStop,r.pause);
      a.sound(r.sound,source.pos);
      const angle=angleNear(p.yaw,faceDirection(p.pos,source.pos));
      const direction=Math.abs(angle)>2.36?'behind':Math.abs(angle)<.68?'ahead':angle>0?'left':'right';
      this.event(id,source,{attack:arc,direction,action:p.action.kind,age:+(a.time-(p.action.start??0)).toFixed(4)});
      if(parry){
        a.shake=Math.max(a.shake,.5);
        if(arc==='surge'){
          // He cannot be thrown back, but his wave can. The iron stays open longer.
          const o=a.opening;
          if(o&&!o.used)o.until+=this.story?1.1:.8;
          this.hint(o&&!o.used?'Surge turned · Shoot the open clasp':'Surge turned',1.2);
          return;
        }
        this.riposte={e:source,until:a.time+(teacher?this.story?2.1:1.4:this.counterTime)};
        if(!teacher)this.hint(a.kit==='ring'?'Deflected · J throws an empowered ring':'Deflected · J to riposte',this.counterTime);
        source.exposed=false;source.restDuration=source.ready;source.stroke=null;
        return;
      }
      // A held guard absorbs only part of the damage. Attribute that hit
      // even when advice is off, without replacing an active combat cue.
      const attack=arc==='arc'?blows.arc[source.type]||'Blow':blows[arc];
      const origin=direction==='left'||direction==='right'?'the '+direction:direction;
      this.lastHit=attack+' from '+origin;
      this.lastResponse=arc==='surge'?'Press Space or Shift as the ring reaches you, or meet it with Q':arc==='arrow'?'Take cover':arc==='rush'?'Step aside as the shoulder drops':'Face the blade and tap Q just before impact';
      if(blocked){
        this.lastHit+=' · Guard only reduced the damage';
      }else{
        this.buffer=this.riposte=null;
        const why=p.action.kind==='guard'?'Guard faced away':p.action.kind==='melee'?'Caught during the cut':
          arc==='surge'?'Caught by the surge':arc==='rush'?'In the runner’s lane':arc==='arrow'?'In the archer’s line':'Inside the swing';
        const response=arc==='surge'?'Jump or dodge the ring':arc==='arrow'?'Take cover or guard':arc==='rush'?'Step aside as the shoulder drops':'Face the blade and tap Q';
        if(!teacher)this.hint(why+' · '+direction+' · '+response,1.86);
        if(p.action.kind==='guard'||p.action.kind==='melee')this.lastHit+=' · '+why;
      }
    }
    timeline(){
      const a=this.a,action=a.player.action;
      const rows=[];
      const add=(label,m,time)=>{
        if(!m){rows.push(label);return;}
        const [open,close]=m.active,frees=Math.min(...Object.values(m.cancel||{}),Infinity);
        const bar=Array.from({length:26},(_,i)=>{
          const t=i*m.end/26;
          return i===Math.min(25,Math.floor(time/m.end*26))?'│':t<open?'·':t<close?'█':t<frees?'─':'╌';
        }).join('');
        rows.push(label.padEnd(14)+' '+bar+'  '+(time*1000).toFixed(0)+' ms  '+(time<open?'wind':time<close?'active':time<frees?'recover':'cancel'));
      };
      add('Arun '+(action.move?.id||action.kind),action.move,action.t);
      for(const e of a.foes)if(e.hp>0){
        const time=e.mode==='rest'?e.move.end-e.ready:e.elapsed;
        add(e.type+' '+e.uid+(e.mode==='seek'?' · '+(e.stagger?'hit':'seek'):''),e.mode==='seek'?null:e.move,time);
      }
      const events=this.log.slice(-3).map(r=>r.step+' '+r.who+' '+r.kind);
      return ['T   COMBAT    #'+this.step+'   seed '+this.seed+'   '+(this.buffer?.code||'')+'   · wind  █ active  ─ recovery  ╌ cancel',
        ...rows,...events].join('\n');
    }
  }
  A.combat={Controller:CombatController,arsenal,moves:attackRows,PARRY,LEAD,ASSIST,
    faceDirection,dist,angleNear,rotate,easing,clipTime,profile,commands};
  A.gateMoves=attackRows;
})();
