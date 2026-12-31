(() => {
  'use strict';
  const A=window.Astra3D;
  if(!A) return;
  const {T,v,mat,mesh,clamp,damp}=A;
  const TAU=Math.PI*2;
  const BOW={minimum:.22,release:.07,recovery:.38,gravity:7.8,zero:16};
  // Only these actions accept a fresh combat command. Timed actions must finish
  // or be interrupted by a hit. Guard and draw never resume from a held key.
  const COMMANDS={
    idle:['guard','draw','melee','dodge'],
    guard:['draw','melee','dodge'],
    draw:['guard','melee','dodge']
  };
  const ENEMIES={
    shade:{name:'Drowned armor',hp:48,speed:3.0,range:1.75,wind:.57,damage:13},
    runner:{name:'Tide runner',hp:35,speed:4.1,range:1.58,wind:.44,damage:11},
    archer:{name:'Gate archer',hp:40,speed:2.65,range:7.9,wind:.82,damage:12,ranged:true},
    ward:{name:'Harbor guard',hp:66,speed:2.75,range:2.0,wind:.74,damage:15,armor:true},
    paper:{name:'Paper soldier',hp:33,speed:3.23,range:1.46,wind:.49,damage:10},
    tomoe:{name:'Captain Tomoe',hp:168,speed:3.45,range:2.65,wind:.73,damage:18,armor:true},
    oni:{name:'Kurogane',hp:170,speed:2.4,range:5.15,wind:1.04,damage:22}
  };
  // Cause and answer for the defeat menu, worded for ControlsMap.prompt.
  const HARMS={
    hazard:['Burned by the deck fire','Go around the flames or press Space to clear them'],
    wave:['Caught by Kurogane’s surge','Press Space or Shift as the ring reaches you'],
    projectile:['Struck by an arrow','Break the line of sight or face the archer and hold Q'],
    melee:['Cut down','Face the attacker and tap Q just before impact']
  };
  const MELEE={
    sword:{light:22,heavy:37,reach:2.46,delay:.14,recover:.26},
    naginata:{light:25,heavy:45,reach:3.13,delay:.16,recover:.28},
    ring:{light:19,heavy:32,reach:6.3,delay:.15,recover:.31}
  };
  const arrowGeometry=(()=>{
    const pos=[],norm=[],colors=[];
    const part=(g,tint)=>{
      const c=new T.Color(tint),geo=g.toNonIndexed();
      pos.push(...geo.attributes.position.array);norm.push(...geo.attributes.normal.array);
      for(let i=0;i<geo.attributes.position.count;i++)colors.push(c.r,c.g,c.b);
      geo.dispose();g.dispose();
    };
    part(new T.CylinderGeometry(.013,.016,.72,6).rotateX(-Math.PI/2),0xb89367);
    part(new T.ConeGeometry(.047,.135,4).rotateX(-Math.PI/2).translate(0,0,-.41),0xc7c4af);
    for(let i=0;i<3;i++)part(new T.SphereGeometry(1,6,4).scale(.012,.043,.10).translate(0,.029,.26).rotateZ(i*TAU/3),0xe9c497);
    const g=new T.BufferGeometry();
    for(const [label,data] of [['position',pos],['normal',norm],['color',colors]])g.setAttribute(label,new T.Float32BufferAttribute(data,3));
    return g;
  })();
  const shaftMaterial=new T.MeshStandardMaterial({vertexColors:true,metalness:.18,roughness:.58});
  const thrownRing=new T.TorusGeometry(.183,.029,7,30);
  const forwardAxis=v(0,0,-1);
  const ringGeo=new T.RingGeometry(.88,1,40);
  const tones=new Map();
  const bladeReach={sword:1.24,naginata:1.36,oni:1.26};
  function sweepHits(first,last,point,radius,height){
    // Closest points on the swept hilt-to-tip segment against an upright hurt capsule.
    for(let i=0;i<=3;i++){
      const start=first.base.clone().lerp(last.base,i/3),end=first.tip.clone().lerp(last.tip,i/3);
      const dx=end.x-start.x,dz=end.z-start.z;
      const u=clamp(((point.x-start.x)*dx+(point.z-start.z)*dz)/(dx*dx+dz*dz+.00001),0,1);
      const y=start.y+(end.y-start.y)*u;
      if(y>point.y-.05&&y<point.y+height&&Math.hypot(start.x+u*dx-point.x,start.z+u*dz-point.z)<radius)
        return v(start.x+dx*u,y,start.z+dz*u);
    }
    return null;
  }
  const targetPositions=[
    [0,-2.1],[-4.8,-8.5],[4.5,-13]
  ];
  const faceDirection=(a,b)=>Math.atan2(-(b.x-a.x),-(b.z-a.z));
  const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
  const angleNear=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
  const rotate=(a,b,k)=>a+angleNear(a,b)*k;
  // Entry in [0,1] along this substep. The radial and vertical intervals
  // must overlap at the same instant, including for a descending shaft.
  function cylinderEntry(from,d,c,r,base,top){
    let lo=0,hi=1;
    const x=from.x-c.x,z=from.z-c.z;
    const a=d.x*d.x+d.z*d.z,b=x*d.x+z*d.z,k=x*x+z*z-r*r;
    if(a<1e-12){if(k>0)return Infinity;}
    else{
      const disc=b*b-a*k;
      if(disc<0)return Infinity;
      const root=Math.sqrt(disc);
      lo=Math.max(lo,(-b-root)/a);hi=Math.min(hi,(-b+root)/a);
    }
    if(Math.abs(d.y)<1e-9){
      if(from.y<base||from.y>top)return Infinity;
    }else{
      const t0=(base-from.y)/d.y,t1=(top-from.y)/d.y;
      lo=Math.max(lo,Math.min(t0,t1));hi=Math.min(hi,Math.max(t0,t1));
    }
    return lo<=hi?lo:Infinity;
  }
  function sphereEntry(from,d,center,r){
    const offset=from.clone().sub(center),b=offset.dot(d),a=d.lengthSq(),k=offset.lengthSq()-r*r;
    if(k<=0)return 0;
    const disc=b*b-a*k;
    if(disc<0||a<1e-12)return Infinity;
    const t=(-b-Math.sqrt(disc))/a;
    return t>=0&&t<=1?t:Infinity;
  }

  // The simulation advances to the upper endpoint of each display interval.
  // Presentation blends the enclosing pair, then restores the simulation pose.
  const STEP=1/60,MAX_STEPS=6;
  class PoseBuffer {
    constructor(){
      this.cache=new WeakMap();
      this.tracks=[];
    }
    save(object){
      let t=this.cache.get(object);
      if(!t){
        t={object,p:v(),q:new T.Quaternion(),end:v(),rotation:new T.Quaternion(),
          angles:object.isGroup?new T.Euler():null};
        this.cache.set(object,t);
      }
      t.p.copy(object.position);t.q.copy(object.quaternion);
      this.tracks.push(t);
    }
    snapshot(arena){
      this.tracks.length=0;
      this.previousZoom=arena.world.camera.zoom;
      this.save(arena.world.camera);
      if(arena.hall?.witness)for(const part of arena.hall.witness.model.transforms)this.save(part);
      for(const actor of [arena.player,...arena.foes]){
        if(actor.model.root.visible)for(const part of actor.model.transforms)this.save(part);
      }
      for(const arrow of arena.arrows)this.save(arrow.mesh);
    }
    blend(alpha,world){
      this.endZoom=world.camera.zoom;
      this.lens(world,this.previousZoom+(this.endZoom-this.previousZoom)*alpha);
      for(const {object,p,q,end,rotation,angles} of this.tracks){
        angles?.copy(object.rotation);
        end.copy(object.position);rotation.copy(object.quaternion);
        object.position.lerpVectors(p,end,alpha);
        object.quaternion.copy(q).slerp(rotation,alpha);
      }
    }
    lens(world,zoom){
      if(Math.abs(world.camera.zoom-zoom)<1e-9)return;
      for(const camera of [world.camera,world.reflectCamera]){
        camera.zoom=zoom;camera.updateProjectionMatrix();
      }
    }
    restore(world){
      this.lens(world,this.endZoom);
      for(const {object,end,rotation,angles} of this.tracks){
        object.position.copy(end);
        // Group pivots animate individual Euler axes. Quaternion round-trips
        // can introduce equivalent X/Z half-turns that break the next yaw.
        if(angles)object.rotation.copy(angles);
        else object.quaternion.copy(rotation);
      }
    }
  }
  // Chapter I. Seconds in simulation time and metres of constrained root travel.
  // 'active' is a half-open interval. Each row owns its tracking, sounds, cancel
  // opportunities and response. The old encounters retain their original timings.
  const attackRows={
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
    shade:{active:[.69,.974],end:1.83,track:.36,travel:.44,range:1.84,damage:13,
      reaction:'arc',sounds:[[0,'brace'],[.625,'finishSwing']],story:{delay:.19,rest:.16}},
    runner:{active:[.65,1.06],end:2.08,track:.25,travel:2.83,range:4.22,damage:11,
      reaction:'rush',sounds:[[0,'scuff'],[.46,'rush']],story:{delay:.2,rest:.25}},
    archer:{active:[1.04,1.20],end:2.16,track:.71,travel:0,range:10.4,damage:12,
      reaction:'arrow',sounds:[[0,'bend'],[.71,'drawCreak']],story:{delay:.26,rest:.18}}
  };
  const responses={
    cut:{pause:.025,stagger:.12,kick:2.35,sound:'hit'},finish:{pause:.052,stagger:.43,kick:5.2,sound:'heavy'},
    break:{pause:.063,stagger:.58,kick:5.5,sound:'crack'},riposte:{pause:.071,stagger:.63,kick:5.9,sound:'counterHit'},
    glance:{pause:.012,stagger:0,kick:.52,sound:'glance'},pierce:{pause:.018,stagger:.19,kick:2,sound:'hit'},
    interrupt:{pause:.041,stagger:.69,kick:3.3,sound:'snap'},
    arc:{pause:.047,sound:'hurt'},rush:{pause:.034,sound:'rushHit'},arrow:{pause:.022,sound:'shaftHit'},
    block:{pause:.025,sound:'guard'},deflect:{pause:.068,sound:'parry'}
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
  class GateCombat{
    constructor(a){
      this.a=a;this.seed=(a.settings.combatSeed??90741)>>>0;
      this.bufferTicks=clamp(Math.round((a.settings.combatBufferMs??100)*.06),0,10);
      this.random=A.rng(this.seed);this.fx=A.rng(this.seed^0xb47);
      this.step=0;this.serial=0;this.sequence=0;this.log=[];this.reset();
    }
    get story(){return this.a.settings.difficulty==='story';}
    reset(){
      this.buffer=this.riposte=this.advice=this.lastHit=this.lastResponse=null;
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
      const target=this.riposte?.e;
      const counter=!heavy&&target&&target.hp>0&&this.riposte.until>=a.time&&dist(p.pos,target.pos)<3.06&&
        (!a.lock||a.lockedEnemy===target)&&!a.coverBetween(p.pos,target.pos);
      if(counter){aim=target;p.yaw=faceDirection(p.pos,target.pos);}
      this.riposte=null;
      p.combo=!heavy&&!counter&&p.comboClock>0?(p.combo+1)%3:0;
      p.comboClock=heavy||counter||p.combo===2?0:.81;
      const move=profile(counter?'riposte':heavy?'heavy':'light'+(p.combo+1),this.story);
      const [hitAt,close]=move.active;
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
        const site=a.world.space.stand(p.x-r*Math.sin(angle),p.z-r*Math.cos(angle),.42);
        if(!site||!this.line(e,site.clone().add(v(0,1.47,0))))continue;
        const cost=site.distanceTo(e.pos)+Math.abs(angleNear(a.yaw,angle))*2+Math.abs(r-6.4)*.23;
        if(cost<score){score=cost;lane=site;}
      }
      e.laneUntil=a.time+.36;
      return e.lane=lane||p;
    }
    commit(e){
      const m=e.move;
      this.advice=null;
      e.mode='wind';e.elapsed=0;e.nextSound=0;e.duration=e.timer=m.active[0];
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
        const q=a.world.space.stand(p.x-Math.sin(yaw)*radius,p.z-Math.cos(yaw)*radius,.44);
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
      const cracks=braced&&attack?.move?.id==='heavy';
      const glance=braced&&!cracks;
      const id=glance?'glance':interrupt?'interrupt':attack==='arrow'?'pierce':attack?.move?.reaction||'cut';
      const response=responses[id];
      const exposed=e.exposed&&e.mode==='rest';
      if(glance)amount=Math.min(4,amount);
      else if(exposed)amount=Math.round(amount*1.5);
      else if(cracks)amount+=4;
      const effect=glance?'glance':interrupt?'interrupt':cracks?'breakBrace':exposed?'punish':'contact';
      this.event(effect,e,{move:attack?.move?.id||'arrow',number:attack?.number,hp:Math.max(0,e.hp-amount),
        age:attack?.t,point:point?.toArray(),reaction:id,amount});
      if(glance)this.hint('Braced · K breaks the guard',1.1);
      if(interrupt)this.hint('Bow interrupted',1);
      if(cracks)this.hint('Guard broken',.72);
      if(!glance){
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
      const a=this.a,p=a.player,arc=kind==='projectile'?'arrow':source.move.reaction;
      const id=parry?'deflect':blocked?'block':arc,r=responses[id];
      this.quietUntil=a.time+(this.story?.78:.57);
      a.hitStop=Math.max(a.hitStop,r.pause);
      a.sound(r.sound,source.pos);
      const angle=angleNear(p.yaw,faceDirection(p.pos,source.pos));
      const direction=Math.abs(angle)>2.36?'behind':Math.abs(angle)<.68?'ahead':angle>0?'left':'right';
      this.event(id,source,{attack:arc,direction,action:p.action.kind,age:+(a.time-(p.action.start??0)).toFixed(4)});
      if(parry){
        this.riposte={e:source,until:a.time+(this.story?1.09:.77)};
        this.hint('Deflected · J to riposte',this.story?1.09:.77);
        source.exposed=false;source.restDuration=source.ready;source.stroke=null;
        return;
      }
      // A held guard absorbs only part of the damage. Attribute that hit
      // even when advice is off, without replacing an active combat cue.
      const attack=arc==='rush'?'Runner’s rush':arc==='arrow'?'Archer’s arrow':'Shade’s swing';
      const origin=direction==='left'||direction==='right'?'the '+direction:direction;
      this.lastHit=attack+' from '+origin;
      this.lastResponse=arc==='arrow'?'Take cover':arc==='rush'?'Step aside as the shoulder drops':'Face the blade and tap Q just before impact';
      if(blocked){
        this.lastHit+=' · Guard only reduced the damage';
      }else{
        this.buffer=this.riposte=null;
        const why=p.action.kind==='guard'?'Guard faced away':p.action.kind==='melee'?'Caught during the cut':
          arc==='rush'?'In the runner’s lane':arc==='arrow'?'In the archer’s line':'Inside the swing';
        const response=arc==='arrow'?'Take cover or guard':arc==='rush'?'Step aside as the shoulder drops':'Face the blade and tap Q';
        this.hint(why+' · '+direction+' · '+response,1.86);
        if(p.action.kind==='guard'||p.action.kind==='melee')this.lastHit+=' · '+why;
      }
    }
    timeline(){
      const a=this.a,action=a.player.action;
      const rows=[];
      const add=(label,m,time)=>{
        if(!m){rows.push(label);return;}
        const [open,close]=m.active;
        const bar=Array.from({length:26},(_,i)=>{
          const t=i*m.end/26;
          return i===Math.min(25,Math.floor(time/m.end*26))?'│':t<open?'·':t<close?'█':'─';
        }).join('');
        rows.push(label.padEnd(14)+' '+bar+'  '+(time*1000).toFixed(0)+' ms  '+(time<open?'wind':time<close?'active':'recover'));
      };
      add('Arun '+(action.move?.id||action.kind),action.move,action.t);
      for(const e of a.foes)if(e.hp>0){
        const time=e.mode==='rest'?e.move.end-e.ready:e.elapsed;
        add(e.type+' '+e.uid+(e.mode==='seek'?' · '+(e.stagger?'hit':'seek'):''),e.mode==='seek'?null:e.move,time);
      }
      const events=this.log.slice(-3).map(r=>r.step+' '+r.who+' '+r.kind);
      return ['T   COMBAT    #'+this.step+'   seed '+this.seed+'   '+(this.buffer?.code||'')+'   · wind  █ active  ─ recovery',
        ...rows,...events].join('\n');
    }
  }
  A.gateMoves=attackRows;
  // Deck fire: scorched planks, layered flame cards and embers in three draws,
  // with one light at the nearest blaze. The bright rim is the exact burn radius.
  function buildFire(world,hazards){
    const rand=A.rng(9127),clock={value:0},root=new T.Group();root.name='Deck fire';
    const blend={transparent:true,depthWrite:false,blending:T.CustomBlending,blendSrc:T.OneFactor,
      blendDst:T.OneMinusSrcAlphaFactor,toneMapped:false,uniforms:{time:clock}};
    const shown='\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
    const noise=`float hash(vec2 p){return fract(sin(dot(p,vec2(41.7,271.9)))*43758.64);}
      float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);}`;
    const make=(data,index)=>{
      const g=new T.BufferGeometry();
      for(const [name,[size,list]] of Object.entries(data))g.setAttribute(name,new T.Float32BufferAttribute(list,size));
      if(index)g.setIndex(index);
      return g;
    };
    const add=(o,order)=>{o.frustumCulled=false;o.renderOrder=order;root.add(o);return o;};
    // Planks.
    const at=[],local=[],plan=[];
    hazards.forEach(({pos,rad},h)=>{
      const n=h*4,r=rad*1.5;
      for(const [i,j] of [[-1,-1],[1,-1],[1,1],[-1,1]]){at.push(pos.x+i*r,pos.y+.03,pos.z+j*r);local.push(i*1.5,j*1.5,h*3.1);}
      plan.push(n,n+2,n+1,n,n+3,n+2);
    });
    add(new T.Mesh(make({position:[3,at],local:[3,local]},plan),new T.ShaderMaterial({...blend,
      vertexShader:'attribute vec3 local;varying vec3 q;void main(){q=local;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}',
      fragmentShader:`uniform float time;varying vec3 q;${noise}
      void main(){
        float r=length(q.xy),n=noise(q.xy*3.1+q.z)*.6+noise(q.xy*8.3-q.z)*.4;
        float char=(1.-smoothstep(.72,1.42,r+(n-.5)*.42))*.86;
        float seam=smoothstep(.055,.0,abs(fract(q.x*2.7)-.5)-.02);
        float vein=smoothstep(.075,.0,abs(noise(q.xy*5.3+q.z*4.)-.5));
        float heat=(1.-smoothstep(.3,1.05,r))*(.55+.45*noise(q.xy*2.+vec2(time*.7,q.z)));
        float rim=smoothstep(.075,.0,abs(r-.98))*(.52+.3*noise(vec2(atan(q.y,q.x)*4.,time*1.3+q.z)));
        vec3 glow=vec3(3.,.42,.04)*max(vein*.75,seam*.5)*heat+vec3(2.1,.46,.07)*rim;
        gl_FragColor=vec4(vec3(.006,.004,.003)*char+glow,max(char,rim*.6));${shown}
      }`})),2);
    // Flames.
    const base=[],card=[],size=[],faces=[];
    for(const {pos,rad} of hazards)for(let i=0;i<15;i++){
      const inner=i<6,a=i*2.4+rand()*.5,d=rad*(inner?.12+.2*rand():.5+.3*rand()),n=base.length/3;
      const w=inner?.58+.18*rand():.42+.16*rand(),h=inner?.88+.32*rand():.42+.3*rand(),seed=rand();
      for(const [x,y] of [[-1,0],[1,0],[1,1],[-1,1]]){
        base.push(pos.x+Math.sin(a)*d,pos.y+.02,pos.z+Math.cos(a)*d);card.push(x,y,seed);size.push(w,h);
      }
      faces.push(n,n+1,n+2,n,n+2,n+3);
    }
    add(new T.Mesh(make({position:[3,base],card:[3,card],size:[2,size]},faces),new T.ShaderMaterial({...blend,side:T.DoubleSide,
      vertexShader:`attribute vec3 card;attribute vec2 size;varying vec3 q;varying float away;
      void main(){
        q=card;vec3 side=normalize(vec3(viewMatrix[0][0],0.,viewMatrix[2][0]));
        vec4 p=viewMatrix*vec4(position+side*card.x*size.x+vec3(0.,card.y*size.y,0.),1.);
        away=-p.z;gl_Position=projectionMatrix*p;
      }`,
      fragmentShader:`uniform float time;varying vec3 q;varying float away;${noise}
      void main(){
        float t=time*(1.+.3*q.z),y=q.y;
        float sway=(noise(vec2(q.z*31.,y*1.4-t*1.3))-.5)*1.1*y;
        float n=noise(vec2(q.x*1.8+q.z*17.,y*2.4-t*2.5))*.6+noise(vec2(q.x*4.2-q.z*7.,y*5.2-t*4.3))*.4;
        float width=mix(.92,.05,pow(y,.8))*(.7+.65*n);
        float heat=1.-abs(q.x+sway)/width-y*.42+(n-.5)*.95;
        float a=smoothstep(.02,.4,heat)*(1.-smoothstep(.86,1.,y))*smoothstep(0.,.07,y)*smoothstep(.6,1.7,away);
        vec3 c=mix(vec3(1.0,.055,.006),vec3(3.0,.56,.04),smoothstep(.12,.5,heat));
        c=mix(c,vec3(5.2,2.3,.48),smoothstep(.5,1.,heat));
        gl_FragColor=vec4(c*a,a*.62);${shown}
      }`})),4);
    // Embers.
    const spark=[],life=[];
    for(const {pos,rad} of hazards)for(let i=0;i<16;i++){
      const a=rand()*TAU,d=rad*Math.sqrt(rand())*.8;
      spark.push(pos.x+Math.sin(a)*d,pos.y+.1,pos.z+Math.cos(a)*d);life.push(rand(),.35+rand()*.4,rand()*TAU);
    }
    add(new T.Points(make({position:[3,spark],life:[3,life]}),new T.ShaderMaterial({...blend,
      vertexShader:`uniform float time;attribute vec3 life;varying float k;
      void main(){
        k=fract(life.x+time*life.y);vec3 p=position;
        p.x+=k*.5+.16*sin(k*7.+life.z);p.z+=.16*cos(k*6.+life.z);p.y+=2.3*k;
        vec4 q=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*q;gl_PointSize=clamp(26./max(.5,-q.z),1.5,7.);
      }`,
      fragmentShader:`varying float k;void main(){
        float a=smoothstep(.5,.12,length(gl_PointCoord-.5))*smoothstep(0.,.08,k)*(1.-k);
        gl_FragColor=vec4(mix(vec3(6.,2.8,.6),vec3(3.2,.26,.02),k)*a,a*.25);${shown}}`})),5);
    let light=null;
    if(world.quality!=='performance'){
      light=new T.PointLight(0xff7a2a,0,8.5,2);
      light.position.copy(hazards[0].pos).y+=.95;root.add(light);
    }
    world.dynamic.add(root);
    return {root,light,step(time,hero,dt){
      const t=world.reduced?time*.3:time;clock.value=t;
      if(!light)return;
      const near=hazards.reduce((a,b)=>dist(a.pos,hero)<=dist(b.pos,hero)?a:b).pos,p=light.position,k=1-Math.exp(-3.2*dt);
      p.x+=(near.x-p.x)*k;p.z+=(near.z-p.z)*k;
      const away=Math.hypot(near.x-p.x,near.z-p.z);
      light.intensity=AstraLight.bulb(1.55,8.5)*Math.max(.25,1-away*.16)*(1+(world.reduced?0:.13*Math.sin(t*11.3)+.09*Math.sin(t*17.9+1.)));
    }};
  }
  // Every spark, mote and puff shares one buffer and one draw. Quads stretch
  // along their own flight. Appearance only: nothing here is read by the fight.
  const MOTES=420;
  const kinds={spark:[.017,.034,3.4,9.5,1,.85],spirit:[.05,.075,.9,-1.0,.25,2.2],dust:[.09,.10,.75,.4,0,2.6],
    paper:[.034,.06,1.5,2.4,.35,2.0],drop:[.02,.05,2.2,8.5,.8,.7]};
  class Motes {
    constructor(world){
      const g=this.geometry=new T.BufferGeometry(),n=MOTES;
      const add=(name,size)=>{const a=new T.BufferAttribute(new Float32Array(n*4*size),size);a.setUsage(T.DynamicDrawUsage);g.setAttribute(name,a);return a.array;};
      this.position=add('position',3);this.flight=add('flight',3);this.tint=add('tint',4);this.form=add('form',3);
      const corner=new Float32Array(n*8),index=new Uint16Array(n*6);
      for(let i=0;i<n;i++){
        corner.set([-1,-1,1,-1,1,1,-1,1],i*8);index.set([0,1,2,0,2,3].map(k=>k+i*4),i*6);
      }
      g.setAttribute('corner',new T.BufferAttribute(corner,2));g.setIndex(new T.BufferAttribute(index,1));
      this.mesh=new T.Mesh(g,new T.ShaderMaterial({transparent:true,depthWrite:false,toneMapped:false,side:T.DoubleSide,
        blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,
        vertexShader:`attribute vec3 flight,form;attribute vec4 tint;attribute vec2 corner;varying vec2 q;varying vec4 c;varying float soft;
        void main(){
          vec4 p=viewMatrix*vec4(position,1.);vec2 f=(viewMatrix*vec4(flight,0.)).xy;
          float s=length(f);vec2 u=s>.01?f/s:vec2(0.,1.);
          p.xy+=u*corner.y*(form.x+s*form.y)+vec2(-u.y,u.x)*corner.x*form.x;
          q=corner;c=tint;soft=form.z;gl_Position=projectionMatrix*p;
        }`,
        fragmentShader:`varying vec2 q;varying vec4 c;varying float soft;void main(){
          float d=dot(q,q);if(d>1.)discard;
          float a=c.a*mix(pow(1.-d,.7),(1.-d)*(1.-d),soft);
          vec3 hot=mix(c.rgb,vec3(1.),(1.-soft)*.55*pow(1.-d,3.));
          gl_FragColor=vec4(hot*a*mix(3.2,.75,soft),a*mix(.15,.8,soft));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          }`}));
      this.mesh.name='Sparks and motes';this.mesh.frustumCulled=false;this.mesh.renderOrder=6;
      this.live=[];this.free=[];this.fill();world.dynamic.add(this.mesh);
    }
    add(kind,x,y,z,vx,vy,vz,color,life,size=1){
      if(this.live.length>=MOTES)this.free.push(this.live.shift());
      const m=this.free.pop()||{};
      m.kind=kind;m.x=x;m.y=y;m.z=z;m.vx=vx;m.vy=vy;m.vz=vz;m.r=color.r;m.g=color.g;m.b=color.b;m.life=m.age=life;m.size=size;
      this.live.push(m);
    }
    step(dt,floor){
      let n=0;
      for(const m of this.live){
        m.age-=dt;
        if(m.age<=0){this.free.push(m);continue;}
        const [,,,fall,,drag]=kinds[m.kind],k=Math.exp(-drag*dt);
        m.vx*=k;m.vz*=k;m.vy=m.vy*k-fall*dt;
        m.x+=m.vx*dt;m.y+=m.vy*dt;m.z+=m.vz*dt;
        if(m.kind==='spark'&&m.vy<0&&m.y<floor+.02&&m.y>floor-.25){m.y=floor+.02;m.vy*=-.42;m.vx*=.6;m.vz*=.6;}
        this.live[n++]=m;
      }
      this.live.length=n;this.fill();
    }
    fill(){
      const {position:p,flight:f,tint:t,form:o,live}=this;
      live.forEach((m,i)=>{
        const k=m.age/m.life,[small,,,,stretch]=kinds[m.kind],puff=m.kind==='dust'||m.kind==='spirit';
        const size=small*m.size*(puff?1.6-k:.45+.55*k),a=puff?Math.min(1,(1-k)*6)*k*(m.kind==='dust'?.30:.75):Math.min(1,k*2.2);
        for(let j=0;j<4;j++){
          const q=i*4+j;
          p[q*3]=m.x;p[q*3+1]=m.y;p[q*3+2]=m.z;f[q*3]=m.vx;f[q*3+1]=m.vy;f[q*3+2]=m.vz;
          t[q*4]=m.r;t[q*4+1]=m.g;t[q*4+2]=m.b;t[q*4+3]=a;
          o[q*3]=size;o[q*3+1]=.022*stretch;o[q*3+2]=m.kind==='dust'?1:m.kind==='spirit'?.55:.05;
        }
      });
      this.geometry.setDrawRange(0,live.length*6);
      if(live.length)for(const name of ['position','flight','tint','form'])this.geometry.attributes[name].needsUpdate=true;
    }
  }
  // A beaten fighter falls as thirteen weighted points joined by limb lengths.
  // It starts only after the last blow has been settled. The fight never reads it.
  const FALL_TIME=2.7,MELT=.55,down=v(0,-1,0),upward=v(0,1,0);
  class Fall {
    constructor(arena,e,dir,heavy,contact){
      const model=e.model,rig=model.stageRig,rand=A.rng(7919*(e.uid||arena.stats.kills+1)+31);
      this.a=arena;this.e=e;this.rig=rig;this.age=0;this.rand=rand;this.loose=[];
      model.root.updateMatrixWorld(true);
      const s=this.scale=model.scale||1,at=(o,x=0,y=0,z=0)=>o.localToWorld(v(x,y,z));
      const p=[...rig.thigh,...rig.arm].map(o=>at(o));
      p.push(at(rig.head,0,.14,0),...rig.elbow.map(o=>at(o)),...rig.hand.map(o=>at(o,0,-.05,0)),...rig.shin.map(o=>at(o)),...rig.foot.map(o=>at(o)));
      const size=[.135,.135,.12,.12,.13,.06,.06,.05,.05,.08,.08,.065,.065];
      const foot=e.pos.y,strike=contact?clamp(contact.y-foot,.5,1.7):1.25,power=(heavy?3.0:2.0)*(e.armor?.8:1);
      const side=v(dir.z,0,-dir.x),turn=(e.sideHit||1)*(.5+rand()*.7);
      this.points=p.map((q,i)=>{
        const h=clamp((q.y-foot)/1.5,0,1.15),near=1-Math.min(1,Math.abs(q.y-foot-strike)*.7);
        const vel=dir.clone().multiplyScalar(power*(.12+.85*h+.35*near));
        vel.y=(heavy?1.5:.7)*h;
        // Shoulders turn away from the cut, knees give first.
        if(i===2||i===3)vel.addScaledVector(dir,(i===2?-1:1)*turn);
        if(i===9||i===10)vel.addScaledVector(dir,-.7-rand()*.6);
        vel.addScaledVector(side,(rand()-.5)*.7);
        return {q,last:q.clone(),vel,r:size[i]*s,held:0};
      });
      const len=(a,b)=>p[a].distanceTo(p[b]);
      // Exact lengths for bone, minimum lengths keep joints from folding flat.
      this.rods=[[0,1],[2,3],[0,2],[1,3],[0,3],[1,2],[2,4],[3,4],[2,5],[5,7],[3,6],[6,8],[0,9],[9,11],[1,10],[10,12]].map(([a,b])=>[a,b,len(a,b),0]);
      for(const [a,b,k] of [[2,7,.24],[3,8,.24],[0,11,.36],[1,12,.36],[0,4,.72],[1,4,.72],[9,10,.17],[11,12,.17],[7,0,.17],[8,1,.17],[5,1,.24],[6,0,.24]])this.rods.push([a,b,k*s,1]);
      this.from=new Map([rig.hips,rig.chest,rig.head,...rig.arm,...rig.elbow,...rig.hand,...rig.thigh,...rig.shin,...rig.foot].map(b=>[b,b.quaternion.clone()]));
      this.drop=v();this.floor=p.map(()=>foot);
      const throwOut=(object,reach,spin,lift)=>{
        const c=object.localToWorld(v(0,reach*.4,0)),q=object.getWorldQuaternion(new T.Quaternion());
        model.root.attach(object);
        const vel=dir.clone().multiplyScalar(1.3+rand()*1.6).addScaledVector(side,(rand()-.5)*3.2);vel.y=lift+rand()*1.1;
        this.loose.push({object,c,q,vel,reach,offset:object.getWorldPosition(v()).sub(c).applyQuaternion(q.clone().invert()),
          spin:v(rand()-.5,rand()-.5,rand()-.5).normalize().multiplyScalar(spin),rest:0});
      };
      if(rig.held)throwOut(rig.held,e.kit==='naginata'?1.2:e.kit==='bow'?.5:.95,e.kit==='naginata'?4:7.5,1.6);
      if(rig.crown&&(heavy||strike>1.3||rand()<.6))throwOut(rig.crown,0,6.5,2.5);
    }
    ground(x,z,y){
      const w=this.a.world,slip=w.moored&&x>-6.13&&x<-2.1&&z>-9.05&&z<1.39;
      if(slip)return -1.05;
      const s=w.space.support(x,z);
      return s?s.y:y;
    }
    step(dt){
      if(!(dt>0))return;
      const {points:p,a}=this;this.age+=dt;
      if(this.age<FALL_TIME+.2){
        const mid=v().add(p[0].q).add(p[3].q).multiplyScalar(.5);
        for(const o of p){
          o.vel.y-=11.5*dt;o.vel.multiplyScalar(Math.exp(-.5*dt));
          o.last.copy(o.q);o.q.addScaledVector(o.vel,dt);
        }
        // One probe for the body's centre. A wall stops the whole figure.
        const next=v().add(p[0].q).add(p[3].q).multiplyScalar(.5),reach=next.clone().sub(mid);reach.y=0;
        if(reach.lengthSq()>1e-8){
          const tip=reach.clone().normalize().multiplyScalar(.24).add(next),from=mid.clone();from.y=tip.y=Math.max(mid.y,this.e.pos.y+.5);
          if(a.world.space.trace(from,tip))for(const o of p){o.q.x=o.last.x;o.q.z=o.last.z;}
        }
        for(let k=0;k<9;k++){
          for(const [i,j,len,least] of this.rods){
            const x=p[i].q,y=p[j].q,dx=y.x-x.x,dy=y.y-x.y,dz=y.z-x.z,d=Math.hypot(dx,dy,dz)||.0001;
            if(least&&d>=len)continue;
            const f=(d-len)/d*.5;
            x.x+=dx*f;x.y+=dy*f;x.z+=dz*f;y.x-=dx*f;y.y-=dy*f;y.z-=dz*f;
          }
          p.forEach((o,i)=>{
            if(k===0||k===8)this.floor[i]=this.ground(o.q.x,o.q.z,this.floor[i]);
            const g=this.floor[i]+o.r;
            if(o.q.y<g){
              o.q.y=g;
              o.q.x+=(o.last.x-o.q.x)*.16;o.q.z+=(o.last.z-o.q.z)*.16;
            }
          });
        }
        for(const o of a.world.obstacles)for(const {q} of p){
          const x=q.x-o.x,z=q.z-o.z,d=Math.hypot(x,z),gap=o.radius*.9;
          if(d<gap&&d>.001){q.x+=x/d*(gap-d);q.z+=z/d*(gap-d);}
        }
        for(const o of p){
          const fall=o.vel.y;
          o.vel.copy(o.q).sub(o.last).multiplyScalar(1/dt);
          const speed=o.vel.length();if(speed>9)o.vel.multiplyScalar(9/speed);
          if(!this.landed&&fall<-1.6&&o===p[2]&&o.q.y<this.floor[2]+o.r+.02)this.land(o.q);
        }
        this.place();
      }
      for(const o of this.loose)this.tumble(o,dt);
      if(this.age>FALL_TIME){
        const k=clamp((this.age-FALL_TIME)/MELT,0,1);
        if(!this.melted){this.melted=true;for(const i of [0,3,4,9,12])a.burst(p[i].q,0xc4a1ea,4,.62,.02,'spirit');}
        this.e.model.root.position.y=this.e.pos.y;
        this.rig.body.position.y=this.base-(.42*k*k);
        for(const o of this.loose)o.object.position.y-=dt*.5*k;
        if(k>=1)this.e.model.root.visible=false;
      }
    }
    land(q){
      this.landed=true;
      const wet=this.floor[2]<-1;
      this.a.burst(q,wet?0x82c7ce:0x9caaa8,wet?14:6,wet?.6:.5,.02,wet?'drop':'dust');
      this.a.sound('land',q);
      for(const prop of this.a.world.loose)if(dist(prop.mesh.position,q)<.85)this.a.kickProp(prop,q,2.4);
    }
    // Turn the points back into bone rotations, easing out of the last pose.
    place(){
      const {rig,points:p}=this,k=clamp(this.age/.13,0,1),ease=k*k*(3-2*k);
      rig.body.updateWorldMatrix(true,false);
      const inv=rig.body.matrixWorld.clone().invert();
      this.base??=rig.body.position.y;
      const l=p.map(o=>o.q.clone().applyMatrix4(inv));
      const hip=l[0].clone().add(l[1]).multiplyScalar(.5),neck=l[2].clone().add(l[3]).multiplyScalar(.5);
      const y=neck.clone().sub(hip).normalize(),x=l[1].clone().sub(l[0]).add(l[3]).sub(l[2]);
      x.addScaledVector(y,-x.dot(y)).normalize();
      const z=x.clone().cross(y),frame=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z));
      const set=(b,q)=>{b.quaternion.copy(this.from.get(b)).slerp(q,ease);};
      const start=this.start??=rig.hips.position.clone();
      rig.hips.position.lerpVectors(start,hip.addScaledVector(y,.016).addScaledVector(z,-.015),ease);
      const none=new T.Quaternion(),back=frame.clone().invert();
      set(rig.hips,frame);set(rig.chest,none);
      set(rig.head,new T.Quaternion().setFromUnitVectors(upward,l[4].clone().sub(neck).applyQuaternion(back).normalize()));
      const limb=(a,b,c,from,mid,end)=>{
        const one=new T.Quaternion().setFromUnitVectors(down,l[mid].clone().sub(l[from]).applyQuaternion(back).normalize());
        const two=new T.Quaternion().setFromUnitVectors(down,l[end].clone().sub(l[mid]).applyQuaternion(back).applyQuaternion(one.clone().invert()).normalize());
        set(a,one);set(b,two);set(c,none);
      };
      for(const i of [0,1]){
        limb(rig.arm[i],rig.elbow[i],rig.hand[i],2+i,5+i,7+i);
        limb(rig.thigh[i],rig.shin[i],rig.foot[i],i,9+i,11+i);
      }
    }
    // Swords, spears, bows and hats: spin in the air, bounce, then lie flat.
    tumble(o,dt){
      if(o.rest<1&&this.age<FALL_TIME){
        o.vel.y-=11.5*dt;
        const x=o.c.x,z=o.c.z;o.c.addScaledVector(o.vel,dt);
        const turn=o.spin.length()*dt;
        if(turn>1e-5)o.q.premultiply(new T.Quaternion().setFromAxisAngle(o.spin.clone().normalize(),turn));
        const g=this.ground(o.c.x,o.c.z,this.e.pos.y);
        if(o.vel.x**2+o.vel.z**2>.01){
          const a=v(x,o.c.y+.05,z),b=v(o.c.x,o.c.y+.05,o.c.z);
          if(this.a.world.space.trace(a,b)){o.c.x=x;o.c.z=z;o.vel.x*=-.35;o.vel.z*=-.35;}
        }
        const axis=v(0,1,0).applyQuaternion(o.q),low=o.reach?Math.abs(axis.y)*o.reach*.45+.03:.03+.2*Math.sqrt(Math.max(0,1-axis.y*axis.y))*this.scale;
        if(o.c.y<g+low){
          o.c.y=g+low;
          if(o.vel.y<-1.1&&!o.rang){o.rang=true;this.a.sound(o.reach&&this.e.kit==='sword'?'glance':'wood',o.c);}
          o.vel.y=o.vel.y<-.9?-o.vel.y*.34:0;o.vel.x*=.72;o.vel.z*=.72;o.spin.multiplyScalar(.74);
          // A long thing topples to the ground. A hat settles on its brim or crown.
          const want=o.reach?v(axis.x,0,axis.z):v(0,axis.y<0?-1:1,0);
          if(want.lengthSq()<1e-4)want.set(1,0,0);
          const flat=new T.Quaternion().setFromUnitVectors(axis,want.normalize()).multiply(o.q);
          o.q.slerp(flat,1-Math.exp(-dt*13));
          if(o.vel.length()<.12&&o.spin.length()<.4&&Math.abs(axis.dot(want))>.9995)o.rest+=dt*4;
        }
      }
      const parent=o.object.parent;parent.updateWorldMatrix(true,false);
      const world=o.offset.clone().applyQuaternion(o.q).add(o.c);
      if(this.age<=FALL_TIME){
        o.object.position.copy(parent.worldToLocal(world));
        o.object.quaternion.copy(parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(o.q));
      }
    }
  }
  // A swing leaves one ribbon, curved through its last sampled edges and
  // fading towards the tail. Its length follows the real path of the blade.
  const RIBBON=12,CUTS=4;
  const ribbonShade={vertexShader:'attribute vec2 fade;varying vec2 q;void main(){q=fade;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}',
    fragmentShader:`uniform vec3 color;varying vec2 q;void main(){
      float a=q.x*(.16+.80*smoothstep(.15,.95,q.y)*(1.-smoothstep(.97,1.,q.y))+.6*smoothstep(.86,.97,q.y)*(1.-smoothstep(.98,1.,q.y)));
      gl_FragColor=vec4(mix(color,vec3(1.),.45*smoothstep(.8,1.,q.y))*a*1.5,a*.35);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`};
  function ribbon(color){
    const n=(RIBBON-1)*CUTS+1,g=new T.BufferGeometry(),index=[];
    for(const [name,size] of [['position',3],['fade',2]]){
      const a=new T.BufferAttribute(new Float32Array(n*2*size),size);a.setUsage(T.DynamicDrawUsage);g.setAttribute(name,a);
    }
    for(let i=0;i<n-1;i++){const a=i*2;index.push(a,a+1,a+3,a,a+3,a+2);}
    g.setIndex(index);
    const material=new T.ShaderMaterial({...ribbonShade,uniforms:{color:{value:new T.Color(color)}},transparent:true,depthWrite:false,
      side:T.DoubleSide,toneMapped:false,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor});
    const mesh=new T.Mesh(g,material);mesh.frustumCulled=false;mesh.renderOrder=5;
    return {mesh,material};
  }
  function drawRibbon(fx,time){
    const edges=fx.edges,g=fx.mesh.geometry,at=g.attributes.position.array,fade=g.attributes.fade.array;
    while(edges.length&&time-edges[0].time>fx.span)edges.shift();
    let n=0;
    const mix=(a,b,c,d,t)=>.5*(2*b+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t*t*t);
    for(let i=0;i<edges.length-1;i++){
      const a=edges[Math.max(0,i-1)],b=edges[i],c=edges[i+1],d=edges[Math.min(edges.length-1,i+2)];
      for(let k=0;k<(i===edges.length-2?CUTS+1:CUTS);k++){
        const t=k/CUTS,age=1-(time-(b.time+(c.time-b.time)*t))/fx.span;
        [0,3].forEach((o,s)=>{
          for(let j=0;j<3;j++)at[n*3+j]=mix(a.at[o+j],b.at[o+j],c.at[o+j],d.at[o+j],t);
          fade[n*2]=Math.max(0,age);fade[n*2+1]=s;n++;
        });
      }
    }
    g.setDrawRange(0,Math.max(0,n-2)*3);
    g.attributes.position.needsUpdate=g.attributes.fade.needsUpdate=true;
  }
  class Arena {
    constructor(canvas,hooks){
      this.world=new A.World(canvas);
      // These survive between effects, even when no instance is in the scene.
      this.world.effectResources=[arrowGeometry,shaftMaterial,thrownRing,ringGeo];
      this.hooks=hooks;
      this.frameDue=0;this.frameDelta=0;
      this.keys=new Set();
      this.pending=[];
      this.lookDelta={x:0,y:0};
      this.poses=new PoseBuffer();
      this.active=false;
    }
    enter(node,settings,rig=null,authored=settings.authoredMotion!==false,coast=false,port=null,market=null) {
      this.clear();
      this.rig=rig;
      this.node=node;
      this.settings=settings;
      this.combat=port?new GateCombat(this):null;
      this.world.configure(settings);
      this.world.load(node.stage,settings.greybox,coast,!!port,!!market);
      this.level=this.world.level;
      this.world.setOverlay(!!this.level&&!!settings.showGeometry);
      this.world.reduced=settings.motion;
      this.world.camera.fov=settings.display?.fov??(settings.cameraWide?61:54);
      this.world.camera.updateProjectionMatrix();
      this.world.reflectCamera.fov=this.world.camera.fov;
      this.world.reflectCamera.updateProjectionMatrix();
      this.world.snap=true;
      const gear=AstraStory.inventory(node);
      this.hero=gear.hero;
      this.kit=gear.kit;
      const model=A.fighter(this.world,this.hero,this.kit,this.rig);
      const waves=port?AstraStory.nodes.gateFight.waves:node.waves;
      if(waves)A.prepareArmor?.(this.world,waves);
      if(authored&&node.chapter===1&&this.hero==='Arun'&&this.kit==='sword')A.mountMotion(model,this.world);
      this.player={model,pos:model.root.position,yaw:0,hp:100,focus:node.chapter>=6&&this.hero==='Arun'?35:0,
        vy:0,speed:0,combo:0,comboClock:0,action:{kind:'idle'},inv:0,dodgeCD:0,weapon:this.kit};
      this.player.grounded=true;
      if(this.level)this.player.pos.copy(this.world.space.spawn(...this.level.spawns[node.stage]));
      else this.player.pos.set(0,0,9.3);
      this.player.velocity=v();this.player.impulse=v();this.player.stepDistance=0;
      this.turnDelay=0;this.lockedEnemy=null;
      this.time=0;this.wallTime=0;this.leadTime=0;this.droppedTime=0;
      this.poses.tracks.length=0;
      this.shoulder=1;this.player.moveMode='travel';
      this.formationYaw=0;this.yaw=0;this.pitch=.24;this.shake=0;this.lock=false;
      this.hitStop=0;
      this.hint='';this.extra='';this.toastCooldown=0;
      this.arrows=[];
      this.motes=new Motes(this.world);
      // One idle ribbon keeps the shader linked, so the first swing never waits for it.
      const idle=ribbon(0xffffff).mesh;idle.geometry.setDrawRange(0,0);this.world.dynamic.add(idle);
      this.fire=null;
      this.foes=[];this.markers=[];this.hazards=[];this.effects=[];this.wave=0;this.nextWave=0;
      this.stats={kills:0,parries:0,retries:0};
      this.completeTimer=0;this.finished=false;this.dead=false;this.wind=null;
      this.smokeOpen=false;
      this.waveNotice=0;
      this.opening=null;this.lastHarm=null;
      this.viewportFrames=0;this.frameDue=0;this.frameDelta=0;
      const type=node.task;
      if(node.markers&&!market&&!this.world.tide)node.markers.forEach((label,i)=>{
        const site=this.level?.interactions[i];
        if(site)this.addMarker(label,site.x,site.z).reach=site.reach;
        else this.addMarker(label,...targetPositions[i]);
      });
      if(type==='rope') this.addMarker('Cut the mooring',0,-3.45,'rope');
      if(type==='smoke') this.addMarker('Pass the shutter',0,1.5,'shutter');
      if(type==='tower') {
        this.addMarker('Water tank',-3.2,-2.9,'clasp');
        this.addMarker('Water tank',4.4,-6.7,'clasp');
      }
      if(type==='oni'){
        this.addMarker('First iron clasp',-4.8,-9,'clasp');
        this.addMarker('Second iron clasp',.4,-14.2,'clasp');
        this.addMarker('Third iron clasp',5.1,-8.5,'clasp');
        this.spawn('oni',0,-6.4);
        this.foes[0].ready=.95;
        if(this.world.summit)this.player.pos.copy(this.world.space.spawn(0,5.5));
        else this.player.pos.z=5.5;
      }
      if(type==='runfire'||type==='rescue'){
        this.flames=[[-3.8,6],[3.15,1.45],[-4.85,-3.5],[1.7,-8.3],[6.8,-11.4]];
        for(const [x,z] of this.flames)this.addHazard(x,z,1.24);
        this.fire=buildFire(this.world,this.hazards);
      }
      if(type==='flame'){
        this.player.lamp=100;
        this.windTimer=2.55;
      }
      if(node.waves&&type!=='smoke')this.nextWave=.53;
      this.active=true;
      this.paused=false;
      model.motion?.update({action:this.player.action,grounded:true,speed:0,time:0,dt:0,travel:0});
      if(port)this.port=new A.Port(this,port);
      if(market)this.market=new A.Market(this,market);
      if(node.stage==='hall'&&A.Hall)this.hall=new A.Hall(this,{dist,faceDirection,rotate,angleNear,sweepHits});
      if(this.world.tide)this.tide=new A.Tide(this);
      if(this.world.summit)this.summit=new A.Summit(this);
      this.world.bakeSky();
      this.world.follow(this.player.pos,this.yaw,this.pitch,1);
      // Three only links a material when its first mesh is submitted. The pier
      // canopy is just outside the starting frustum. Clip it in the GPU once
      // during the load draw. Restore normal culling before the first tick.
      const scene=this.world.scene;
      let leaves=null,shaft=null;
      if(node.stage==='fire'&&!scene.userData.canopyPrepared){
        scene.traverse(o=>{
          if(!leaves&&o.frustumCulled&&o.material?.userData?.canopy)leaves=o;
        });
        if(leaves)leaves.frustumCulled=false;
      }
      // Keep a single scene-owned shaft beyond the far plane for the loading
      // draw. Its program survives the first shot and same-area restarts.
      // Every area can hold a bow, so no first arrow links during a fight.
      if(!scene.userData.shaftPrepared){
        shaft=new T.Mesh(arrowGeometry,shaftMaterial);
        shaft.frustumCulled=false;shaft.position.y=10000;scene.add(shaft);
      }
      try{
        this.draw(0);
        if(shaft)scene.userData.shaftPrepared=true;
        if(leaves)scene.userData.canopyPrepared=true;
      }finally{
        if(shaft)shaft.visible=false;
        if(leaves)leaves.frustumCulled=true;
      }
    }
    addMarker(label,x,z,type='marker'){
      const tint=type==='clasp'?0xffdc91:type==='shutter'?0x72f2d7:0xf9c778;
      const obj=A.symbol(this.world,tint,type);
      obj.root.position.set(x,this.world.space.support(x,z).y,z);
      if(type==='shutter'){
        const rail=mat(0x586d67,.32,.63);
        for(let i=0;i<9;i++) mesh(obj.root,'box',rail,-2+i*.5,1.16,0,.10,2.28,.13);
        mesh(obj.root,'box',rail,0,2.35,0,4.3,.19,.17);
      }
      const marker={...obj,label,type,done:false};
      if(this.node.stage==='gate'&&type==='marker'){
        if(this.world.shore)marker.core.visible=marker.stand.visible=false;
        const base=mat(0x837661,.09,.76),bronze=mat(0xb59966,.57,.37);
        mesh(obj.root,'cylinder',base,0,.09,0,1.34,.18,1.34);
        mesh(obj.root,'taper',base,0,.34,0,.7,.4,.7);
        const bowl=new T.LatheGeometry([[.11,0],[.19,.13],[.32,.21],[.34,.25],[.29,.25],[.13,.11]].map(([x,y])=>new T.Vector2(x,y)),26);
        mesh(obj.root,bowl,bronze,0,.52,0,1,1,1);
        marker.lamp=mesh(obj.root,'sphere',mat(0x8e6b3e),0,.74,0,.13,.20,.13);
      }
      this.markers.push(marker);
      return marker;
    }
    addHazard(x,z,rad){
      this.hazards.push({pos:v(x,this.world.space.support(x,z).y,z),rad});
    }
    spawn(type,x,z,quiet=false) {
      const spec=ENEMIES[type];
      const kit=type==='oni'?'oni':type==='tomoe'||type==='ward'?'naginata':type==='archer'?'bow':'sword';
      const model=A.fighter(this.world,type,kit,this.rig,this.foes.length);
      const enemy={...spec,type,max:spec.hp,model,kit,pos:model.root.position,yaw:Math.PI,mode:'seek',
        stagger:0,ready:.65+this.foes.length*.23,count:0,death:0,spawn:1,slot:this.foes.filter(f=>f.hp>0).length,velocity:v(),impulse:v(),waiting:0};
      if(this.combat){
        enemy.move=profile(type,this.combat.story);
        enemy.uid=++this.combat.serial;
        enemy.bias=this.combat.random()*TAU;
        enemy.damage=enemy.move.damage;
      }
      const space=this.world.space;
      if(this.level||space.solids.length){
        const others=[this.player.pos,...this.foes.filter(other=>other.hp>0).map(other=>other.pos)];
        enemy.pos.copy(space.spawn(x,z,others));
      }else enemy.pos.set(x,0,z);
      model.root.rotation.y=enemy.yaw;
      model.pose({time:this.time,weapon:kit});
      this.foes.push(enemy);
      if(!quiet)this.burst(enemy.pos,0xc49ddb,7,.47);
      return enemy;
    }
    spawnWave() {
      const wave=this.node.waves[this.wave++];
      if(!wave)return;
      const centerX=clamp(this.player.pos.x,-4,4);
      const z=clamp(this.player.pos.z-9,-13,2);
      this.formationYaw=faceDirection(this.player.pos,v(centerX,0,z));
      wave.forEach((name,i)=>{
        if(this.level){
          this.spawn(name,...this.level.spawns.waves[this.wave-1][i]);
          return;
        }
        const offset=(i-(wave.length-1)/2)*3.2;
        this.spawn(name,clamp(centerX+offset,-8.75,8.75),z-((i+1)%2)*1.7);
      });
      this.nextWave=0;
      this.waveNotice=1.45;
      this.player.hp=Math.min(100,this.player.hp+(this.wave>1?22:0));
      this.say(this.node.waves.length>1?`Wave ${this.wave} / ${this.node.waves.length}`:'Enemies ahead',1250);
    }
    clear() {
      this.hooks.timeline?.('');
      this.showTimeline=false;this.combat=null;
      this.port?.dispose();this.port=null;
      this.market?.dispose();this.market=null;
      this.tide?.dispose?.();this.tide=null;this.summit=null;
      this.hall?.witness?.model.dispose?.();this.hall=null;
      this.resetKeys();
      this.active=false;
      this.poses.tracks.length=0;
      if(this.rig){
        this.player?.model.dispose?.();
        for(const enemy of this.foes||[])enemy.model.dispose?.();
        this.rig.release();this.rig=null;
        // A paused title screen must not retain the last encounter through
        // targeting, struck sets or projectiles after the leases are gone.
        this.player=this.lead=this.lockedEnemy=null;
        this.foes=[];this.arrows=[];this.effects=[];
      }
      if(!this.world.dynamic)return;
      this.world.clearDynamic();
    }
    resetKeys() {
      if(this.combat)this.combat.buffer=null;
      this.pending.length=0;
      this.resetLook();
      this.keys.clear();
      const a=this.player?.action;
      if(a?.kind==='draw'||a?.kind==='guard')this.setAction('idle');
      if(a?.kind==='melee')a.queued=null;
    }
    setAction(kind,data={}) {
      this.player.action={kind,start:this.time,...data};
      if(kind!=='draw')this.hooks.aim?.(null);
    }
    canStart(kind) {
      return COMMANDS[this.player.action.kind]?.includes(kind)===true;
    }
    get paused(){return !!this._paused;}
    set paused(value){
      if(this._paused===value)return;
      this._paused=value;
      this.leadTime=0;
      if(value)this.resetKeys();
    }
    // DOM events are timestamped and consumed on one simulation boundary.
    // input()/pointer() remain the immediate boundary for replay and tests.
    queueInput(code,down,cancelled=false,at=0){
      if(this.active&&!this.paused)this.pending.push({at,code,down,cancelled});
    }
    resetLook(){this.lookDelta.x=this.lookDelta.y=0;}
    queueLook(dx,dy,at=0){
      if(!this.active||this.paused||!Number.isFinite(dx+dy))return;
      const d=this.lookDelta;
      d.x+=dx;d.y+=dy;
      if(Math.hypot(d.x,d.y)<(this.settings.lookDeadZone??1))return;
      this.pending.push({at,dx:d.x,dy:d.y});
      this.resetLook();
    }
    consume(at){
      while(this.pending.length&&this.pending[0].at<=at+.00001){
        const e=this.pending.shift();
        if(e.code)this.input(e.code,e.down,e.cancelled);
        else this.pointer(e.dx,e.dy);
      }
    }
    pointer(dx,dy) {
      if(!this.active||this.paused||(!dx&&!dy))return;
      const slow=this.player.action.kind==='draw'?(this.settings.aimScale??1):1;
      this.yaw-=dx*.006*(this.settings.lookX??1)*slow;
      this.pitch=clamp(this.pitch+dy*.0047*(this.settings.lookY??1)*slow,.035,.59);
      this.lock=false;this.lockedEnemy=null;
      this.port?.releaseView();
    }
    input(code,down,cancelled=false) {
      if(!this.active||this.paused||this.finished||this.dead||this.hall?.quiet)return;
      const p=this.player;
      if(!down){
        if(!this.keys.delete(code))return;
        if(this.combat?.buffer?.code===code&&(cancelled||code==='KeyL'||code==='KeyQ'))this.combat.buffer=null;
        if(code==='KeyQ'&&p.action.kind==='guard')this.setAction('idle');
        if(code==='KeyL'&&p.action.kind==='draw'){
          if(cancelled)this.setAction('idle');
          else if(this.time-p.action.start>=this.drawThreshold())this.fireBow();
          else if(this.settings.difficulty==='story'&&this.settings.bowTap==='assist')p.action.assisted=true;
          else this.setAction('idle');
        }
        return;
      }
      if(this.keys.has(code))return;
      this.keys.add(code);
      if(this.combat&&code==='KeyT'){
        this.showTimeline=!this.showTimeline;
        this.hooks.timeline?.(this.showTimeline?this.combat.timeline():'');
        return;
      }
      if(this.tide?.beat){
        if(code==='KeyN')this.tide.use(true);
        return;
      }
      if(this.tide&&code==='KeyE'){this.tide.use();return;}
      if(this.summit?.task==='flame'&&code==='KeyE'){this.summit.use();return;}
      if(this.market?.beat){
        if(code==='KeyN'||code==='KeyE')this.market.perform(0,true);
        return;
      }
      if(this.combat&&commands[code]){this.combat.request(code);return;}
      if(this.port&&code==='KeyN'){this.port.skip();return;}
      if(this.port&&code==='KeyE'){this.port.use();return;}
      if(this.market&&code==='KeyE'){this.market.use();return;}
      if(code==='KeyG'&&this.level){
        this.settings.showGeometry=!this.world.overlay?.visible;
        this.world.setOverlay(this.settings.showGeometry);
        this.say(this.settings.showGeometry?'Cyan surfaces · Coral collision · Lime paths · Gold spawns and lamp':'Overlay off',1900);
      }
      else if(code==='KeyJ'||code==='KeyK')this.requestStrike(code==='KeyK');
      else if(code==='KeyL'&&this.hero!=='Mira'&&this.canStart('draw')){
        this.setAction('draw');
      } else if(code==='KeyQ'&&this.canStart('guard'))this.setAction('guard');
      else if(code==='ShiftLeft'||code==='ShiftRight')this.dodge();
      else if(code==='Space'&&p.grounded&&COMMANDS[p.action.kind]){
        p.grounded=false;p.vy=5.75;this.sound('jump');
      }
      else if(code==='KeyE'&&p.action.kind==='idle')this.interact();
      else if(code==='KeyC')this.shoulder*=-1;
      else if(code==='KeyX'){
        const targets=this.foes.filter(e=>e.hp>0&&dist(p.pos,e.pos)<=21);
        if(!targets.length)return;
        const bearing=e=>angleNear(this.yaw,faceDirection(p.pos,e.pos));
        targets.sort((a,b)=>bearing(b)-bearing(a));
        this.lockedEnemy=targets[(targets.indexOf(this.lockedEnemy)+1)%targets.length];
        this.lock=true;
      }else if(code==='KeyF'){
        this.lock=!this.lock;this.lockedEnemy=this.lock?this.target(21,true):null;
        if(!this.lock)this.say('Camera unlocked',650);
      } else if(code==='KeyR'&&p.action.kind==='idle')this.resonate();
    }
    sound(id,source){
      const p=this.player;
      if(!this.active||!p){this.hooks.sound?.(id,0,0);return;}
      const pan=source?clamp(((source.x-p.pos.x)*Math.cos(this.yaw)-(source.z-p.pos.z)*Math.sin(this.yaw))/6,-.85,.85):0;
      this.hooks.sound?.(id,pan,source?dist(p.pos,source):0);
    }
    say(text,ms=1450){this.hooks.toast?.(text,ms);}
    direction() {
      const has=(...keys)=>keys.some(key=>this.keys.has(key));
      const horiz=Number(has('ArrowRight','KeyD'))-Number(has('ArrowLeft','KeyA'));
      const forward=Number(has('ArrowUp','KeyW'))-Number(has('ArrowDown','KeyS'));
      const dir=v(horiz*Math.cos(this.yaw)-forward*Math.sin(this.yaw),0,
        -horiz*Math.sin(this.yaw)-forward*Math.cos(this.yaw));
      if(dir.lengthSq()>.1)dir.normalize();
      return dir;
    }
    dodge() {
      const p=this.player;
      if(p.dodgeCD>0||!this.canStart('dodge'))return;
      let dir=this.direction();
      if(!dir.lengthSq())dir.set(-Math.sin(p.yaw),0,-Math.cos(p.yaw));
      this.setAction('dodge',{dir});
      p.dodgeCD=.62;p.inv=Math.max(p.inv,.34);
      p.yaw=Math.atan2(-dir.x,-dir.z);
      this.burst(p.pos,this.hero==='Mira'?0x7df1ca:0xb7a7a2,9,.46);
      this.sound('dodge');
    }
    shutterCrossing(from,action){
      const to=this.player.pos,gate=this.markers[0].root.position;
      if(to.z>=gate.z+.25)return;
      if(action.kind==='dodge'&&this.hero==='Mira'&&action.dir.z<0&&from.z>=gate.z&&to.z<gate.z){
        const t=(from.z-gate.z)/(from.z-to.z);
        const x=from.x+(to.x-from.x)*t,y=from.y+(to.y-from.y)*t;
        if(Math.abs(x-gate.x)<=1.8&&y<=.45){
          this.openShutter();return;
        }
      }
      // Let the smoke step travel the last quarter metre before testing its crossing.
      if(action.kind!=='dodge'||to.z<gate.z)to.z=gate.z+.25;
    }
    openShutter(){
      this.smokeOpen=true;
      if(this.market){this.markers[0].done=true;this.market.cross();return;}
      this.finishMarker(this.markers[0]);
      this.nextWave=.32;
      this.say('Through the shutters');
    }
    target(distance=13, aim=false) {
      const p=this.player;
      let best=null, min=1e9;
      for (const e of this.foes) {
        if(e.hp<=0)continue;
        const d=dist(e.pos,p.pos);
        if(d>distance)continue;
        const a=Math.abs(angleNear(this.yaw,faceDirection(p.pos,e.pos)));
        const value=d+(aim?a*2.2:0);
        if(this.lock&&this.lockedEnemy===e)return e;
        if(value<min){min=value;best=e;}
      }
      return best;
    }
    requestStrike(heavy=false) {
      if(this.market?.ring){this.say('Catch the ring before throwing again');return;}
      const p=this.player;
      if(p.action.kind==='melee'){
        if(p.action.t>(p.action.motion?.events.buffer??.055))p.action.queued=heavy?'heavy':'light';
        return;
      }
      if(!this.canStart('melee'))return;
      const spec=MELEE[this.kit];
      const aim=this.target(this.kit==='ring'?9:spec.reach+.83);
      if(aim)p.yaw=faceDirection(p.pos,aim.pos);
      else {
        const goal=this.markers.find(m=>!m.done&&m.type==='rope'&&dist(m.root.position,p.pos)<3.2);
        if(goal)p.yaw=faceDirection(p.pos,goal.root.position);
        else if(this.direction().lengthSq()===0)p.yaw=this.yaw;
      }
      if(this.combat)return this.combat.strike(heavy,aim);
      p.combo=p.comboClock>.01?(p.combo+1)%3:0;
      p.comboClock=.88;
      const recovery=heavy?.23:.11,active=heavy?.235:(p.combo===2?.213:.17);
      const hitAt=spec.delay+(heavy?.125:0);
      const motion=p.model.motion?.clips[heavy?'heavy':'light'+(p.combo+1)];
      const timing=motion?.events;
      this.setAction('melee',{t:0,motion,hitAt:timing?.contact??hitAt,
        active:timing?timing.close-timing.contact:active,end:timing?.recovery??hitAt+active+recovery,
        heavy,done:false,struck:new Set(),aim});
    }
    bladePath(fighter){
      if(this.hall&&fighter.model.edge){
        const edge=fighter.model.edge();
        // Inside the blade reach the long pole can still shove a guard.
        if(fighter===this.player)edge.grip=fighter.model.haft().base;
        return edge;
      }
      const k=fighter.kit||this.kit;
      return {base:fighter.model.sample(k==='naginata'?.43:.18),tip:fighter.model.sample(bladeReach[k]||1.24)};
    }
    trail(last,now,color){
      if(last.tip.distanceTo(now.tip)<.038)return;
      const edge=(p,time)=>({time,at:[...p.base.clone().lerp(p.tip,.42).toArray(),...p.tip.toArray()]});
      let fx=this.effects.find(e=>e.type==='edge'&&e.color===color&&e.ttl>0&&e.last===last);
      if(!fx){
        fx={type:'edge',...ribbon(color),color,span:this.world.reduced?.07:.15,edges:[edge(last,this.time-STEP)]};
        this.world.dynamic.add(fx.mesh);this.effects.push(fx);
      }
      fx.last=now;fx.ttl=fx.time=.15;fx.edges.push(edge(now,this.time));
      if(fx.edges.length>RIBBON)fx.edges.shift();
      drawRibbon(fx,this.time);
    }
    bladeContact(fighter,attack,friendly){
      const last=attack.last||this.bladePath(fighter),now=this.bladePath(fighter);
      attack.last=now;
      this.trail(last,now,friendly?0xffda94:0xeeb89f);
      const strong=attack.heavy||fighter.combo===2;
      for(const other of friendly?this.foes:[this.player]){
        if(other.hp<=0||attack.struck.has(other))continue;
        const big=other.type==='oni';
        let point=sweepHits(last,now,other.pos,big?.90:.55,big?3.55:2.19);
        const haft=!point&&friendly&&last.grip&&now.grip;
        if(haft)point=sweepHits({base:last.grip,tip:last.base},{base:now.grip,tip:now.base},other.pos,.37,1.93);
        if(!point||this.coverBetween(fighter.pos,other.pos))continue;
        if(friendly&&other===this.hall?.captain&&this.hall.phase==='open'&&
            !this.hall.touchesCord(last,now))continue;
        attack.struck.add(other);
        if(friendly){
          const spec=MELEE[this.kit];
          const damage=attack.move?.damage??(attack.heavy?spec.heavy:spec.light+(fighter.combo===2?8:0));
          this.damageEnemy(other,haft?Math.round(damage*.42):damage,strong,point,attack);
          if(haft)this.sound('wood',point);
        }else this.takeDamage(fighter.damage,fighter,'melee');
      }
      if(friendly){
        const rope=this.markers.find(m=>!m.done&&m.type==='rope');
        if(rope&&sweepHits(last,now,rope.root.position,.58,1.85))this.finishMarker(rope);
      }
      for(const prop of this.world.loose){
        if(attack.struck.has(prop)||!sweepHits(last,now,prop.mesh.position,.58,1.35))continue;
        this.kickProp(prop,fighter.pos,strong?6:3.6);attack.struck.add(prop);
      }
    }
    kickProp(prop,source,power){
      const dir=prop.mesh.position.clone().sub(source);dir.y=0;dir.normalize();
      prop.vx=dir.x*power;prop.vz=dir.z*power;prop.vy=power*.25;prop.angular=power*1.3;
      this.sound('wood',prop.mesh.position);
    }
    get claspsOpen(){
      const o=this.opening;
      return o&&!o.used?Math.max(0,o.until-this.time):0;
    }
    activeClasp(){
      return this.markers.find(m=>m.type==='clasp'&&!m.done);
    }
    exposed(marker,at=this.time){
      if(!marker||marker!==this.activeClasp())return false;
      const o=this.opening;
      return this.node.task==='tower'||(o?.marker===marker&&!o.used&&at<o.until);
    }
    worldEntry(from,to,d){
      if(d.lengthSq()<1e-12)return Infinity;
      let first=this.level?Infinity:from.y<=.028?0:to.y<=.028?(.028-from.y)/d.y:Infinity;
      for(const o of this.world.obstacles){
        first=Math.min(first,cylinderEntry(from,d,o,o.radius,0,o.height??1.46));
      }
      const distance=this.world.shotDistance(from,to);
      return Math.min(first,distance/d.length());
    }
    bodyEntry(from,d,actor){
      const big=actor.type==='oni',base=actor.pos.y;
      return cylinderEntry(from,d,actor.pos,big?1.03:.52,base,base+(big?3.6:2.12));
    }
    visibleShot(from,spot,target){
      const d=spot.clone().sub(from);
      return this.worldEntry(from,spot,d)>1&&!this.foes.some(e=>
        e!==target&&e.hp>0&&this.bodyEntry(from,d,e)<=1);
    }
    aimBow(){
      const from=this.player.pos.clone();from.y+=1.15;
      // Zero at 16 metres. With no assist this same ray drives both pitch
      // and yaw, including when there is no target under the sight.
      const axis=v(-Math.sin(this.yaw),Math.tan((.24-this.pitch)*1.35),-Math.cos(this.yaw));
      // At the red post, sight at the sleeve's range. Keep the input ray
      // unchanged so a manual vertical miss still passes above the cloth.
      const depth=this.port?.spared?Math.max(.6,dist(from,this.port.target)):BOW.zero;
      const zero=from.clone().addScaledVector(axis,depth);
      const camera=this.world.camera;
      camera.updateMatrixWorld();
      const reticle=zero.clone().project(camera);
      const sleeve=this.port?.sight(from,axis,reticle,camera);
      if(sleeve)return {spot:sleeve,assisted:true,reticle};
      let best=null,score=Infinity;
      if(this.settings.aimAssist!==false){
        const story=this.settings.difficulty==='story';
        const candidates=this.foes.filter(e=>e.hp>0);
        const goal=this.activeClasp();
        if(this.exposed(goal))candidates.push(goal);
        for(const item of candidates){
          const spot=item===goal?item.root.position.clone().add(item.core.position):item.pos.clone().add(v(0,1.1,0));
          const ray=spot.clone().sub(from),angle=axis.angleTo(ray);
          if(angle>(story?.29:.07))continue;
          const screen=spot.clone().project(camera);
          const offset=Math.hypot((screen.x-reticle.x)*camera.aspect,screen.y-reticle.y);
          if(Math.abs(screen.x)>1||Math.abs(screen.y)>1||Math.abs(screen.z)>1||offset>(story?.49:.15))continue;
          const value=offset+angle;
          if(value>=score||!this.visibleShot(from,spot,item)||!this.visibleShot(camera.position,spot,item))continue;
          best=spot;score=value;
        }
      }
      return {spot:best||zero,assisted:!!best,reticle};
    }
    bowHUD(){
      if(this.player.action.kind!=='draw')return null;
      const {spot,assisted,reticle}=this.aimBow();
      const screen=assisted?spot.clone().project(this.world.camera):reticle;
      const elapsed=this.time-this.player.action.start;
      return {x:(1+screen.x)*50,y:(1-screen.y)*50,ready:elapsed>=this.drawThreshold(),
        assisted,charge:clamp(elapsed/.7,0,1)};
    }
    drawThreshold(){return this.player.model.motion?.clips.draw.events.ready??BOW.minimum;}
    fireBow(){
      const p=this.player,held=this.time-p.action.start;
      if(p.action.kind!=='draw'||held<this.drawThreshold()||!this.active||this.paused)return;
      const {spot}=this.aimBow();
      p.yaw=faceDirection(p.pos,spot);
      if(p.model.motion){
        // The release edge commits intent. The next evaluated pose supplies the nock.
        this.setAction('release',{fired:this.time,until:this.time+p.model.motion.clips.release.events.recovery,
          shot:{spot,damage:17+Math.round(clamp(held/.7,0,1)*18)}});
        return;
      }
      this.setAction('release',{until:this.time+BOW.recovery});
      this.launch(p.pos,p.yaw,17+Math.round(clamp(held/.7,0,1)*18),'arrow',null,null,true,spot);
      this.sound('bow',p.pos);
    }
    launch(origin,heading,damage,kind,target,marker,friendly,shotPoint=null,fromSocket=false) {
      const color=friendly?(kind==='ring'?(this.market?0xf4b655:0x81f4dd):0xffd894):0xeb70a4;
      const m=mat(color,.16,.67,1.65);
      const o=new T.Mesh(kind==='ring'?thrownRing:arrowGeometry,kind==='ring'?m:shaftMaterial);
      o.position.copy(origin);if(!fromSocket)o.position.y+=kind==='ring'?.88:1.15;
      o.rotation.y=heading;

      this.world.dynamic.add(o);
      const end=shotPoint?.clone()||(marker?marker.root.position.clone().add(marker.core.position):
        target?target.pos.clone().add(v(0,.93,0)):null);
      const delta=end?end.sub(o.position):v(-Math.sin(heading),0,-Math.cos(heading)).multiplyScalar(16);
      const speed=friendly?(kind==='ring'?13.6:27+damage*.15):14;
      const flight=Math.max(.04,Math.hypot(delta.x,delta.z)/speed),gravity=kind==='ring'?0:BOW.gravity;
      const velocity=delta.multiplyScalar(1/flight);velocity.y+=gravity*flight*.5;
      if(kind==='arrow')o.quaternion.setFromUnitVectors(forwardAxis,velocity.clone().normalize());
      const goal=this.activeClasp();
      // A launch cannot bank a future exposure or transfer to the next objective.
      const eligible=friendly&&kind==='arrow'&&this.exposed(goal);
      this.arrows.push({mesh:o,pos:o.position,velocity,damage,friendly,kind,
        pin:friendly&&kind==='arrow'?this.port?.opening:null,
        goal:eligible?goal:null,opening:eligible?this.opening:null,gravity,
        age:0,returnAt:Math.min(.68,flight+.10),ttl:kind==='ring'?1.64:1.85,seen:new Set()});
    }
    damageEnemy(e,amount,heavy,contact=null,attack=null) {
      if(e.hp<=0) return;
      if(this.summit&&e.type==='oni'){
        this.summit.interceptions++;
        this.burst(contact||e.pos,0xbbdeef,7,.34,.04);this.sound('guard',e.pos);
        this.say('Kurogane shields the ferry. Shoot the exposed iron.',1300);return;
      }
      if(this.hall&&e===this.hall.captain)return this.hall.contact(attack,contact);
      if(this.hall&&e.ranged&&e.mode==='wind'&&attack==='arrow')this.say('Arrow interrupted the guard’s draw',1150);
      const hit=this.combat?.hit(e,attack,amount,contact);
      if(hit)amount=hit.amount;
      const feedback=hit?.response;
      if(e.type==='oni') { if(heavy)e.stagger=Math.max(e.stagger,.16); }
      if(e.armor&&!heavy&&e.mode==='wind')amount*=.57;
      if(e.type==='oni')amount*=.53;
      e.hp-=amount;
      const kick=e.pos.clone().sub(this.player.pos);kick.y=0;kick.normalize();
      this.world.impact(kick.x,kick.z,heavy?2.15:.90);
      e.impulse.addScaledVector(kick,(feedback?.kick??(heavy?5.3:2.35))*(e.type==='oni'?.16:e.armor?.74:1));
      e.recoil=hit?.glance ? .19 : heavy?1:.68;
      const localSide=contact?(contact.x-e.pos.x)*Math.cos(e.yaw)-(contact.z-e.pos.z)*Math.sin(e.yaw):0;
      e.sideHit=Math.abs(localSide)>.04?Math.sign(localSide):(this.player.combo%2?1:-1);
      e.model.ring.material.color.setHex(0xffd897);
      if(!hit?.glance)this.player.focus=Math.min(100,this.player.focus+(heavy?13:9));
      this.burst(contact||e.pos,heavy?0xffb968:0xffe2aa,heavy?12:7,.30,contact?0:1.0);
      this.shake=Math.max(this.shake,heavy?.75:.38);
      this.hitStop=Math.max(this.hitStop,feedback?.pause??(heavy?.044:.023));
      this.sound(feedback?.sound??(heavy?'heavy':'hit'),e.pos);
      if(!hit&&e.type!=='oni'){
        e.stagger=heavy?.36:.12;
        if(heavy||e.mode!=='wind')e.mode='seek';
        e.ready=Math.max(e.ready,heavy?.55:.18);
      }
      if(e.hp<=0){
        if(this.port?.spare(e))return;
        if(this.market&&e.type==='paper')this.market.scatter(e);
        if(e.type==='oni'){e.hp=10;e.mode='rest';e.ready=1.2;return;}
        e.hp=0;e.death=.54;
        if(!this.settings.motion&&e.model.stageRig?.body){
          if(e.kit==='bow')e.model.pose({time:this.time,phase:'hit',weapon:e.kit,threat:true,drive:0,recoil:e.recoil,sideHit:e.sideHit});
          const falling=this.foes.filter(f=>f.fall&&f.fall.age<FALL_TIME);
          if(falling.length>2)falling[0].fall.age=FALL_TIME;
          e.fall=new Fall(this,e,kick,heavy,contact);
        }
        this.stats.kills++;
        this.burst(e.pos,e.type==='paper'?0xe7d1a4:0xc4a1ea,17,.94,.7);
        this.player.hp=Math.min(100,this.player.hp+(this.settings.difficulty==='story'?8:4));
      }
    }
    takeDamage(amount,attacker,kind=attacker?'melee':'hazard'){
      const p=this.player;
      if(p.inv>0||p.action.kind==='dodge'||this.dead||this.finished)return;
      const front=this.settings.difficulty==='story'?1.48:1.24;
      const blocked=p.action.kind==='guard'&&attacker&&(kind==='melee'||kind==='projectile')&&
        Math.abs(angleNear(p.yaw,faceDirection(p.pos,attacker.pos)))<=front;
      if(blocked){
        const windowSize=this.hall?.captain?this.hall.parryTime:
          this.combat?(this.combat.story?.315:.195):(p.model.motion?.clips.guard.events.deflect??.29);
        const timing=windowSize+(this.settings.timingAssist?.12:0);
        if(kind==='melee'&&this.time-p.action.start<timing){
          if(p.model.motion)p.deflect=p.model.motion.clips.deflect.duration;
          attacker.mode='rest';attacker.ready=.8;attacker.stagger=.5;attacker.recoil=1;
          const push=attacker.pos.clone().sub(p.pos);push.y=0;
          attacker.impulse.addScaledVector(push.normalize(),attacker.type==='oni'?.6:2.9);
          this.world.impact(push.x,push.z,1.35);
          this.stats.parries++;p.focus=Math.min(100,p.focus+25);p.inv=.32;
          this.burst(p.pos,0xffe6b6,17,.7,.9);
          if(this.combat)this.combat.contact(kind,attacker,true,true);
          else {this.hitStop=.065;this.say('Perfect guard',850);this.sound('parry');}
          return;
        }
        if(this.hall&&kind==='projectile')this.say('Arrow stopped by your raised guard',1150);
        amount*=.22;
        if(this.combat)this.combat.contact(kind,attacker,true);
        else this.sound('guard');
      } else {
        const angle=attacker?angleNear(p.yaw,faceDirection(p.pos,attacker.pos)):0;
        const interrupted=p.action.kind==='melee'&&p.action.heavy&&!p.action.done;
        const reaction=amount>=20||interrupted?'stagger':Math.abs(angle)>2.36?'hitBack':Math.abs(angle)<.8?'hitFront':angle>0?'hitL':'hitR';
        if(this.combat&&attacker)this.combat.contact(kind,attacker,false);
        else this.sound('hurt');
        if(this.hall&&p.action.kind==='draw')this.say('Hit before release · Draw interrupted',1050);
        this.setAction('stun',{until:Math.max(this.time+.25,p.action.until||0),reaction});
      }
      if(attacker){
        const knock=p.pos.clone().sub(attacker.pos);knock.y=0;
        knock.normalize();this.world.impact(knock.x,knock.z,1.42);
        p.impulse.addScaledVector(knock,blocked?1.3:3.5);
        p.sideHit=angleNear(p.yaw,faceDirection(p.pos,attacker.pos))<0?-1:1;
      }
      p.recoil=blocked?.32:1;
      const [cause,response]=HARMS[kind]||HARMS.melee;
      const striker=kind==='melee'&&(attacker?.name||ENEMIES[attacker?.type]?.name);
      this.lastHarm={kind,response,cause:(striker?'Last blow · '+striker:cause)+
        (blocked?' · Guard only reduced the damage':'')};
      p.hp=Math.max(0,p.hp-amount*(this.settings.difficulty==='story'?.56:1));
      p.inv=.57;this.shake=.82;
      if(p.hp<=0){
        this.dead=true;this.setAction('dead');this.resetKeys();
        if(!p.model.motion){this.active=false;this.hooks.death?.(this.stats);}
      }
    }
    resonate() {
      const p=this.player;
      if(this.node.chapter!==6||this.hero!=='Arun'){this.say('Bell Resonance is Arun’s shield in the last chapter.',1300);return;}
      if(p.focus<100){this.say('Focus refills with time, hits and deflections.',1450);return;}
      p.focus=0;p.inv=this.settings.difficulty==='story'?1.55:1.05;
      this.say('Bell Resonance  ·  Shield raised',1050);
      this.shock(p.pos,0xffc966,6.4,.53,false);
      this.burst(p.pos,0xffd993,35,1.1,1.0);
      this.sound('bell');
    }
    shock(position,color,radius,timer,damage,source) {
      const material=new T.MeshBasicMaterial({color,side:T.DoubleSide,transparent:true,
        opacity:.82,depthWrite:false,blending:T.AdditiveBlending});
      const obj=new T.Mesh(this.level?ringGeo.clone():ringGeo,material);
      obj.rotation.x=-Math.PI/2;
      obj.position.copy(position);obj.position.y=(this.world.space.support(position.x,position.z)?.y??position.y)+.055;
      this.world.dynamic.add(obj);
      this.effects.push({mesh:obj,type:'shock',radius,ttl:timer,time:timer,material,damage,source,used:false});
    }
    burst(position,color,count,life,height=0.06,kind=null) {
      const random=this.combat?.fx||Math.random,full=this.world.display?.particles!=='light';
      const tone=tones.get(color)||new T.Color(color);tones.set(color,tone);
      kind??=color===0xc49ddb||color===0xc4a1ea||color===0x7df1ca?'spirit':color===0xe7d1a4?'paper':
        color===0x9caaa8||color===0xb7a7a2||color===0xc6af82?'dust':color===0x82c7ce?'drop':'spark';
      const pace=kinds[kind][2],y=position.y+height;
      if(!full)count=Math.ceil(count*.5);else if(kind==='spark'||kind==='spirit')count=Math.round(count*1.6);
      for(let i=0;i<count;i++){
        const a=random()*TAU,s=(.25+random())*pace,t=(.52+random()*.48)*life;
        const size=.7+random()*.8,lift=kind==='spirit'?.3+random()*1.1:kind==='dust'?.15+random()*.35:.5+random()*3;
        const off=kind==='spirit'?.34:kind==='dust'?.16:.02;
        this.motes.add(kind,position.x+Math.cos(a)*off,y+(kind==='spirit'?random()*.9:0),position.z+Math.sin(a)*off,
          Math.cos(a)*s,lift,Math.sin(a)*s,tone,kind==='dust'?Math.max(.45,t):t*(kind==='spirit'?1.5:1),size);
      }
      // A hit throws a brief flash the eye can find.
      if(kind==='spark'&&life<=.34&&full)this.motes.add('spirit',position.x,y,position.z,0,0,0,tone,.09,3.4);
    }
    interact(){
      const m=this.markers.find(mark=>!mark.done);
      if(!m||m.type==='clasp')return;
      if(this.player.pos.distanceTo(m.root.position)>(m.reach??2.18)||!this.player.grounded){
        this.say('Move closer to the glowing marker.',1000);
        return;
      }
      if(m.type==='shutter'){
        this.say('Dodge through the shutter in smoke form.',1050);
        return;
      }
      this.finishMarker(m);
    }
    finishMarker(m){
      if(m.done)return;
      m.done=true;
      if(this.summit&&m.type==='clasp')this.summit.release(m);
      if(m.type==='rope'){this.world.tethers.forEach(t=>t.visible=false);this.world.released=.01;}
      if(m.lamp){m.core.visible=false;m.stand.visible=false;m.lamp.material=mat(0xffab48,.06,.42,3.4);}
      else m.root.visible=false;
      this.burst(m.root.position,m.type==='clasp'?0xffc186:0xf7d8a1,15,.75,.3);
      this.sound(m.type==='clasp'?'heavy':'collect');
      if(m.type==='clasp'){
        const remaining=this.activeClasp();
        if(this.node.task==='tower')this.say(remaining?'Tank opened  ·  Aim for the next ring':'Both tanks opened',1050);
        else this.say(remaining?'Iron released  ·  Wait for the next slam':'Last clasp released',1250);
      }else this.say(m.label,1050);
      if(this.node.task==='flame')this.player.lamp=Math.min(100,this.player.lamp+30);
    }
    groundRing(ring,origin,yaw=0){
      // RingGeometry lies in local XY before its -90 degree rotation.
      const points=ring.geometry.attributes.position,scale=ring.scale.x;
      const c=Math.cos(yaw),s=Math.sin(yaw);
      for(let i=0;i<points.count;i++){
        const x=points.getX(i)*scale,y=points.getY(i)*scale;
        const h=this.world.space.support(origin.x+c*x-s*y,origin.z-s*x-c*y);
        points.setZ(i,h?(h.y-origin.y)/scale:0);
      }
      points.needsUpdate=true;
    }
    coverBetween(from,to){
      if(!this.world.space.solids.length)return false;
      // Test at waist height for the low lip of the customs desk.
      const y=this.hall ? .81 : 1;
      return !!this.world.space.trace(v(from.x,from.y+y,from.z),v(to.x,to.y+y,to.z));
    }
    advanceEnemy(e,dt){
      if(e.spared)return;
      if(this.hall&&e===this.hall.captain)return this.hall.duel(dt);
      this.move(e.pos,e.impulse.x*dt,e.impulse.z*dt);
      e.impulse.multiplyScalar(Math.exp(-6.8*dt));e.recoil=damp(e.recoil||0,0,6,dt);
      if(e.hp<=0){
        e.death=Math.max(0,e.death-dt);
        e.model.ring.material.opacity=0;
        if(e.fall){if(e.model.root.visible)e.fall.step(dt);return;}
        e.model.pose({time:this.time,life:e.death/.54,sideHit:e.sideHit||1,recoil:e.recoil});return;
      }
      const p=this.player,range=dist(e.pos,p.pos),facing=faceDirection(e.pos,p.pos);
      e.ready=Math.max(0,e.ready-dt);e.stagger=Math.max(0,e.stagger-dt);
      let phase='idle',drive=0,vx=0,vz=0;
      if(this.combat)({phase,drive,vx,vz}=this.combat.update(e,dt));
      else if(e.stagger>0)phase='hit';
      else if(e.mode==='wind'){
        e.timer=Math.max(0,e.timer-dt);drive=1-e.timer/e.duration;
        phase=e.ranged?'bow':'wind';
        if(drive<.72)e.yaw=rotate(e.yaw,facing,1-Math.exp(-5*dt));
        if(e.timer===0){
          e.mode='strike';e.duration=e.type==='oni'?.41:.255;e.timer=e.duration;
          e.stroke={struck:new Set(),last:this.bladePath(e)};
          if(e.type==='oni'){
            if(this.summit)this.summit.slam(e);
            else this.shock(e.pos,0xf39270,16.7,1.12,true,e);
            const marker=this.activeClasp();
            if(marker){
              this.opening={marker,until:this.time+(this.settings.difficulty==='story'?2.8:2.25),used:false};
              this.say(marker.label+' exposed',1100);
            }
            this.shake=1.5;this.sound('slam');this.burst(e.pos,0xf4b981,22,.55,.10);
          }else if(e.ranged)this.launch(e.pos,e.yaw,e.damage,'arrow',p,null,false);
          else this.sound('swing');
        }
      }else if(e.mode==='strike'){
        phase=e.ranged?'bow':'strike';e.timer=Math.max(0,e.timer-dt);drive=1-e.timer/e.duration;
        if(!e.ranged&&e.type!=='oni'&&range>1.08){vx=-Math.sin(e.yaw)*2.7*Math.sin(drive*Math.PI);vz=-Math.cos(e.yaw)*2.7*Math.sin(drive*Math.PI);}
        if(e.timer===0){e.mode='rest';e.ready=e.type==='oni'?2.63:e.type==='tomoe'?.69:.94+(e.count++%3)*.17;this.turnDelay=.22;}
      }else{
        if(e.mode==='rest'&&e.ready===0)e.mode='seek';
        e.yaw=rotate(e.yaw,facing,1-Math.exp(-8*dt));
        const leader=e===this.lead||e.type==='oni';
        const near=range<(e.ranged?e.range:e.range+.12)||(e.type==='oni'&&range<26);
        if(leader&&near&&e.ready===0&&this.turnDelay<=0&&!this.coverBetween(e.pos,p.pos)){
          e.mode='wind';e.duration=e.wind*(this.settings.difficulty==='story'?1.21:1);
          if(e.type==='tomoe'&&e.hp<e.max*.48)e.duration*=.76;
          e.timer=e.duration;e.waiting=0;phase=e.ranged?'bow':'wind';this.sound('ready',e.pos);
        }else if(e.type!=='oni'||!this.summit&&range>11){
          e.waiting+=dt;
          let goal;
          if(leader&&!e.ranged)goal=p.pos;
          else{
            const a=this.formationYaw+(e.slot%3-1)*.91+.18*Math.sin(this.time*.73+e.slot*1.9);
            const rad=e.ranged?5.1:3.13+(e.slot%2)*.40;
            const x=p.pos.x-Math.sin(a)*rad,z=p.pos.z-Math.cos(a)*rad;
            goal=this.level?(this.world.space.stand(x,z,.42)||p.pos):v(clamp(x,-9.8,9.8),0,clamp(z,-15.9,12.1));
          }
          const destination=goal;
          if(this.level)goal=this.world.space.steer(e.pos,goal);
          const d=dist(e.pos,goal);
          const stop=goal!==destination ? .04 : leader&&!e.ranged ? 1.16 : .24;
          if(d>stop){
            const speed=Math.min(e.speed,d*3.4)*(e.mode==='rest'?.56:1);
            vx=(goal.x-e.pos.x)/d*speed;vz=(goal.z-e.pos.z)/d*speed;
          }
        }
      }
      if(e.mode==='seek'&&Math.hypot(vx,vz)>.15){
        for(const o of this.world.obstacles){
          const dx=e.pos.x-o.x,dz=e.pos.z-o.z,d=Math.hypot(dx,dz);
          if(d>o.radius+1.00||d<.001)continue;
          const nx=dx/d,nz=dz/d,into=vx*nx+vz*nz;
          if(into>=0)continue;
          const tangent=vz*nx-vx*nz>=0?1:-1;
          vx-=into*nx+tangent*nz*e.speed*.67;vz-=into*nz-tangent*nx*e.speed*.67;
        }
      }
      e.velocity.x=damp(e.velocity.x,vx,16,dt);e.velocity.z=damp(e.velocity.z,vz,16,dt);
      this.move(e.pos,e.velocity.x*dt,e.velocity.z*dt);
      e.model.root.rotation.y=e.yaw;
      e.model.pose({time:this.time,speed:e.velocity.length(),phase,drive,threat:e.move?.id,released:e.mode==='strike',engaged:true,combo:e.move?0:e.count%2,heavy:e.type==='oni',
        recoil:e.recoil,sideHit:e.sideHit||0,weapon:e.kit});
      if(phase==='strike'&&e.type!=='oni'&&e.stroke)this.bladeContact(e,e.stroke,false);
      const ring=e.model.ring;
      ring.scale.setScalar(e.type==='oni'?2.25:1.20);
      if(this.level)this.groundRing(ring,e.pos,e.yaw);
      ring.material.color.setHex(e.mode==='wind'?0xffa36b:e.recoil>.18?0xffdf9b:0x9ee6dc);
      const telegraph=e.mode==='wind'&&(!this.combat||this.settings.threatRings!==false&&e.elapsed>.14);
      ring.material.opacity=telegraph ? .32+.63*drive : e.recoil>.18?.72:(this.lock&&this.lockedEnemy===e)?.48:0;
    }
    move(p,dx,dz,radius=.34){
      const space=this.world.space,hero=p===this.player.pos;
      if(this.level||space.solids.length){
        const grounded=hero?this.player.grounded&&p.y<=space.support(p.x,p.z)?.y+.01:radius!==.24;
        const h=space.move(p,dx,dz,radius,grounded,radius===.24?.50:1.9);
        if(hero&&this.player.grounded&&p.y>h.y+.01&&p.y>space.footing(p).y+.01)this.player.grounded=false;
        if(this.level)return;
      }else {p.x+=dx;p.z+=dz;}
      for(const o of this.world.obstacles){
        const x=p.x-o.x,z=p.z-o.z,d=Math.hypot(x,z),gap=radius+o.radius;
        if(d<gap){p.x+=d>.001?x/d*(gap-d):gap;p.z+=d>.001?z/d*(gap-d):0;}
      }
      if(this.world.moored&&p.x> -6.13-radius&&p.x< -2.1+radius&&p.z> -9.05-radius&&p.z<1.39+radius){
        const edges=[p.x+6.13+radius,-2.1+radius-p.x,p.z+9.05+radius,1.39+radius-p.z];
        const nearest=edges.indexOf(Math.min(...edges));
        if(nearest===0)p.x=-6.13-radius;else if(nearest===1)p.x=-2.1+radius;
        else if(nearest===2)p.z=-9.05-radius;else p.z=1.39+radius;
      }
      p.x=clamp(p.x,-10.25,10.25);p.z=clamp(p.z,-16.25,12.65);
    }
    crowd(dt){
      const alive=[this.player,...this.foes.filter(e=>e.hp>0)];
      for(let i=0;i<alive.length;i++)for(let j=i+1;j<alive.length;j++){
        const a=alive[i],b=alive[j],dx=b.pos.x-a.pos.x,dz=b.pos.z-a.pos.z,d=Math.hypot(dx,dz);
        const min=a.type==='oni'||b.type==='oni'?1.45:i===0?.84:1.23;
        if(d>=min)continue;
        const nx=d>.001?dx/d:1,nz=d>.001?dz/d:0,k=min-d+.0001,share=i===0?.14:.5;
        this.move(a.pos,-nx*k*share,-nz*k*share);this.move(b.pos,nx*k*(1-share),nz*k*(1-share));
      }
      for(const prop of this.world.loose){
        const pos=prop.mesh.position;
        for(const a of alive)if(dist(a.pos,pos)<.61&&a.pos.y-pos.y<.44&&Math.hypot(prop.vx,prop.vz)<.7)
          this.kickProp(prop,a.pos,a.action?.kind==='dodge'?5.4:2.8);
        if(pos.y<this.world.space.support(pos.x,pos.z).y+.01&&Math.abs(prop.vx)+Math.abs(prop.vz)+Math.abs(prop.angular)<.015)continue;
        const ox=pos.x,oz=pos.z;
        this.move(pos,prop.vx*dt,prop.vz*dt,.24);
        if(Math.abs(pos.x-ox-prop.vx*dt)>.012)prop.vx*=-.38;
        if(Math.abs(pos.z-oz-prop.vz*dt)>.012)prop.vz*=-.38;
        prop.vy-=12*dt;pos.y+=prop.vy*dt;
        const ground=this.world.space.support(pos.x,pos.z).y;
        if(pos.y<=ground+.004){pos.y=ground+.004;prop.vy=Math.abs(prop.vy)>.85?-prop.vy*.24:0;}
        const friction=Math.exp(-dt*(pos.y<ground+.01?4.5:1));
        prop.vx*=friction;prop.vz*=friction;
        prop.angular+=(-prop.tilt*26-prop.angular*5.2)*dt;prop.tilt+=prop.angular*dt;
        prop.mesh.rotation.z=prop.tilt*.77;prop.mesh.rotation.y+=Math.hypot(prop.vx,prop.vz)*dt*.75;
      }
      if(this.world.released>0)this.world.released+=dt*.8;
    }
    pickLead(dt){
      this.turnDelay=Math.max(0,this.turnDelay-dt);
      const busy=this.foes.find(e=>e.hp>0&&(e.mode==='wind'||e.mode==='strike'));
      if(busy){this.lead=busy;return;}
      const choices=this.foes.filter(e=>e.hp>0&&e.mode==='seek'&&e.stagger<=0);
      const score=e=>dist(e.pos,this.player.pos)*(e.ranged?.42:1)+e.ready*6-Math.min(5,e.waiting)*.66+
        (this.combat?((e.seen||0)<.14?7:0)+(e.ranged&&!this.combat.line(e)?12:0):0);
      this.lead=choices.sort((a,b)=>score(a)-score(b))[0];
    }
    // Acceleration and facing use the same ground-relative intent. An about-face
    // brakes first; only a free travel turn leans toward the outgoing velocity.
    locomotion(p,dir,speed,phase,vx,vz,dt){
      const moving=speed>0&&dir.lengthSq()>.1,locked=this.lock&&this.lockedEnemy;
      const lateral=dir.x*Math.cos(this.yaw)-dir.z*Math.sin(this.yaw);
      const previous=Math.hypot(p.velocity.x,p.velocity.z);
      const alignment=moving&&previous>.1?p.velocity.dot(dir)/previous:1;
      const pivot=p.grounded&&previous>1.4&&alignment<-.2;
      if(moving){
        if(locked||phase==='bow'||phase==='guard')speed*=1-.13*Math.abs(lateral);
        vx=dir.x*speed;vz=dir.z*speed;
      }
      const committed=phase==='wind'||phase==='strike';
      const control=phase==='dodge'?57:committed?28:!p.grounded?6:
        !moving?19+Math.min(2,previous*.5):pivot?34:15+5*(1-alignment);
      p.velocity.x=damp(p.velocity.x,vx,control,dt);
      p.velocity.z=damp(p.velocity.z,vz,control,dt);
      if(phase!=='idle')return;
      if(locked){
        p.yaw=rotate(p.yaw,faceDirection(p.pos,locked.pos),1-Math.exp(-17*dt));
      }else if(moving){
        const strafe=p.moveMode==='combat'&&Math.abs(lateral)>.65&&this.lead?.hp>0;
        const facing=strafe?faceDirection(p.pos,this.lead.pos):Math.atan2(-dir.x,-dir.z);
        const drift=Math.atan2(-p.velocity.x,-p.velocity.z);
        const goal=strafe||pivot?facing:rotate(facing,drift,.22);
        const turn=p.grounded?(pivot?25:17):7;
        p.yaw=rotate(p.yaw,goal,1-Math.exp(-turn*dt));
      }
    }
    movementMode(p){
      if(p.action.kind==='dodge')return p.moveMode;
      if(['draw','release','recovery'].includes(p.action.kind))return 'aim';
      if(this.lock&&this.lockedEnemy)return 'lock';
      if(p.action.kind==='melee'||p.action.kind==='guard'||this.target(p.moveMode==='combat'?6.6:5.4))return 'combat';
      return 'travel';
    }
    footstep(at,side){
      this.world.shore?.step(at,this.player.yaw,side,this.time);
      const surface=this.world.space.support(at.x,at.z)?.surface;
      const wet=this.world.shore?.hollows?.some(([x,z,w,h])=>Math.hypot((at.x-x)/w,(at.z-z)/h)<.96);
      const timber=this.world.theme.wood||['Hurry','jetty','gangway'].includes(surface?.id);
      this.sound(this.market?this.market.footstep(at):wet?'stepWater':timber?'stepWood':'stepStone',at);
      if(this.world.theme.rain&&!this.settings.motion){
        this.shock(at.clone(),0x9db9c3,.27,.23,false);
        this.effects[this.effects.length-1].faint=true;
      }
    }
    playerTick(dt){
      const p=this.player;
      for(const k of ['inv','dodgeCD','comboClock'])p[k]=Math.max(0,p[k]-dt);
      const a=p.action;
      if(a.kind==='draw'&&a.assisted&&this.time-a.start>=this.drawThreshold())this.fireBow();
      if(a.kind==='release'&&this.time-a.start>=(p.model.motion?.clips.release.events.close??BOW.release))
        this.setAction('recovery',{until:a.until,fired:a.fired});
      if(a.until<=this.time)this.setAction('idle');
      if(this.lock&&(!this.lockedEnemy||this.lockedEnemy.hp<=0||dist(p.pos,this.lockedEnemy.pos)>21))
        this.lockedEnemy=this.target(21,true);
      p.moveMode=this.movementMode(p);
      const dir=this.direction();
      let speed=0,phase='idle',drive=0,vx=0,vz=0;
      const action=p.action,attack=action.kind==='melee'?action:null;
      if(action.kind==='dodge'){
        drive=clamp((this.time-action.start)/.32,0,1);
        const travel=4.3+13.6*Math.sin(Math.PI*drive);
        vx=action.dir.x*travel;vz=action.dir.z*travel;phase='dodge';
      }else if(action.kind==='stun')phase='hit';
      else if(attack){
        attack.t+=dt;
        if(attack.move){
          this.combat.cue(attack,p,attack.t);
          if(attack.motion)attack.clipTime=clipTime(attack,attack.t);
        }
        if(attack.t<attack.hitAt){phase='wind';drive=attack.t/attack.hitAt;}
        else{
          phase='strike';drive=clamp((attack.t-attack.hitAt)/attack.active,0,1);
          if(!attack.done){
            attack.done=true;
            if(attack.move)this.combat.event('active',p,{move:attack.move.id,number:attack.number});
            else this.sound('swing');
            if(!attack.motion)attack.last=this.bladePath(p);
            if(this.market)attack.throwRing=true;
            else if(this.kit==='ring')this.launch(p.pos,p.yaw,MELEE.ring[attack.heavy?'heavy':'light'],'ring',this.target(10),null,true);
          }
        }
        const aim=attack.aim?.hp>0?attack.aim.pos:null;
        if(aim&&!attack.done&&(!attack.move||attack.t<=attack.move.track))p.yaw=rotate(p.yaw,faceDirection(p.pos,aim),1-Math.exp(-12*dt));
        if(this.kit!=='ring'&&(!aim||dist(p.pos,aim)>.99)){
          const position=t=>attack.move?clipTime(attack,t):t;
          const lunge=attack.motion?
            (p.model.motion.advance(attack.motion,position(attack.t))-p.model.motion.advance(attack.motion,position(attack.t-dt)))/dt*
              (attack.move?attack.move.travel/attack.motion.lunge.at(-1)[1]:1):
            attack.move?attack.move.travel*(easing(attack.t/attack.move.active[1])-easing((attack.t-dt)/attack.move.active[1]))/dt:
            (phase==='wind'?drive*.97:Math.sin(Math.PI*drive)*(attack.heavy?4.2:3.35));
          vx=-Math.sin(p.yaw)*lunge;vz=-Math.cos(p.yaw)*lunge;
        }
      }else if(action.kind==='draw'||action.kind==='release'||action.kind==='recovery'){
        phase='bow';speed=2.1;
        if(action.kind==='draw')p.yaw=rotate(p.yaw,this.yaw,1-Math.exp(-16*dt));
      }else if(action.kind==='guard'){
        phase='guard';speed=2.6;
        if(!this.lock)p.yaw=rotate(p.yaw,this.yaw,1-Math.exp(-16*dt));
      }
      else speed=this.hero==='Mira'?6.48:p.model.motion&&this.keys.has('KeyZ')?2:6.13;
      if(this.market&&phase==='idle')speed+=.94*Math.abs(dir.x*Math.cos(this.yaw)-dir.z*Math.sin(this.yaw));
      this.locomotion(p,dir,speed,phase,vx,vz,dt);
      const x0=p.pos.x,z0=p.pos.z;
      const shutter=this.node.task==='smoke'&&!this.smokeOpen?p.pos.clone():null;
      this.move(p.pos,(p.velocity.x+p.impulse.x)*dt,(p.velocity.z+p.impulse.z)*dt);
      p.impulse.multiplyScalar(Math.exp(-7*dt));p.recoil=damp(p.recoil||0,0,6,dt);
      if(!p.grounded){
        const floor=this.world.space.footing(p.pos).y;
        p.pos.y+=p.vy*dt;p.vy-=19*dt;
        if(p.pos.y<=floor&&p.vy<=0){
          p.pos.y=floor;p.vy=0;p.grounded=true;
          this.sound('land');this.burst(p.pos,0x9caaa8,5,.21);
        }
        else if(phase==='idle')phase='jump';
        if(p.vy<=0)this.world.space.settleSides(p.pos);
      }
      if(shutter)this.shutterCrossing(shutter,action);
      if(phase==='dodge'&&drive===1)this.setAction('idle');
      const dx=p.pos.x-x0,dz=p.pos.z-z0,travel=Math.hypot(dx,dz);
      if(phase==='idle'&&p.grounded&&p.impulse.lengthSq()<.0001){
        // Project away velocity lost to a wall so releasing or pivoting off
        // the wall doesn't inherit a full run into the obstructed direction.
        if(Math.abs(dx-p.velocity.x*dt)>.0001)p.velocity.x=dx/dt;
        if(Math.abs(dz-p.velocity.z*dt)>.0001)p.velocity.z=dz/dt;
      }
      p.speed=Math.min(p.velocity.length(),travel/dt);
      p.stepDistance+=!p.model.motion&&p.grounded&&phase==='idle'?p.speed*dt:0;
      const stride=this.market?1.26:1.50;
      if(p.stepDistance>stride){
        p.stepDistance%=stride;
        const foot=p.pos.clone();foot.x+=Math.cos(p.yaw)*(p.leftStep?.13:-.13);
        p.leftStep=!p.leftStep;this.footstep(foot);
      }
      if(this.lock&&this.lockedEnemy&&action.kind!=='dodge'&&p.moveMode!=='aim'){
        const error=angleNear(this.yaw,faceDirection(p.pos,this.lockedEnemy.pos));
        const correction=Math.sign(error)*Math.max(0,Math.abs(error)-.065);
        this.yaw+=clamp(correction*(1-Math.exp(-6*dt)),-4.2*dt,4.2*dt);
        if(phase==='guard')p.yaw=rotate(p.yaw,this.yaw,1-Math.exp(-13*dt));
      }
      p.model.root.rotation.y=p.yaw;
      p.model.pose({time:this.time,dt,action,grounded:p.grounded,travel,pitch:this.pitch,deflect:p.deflect,
        strafe:p.moveMode==='lock'||p.moveMode==='combat'&&Math.abs(dir.x*Math.cos(this.yaw)-dir.z*Math.sin(this.yaw))>.65,
        intentYaw:dir.lengthSq()>.01?Math.atan2(-dir.x,-dir.z):null,
        speed:phase==='dodge'?0:p.speed,phase,drive,weapon:phase==='bow'?'bow':this.kit,
        lateral:travel>.001?(dx*Math.cos(p.yaw)-dz*Math.sin(p.yaw))/travel:0,
        forward:travel>.001?-(dx*Math.sin(p.yaw)+dz*Math.cos(p.yaw))/travel:1,
        engaged:this.foes.some(e=>e.hp>0),combo:p.combo,heavy:attack?.heavy,recoil:p.recoil,sideHit:p.sideHit||0});
      if(this.market){
        if(attack?.throwRing){attack.throwRing=false;this.market.throwRing(attack.heavy);}
        if(phase==='dodge')this.market.smoke(drive);
      }
      if(p.model.motion)for(const f of p.model.motion.feet){
        if(f.landed&&f.contact)this.footstep(f.point,f.side);
      }
      if(p.deflect)p.deflect=Math.max(0,p.deflect-dt);
      if(action.shot&&p.model.motion.cues.includes('release')){
        const shot=action.shot;action.shot=null;
        const origin=p.model.motion.loose();
        this.launch(origin,p.yaw,shot.damage,'arrow',null,null,true,shot.spot,true);
        this.sound('bow',origin);
      }
      if(attack?.motion){
        // Only fixed ticks sample contact. Preserve the final interval crossing the closing key.
        if(!attack.done)attack.last=this.bladePath(p);
        else if(attack.t-dt<(attack.move?.active[1]??attack.motion.events.close))this.bladeContact(p,attack,true);
      }else if(attack?.done&&drive<1&&this.kit!=='ring')this.bladeContact(p,attack,true);
      if(attack?.move&&attack.t>=attack.move.active[1]&&!attack.closed){
        attack.closed=true;
        this.combat.event('recover',p,{move:attack.move.id,number:attack.number,hits:attack.struck.size});
      }
      if(attack&&attack.t>=(attack.queued?attack.motion?.events.cancel??attack.end:attack.end)){
        this.setAction('idle');
        if(attack.queued)this.requestStrike(attack.queued==='heavy');
      }
    }
    updateArrows(dt){
      const p=this.player;
      for(const a of this.arrows){
        if(this.market&&a.kind==='ring'){this.market.flight(a,dt);continue;}
        const old=a.pos.clone();
        a.age+=dt;
        if(a.kind==='ring'&&a.age>a.returnAt){
          const home=v(p.pos.x,p.pos.y+1.18,p.pos.z),to=home.sub(a.pos);
          if(to.length()<.50)a.ttl=0;
          a.velocity.lerp(to.normalize().multiplyScalar(19),1-Math.exp(-17*dt));
        }
        a.pos.addScaledVector(a.velocity,dt);
        a.pos.y-=a.gravity*dt*dt*.5;a.velocity.y-=a.gravity*dt;a.ttl-=dt;
        if(a.kind==='arrow')a.mesh.quaternion.setFromUnitVectors(forwardAxis,a.velocity.clone().normalize());
        if(a.kind==='ring'){a.mesh.rotation.y+=dt*17;a.mesh.rotation.z+=dt*11;}
        if(a.ttl<=0){this.world.dynamic.remove(a.mesh);continue;}
        const d=a.pos.clone().sub(old);
        const contacts=[{t:this.worldEntry(old,a.pos,d),kind:'world'}];
        for(const actor of a.friendly?this.foes:[p]){
          if(actor.hp>0&&!a.seen.has(actor))contacts.push({t:this.bodyEntry(old,d,actor),kind:'body',actor});
        }
        if(a.friendly&&a.kind==='arrow'){
          if(a.pin&&a.pin===this.port?.opening)
            contacts.push({t:sphereEntry(old,d,this.port.target,.27),kind:'sleeve'});
          for(const m of this.markers){
            if(m.done||m.type!=='clasp')continue;
            const center=m.root.position.clone().add(m.core.position);
            contacts.push({t:sphereEntry(old,d,center,.42),kind:'clasp',m});
          }
        }
        for(const hit of contacts.sort((x,y)=>x.t-y.t)){
          if(hit.t>1)break;
          const point=old.clone().addScaledVector(d,hit.t);
          if(hit.kind==='body'&&a.friendly){
            a.seen.add(hit.actor);
            this.damageEnemy(hit.actor,a.damage,a.kind==='ring',point,a.kind);
            if(a.kind==='ring')continue;
          }else if(hit.kind==='body'){
            this.takeDamage(a.damage,{pos:p.pos.clone().sub(d),type:'archer'},'projectile');
          }else if(hit.kind==='sleeve'&&this.port.pin(a.pin,point)){
            this.sound('wood',point);
          }else if(hit.kind==='clasp'&&hit.m===a.goal&&a.opening===this.opening&&
            this.exposed(hit.m,this.time-dt*(1-hit.t))){
            if(a.opening)a.opening.used=true;
            this.finishMarker(hit.m);
          }else{
            this.burst(point,0xc6af82,4,.21,0);this.sound('wood',point);
          }
          a.ttl=0;break;
        }
        if(a.ttl<=0) this.world.dynamic.remove(a.mesh);
      }
      this.arrows=this.arrows.filter(a=>a.ttl>0);
    }
    updateEffects(dt){
      const p=this.player;
      this.motes.step(dt,this.world.space.support(p.pos.x,p.pos.z)?.y??0);
      for(const e of this.effects){
        const old=e.ttl;
        e.ttl-=dt;
        if(e.type==='edge')drawRibbon(e,this.time);
        else if(e.type==='shock'){
          const radius=e.radius*(1-e.ttl/e.time);
          const previous=e.radius*(1-old/e.time);
          e.mesh.scale.setScalar(Math.max(.01,radius));
          if(this.level)this.groundRing(e.mesh,e.mesh.position.clone().add(v(0,-.055,0)));
          e.material.opacity=Math.max(0,e.ttl/e.time*(e.faint?.19:.9));
          const d=dist(p.pos,e.mesh.position);
          if(e.damage&&!e.used&&d>=previous-.5&&d<=radius+.4){
            e.used=true;
            if(p.pos.y-this.world.space.support(p.pos.x,p.pos.z).y<.43)this.takeDamage(e.source.damage,e.source,'wave');
          }
        }
        if(e.ttl<=0){
          this.world.dynamic.remove(e.mesh);
          if(e.material)e.material.dispose();
          if(e.type==='edge'||(this.level&&e.type==='shock'))e.mesh.geometry.dispose();
        }
      }
      let alive=0;
      for(const fx of this.effects)if(fx.ttl>0)this.effects[alive++]=fx;
      this.effects.length=alive;
    }
    checkObjective(dt){
      if(this.port)return this.port.tick(dt);
      if(this.market)return this.market.tick(dt);
      if(this.hall)return this.hall.tick(dt);
      if(this.tide)return this.tide.tick(dt);
      const p=this.player, type=this.node.task;
      if(this.opening&&!this.claspsOpen){
        if(!this.opening.used)this.say('Clasp closed  ·  Retry after the next slam',1450);
        this.opening=null;
      }
      const marker=this.markers.find(m=>!m.done);
      for(const m of this.markers){
        if(m.done)continue;
        m.core.position.y=(m.type==='clasp'?1.1:.9)+Math.sin(this.time*2.4+m.root.position.x)*.14;
        m.core.rotation.y+=dt*(m.type==='clasp'?.6:2);
        if(m.type==='clasp'){
          const lit=this.exposed(m);
          if(lit)m.core.rotation.y=faceDirection(p.pos,m.root.position);
          m.core.scale.setScalar(lit?.69:.37);
          m.core.material=lit?mat(0xffdc91,.28,.38,1.6):mat(0x6a696c,.37,.55);
          m.stand.visible=lit;
        }
      }
      if(type==='smoke'&&!this.smokeOpen){
        this.hint=dist(p.pos,this.markers[0].root.position)<3.5?'Move forward + Shift  ·  Smoke through the middle':'Follow the lantern to the shutter';
      }else if(marker){
        if(marker.type==='clasp'){
          this.hint=type==='oni'?(this.claspsOpen>0?marker.label+'  ·  '+this.claspsOpen.toFixed(1)+' s  ·  Aim past Kurogane':
            'Space / Shift  Avoid the wave  ·  One clasp per slam'):
            'Hold L  ·  Drag to aim at the gold ring  ·  Release when ready';
        } else if(dist(p.pos,marker.root.position)<2.25) {
          this.hint=marker.type==='rope'?'J  Cut the line':`E  ${marker.label}`;
        } else if(this.level){
          this.hint=p.pos.z>5?'Walk up the gangway · Turn right before the rope rack':
            p.pos.z>0?'Take the steps or the ramp on the right':'Follow the lamp to the red gate';
        } else this.hint=`Follow the gold marker  ·  ${this.markers.filter(m=>m.done).length+1}/${this.markers.length}`;
      } else if(type==='fight'||type==='smoke') {
        this.hint=this.hero==='Mira'?'J  Throw ring   ·   Shift  Smoke step':'J  Combo   ·   K  Heavy   ·   Q  Time your guard';
      } else this.hint='';
      if(type==='flame'&&!this.summit){
        this.windTimer-=dt;
        if(!this.wind&&this.windTimer<=0){
          this.wind={time:0};
          this.say('Brace for the gust  ·  Hold Q',1500);
        }
        if(this.wind){
          this.wind.time+=dt;
          if(this.wind.time>.83){
            if(p.action.kind!=='guard'){
              p.lamp=Math.max(0,p.lamp-(this.settings.difficulty==='story'?27:40));
              this.burst(p.pos,0x82c7ce,12,.58,1);
              if(p.lamp<=0){
                p.lamp=60;
                const current=this.markers.find(m=>!m.done);
                if(current)p.pos.set(current.root.position.x*.5,0,Math.min(9,current.root.position.z+4.9));
                this.say('Mira relights the lamp.',1600);
              }
            }else this.sound('guard');
            this.wind=null;this.windTimer=2.62;
          }
        }
        if(this.wind)this.hint='Hold Q  Shield the lamp from the gust';
        this.extra=`Lamp ${Math.round(p.lamp)}%`;
      }
      this.fire?.step(this.time,p.pos,dt);
      for(const h of this.hazards){
        if(dist(p.pos,h.pos)<h.rad&&p.pos.y-h.pos.y<.55)this.takeDamage(7,null,'hazard');
      }
      if(this.dead)return;
      if(this.nextWave>0){
        this.nextWave-=dt;
        if(this.nextWave<=0)this.spawnWave();
      }
      const living=this.foes.filter(e=>e.hp>0);
      if(this.node.waves&&living.length===0&&!this.nextWave&&this.wave>0&&this.wave<this.node.waves.length){
        this.nextWave=.92;
      }
      const finishedWaves=!this.node.waves||(this.wave===this.node.waves.length&&living.length===0);
      this.summit?.tick(dt);
      const complete=(type==='oni'?!marker:!marker&&finishedWaves)&&(!this.summit||this.summit.safe);
      if(complete){
        this.completeTimer+=dt;
        if(this.completeTimer>.82&&!this.finished){
          this.finished=true;
          this.active=false;
          this.resetKeys();
          this.hooks.complete?.(this.stats);
        }
      }
      const boss=living.find(e=>e.type==='tomoe'||e.type==='oni');
      return { hp:p.hp,focus:p.focus,hint:this.hint,extra:this.extra, boss:boss&&{
        name:boss.name, value:boss.type==='oni'?this.markers.filter(m=>!m.done).length/3:boss.hp/boss.max } };
    }
    simulate(skipDraw=false){
      // Hit stop slows combat to 40% for a fixed number of real ticks.
      // Controls and the camera keep their real-time cadence.
      const dt=this.hitStop>0?STEP*.4:STEP;
      this.hitStop=Math.max(0,this.hitStop-STEP);
      this.time+=dt;
      if(this.market?.beat){this.market.perform(dt);return;}
      if(this.dead&&this.player.model.motion){
        const p=this.player;
        p.model.pose({time:this.time,dt,action:p.action,speed:0,grounded:p.grounded});
        if(p.model.motion.cues.includes('impact'))this.sound('land');
        if(this.time-p.action.start>=p.model.motion.clips.defeat.events.recovery){
          this.active=false;
          if(!skipDraw)this.draw(0);
          this.hooks.death?.(this.stats);
        }
        return;
      }
      this.combat?.tick();
      this.pickLead(dt);
      if(this.hall?.quiet)this.hall.standDown(dt);
      else if(!this.tide?.beat)this.playerTick(dt);
      for(const e of this.foes){this.advanceEnemy(e,dt);if(this.dead)return;}
      this.crowd(dt);
      this.updateArrows(dt);
      this.updateEffects(dt);
      const hud=!this.dead&&this.checkObjective(dt);
      this.shake=damp(this.shake,0,8,STEP);
      if(!this.active)return;
      if(this.showTimeline&&this.combat)this.hooks.timeline?.(this.combat.timeline());
      if(hud&&this.combat?.advice?.until>this.time&&this.settings.combatHints!==false)hud.hint=this.combat.advice.line;
      if(hud&&(this.viewportFrames++%3===0||this.node.task==='oni'))this.hooks.hud?.(hud);
      const framing=this.hall?.quiet?'surrender':this.port?.channel?'channel':this.port?.view?'reunion':this.player.moveMode;
      this.world.follow(this.player.pos,this.yaw,this.pitch,STEP,this.shake,framing,this.shoulder);
      this.tide?.focus?.();
    }
    present(elapsed,alpha){
      const blend=alpha<1;
      if(blend)this.poses.blend(alpha,this.world);
      try{
        if(blend)this.world.clipView(this.player.pos);
        if(blend){
          this.player.model.motion?.attachments();
          for(const e of this.foes)e.model.stringPose?.();
        }
        this.summit?.grip();
        this.draw(elapsed);
        if(this.player.action.kind==='draw')this.hooks.aim?.(this.bowHUD());
        this.hooks.present?.(this);
      }finally{
        if(blend){
          this.poses.restore(this.world);
          this.summit?.grip();
          this.player.model.motion?.attachments();
          for(const e of this.foes)e.model.stringPose?.();
          this.world.camera.updateMatrixWorld();
        }
      }
    }
    tick(dt,skipDraw=false,now=this.wallTime+dt*1000){
      this.wallTime=now;
      if(!this.active||this.paused||!(dt>0))return;
      const elapsed=Math.min(dt,MAX_STEPS*STEP);
      this.droppedTime+=dt-elapsed;
      let remaining=elapsed-this.leadTime;
      for(let i=0;i<MAX_STEPS&&remaining>1e-9;i++){
        if(remaining<STEP-1e-9)this.poses.snapshot(this);
        // Quantize to the nearest tick, including events delivered in the
        // first half of a tick before its first 120 Hz presentation.
        this.consume(Math.min(now,now+(STEP*.5-remaining)*1000));
        if(!this.active||this.paused)return;
        this.simulate(skipDraw);
        if(!this.active||this.paused)return;
        remaining-=STEP;
      }
      this.leadTime=remaining< -1e-9?-remaining:0;
      if(skipDraw)return;
      // Limit presentation only. Input edges and 60 Hz physics above still run.
      const fps=this.world.display?.fps||0;
      this.frameDelta+=elapsed;
      if(fps){
        const period=1000/fps;
        if(this.lastCap!==fps||now-this.frameDue>period||this.frameDue-now>period)this.frameDue=now;
        this.lastCap=fps;
        if(now+.45<this.frameDue)return;
        this.frameDue+=period;
      }else this.lastCap=0;
      this.present(this.frameDelta,1-this.leadTime/STEP);this.frameDelta=0;
    }
    draw(dt){
      if(this.world.overlay?.visible)this.world.overlay.updateBodies([this.player,...this.foes]);
      this.world.shore?.actors(this.player,this.foes,this.time,this.settings.waterReflection!==false,!!this.markers[0]?.done);
      this.world.draw(dt,this.player.pos);
    }
  }
  window.AstraArena=Arena;
})();
