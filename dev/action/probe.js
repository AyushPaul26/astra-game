// Read-only measurements on the attached actor, independent of the gameplay contact code.
(()=>{
  'use strict';
  const round=n=>+n.toFixed(8);
  function probe(a,tape,trace){
    const tick=MotionQA.attach(a,tape),p=a.player,m=p.model.motion,{v}=Astra3D;
    const {simulate,draw,launch,damageEnemy,bladeContact}=a;
    const d={states:[],surfaces:[],hits:[],shots:[],hpLoss:[],cues:[],sweeps:0,outsideTick:0,
      flatSim:{intervals:0,samples:0,drift:0},flatDisplay:{intervals:0,samples:0,drift:0},
      grip:0,nock:0,blade:0,drawChecks:0,stringChecks:0,airLocks:0,minPelvis:0,wall:[],steps:[],frames:0,aimGaits:[]};
    const fixed={},display={},previous={},current={};
    let sim=false,serial=0,last,part,hp=p.hp,melee=null;
    const peak=(name,value)=>{d[name]=Math.max(d[name],value);};
    const world=(bone,pt)=>{bone.updateWorldMatrix(true,false);return bone.localToWorld(pt);};
    // Independent mesh check. Select the toe and heel on the bottom row of
    // the imported boots using rest positions, then skin the actual vertices.
    let edges;
    if(m&&p.model.rig&&tape===MotionQA.tapes.flat){
      edges={L:[],R:[]};
      p.model.root.traverse(o=>{
        if(!o.isSkinnedMesh)return;
        const pos=o.geometry.attributes.position;
        for(let i=0;i<pos.count;i++){
          if(Math.abs(pos.getY(i))>.0001)continue;
          const pair=edges[pos.getX(i)<0?'L':'R'],z=pos.getZ(i);
          if(!pair[0]||z<pair[0].z)pair[0]={o,i,z};
          if(!pair[1]||z>pair[1].z)pair[1]={o,i,z};
        }
      });
      d.boot={vertices:edges.L.length+edges.R.length,samples:0,drift:0,floorError:0};
    }
    function soles(cache,metrics,fractional){
      if(!m||part!=='jetty'&&part!=='Hurry')return;
      for(const f of m.feet){
        const side=f.side;
        if(!f.contact||fractional&&previous[side]!==f.id)continue;
        const point=world(f.bone,v(0,-m.sole,0)),prior=cache[side];
        if(edges&&cache===display){
          p.model.root.updateMatrixWorld(true);
          for(const edge of edges[side]){
            const actual=edge.o.getVertexPosition(edge.i,v()).applyMatrix4(edge.o.matrixWorld);
            if(edge.id===f.id){
              d.boot.drift=Math.max(d.boot.drift,actual.distanceTo(edge.first));d.boot.samples++;
            }else{edge.first=actual;edge.id=f.id;}
            d.boot.floorError=Math.max(d.boot.floorError,Math.abs(actual.y-.45));
          }
        }
        if(!prior||prior.id!==f.id){cache[side]={id:f.id,point,count:1};continue;}
        if(++prior.count===2)metrics.intervals++;
        metrics.drift=Math.max(metrics.drift,point.distanceTo(prior.point));metrics.samples++;
      }
    }
    function tools(){
      const hand=m.hand[1].getWorldPosition(v());
      if(m.bow.visible){
        peak('grip',world(m.bow,v(0,.125,-.23)).distanceTo(hand));
        if(m.nocked){
          const pull=m.hand[0].getWorldPosition(v());
          peak('nock',Math.max(world(m.strings[0],v(0,.5,0)).distanceTo(pull),
            world(m.strings[1],v(0,-.5,0)).distanceTo(pull),world(m.shaft,v(0,-.5,0)).distanceTo(pull)));
          d.stringChecks++;
        }
      }else{
        peak('grip',world(m.sword,v(0,.075,0)).distanceTo(hand));
        const path=a.bladePath(p);
        peak('blade',Math.max(path.base.distanceTo(world(m.sword,v(0,.217,0))),
          path.tip.distanceTo(world(m.sword,v(.084,1.26,0)))));
      }
      d.drawChecks++;
    }
    a.launch=function(...args){
      if(!sim)d.outsideTick++;
      if(args[6])d.shots.push([tick(),args[3],args[2],args[0].toArray().map(round),
        m?round(args[0].distanceTo(m.hand[0].getWorldPosition(v()))):null]);
      return launch.apply(this,args);
    };
    a.bladeContact=function(f,attack,friendly){
      if(!sim)d.outsideTick++;
      if(friendly){
        d.sweeps++;
        if(last!==attack){last=attack;serial++;}
        melee=attack;
      }
      try{return bladeContact.apply(this,arguments);}finally{melee=null;}
    };
    a.damageEnemy=function(target,...rest){
      if(!sim)d.outsideTick++;
      const before=target.hp,r=damageEnemy.call(this,target,...rest);
      d.hits.push({tick:tick(),strike:melee?serial:0,clip:melee?.motion?.name,
        time:melee?round(melee.t):null,target:this.foes.indexOf(target),before,after:target.hp});
      return r;
    };
    a.simulate=function(){
      sim=true;
      try{simulate.apply(this,arguments);}finally{sim=false;}
      const t=tick(),state=m?.state||p.action.kind;
      if(d.states.at(-1)?.[1]!==state)d.states.push([t,state]);
      if(hp!==p.hp){hp=p.hp;d.hpLoss.push([t,hp]);}
      if(tape.greybox){
        part=a.world.space.support(p.pos.x,p.pos.z)?.surface?.id;
        if(part!==d.surfaces.at(-1)?.[1])d.surfaces.push([t,part,round(p.pos.y)]);
      }
      if(tape===MotionQA.tapes.wall&&t>=45&&t<=90)d.wall.push(round(p.pos.x));
      if(m){
        if(state==='hold'&&!d.aimGaits.includes(m.lower))d.aimGaits.push(m.lower);
        for(const cue of m.cues)d.cues.push([t,state,cue]);
        d.minPelvis=Math.min(d.minPelvis,m.pelvis);
        for(const f of m.feet){
          previous[f.side]=current[f.side];current[f.side]=f.contact?f.id:null;
          if(!p.grounded&&f.contact)d.airLocks++;
          // A trailing boot can still be one tread below the capsule.
          if(f.contact&&tape.greybox){
            const floor=a.world.space.support(f.point.x,f.point.z),id=floor?.surface?.id;
            if(id?.startsWith('step')&&!d.steps.some(s=>s[1]===id))
              d.steps.push([t,id,f.side,round(f.point.y),round(floor.y)]);
          }
        }
        soles(fixed,d.flatSim,false);
        if(trace)trace.push([t,...p.pos.toArray().map(round),state,round(m.clock),round(m.cycle),hp,
          ...m.sample(1.24).toArray().map(round)]);
      }
    };
    a.draw=function(dt){
      if(m){soles(display,d.flatDisplay,this.leadTime>1e-8);tools();}
      d.frames++;
      return draw.call(this,dt);
    };
    return ()=>({...d,ticks:tick(),pos:p.pos.toArray().map(round),hp:p.hp,parries:a.stats.parries,
      kills:a.stats.kills,active:a.active,dead:a.dead,distance:m&&round(m.distance),time:round(a.time),
      motion:!!m,rig:!!p.model.rig});
  }
  MotionQA.probe=probe;
})();
