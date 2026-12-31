// Chapter I / in-place motion adapter. Animation never writes the world root or applies damage.
(()=>{
  'use strict';
  const A=window.Astra3D,{T,v,clamp}=A,{clips}=globalThis.ArunStudy;
  const rad=Math.PI/180,tau=2*Math.PI,Q=()=>new T.Quaternion(),up=v(0,1,0);
  const sat=x=>clamp(x,0,1);
  const smooth=x=>sat(x)**2*(3-2*sat(x));
  const delta=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
  const mix=(a,b,t)=>a+(b-a)*t;
  const strike=id=>id==='heavy'||id.startsWith('light');
  const aimed=id=>id==='draw'||id==='hold'||id==='release';
  const travel=id=>!!clips[id]?.length;
  const required='idle ready start walk run strafeL strafeR backpedal stopL stopR pivot90L pivot90R pivot180L pivot180R jump land dodge light1 light2 light3 heavy guard deflect draw hold release hitFront hitBack hitL hitR stagger defeat';
  const good=required.split(' ').every(id=>clips[id]?.name===id)&&
    Object.values(clips).every(c=>c.frames.every((k,i)=>k.length===31&&k.every(Number.isFinite)&&
    (!i||c.frames[i-1][0]<k[0]))&&c.frames[0][0]===0&&c.frames.at(-1)[0]===c.duration);
  if(!good)throw Error('Invalid Arun study keyframes');
  // Cubic interpolation with bounded tangents. The endpoints of a cycle use the opposite half's tangent.
  function evaluate(clip,t,out){
    const rows=clip.frames;
    t=clip.loop?t%clip.duration:clamp(t,0,clip.duration);
    let k=1;while(k<rows.length-1&&rows[k][0]<t)k++;
    const a=rows[k-1],b=rows[k],h=b[0]-a[0],u=sat((t-a[0])/h),s=u*u*(3-2*u);
    const l=rows[k-2]||(clip.loop?rows.at(-2):a),r=rows[k+1]||(clip.loop?rows[1]:b);
    for(let j=1;j<a.length;j++){
      const m0=(b[j]-l[j])*.43,m1=(r[j]-a[j])*.43;
      out[j-1]=mix(a[j],b[j],s)+u*(1-u)*((1-u)*m0-u*m1);
    }
    return out;
  }
  function advance(clip,t){
    if(t<=0)return 0;
    const rows=clip.lunge;
    for(let i=1;i<rows.length;i++){
      const [a,x]=rows[i-1],[b,y]=rows[i];
      if(t<=b)return mix(x,y,smooth((t-a)/(b-a)));
    }
    return rows.at(-1)[1];
  }
  // Solve in world space, then write only parent-relative joint rotations.
  function aimBone(bone,child,dir){
    const local=dir.normalize().applyQuaternion(bone.parent.getWorldQuaternion(Q()).invert());
    bone.quaternion.setFromUnitVectors(child.position.clone().normalize(),local);
  }
  function reach(upper,lower,end,goal,pole){
    const origin=upper.getWorldPosition(v()),line=goal.clone().sub(origin);
    const a=lower.position.length(),b=end.position.length(),d=clamp(line.length(),Math.abs(a-b)+.001,a+b-.0001);
    const f=(a*a+d*d-b*b)/(2*d);
    line.normalize();
    const bend=pole.clone().addScaledVector(line,-pole.dot(line)).normalize();
    const knee=origin.clone().addScaledVector(line,f).addScaledVector(bend,Math.sqrt(Math.max(0,a*a-f*f)));
    aimBone(upper,lower,knee.clone().sub(origin));
    aimBone(lower,end,origin.clone().addScaledVector(line,d).sub(knee));
  }
  const absolute=(bone,rot)=>bone.quaternion.copy(bone.parent.getWorldQuaternion(Q()).invert().multiply(rot));
  function create(model,world,rig){
    const {root,body}=model;
    const {hips,chest,head,arm,elbow,hand,thigh,shin,foot,scarf1,scarf2,pony,held,tools}=rig;
    const sole=model.rig ? .084 : .064;
    const baseHip=hips.position.clone(),sword=tools.sword,bow=tools.bow;
    const current=new Float64Array(30),pose=new Float64Array(30),legs=new Float64Array(30),previous=new Float64Array(30);
    const feet=foot.map((bone,i)=>({bone,side:i?'R':'L',anchor:null,id:0,contact:false,point:v(),lock:Q(),height:0}));
    let state='idle',clock=0,blend=.12,elapsed=.12,cycle=0,grounded=true,wasMoving=false,intent=null;
    let special='',remaining=0,secondary=0,velocity=0,drag=0,aiming=false,nocked=false;
    let clip=clips.idle,lower='',pelvis=0,distance=0,initial=true;
    const cues=[];
    // Bow grip centre is at (0, .125, -.23) in its own space. Keep the wrist pivot
    // identical for both tools, including on fractional frames crossing a swap.
    bow.position.set(0,-.125,.23);
    // Keep the native bow mesh and replace the rigid string with two articulated halves.
    const straight=bow.children.at(-1);straight.visible=false;
    const strings=[straight.clone(),straight.clone()];
    const stringPoint=v(),nock=v();
    for(const s of strings){s.visible=true;bow.add(s);}
    const shaft=new T.Mesh(new T.CylinderGeometry(.008,.009,1,6),straight.material);
    const point=new T.Mesh(new T.ConeGeometry(.023,.083,7),sword.children[0].material);
    bow.add(shaft,point);
    function segment(m,a,b,r){
      const d=b.clone().sub(a);
      m.position.copy(a).lerp(b,.5);m.scale.set(r,d.length(),r);
      m.quaternion.setFromUnitVectors(up,d.normalize());
    }
    // Called also after interpolation. No gameplay events are emitted from this path.
    function attachments(){
      if(!aiming)return;
      bow.updateWorldMatrix(true,false);
      const a=v(0,-.62,.08),b=v(0,.87,.08);
      if(nocked)stringPoint.copy(bow.worldToLocal(hand[0].getWorldPosition(v())));
      else stringPoint.copy(a).lerp(b,.5);
      segment(strings[0],a,stringPoint,.012);segment(strings[1],stringPoint,b,.012);
      shaft.visible=point.visible=nocked;
      if(nocked){
        const end=stringPoint.clone().add(v(0,0,-.72));
        segment(shaft,stringPoint,end,1);point.position.copy(end);point.rotation.x=-Math.PI/2;
      }
      nock.copy(bow.localToWorld(stringPoint.clone()));
    }
    function loose(){
      const origin=nock.clone();
      nocked=false;
      attachments();
      return origin;
    }
    function drawBow(input,time){
      const yaw=root.rotation.y,pitch=clamp((.24-(input.pitch??.24))*1.35,-.45,.32);
      const q=Q().setFromEuler(new T.Euler(pitch,yaw,0,'YXZ'));
      const center=root.position.clone().add(v(0,1.57,0));
      const extension=current[28],pull=current[29];
      const weight=state==='draw'?smooth(time/clips.draw.events.nock):
        state==='release'?smooth((clips.release.duration-time)/.20):1;
      for(let i=0;i<2;i++){
        // Keep the draw line outside the chest plate and bring the wrists to it together.
        const target=center.clone().add(v(.224,0,-extension+(i?0:.31+pull)).applyQuaternion(q));
        if(weight<1)target.lerp(hand[i].getWorldPosition(v()),1-weight);
        const pole=v(i?.65:-.94,-.63,.44).applyQuaternion(q);
        reach(arm[i],elbow[i],hand[i],target,pole);
        absolute(hand[i],q);
      }
      held.rotation.set(0,0,0);
      nocked=state==='draw'?time>=clips.draw.events.nock:state!=='release'||time<=1e-6;
      attachments();
    }
    function apply(values){
      hips.position.copy(baseHip);hips.position.y+=values[3];
      const rot=(b,i)=>b.rotation.set(values[i]*rad,values[i+1]*rad,values[i+2]*rad);
      rot(hips,0);rot(chest,4);rot(head,7);
      for(let i=0;i<2;i++){
        const l=10+4*i,u=18+4*i;
        thigh[i].rotation.set(values[l]*rad,0,values[l+3]*rad);
        shin[i].rotation.set(values[l+1]*rad,0,0);foot[i].rotation.set(values[l+2]*rad,0,0);
        arm[i].rotation.set(values[u]*rad,values[u+1]*rad,values[u+2]*rad,'YXZ');
        elbow[i].rotation.set(values[u+3]*rad,0,0);
        hand[i].rotation.set(0,0,0);
      }
      held.rotation.set(values[26]*rad,0,values[27]*rad);
      aiming=aimed(state);sword.visible=!aiming;bow.visible=aiming;
      if(!aiming)nocked=shaft.visible=point.visible=false;
    }
    function chooseTravel(input){
      const {speed,forward=1,lateral=0}=input;
      if(speed<.18)return input.engaged?'ready':'idle';
      if(input.strafe||input.action.kind==='draw'||input.action.kind==='guard'){
        if(Math.abs(lateral)>.47)return lateral>0?'strafeR':'strafeL';
        if(forward<-.38)return 'backpedal';
      }
      return speed<3.55?'walk':'run';
    }
    function choose(input,dt){
      const {action:a,time,speed,intentYaw,grounded:onGround}=input;
      const moving=intentYaw!=null;
      remaining=Math.max(0,remaining-dt);
      function play(id){special=id;remaining=clips[id].duration;}
      if(onGround&&!grounded)play('land');
      else if(onGround&&a.kind==='idle'){
        const change=moving&&intent!=null?delta(intent,intentYaw):0;
        if(moving&&wasMoving&&!input.strafe&&Math.abs(change)>1.13)
          play('pivot'+(Math.abs(change)>2.45?'180':'90')+(change>0?'L':'R'));
        else if(wasMoving&&!moving&&speed>.28)play(cycle<.5?'stopL':'stopR');
        else if(!wasMoving&&moving&&speed>.2&&special!=='land')play('start');
      }
      grounded=onGround;wasMoving=moving;intent=intentYaw;
      let id,at=0;
      lower=chooseTravel(input);
      const gait=clips[lower];
      if(gait.length&&onGround){
        const travelled=Math.max(0,input.travel??speed*dt);
        cycle=(cycle+travelled/gait.length)%1;distance+=travelled;
      }
      const span=time-a.start;
      if(a.kind==='dead'){id='defeat';at=span;}
      else if(a.kind==='melee'){id=a.motion.name;at=a.clipTime??a.t;}
      else if(a.kind==='stun'){
        id=a.reaction||'hitFront';
        // Retain the authoritative stun window even for a longer collapse study.
        at=id==='stagger'?clips[id].duration*sat(span/(a.until-a.start)):span;
      }
      else if(a.kind==='dodge'){id='dodge';at=span;}
      else if(input.deflect>0){id='deflect';at=clips.deflect.duration-input.deflect;}
      else if(a.kind==='guard'){id='guard';at=span;}
      else if(a.kind==='draw'){id=span<clips.draw.duration?'draw':'hold';at=id==='draw'?span:span-clips.draw.duration;}
      else if(a.kind==='release'||a.kind==='recovery'){id='release';at=a.shot?0:time-a.fired;}
      else if(!onGround){id='jump';at=state===id?clock+dt:0;}
      else if(remaining>0&&special){id=special;at=clips[id].duration-remaining;}
      else {id=lower;at=gait.length?cycle*gait.duration:state===id?clock+dt:0;}
      const changed=id!==state||strike(id)&&clock>at;
      cues.length=0;
      const markers=clips[id].events;
      if(markers)for(const name in markers){
        if((changed||clock<markers[name])&&at>=markers[name])cues.push(name);
      }
      if(changed){
        previous.set(current);elapsed=0;
        blend=strike(id)?.056:id.startsWith('hit')||id==='deflect'?.038:aimed(id)?.046:.086;
      }
      if(a.kind!=='idle'){remaining=0;special='';}
      state=id;clip=clips[id];clock=at;
      evaluate(clip,at,pose);
      // Aim and guard can borrow legs only while grounded. Strikes, rolls and reactions stay full body.
      if((aimed(id)||id==='guard')&&gait.length&&onGround){
        evaluate(gait,cycle*gait.duration,legs);
        pose[3]=legs[3];pose.set(legs.subarray(10,18),10);
      }
      elapsed+=dt;
      const f=initial?1:smooth(elapsed/blend);
      for(let j=0;j<current.length;j++)current[j]=mix(previous[j],pose[j],f);
      initial=false;
    }
    function plant(input){
      const {speed,grounded:onGround}=input;
      const gait=clips[lower],walking=travel(state)||aimed(state)||state==='guard';
      const support=onGround&&state!=='dodge'&&state!=='defeat'&&state!=='jump';
      const stopped=speed<.15&&(walking||state==='idle'||state==='ready'||state.startsWith('stop')||state==='land');
      const q=root.quaternion,yaw=root.rotation.y,forward=v(0,0,-1).applyQuaternion(q);
      let adjust=0;
      for(const [i,f] of feet.entries()){
        const window=gait?.plants?.[i],stance=walking&&window&&cycle>=window[0]&&cycle<window[1];
        const mode=stopped?'stationary':stance?lower:'';
        f.landed=!!(support&&stance&&!stopped&&mode!==f.mode);
        if(!support||!mode||f.mode!==mode)f.anchor=null;
        f.mode=mode;
        if(mode&&support){
          if(!f.anchor){
            const x=(i?1:-1)*.157;
            const center=v(x,0,stopped?(input.engaged?(i?-.13:.09):-.014):0).applyQuaternion(q).add(root.position);
            if(!stopped){
              const ahead=((window[1]+window[0])*.5-cycle)*gait.length;
              center.addScaledVector(v(input.lateral||0,0,-(input.forward??1)).applyQuaternion(q),clamp(ahead,-.34,.34));
            }
            const floor=world.space.support(center.x,center.z);
            if(floor&&Math.abs(floor.y-root.position.y)<.27){
              f.anchor=center;f.anchor.y=floor.y+sole;
              f.lock.setFromUnitVectors(up,floor.normal||up).multiply(Q().setFromAxisAngle(up,yaw));
              f.id++;
            }
          }
          if(f.anchor){
            const start=thigh[i].getWorldPosition(v()),dx=start.x-f.anchor.x,dz=start.z-f.anchor.z;
            const horizontal=dx*dx+dz*dz;
            const reachY=Math.sqrt(Math.max(0,.937**2-horizontal));
            const offset=f.anchor.y+reachY-start.y;
            if(horizontal>.56**2||offset<-.22)f.anchor=null;
            else adjust=Math.min(adjust,offset);
          }
        }
      }
      pelvis=support?clamp(adjust,-.22,.09):0;
      hips.position.y+=pelvis;
      for(const [i,f] of feet.entries()){
        f.contact=!!f.anchor;
        const goal=f.bone.getWorldPosition(v());
        if(support){
          const floor=world.space.support(goal.x,goal.z);
          if(f.anchor||floor&&Math.abs(floor.y-root.position.y)<=.27&&goal.y<floor.y+sole){
            const target=f.anchor||goal.setY(floor.y+sole);
            reach(thigh[i],shin[i],f.bone,target,forward);
            absolute(f.bone,f.anchor?f.lock:q);
          }
        }
        f.bone.updateWorldMatrix(true,false);
        f.point.copy(f.bone.localToWorld(v(0,-sole,0)));
      }
    }
    function springs(dt,speed,duck){
      const prone=state==='defeat'?smooth((clock-.24)/.38):0;
      const goal=mix(-.23-.73*sat(speed/6.13)-(duck?.46:0),.29,prone);
      velocity+=((goal-secondary)*84-10*velocity)*dt;secondary+=velocity*dt;
      drag=mix(drag,secondary,1-Math.exp(-12*dt));
      scarf1.rotation.set(mix(secondary,.22,prone),.13,.09-current[2]*.006);
      scarf2.rotation.set(mix(.47*drag,-.18,prone),-.10,.18+velocity*.007);
      pony.rotation.x=clamp(-.14*velocity,-.3,.3);
    }
    function update(input){
      choose(input,input.dt);apply(current);
      plant(input);
      if(aiming)drawBow(input,clock);
      springs(input.dt,input.speed,state==='dodge');
    }
    function sample(d){
      sword.updateWorldMatrix(true,false);
      if(d>=1.24)return sword.localToWorld(v(.084,1.26,0));
      if(d<=.18)return sword.localToWorld(v(0,.217,0));
      return sword.localToWorld(v(.084*((d-.18)/1.06)**2,d,0));
    }
    function preview(id,t){
      state=id;clip=clips[id];clock=t;lower=id;
      cycle=clip.length?(t/clip.duration)%1:0;
      evaluate(clip,t,current);apply(current);
      // Scrubbing has no root history. Solve the plant relative to the current stride,
      // so seeking backwards or skipping a lift cannot keep an old world anchor.
      for(const f of feet)f.anchor=null;
      const lateral=id==='strafeL'?-1:id==='strafeR'?1:0;
      plant({speed:clip.length?clip.length/clip.duration:0,grounded:!['jump','dodge','defeat'].includes(id),
        lateral,forward:lateral?0:id==='backpedal'?-1:1});
      if(aiming)drawBow({},t);
      springs(1/60,clip.length?clip.length/clip.duration:0,id==='dodge');
    }
    return {update,preview,attachments,loose,sample,advance,clips,cues,feet,nock,strings,shaft,point,
      sword,bow,held,hand,foot,sole,get state(){return state;},get clock(){return clock;},
      get cycle(){return cycle;},get pelvis(){return pelvis;},get lower(){return lower;},
      get distance(){return distance;},get nocked(){return nocked;}};
  }
  A.arunMotion={create,clips,evaluate,reach,absolute};
})();
