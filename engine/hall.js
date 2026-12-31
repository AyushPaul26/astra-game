// The captain's ink. Only a physically intercepted blade can cut a loose cord.
// All decisions, including the witness's progress, run on Arena's fixed clock.
(()=>{
  'use strict';
  const A=window.Astra3D;
  if(!A)return;
  const {v,clamp,damp}=A;
  const lessons={
    sweep:{wind:.9,lock:.51,active:.41,damage:19,range:2.46,
      cue:'Wide sweep',lesson:'Step inside the blade or time Q',sound:'ready'},
    thrust:{wind:.81,lock:.43,active:.36,damage:22,range:2.58,
      cue:'Straight thrust',lesson:'Move sideways or time Q',sound:'brace'},
    check:{wind:.59,lock:.32,active:.32,damage:15,range:1.64,
      cue:'Butt strike',lesson:'Step back or time Q',sound:'counter'}
  };
  class Hall {
    constructor(a,math){
      this.a=a;this.m=math;this.story=a.settings.difficulty==='story';
      this.elapsed=0;this.phase='rest';this.move='sweep';this.cords=3;
      this.quiet=false;this.repeats=0;this.cycle=0;this.arrowReady=0;
      a.nextWave=0;a.wave=1;
      a.world.hall?.carry?.(a.kit==='naginata');
      if(a.kit==='sword'){
        const e=this.captain=a.spawn('tomoe',...a.level.spawns.waves[0][0],true);
        e.yaw=math.faceDirection(e.pos,a.player.pos);
        this.begin('rest',.45);
        this.pose(0);
      }else this.escortStart();
    }
    begin(phase,duration){
      this.phase=phase;this.duration=duration;this.elapsed=0;
      this.captain.mode=phase;
    }
    get t(){return Math.min(1,this.elapsed/this.duration);}
    pose(speed){
      const a=this.a,e=this.captain;
      e.model.root.rotation.y=e.yaw;
      e.model.pose({time:a.time,speed,teacher:{
        move:this.move,phase:this.phase,t:this.t,cords:this.cords
      }});
      const ring=e.model.ring;
      a.groundRing(ring,e.pos,e.yaw);
      ring.material.color.setHex(this.phase==='wind'?0xffac59:0xfce3ae);
      ring.material.opacity=this.quiet?0:this.phase==='wind'&&a.settings.threatRings!==false?
        .21+this.t*.5:a.lockedEnemy===e?.33:0;
    }
    tell(text,life=1.05){
      this.note=text;this.noteEnd=this.a.time+life;
      this.a.say(text,life*1000);
    }
    // The bind is at the torso, not on the tip of her spear. Use the sweep
    // from the player's actual hilt and tip, with a forgiving vertical band.
    touchesCord(last,now){
      const anchor=this.captain.model.cord();
      const slack=this.story?.6:.46;
      return !!this.m.sweepHits(last,now,anchor.clone().add(v(0,-.54,0)),slack,1.08);
    }
    contact(attack,point){
      if(this.quiet)return;
      const a=this.a,e=this.captain,arrow=attack==='arrow';
      const hit=point||e.model.cord();
      if(arrow){
        // A drawn thrust leaves her guard narrow. A well timed shot can
        // break that preparation once, but arrows cannot spend a cord.
        if(this.phase==='wind'&&this.move==='thrust'&&this.t>.39&&a.time>this.arrowReady){
          this.arrowReady=a.time+3;
          this.begin('recover',.76);a.sound('hit',hit);
          this.tell('Thrust interrupted · Her guard was down');
        }else{
          if(this.phase==='rest'||this.phase==='seek')this.blockAt=a.time;
          a.sound('guard',hit);
          this.tell(this.phase==='open'?'Arrow glanced off armor · Cut the cord with J':
            this.phase==='strike'||this.phase==='recover'?'Arrow deflected by her breastplate':'Arrow deflected by her guard');
        }
        a.burst(hit,0xffd494,7,.27,0);
        return;
      }
      if(!attack?.struck)return;
      if(this.phase!=='open'){
        this.repeats++;
        a.sound('guard',hit);a.burst(hit,0xffdfad,6,.24,0);
        a.hitStop=Math.max(a.hitStop,.028);
        if(this.repeats===1)this.tell('Lacing covered · Wait for her commitment',.9);
        return;
      }
      this.cords--;
      a.burst(e.model.cord(),0xdd6036,13,.48,0);a.sound('snap',hit);
      a.hitStop=Math.max(a.hitStop,.064);a.shake=Math.max(a.shake,.85);this.repeats=0;
      a.flare(e.model.cord(),'star',.26);
      if(this.cords){
        this.begin('recover',.84);
        this.tell('Cord cut · '+this.cords+(this.cords===1?' remains':' remain'),.78);
      }else{
        this.begin('surrender',2.6);this.quiet=true;
        a.resetKeys();a.lock=false;a.lockedEnemy=null;a.shake=0;
        a.player.velocity.set(0,0,0);a.player.impulse.set(0,0,0);
        for(const arrow of a.arrows)a.world.dynamic.remove(arrow.mesh);
        a.arrows.length=0;
      }
    }
    wind(move){
      const d=lessons[move];
      this.move=move;this.begin('wind',d.wind*(this.story?1.36:1));
      this.captain.glinted=false;
      this.resolved=false;this.evaded=false;this.repeats=0;
      this.a.sound(d.sound,this.captain.pos);
    }
    expose(why){
      this.begin('open',this.story?2.12:1.42);
      this.reason=why;
      this.repeats=0;
      this.a.sound('cloth',this.captain.pos);
    }
    strike(prev,now){
      const a=this.a,e=this.captain,p=a.player;
      const {dist,sweepHits}=this.m;
      if(this.move!=='check')a.trail(prev,now,0xcadfea);
      if(this.resolved||a.coverBetween(e.pos,p.pos))return;
      const d=dist(e.pos,p.pos);
      const hit=sweepHits(prev,now,p.pos,.40,1.93);
      if(!hit){
        // A clean miss rewards the route that voided this specific attack.
        if(this.t>=.38&&this.t<=.83&&d<3.94){
          const lateral=Math.abs((p.pos.x-e.pos.x)*Math.cos(e.yaw)-(p.pos.z-e.pos.z)*Math.sin(e.yaw));
          const behind=(p.pos.x-e.pos.x)*Math.sin(e.yaw)+(p.pos.z-e.pos.z)*Math.cos(e.yaw)>0;
          if(this.move==='sweep'?d<1.29:this.move==='thrust'?lateral>.62||behind:d>1.74||behind)
            this.evaded=true;
        }
        return;
      }
      if(a.world.space.trace(e.pos.clone().add(v(0,1.13,0)),hit,.045))return;
      this.resolved=true;
      const before=a.stats.parries;
      const avoided=p.action.kind==='dodge'||p.inv>0;
      const guarded=p.action.kind==='guard';
      a.takeDamage(lessons[this.move].damage,e,'melee');
      if(a.stats.parries>before){
        e.impulse.set(0,0,0);e.stagger=0;
        this.expose('Deflected');
      }else if(avoided)this.evaded=true;
      else{
        this.evaded=false;
        this.tell(guarded?'Early guard · Meet the moving weapon':lessons[this.move].cue+' landed',.8);
      }
    }
    duel(dt){
      const a=this.a,p=a.player,e=this.captain;
      const {faceDirection,angleNear,rotate,dist}=this.m;
      const range=dist(e.pos,p.pos),facing=faceDirection(e.pos,p.pos);
      const prev=this.elapsed;
      this.elapsed+=dt;
      const data=lessons[this.move],space=a.world.space;
      let dx=0,dz=0;
      if(this.phase==='surrender'){
        if(prev<.43*this.duration&&this.t>=.43)a.sound('wood',e.pos);
        this.pose(0);return;
      }
      if(this.phase==='wind'){
        if(this.t<data.lock)e.yaw=rotate(e.yaw,facing,1-Math.exp(-8*dt));
        a.combat.warn(e,this.duration-this.elapsed,()=>this.edge().tip);
        if(this.t>=1){
          this.begin('strike',data.active);
          this.previous=this.edge();a.sound(this.move==='check'?'counter':'swing',e.pos);
        }
      }else if(this.phase==='strike'){
        if(this.move==='thrust'&&range>1.4){
          const lunge=Math.sin(Math.min(1,this.t*1.6)*Math.PI)*2.45;
          dx=-Math.sin(e.yaw)*lunge;dz=-Math.cos(e.yaw)*lunge;
        }
      }else if(this.phase==='open'){
        if(this.t>=1)this.begin('recover',.47);
      }else{
        e.yaw=rotate(e.yaw,facing,1-Math.exp(-6.7*dt));
        const clear=!a.coverBetween(e.pos,p.pos);
        const aligned=Math.abs(angleNear(e.yaw,facing))<.35;
        if(this.phase==='recover'&&this.t<1){
          if(range<2.29&&this.repeats===0){
            const speed=Math.sin(this.t*Math.PI)*3.15;
            dx=Math.sin(e.yaw)*speed;dz=Math.cos(e.yaw)*speed;
          }
          if(this.repeats>0&&this.t>.42&&range<1.77&&aligned&&clear)this.wind('check');
        }else if(this.t>=1||this.phase==='seek'){
          const close=range<1.56;
          const move=close?'check':this.cycle%2?'thrust':'sweep';
          if(aligned&&clear&&range<=lessons[move].range){
            if(!close)this.cycle++;
            this.wind(move);
          }else{
            if(this.phase!=='seek')this.begin('seek',1);
            const goal=space.steer(e.pos,p.pos),d=dist(e.pos,goal);
            if(d>.02&&(!clear||range>1.62)){
              const speed=Math.min(2.94,d/dt);
              dx=(goal.x-e.pos.x)*speed/d;dz=(goal.z-e.pos.z)*speed/d;
            }
          }
        }
      }
      a.move(e.pos,dx*dt,dz*dt);
      const speed=Math.hypot(dx,dz)/3;
      if(this.blockAt!=null&&a.time-this.blockAt<.23&&['rest','seek'].includes(this.phase)){
        e.model.root.rotation.y=e.yaw;
        e.model.pose({time:a.time,speed,teacher:{phase:'deflect',move:this.move,t:(a.time-this.blockAt)/.23,cords:this.cords}});
      }else this.pose(speed);
      if(this.phase==='strike'){
        const now=this.edge();
        this.strike(this.previous,now);this.previous=now;
        if(this.phase==='strike'&&this.t>=1){
          if(this.evaded)this.expose(this.move==='sweep'?'Inside the sweep':this.move==='thrust'?'Off the line':'Clear of the haft');
          else this.begin('recover',this.move==='thrust'?.91:.66);
        }
      }
    }
    edge(){return this.move==='check'?this.captain.model.haft():this.captain.model.edge();}
    standDown(dt){
      const a=this.a,p=a.player,e=this.captain;
      const d=this.m.dist(e.pos,p.pos);
      if(d<2.05){
        const k=Math.min(1.35*dt,2.05-d)/Math.max(.01,d);
        a.move(p.pos,(p.pos.x-e.pos.x)*k,(p.pos.z-e.pos.z)*k);
      }
      if(p.action.kind!=='idle')a.setAction('idle');
      if(!a.settings.motion)a.yaw=this.m.rotate(a.yaw,this.m.faceDirection(p.pos,e.pos),1-Math.exp(-3.8*dt));
      p.model.root.rotation.y=p.yaw=this.m.rotate(p.yaw,this.m.faceDirection(p.pos,e.pos),.21);
      if(!p.grounded){
        const ground=a.world.space.footing(p.pos).y;
        p.vy-=19*dt;p.pos.y=Math.max(ground,p.pos.y+p.vy*dt);
        if(p.pos.y===ground){p.vy=0;p.grounded=true;}
      }
      p.model.pose({time:a.time,speed:0,phase:'standDown',weapon:a.kit});
    }
    escortStart(){
      const a=this.a,p=a.player,space=a.world.space;
      const sites=a.level.escort;
      p.pos.copy(space.spawn(...sites.player));
      const model=A.fighter(a.world,'tomoe','naginata');
      const pos=model.root.position;
      pos.copy(space.spawn(...sites.witness,[p.pos]));
      this.witness={model,pos,speed:0,steps:0};
      model.ring.material.opacity=0;
      model.pose({time:0,teacher:{phase:'escort',move:'sweep',t:0,cords:0}});
      this.startZ=pos.z;this.landing=sites.landing;
      // One deployment, including after Retry. Only hostile guards enter the
      // formation and target pool. The captain keeps the wall-side route.
      a.node.waves[0].forEach((type,i)=>{
        const enemy=a.spawn(type,...sites.guards[i],true);
        enemy.ready=.54+.25*i;
      });
    }
    escort(dt){
      const a=this.a,p=a.player,{dist}=this.m;
      const w=this.witness,loc=w.pos;
      const alive=a.foes.filter(e=>e.hp>0);
      const pressure=alive.some(e=>!e.ranged&&e.stagger<=0&&dist(e.pos,loc)<2.48);
      const holding=dist(p.pos,loc)<4.2&&p.pos.z<loc.z+1.32&&p.pos.z< -13.24;
      // Every successful guard displacement or break creates time to move.
      // Once the lane is clear she walks the rest without an invisible leash.
      const blocked=pressure||alive.length&&!holding;
      const remaining=loc.z-this.landing;
      const walking=!blocked&&remaining>.012;
      w.speed=damp(w.speed,walking?1.47:0,10,dt);
      const before=loc.z;
      if(remaining>0){
        // Shift into the spare half of the stair if Arun stands in her way.
        const lane=Math.abs(p.pos.z-loc.z)<1.45&&p.pos.x>4.28?3.62:4.84;
        const dx=clamp(lane-loc.x,-dt*1.7,dt*1.7);
        a.move(loc,dx,-Math.min(remaining,w.speed*dt));
      }
      w.steps+=before-loc.z;
      if(w.steps>.98){w.steps-=.98;a.sound('stepWood',loc);}
      w.model.pose({time:a.time,speed:w.speed/1.65,teacher:{phase:'escort',move:'sweep',t:0,cords:0}});
      this.safe=loc.z<=this.landing+.02;
      a.hint=this.safe?'The ledger is safe':pressure?'Drive the guards away from Tomoe':
        blocked?'Stay near Tomoe and hold the stair':alive.length?'Protect her climb':'Stair clear · Tomoe has the book';
      a.extra='Tomoe · '+Math.min(100,Math.round((this.startZ-loc.z)/(this.startZ-this.landing)*100))+'%';
      return this.safe;
    }
    advice(){
      if(this.quiet)return '';
      if(this.phase==='open')return this.reason+' · Cord exposed · Close in and cut with J';
      const d=lessons[this.move];
      if(this.phase==='wind'||this.phase==='strike')return d.cue+' · '+d.lesson;
      if(this.a.time<this.noteEnd)return this.note;
      return 'Watch her rear hand · Deflect or evade to expose a cord';
    }
    tick(dt){
      const a=this.a;
      if(this.captain){
        a.hint=this.advice();
        a.highlight(this.quiet?null:this.captain.model.cord(),this.phase==='open');
      }
      const done=this.captain?this.quiet&&this.t>=1:this.escort(dt);
      if(done){
        a.completeTimer+=dt;
        if(!a.finished&&a.completeTimer>(this.captain?0:.46)){
          a.active=false;a.finished=true;a.resetKeys();
          a.hooks.complete?.(a.stats);
        }
      }
      return {hp:a.player.hp,focus:a.player.focus,hint:a.hint,extra:a.extra,
        boss:this.captain&&!this.quiet?{name:'Tomoe · '+this.cords+(this.cords===1?' cord':' cords'),value:this.cords/3}:null};
    }
  }
  A.Hall=Hall;
})();
