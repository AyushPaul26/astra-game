// The finishing pass on movement. Gameplay poses decide where blades and bodies are.
// This layer only shapes what is drawn: weight, balance, planted feet, eyes on the
// opponent. World.draw applies it just before drawing and takes it off afterwards.
(() => {
  'use strict';
  const A=window.Astra3D;
  if(!A)return;
  const {T,v,clamp,damp}=A;
  const Q=()=>new T.Quaternion();
  const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};
  const FADE=.12;
  const p0=v(),p1=v(),line=v(),bend=v(),knee=v(),aim=v(),flat=v(),qa=Q(),qb=Q(),euler=new T.Euler();
  // Point one bone at a world direction, keeping its length.
  function point(bone,child,dir){
    bone.parent.getWorldQuaternion(qa).invert();
    aim.copy(dir).normalize().applyQuaternion(qa);
    bone.quaternion.setFromUnitVectors(flat.copy(child.position).normalize(),aim);
    bone.updateWorldMatrix(false,false);
  }
  // Two joints reach a world point. `pole` says which way the knee or elbow bends.
  function reach(upper,lower,end,goal,pole){
    upper.updateWorldMatrix(true,false);
    upper.getWorldPosition(p0);line.copy(goal).sub(p0);
    const size=upper.getWorldScale(flat).x,a=lower.position.length()*size,b=end.position.length()*size;
    const d=clamp(line.length(),Math.abs(a-b)+.001,a+b-.0005),f=(a*a+d*d-b*b)/(2*d);
    line.normalize();
    bend.copy(pole).addScaledVector(line,-pole.dot(line)).normalize();
    knee.copy(p0).addScaledVector(line,f).addScaledVector(bend,Math.sqrt(Math.max(0,a*a-f*f)));
    p1.copy(p0).addScaledVector(line,d);
    point(upper,lower,aim.copy(knee).sub(p0));
    lower.updateWorldMatrix(false,false);
    point(lower,end,aim.copy(p1).sub(knee));
    end.updateWorldMatrix(false,false);
  }
  const face=(bone,world)=>{bone.quaternion.copy(bone.parent.getWorldQuaternion(qa).invert().multiply(world));bone.updateWorldMatrix(false,false);};

  // What a character is doing, in one word, whichever system drives it.
  function doing(input){
    if(!input)return 'idle';
    const a=input.action,kind=a&&typeof a==='object'?a.kind:null;
    if(input.teacher)return input.teacher.phase==='wind'?'wind':input.teacher.phase==='strike'?'strike':'guard';
    if(kind==='melee')return input.phase||'strike';
    if(kind==='draw')return 'bow';
    if(kind==='release'||kind==='recovery')return 'bow';
    if(kind==='dead')return 'down';
    if(kind==='stun')return 'hit';
    if(kind==='dodge'||kind==='guard')return kind;
    if(input.grounded===false)return 'jump';
    return input.phase||'idle';
  }

  class AnimationController {
    constructor(person){
      this.person=person;this.saved=[];
      this.velocity=v();this.place=null;this.push=v();
      this.pitch=0;this.roll=0;this.look=[0,0];this.dip=0;this.aim=0;this.sink=0;
      this.twist=0;this.trail=0;this.trailSpeed=0;this.lastTwist=null;
      this.state='idle';this.elapsed=1;this.fade=FADE;
      this.shown=null;this.offset=null;
      this.feet=[0,0];
    }
    hold(bone){this.saved.push([bone,bone.quaternion.clone(),bone.position.y]);}
    rest(){
      for(const [bone,q,y] of this.saved){bone.quaternion.copy(q);bone.position.y=y;}
      this.saved.length=0;
    }
    update(dt,world){
      this.rest();
      const {root,hips,chest,head,thigh,shin,foot,arm,elbow}=this.person,input=this.person.input;
      if(!root.visible||!root.parent||(input?.life??1)<1||!dt)return;
      const calm=world.reduced?.35:1,state=doing(input),busy=state==='wind'||state==='strike';
      const bones=[hips,chest,head,...thigh,...shin,...foot,...arm,...elbow];
      for(const b of bones)this.hold(b);
      root.updateWorldMatrix(true,true);

      // Cross-fade: carry the difference from the last drawn pose and let it die
      // away over 0.12 s. A strike keeps its exact timing, so it fades faster.
      if(state!==this.state){
        if(this.shown){this.offset=bones.map((b,i)=>this.shown[i].clone().multiply(qa.copy(b.quaternion).invert()));this.elapsed=0;}
        this.fade=state==='strike'?.045:state==='hit'||state==='guard'?.07:FADE;
        this.state=state;
      }
      this.elapsed+=dt;
      const carry=this.offset&&!this.person.exact&&!this.person.authored&&state!=='bow'?1-smooth(this.elapsed/this.fade):0;
      if(carry>0)bones.forEach((b,i)=>{b.quaternion.premultiply(qa.identity().slerp(this.offset[i],carry));});
      else this.offset=null;

      // Weight: lean into acceleration, bank into turns, settle after stopping.
      if(!this.place||this.place.distanceToSquared(root.position)>1.2){this.place=root.position.clone();this.velocity.set(0,0,0);this.push.set(0,0,0);}
      p0.copy(root.position).sub(this.place).divideScalar(dt);this.place.copy(root.position);p0.y=0;
      p1.copy(p0).sub(this.velocity);
      this.velocity.lerp(p0,1-Math.exp(-dt*16));
      this.push.lerp(p1.multiplyScalar(6),1-Math.exp(-dt*9));
      const yaw=root.rotation.y,ahead=-(this.push.x*Math.sin(yaw)+this.push.z*Math.cos(yaw)),aside=this.push.x*Math.cos(yaw)-this.push.z*Math.sin(yaw);
      const free=busy||state==='bow'||state==='dodge'?.25:1;
      this.pitch=damp(this.pitch,clamp(ahead*.011,-.15,.13)*free*calm,10,dt);
      this.roll=damp(this.roll,clamp(-aside*.011,-.12,.12)*free*calm,10,dt);
      // Follow-through: the head and shoulders arrive just after the hips do.
      const twist=chest.rotation.y+hips.rotation.y,rate=this.lastTwist===null?0:clamp((twist-this.lastTwist)/dt,-14,14);
      this.lastTwist=twist;
      this.trailSpeed+=((-rate*.016-this.trail)*190-this.trailSpeed*17)*Math.min(dt,.033);
      this.trail=clamp(this.trail+this.trailSpeed*Math.min(dt,.033),-.2,.2);
      // Anticipation: sink on the wind-up, then rise through the blow.
      const load=state==='wind'?smooth((input?.drive??.5)*1.6):state==='jump'?-.25:0;
      this.dip=damp(this.dip,load*.052*calm,state==='wind'?14:20,dt);
      // The bow follows the aim through the spine, not only the wrists.
      const pitch=state==='bow'&&!this.person.exact&&!this.person.authored&&input?.pitch!==undefined?clamp((.24-input.pitch)*1.1,-.4,.35):0;
      this.aim=damp(this.aim,pitch,12,dt);

      if(!this.person.exact){
        chest.rotation.x-=this.pitch*.7;chest.rotation.z+=this.roll*.7;
        chest.quaternion.premultiply(qa.setFromEuler(euler.set(this.aim*.75,0,0)));
      }
      head.rotation.y+=this.trail*.8*calm;head.rotation.z-=this.roll*.5;head.rotation.x+=this.pitch*.45+this.aim*.2;

      // Eyes on whoever matters, within what a neck allows.
      const target=this.person.regard?.();
      let turn=0,tip=0;
      if(target&&state!=='dodge'&&state!=='down'){
        head.parent.updateWorldMatrix(true,false);
        head.parent.worldToLocal(p0.copy(target));p0.sub(head.position);
        const side=Math.atan2(-p0.x,-p0.z);
        if(Math.abs(side)<1.75){
          turn=clamp(side-head.rotation.y,-.75,.75);
          tip=clamp(Math.atan2(p0.y,Math.hypot(p0.x,p0.z))-head.rotation.x,-.34,.30);
        }
      }
      const share=busy?.35:.75;
      this.look[0]=damp(this.look[0],turn*share,7,dt);this.look[1]=damp(this.look[1],tip*share,7,dt);
      head.rotation.y+=this.look[0];head.rotation.x+=this.look[1];
      this.ground(dt,world,state,carry);
      if(!this.shown)this.shown=bones.map(b=>b.quaternion.clone());
      else bones.forEach((b,i)=>this.shown[i].copy(b.quaternion));
    }
    // Feet meet the step under them, and stay put while the hips dip.
    ground(dt,world,state,carry){
      const {root,hips,thigh,shin,foot,scale=1}=this.person,exact=this.person.exact||this.person.authored;
      const air=state==='jump'||state==='dodge'||state==='down',level=!exact&&!air&&world.space?.support;
      if(exact||air){this.sink=damp(this.sink,0,12,dt);return;}
      const goals=[],turns=[];let low=0;
      for(let i=0;i<2;i++){
        foot[i].updateWorldMatrix(true,false);
        const at=foot[i].getWorldPosition(v()),floor=level?world.space.support(at.x,at.z):null;
        let rise=floor?floor.y-root.position.y:0;
        if(Math.abs(rise)>.27)rise=0;
        this.feet[i]=damp(this.feet[i],rise,18,dt);
        at.y+=this.feet[i];low=Math.min(low,this.feet[i]);
        goals.push(at);turns.push(foot[i].getWorldQuaternion(Q()));
      }
      this.sink=damp(this.sink,low,14,dt);
      const drop=this.sink-this.dip*scale;
      if(Math.abs(drop)<.0015&&Math.abs(this.feet[0])+Math.abs(this.feet[1])<.0015)return;
      hips.position.y+=drop/scale;hips.updateWorldMatrix(true,true);
      root.getWorldQuaternion(qb);bend.set(0,0,-1).applyQuaternion(qb);
      const forward=bend.clone();
      for(let i=0;i<2;i++){reach(thigh[i],shin[i],foot[i],goals[i],forward);face(foot[i],turns[i]);}
    }
  }

  // ---- Clips on an imported skeleton ----------------------------------------
  // Weights move toward the wanted clip over 0.12 s, never in one jump.
  class ClipMixer {
    constructor(body,clips){
      this.mixer=new T.AnimationMixer(body);this.actions=new Map();
      for(const [id,clip] of clips){
        const a=this.mixer.clipAction(clip);a.play();a.setEffectiveWeight(0);a.paused=!loops.has(id);
        this.actions.set(id,{action:a,weight:0,length:clip.duration});
      }
    }
    has(id){return this.actions.has(id);}
    // Returns how much the clips own the body, from 0 to 1.
    update(dt,want,{rate=1,at=null,fade=FADE}={}){
      let total=0;
      for(const [id,s] of this.actions){
        const goal=id===want?1:0,step=dt/fade;
        s.weight=clamp(s.weight+clamp(goal-s.weight,-step,step),0,1);
        s.action.setEffectiveWeight(smooth(s.weight));
        if(id===want&&at!==null){s.action.paused=true;s.action.time=clamp(at,0,.999)*s.length;}
        else if(id===want){s.action.paused=false;s.action.setEffectiveTimeScale(rate);}
        total+=s.weight;
      }
      this.mixer.update(dt);
      return clamp(total,0,1);
    }
    dispose(){this.mixer.stopAllAction();this.mixer.uncacheRoot(this.mixer.getRoot());}
  }
  const loops=new Set(['idle','ready','walk','run','strafeL','strafeR','backpedal','guard','aim','talk','sit']);
  A.animate={AnimationController,ClipMixer,reach,face,doing,smooth,loops,FADE};
})();
