// The Empty Pier. A Port owns exactly one stay, from the gunwale to Mira.
// Story IDs remain durable. No render timer, input listener or second physics clock.
(()=>{
  'use strict';
  const A=Astra3D,{T,mesh,mat,v,clamp}=A,{nodes}=AstraStory,pi=Math.PI;
  const sat=x=>clamp(x,0,1),smooth=x=>sat(x)**2*(3-2*sat(x));
  const gap=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z);
  const bearing=(p,q)=>Math.atan2(p.x-q.x,p.z-q.z);
  const aim=(x,y)=>Math.atan2(Math.sin(y-x),Math.cos(y-x));
  const group=(p,name,x=0,y=0,z=0)=>{
    const g=new T.Group();g.name=name;p.add(g);g.position.set(x,y,z);return g;
  };
  const piece=(g,m,x,y,z,w,h,d)=>mesh(g,'box',m,x,y,z,w,h,d);
  const ink=mat(0x31232b),gold=mat(0xd99d4a,.54,.41),page=mat(0xf2d4a0),blue=mat(0x156672),
    silk=mat(0x1d8381,.1,.71,.23),red=mat(0xaf4227),iron=mat(0x363c46,.43,.47);
  const lampPoint=v(1,2.1,-7.25),sleevePoint=v(3.66,2.1,-12.46);
  // Out of the fighting lane, against the register wall and behind the lamp.
  const shelter={nao:v(-1.98,2.1,-5.0),tomoe:v(-2.0,2.1,-3.72)};
  const path=[[-7.74,16.87],[-7.66,11],[-7.68,5.06],[-7.5,1.74],[-.48,1.61],[-.47,-3.3],[-1.18,-7.82]];
  function actor(w,id,x,z){
    const actor=A.fighter(w,id,'sword');
    actor.root.name='Festival · '+id;
    actor.root.position.copy(w.space.stand(x,z)||v(x,2.1,z));
    actor.stageRig.held.visible=actor.ring.visible=false;
    return actor;
  }
  function cast(w){
    const nao=actor(w,'Nao',...path[0]),tomoe=actor(w,'tomoe',-1.28,-3.88),mira=actor(w,'Mira',3.02,-12.14);
    // A wooden hand roller and a brushed register bound to Tomoe's palm.
    const roll=group(tomoe.stageRig.hand[0],'Festival roll',.16,-.064,-.065);
    piece(roll,page,0,0,0,.415,.31,.025);
    for(const s of [-1,1]){
      mesh(roll,'cylinder',gold,s*.217,0,0,.046,.395,.046);
      piece(roll,red,s*.17,0,-.016,.011,.301,.004);
      piece(roll,ink,s*.096,.026,-.017,.026,.146,.004);
    }
    for(let j=0;j<6;j++)piece(roll,ink,-.132+j*.052,.014,.016,.012,.184-.015*(j%3),.004);
    const bun=tomoe.stageRig.head;
    for(const sign of [-1,1])mesh(bun,'cylinder',gold,sign*.104,.235,.081,.018,.39,.018,0,0,sign*1.03);
    // Mira's braided model carries her jasmine, bell earrings and drape.
    // Her blank pendant belongs to a later reveal.
    mira.stageRig.pendant.visible=false;
    return {nao,tomoe,mira,roll};
  }
  function act(actor,time,look,speed=0){
    const root=actor.root;
    actor.pose({time,speed});actor.stageRig.held.visible=false;
    const delta=aim(root.rotation.y,bearing(root.position,look));
    const r=actor.stageRig;
    r.head.rotation.y=clamp(delta*.77,-.85,.85);
    r.head.rotation.x=clamp((look.y+1.75-root.position.y-1.8*actor.scale)/Math.max(.5,gap(look,root.position)),-.31,.23);
    if(!speed){
      r.chest.rotation.y=clamp(delta*.26,-.36,.36);
      for(const i of [0,1]){
        r.arm[i].rotation.set(-.11,0,i?.145:-.145);
        r.elbow[i].rotation.set(.35,0,0);
      }
    }
    return r;
  }
  function wall(parent){
    const g=group(parent,'Lower pier · missing names',-2.62,2.1,-6.38);
    const lime=mat(0xc4a680,.01,.86);
    piece(g,lime,0,1.36,0,.215,2.66,5.53);
    for(const z of [-2.73,0,2.73]){
      piece(g,ink,0,1.4,z,.245,2.8,.13);
      piece(g,gold,.113,2.5,z,.06,.095,.16);
    }
    for(const y of [.14,2.62,2.78])piece(g,y>2.7?iron:ink,0,y,0,.31,.133,5.68);
    for(let k=0;k<7;k++){
      const z=.39+k*.326;
      piece(g,page,.116,1.69,z,.011,1.24,.28);
      for(let j=0;j<3;j++)piece(g,ink,.126,1.84,z+j*.06-.06,.006,.54-.073*((k+j)%3),.022);
      piece(g,red,.126,1.2,z,.007,.117,.118);
    }
  }
  function makeLamp(parent){
    const g=group(parent,'Mira · oil lamp');
    const brass=mat(0xc48738,.56,.38);
    mesh(g,'cylinder',brass,0,.019,0,.137,.044,.137);
    mesh(g,'taper',brass,0,.087,0,.29,.096,.29,pi);
    mesh(g,'cylinder',gold,0,.132,0,.31,.026,.31);
    mesh(g,'sphere',ink,0,.154,0,.043,.086,.043);
    const fire=mesh(g,'sphere',mat(0xffbc54,.04,.64,4.5),0,.246,0,.074,.201,.074);
    return {g,fire};
  }
  const objectives={
    arrival:'Step ashore from Hurry.',
    lamp:'Light Mira’s lamp at the red gate.',
    bellRings:'Stay with Nao by the wall.',
    gateFight:'Protect the children at the gate.',
    twoKnocks:'Answer the two knocks.'
  };
  // Forty-two festival visitors plus Nao. The children are the first two
  // entries. A single set of instance buffers keeps the balconies inexpensive.
  function festival(parent,nao){
    const rand=A.rng(4093);
    const people=[[1.77,2.1,-8.46],[2.36,2.1,-8.3]];
    for(const [x,y,z,dx,dz,n] of [
      [-5.59,2.1,-14.71,.81,0,4],[5.01,2.1,-14.83,.91,0,5],
      [9.29,2.1,-13.1,0,1.18,7],[-5.65,2.1,-11.46,0,1.09,6],
      [8.86,1.5,.69,-.82,0,5],[-4.7,1.5,.63,.76,0,4],
      [-.41,1.5,4.58,.91,0,6],[7.12,1.5,4.49,.85,0,3]
    ])for(let i=0;i<n;i++)people.push([x+dx*i+rand()*.24,y,z+dz*i+rand()*.23]);
    const night=new T.MeshBasicMaterial({
      color:0x10121a,side:T.DoubleSide,transparent:true,opacity:.83,depthWrite:false});
    function batch(geo,material,n){
      const o=new T.InstancedMesh(geo,material,n);o.frustumCulled=false;
      o.instanceMatrix.setUsage(T.DynamicDrawUsage);parent.add(o);return o;
    }
    const faces=batch(A.cast.townsface(),A.cast.painted(),people.length);
    const coats=batch(new T.CylinderGeometry(.34,.5,1,14,3),A.cast.painted({vertexColors:false}),people.length*8);
    const contour=[[-.18,0],[-.065,.01],[0,.43],[.08,.013],[.19,0],[.14,.85],[.2,1.24],
      [.47,1.12],[.59,1.42],[.51,1.5],[.43,1.28],[.22,1.47],[.09,1.54],
      [.155,1.71],[.095,1.865],[-.081,1.89],[-.176,1.71],[-.102,1.53],
      [-.28,1.48],[-.43,1.21],[-.57,1.60],[-.66,1.52],[-.5,1.03],[-.36,1.04],[-.19,1.23],[-.139,.8]];
    const geo=new T.ShapeGeometry(new T.Shape(contour.map(p=>new T.Vector2(...p))));
    const shades=batch(geo,night,people.length);
    const kit=new T.Object3D(),temp=new T.Object3D();
    const colors=[0x975337,0x8f3930,0x535d76,0x465758,0xac8554,0x403452,0x696c41,0x4e6871];
    const crowd=people.map(([x,y,z],i)=>{
      const s=i<2?.55+.05*i:.81+rand()*.13;
      const tint=i<2?[0xffb04e,0xca534c][i]:colors[Math.floor(rand()*colors.length)];
      const paint=(o,j,h)=>o.setColorAt(j,new T.Color(h));
      [tint,0x49363a,tint,tint,0x342633,0x342633,0xcea36d,0x372933].forEach((h,k)=>paint(coats,8*i+k,h));
      faces.setColorAt(i,new T.Color().setScalar(.78+.42*((i*7)%11)/11));
      return {x,y,z,s,phase:rand()*6,angle:Math.atan2(x-1,z+11)+rand()*.48-.24};
    });
    function part(o,i,x,y,z,w,h,d,rx=0,rz=0){
      temp.position.set(x,y,z);temp.rotation.set(rx,0,rz);temp.scale.set(w,h,d);
      temp.updateMatrix();temp.matrix.premultiply(kit.matrix);o.setMatrixAt(i,temp.matrix);
    }
    // A strip of independently bent triangles wraps the foot, stone and plaster
    // junction. Distance along the shadow stays continuous at the wall.
    const skin=geo.toNonIndexed();
    const original=skin.attributes.position.array.slice();
    const trail=new T.Mesh(skin,night);trail.name='Nao · lost shadow';trail.frustumCulled=false;
    parent.add(trail);
    const cast=nao.stageRig.actor;cast.castShadow=false;
    let last=-1;
    function update(port){
      const t=port.a.time;
      const age=!port.lost?-1:port.id==='bellRings'?port.age-5.9:12;
      const n=nao.root.position,shape=skin.attributes.position;
      trail.visible=age<4.65;
      if(trail.visible){
        const d=n.x+2.471,travel=3.68*smooth((age-.18)/4.45);
        for(let i=0;i<shape.count;i++){
          const u=original[i*3]*.82,s=original[i*3+1],l=travel+s*1.013;
          const fold=smooth((age-.03)/.9);
          const along=smooth((age+.06)/1.48);
          const x=n.x-l*(.63+.37*along);
          const z=n.z+u-.29*s*(1-along)+.085*Math.sin(t*5+s)*fold;
          shape.setXYZ(i,Math.max(-2.47,x),n.y+.022+Math.max(0,l-d)*along+
            .2*fold*Math.sin(pi*sat(l/d)),z);
        }
        shape.needsUpdate=true;
        trail.visible=n.z< -6.24&&age<4.65;
      }
      if(t-last<1/30&&age<0)return;
      last=t;
      for(const [i,c] of crowd.entries()){
        const child=i<2;
        const run=child&&port.signalAt!=null?sat((t-port.signalAt-i*.30)/3.32):child&&port.safe?1:0;
        const k=smooth(run),flight=run>0&&run<1;
        const withdraw=child||c.z>=0?0:port.id==='bellRings'?smooth((age-3.84-i*.028)/3.66):age>0?1:0;
        const x=c.x-(child?k*(.47+.25*i):0)+(c.x>=1?1:-1)*4.4*withdraw,z=c.z-k*6.97;
        const escaped=child&&run>=1;
        const stagger=Math.sin(pi*sat((age-i*.014)/1.64));
        const lean=stagger*.28;
        const tremor=.019*Math.sin(t*2+c.phase);
        const step=flight?Math.sin(t*15)*.56:0;
        kit.position.set(x,c.y,z);
        kit.rotation.set(0,flight?0:c.angle,0);kit.scale.setScalar(escaped?.00001:c.s*(1-smooth((withdraw-.75)/.25)));kit.updateMatrix();
        const j=i*8;
        part(coats,j,0,1.16-lean,lean*.36,.62,.75,.42,.12+lean);
        part(coats,j+1,0,.61-lean*.4,0,.57,.55,.48);
        for(let k=0;k<2;k++){
          const sign=k?1:-1;
          part(coats,j+2+k,sign*.291,1.24-lean,-.06,.222,.52,.208,.23+sign*step+lean,sign*(.28+2*lean+tremor));
          part(coats,j+4+k,sign*.14,.31,sign*step*.24,.158,.65,.18,sign*step);
        }
        part(coats,j+6,0,.96-lean*.88,0,.581,.116,.445);
        part(coats,j+7,0,1.49-lean,lean*.4,.27,.133,.258);
        part(faces,i,0,1.575-lean+tremor,lean*.48,1.16,1.16,1.16);
        const rise=sat((age-.026*i)/3.33),p=smooth(rise);
        kit.rotation.set(-pi*.5*(1-smooth(rise*4)),pi+.5*Math.sin(c.phase),.18*Math.sin(c.phase+rise*6));
        kit.position.set(x+Math.sin(c.phase)*p*2,c.y+.016+6*p,z-2.4*p);
        kit.scale.setScalar(c.s*(1-smooth((rise-.73)/.27)));
        kit.updateMatrix();shades.setMatrixAt(i,kit.matrix);
      }
      shades.visible=age<5;
      for(const g of [faces,coats,shades])g.instanceMatrix.needsUpdate=true;
    }
    return {update,crowd,trail,shades};
  }
  class Port{
    constructor(a,hooks){
      this.a=a;this.w=a.world;this.hooks=hooks;
      this.p=a.player;this.marker=a.markers[0];
      this.group=group(this.w.dynamic,'East port · festival');
      this.cast=cast(this.w);wall(this.group);
      this.lamp=makeLamp(this.group);this.target=v(3.52,3.59,-12.53);
      this.landing=[];this.knocks=0;this.windowCount=0;this.ambient=0;
      this.surfAt=0;this.boatAt=.66;
      this.strokes=0;this.lost=false;this.safe=false;
      this.makePin();
      this.extras();
      const {id,save:s}=hooks;
      const late=['bellRings','gateFight','twoKnocks'].includes(id);
      const fallback=id==='twoKnocks'?[1.91,-10.32]:late?[1,-5.65]:id==='lamp'?[-6.6,10.55]:[-6.6,17.55];
      this.restorePosition(s,fallback);
      this.dusk=late?1:id==='lamp'?.23:0;
      this.lost=id==='gateFight'||id==='twoKnocks'||id==='bellRings'&&!!s?.lost;
      this.night=this.lost?1:0;
      this.naoIndex=late?path.length:id==='lamp'?2:1;
      if(late)this.cast.nao.root.position.set(-1.18,2.1,-7.82);
      else if(id==='lamp')this.cast.nao.root.position.set(-7.66,.45,11);
      this.cast.nao.root.rotation.y=late?pi:-1.97;
      this.refuge=id==='gateFight'||id==='twoKnocks'?1:0;
      if(this.refuge)for(const who of ['nao','tomoe'])this.cast[who].root.position.copy(shelter[who]);
      this.safe=id==='twoKnocks'||!!s?.safe;
      this.argued=late||!!s?.argued;
      this.queuedLight=!!s?.queuedLight;
      this.skipStroke=!!s?.skipStroke;
      this.waterPrompt=!!s?.waterPrompt;
      this.looked=!!s?.looked;
      if(id==='lamp'){
        this.dusk=Math.max(this.dusk,smooth((16-this.p.pos.z)/21));
        if(this.argued)this.argument=9.25;
      }
      this.carry=!late;
      if(late)this.light(false);
      if(id==='gateFight'){
        this.prepare(s?.wave===2?2:1,s?.stats);
        if(s?.pinReady){
          this.wait=0;this.sleeveAge=.95;
          this.spared=actor(this.w,'shade',4.12,-12);
          this.pinRig.visible=true;this.suitPose(1,false);
        }
      }else if(id==='twoKnocks'){
        this.wave=a.wave=2;
        this.spared=actor(this.w,'shade',4.12,-12);
        this.knocks=clamp(s?.knocks||0,0,2);
        this.scraped=!!s?.scraped;
        this.pinRig.visible=true;this.arrow.visible=true;
        this.suitPose(1,true);
        if(s?.stats)a.stats={...a.stats,...s.stats};
      }
      this.enter(id,false);
      if(id==='bellRings'&&this.lost)this.age=this.skipStroke?15:10.8;
      if(id==='twoKnocks'){
        this.age=[0,.38,.86][this.knocks];
        if(this.scraped){
          this.after=this.waterPrompt?8.7:3.8;
          // The checkpoint resumes partway through Mira's first reply. Keep the
          // original pose and save position, but give the restarted line its full duration.
          this.resumedReply=!this.waterPrompt;
        }
        // A resumed scene keeps the saved view.
        this.viewDone=this.scraped;
      }
      this.updatePeople(0);this.updateLamp();this.updateExtras(0);this.w.shore.festival(this.dusk,this.night);
      this.save();
    }
    restorePosition(s,def){
      const valid=Number.isFinite(s?.x)&&Number.isFinite(s?.z)&&this.w.space.stand(s.x,s.z);
      this.p.pos.copy(valid||this.w.space.spawn(...def));
      this.a.yaw=Number.isFinite(s?.yaw)?s.yaw:0;
      this.a.pitch=Number.isFinite(s?.pitch)?clamp(s.pitch,.035,.59):.24;
      this.p.model.root.rotation.y=this.p.yaw=Number.isFinite(s?.face)?s.face:this.a.yaw;
    }
    snapshot(){
      const {a,p}=this;
      return {id:this.id,x:p.pos.x,z:p.pos.z,face:p.yaw,yaw:a.yaw,pitch:a.pitch,
        wave:this.wave||0,lost:this.lost,safe:this.safe,knocks:this.knocks,scraped:!!this.scraped,
        argued:!!this.argued,stats:{...a.stats},
        ...(this.queuedLight&&{queuedLight:true}),
        ...(this.id==='bellRings'&&this.skipStroke&&{skipStroke:true}),
        ...(this.id==='gateFight'&&this.spared&&{pinReady:true}),
        ...(this.waterPrompt&&{waterPrompt:true}),...(this.looked&&{looked:true})};
    }
    save(){
      const s=this.snapshot();this.hooks.boundary(s);
      if(this.id==='gateFight')this.checkpoint=s;
    }
    objective(){
      if(this.id==='gateFight'){
        if(this.spared)return 'Pin the empty sleeve to the red post.';
        if(this.safe)return 'Hold the red gate.';
      }
      if(this.id==='twoKnocks'&&this.scraped)return this.waterPrompt&&!this.looked?'Look at the water.':'Listen to Mira.';
      return objectives[this.id];
    }
    enter(id,write=true){
      this.id=id;this.age=0;this.line('','');this.hooks.objective(this.objective());
      this.a.hooks.voiceGroup?.(id==='lamp'?'arrival':id==='gateFight'?'port':id);
      if(write)this.save();
    }
    refresh(){
      this.hooks.objective(this.objective());
      this.hooks.caption(this.name,this.text,!!this.text&&this.canSkip);
    }
    line(name,text,canSkip=true,clip=null){
      if(this.name===name&&this.text===text&&this.canSkip===canSkip)return;
      this.name=name;this.text=text;this.canSkip=canSkip;
      this.clip=clip;
      this.a.hooks.speak?.(clip);
      const actor=this.cast[name.toLowerCase()];
      if(text&&actor?.root)this.a.sound('cloth',actor.root.position);
      this.hooks.caption(name,text,!!text&&canSkip);
    }
    speak(id,i){this.line(...nodes[id].lines[i].slice(0,2),true,id+'-'+String(i).padStart(2,'0'));}
    // Only stretch the story clock. Keep the bell, save and skip boundaries at
    // their original positions, and let movement and combat run in real time.
    storyDelta(dt){
      const length=this.clip&&this.a.hooks.voiceLength?.(this.clip);
      if(!length)return dt;
      const span=this.resumedReply&&this.clip==='twoKnocks-02'?5.6-3.8:slots[this.clip];
      if(!span)return dt;
      const lead=this.clip==='bellRings-02'?.8:0;
      return dt*Math.min(1,span/(length+.22+lead));
    }
    light(animate){
      this.carry=false;this.placedAt=animate?this.a.time:-1;
      this.from=this.lamp.g.position.clone();
      this.marker.done=true;
      this.marker.lamp.visible=false;
      if(animate)this.a.sound('collect',lampPoint);
    }
    updateLamp(){
      const {g,fire}=this.lamp,m=this.p.model,t=this.a.time;
      if(this.carry){
        const hand=m.motion?.hand[0]||m.motionRig?.hand[0];
        if(hand&&this.p.action.kind==='idle'){
          hand.updateWorldMatrix(true,false);g.position.copy(hand.localToWorld(v(0,-.084,-.068)));
        }
        else g.position.copy(m.root.localToWorld(v(-.34,.89,.03)));
        fire.visible=false;
      }else{
        const k=smooth((t-this.placedAt)/.61);
        g.position.copy(this.from).lerp(lampPoint.clone().add(v(0,.72,0)),k);
        g.position.y+=.32*Math.sin(k*pi);
        fire.visible=k>.93;fire.scale.y=.205+.035*Math.sin(t*11);
      }
    }
    updatePeople(dt){
      const {nao,tomoe,mira,roll}=this.cast,hero=this.p.pos,t=this.a.time;
      const n=nao.root.position;
      let speed=0;
      const fighting=this.id==='gateFight'||this.id==='twoKnocks';
      if(fighting){
        this.refuge=Math.min(1,this.refuge+dt/.9);
        speed=this.takeCover('nao',dt);
        nao.root.rotation.y+=aim(nao.root.rotation.y,bearing(n,hero))*sat(dt*5);
      }else if((this.id!=='arrival'||hero.z<14)&&this.naoIndex<path.length){
        const [x,z]=path[this.naoIndex],d=Math.hypot(x-n.x,z-n.z);
        speed=this.id==='lamp'?3.15:5.5;
        const f=Math.min(1,speed*dt/Math.max(.001,d));
        nao.root.rotation.y=Math.atan2(n.x-x,n.z-z);
        n.x+=(x-n.x)*f;n.z+=(z-n.z)*f;n.y=this.w.space.support(n.x,n.z)?.y??n.y;
        if(d<.11)this.naoIndex++;
      }else{
        const yaw=this.id==='bellRings'&&this.lost?1.3:bearing(n,hero);
        nao.root.rotation.y+=aim(nao.root.rotation.y,yaw)*sat(dt*4);
      }
      const N=act(nao,t,hero,speed);
      if(this.id==='arrival'&&!speed){
        const lean=1-smooth((this.age-1.7)/1.7);
        N.chest.rotation.x=-.15-.54*lean;
        N.hips.position.y-=.27*lean;
        N.thigh[0].rotation.x=.2+.74*lean;N.shin[0].rotation.x=-.22-1.12*lean;
        N.arm[1].rotation.set(.39+.25*lean,0,.62);
        N.elbow[1].rotation.x=.38;
        N.arm[0].rotation.x=.31+.44*smooth(this.age-4);
        N.head.rotation.x=.25+.14*lean;
      }else if(this.lost&&!this.safe){
        N.arm[0].rotation.x=1.1;N.elbow[0].rotation.x=.43;
        N.arm[1].rotation.x=.46;N.chest.rotation.z=.12;
      }
      const guard=smooth(this.refuge),step=fighting?this.takeCover('tomoe',dt):0;
      tomoe.root.rotation.y=pi+.37+aim(pi+.37,bearing(tomoe.root.position,hero))*guard;
      const C=act(tomoe,t,hero,step);
      const reading=this.id==='lamp'?1-smooth(((this.argument??0)-2.6)/1.1):0;
      C.head.rotation.x=-.39*reading;
      C.head.rotation.y*=1-reading;
      C.chest.rotation.y=.16*(1-reading);
      C.hips.rotation.z=.044*Math.cos(t*1.6);
      // The roll drops to her side and one arm bars the wall when fighting starts.
      const read=1-guard;
      C.arm[0].rotation.set(.55*read-.06,0,.08*read-.16*guard);C.elbow[0].rotation.x=1.42*read+.16*guard;
      C.arm[1].rotation.set(.59*read+.42*guard,0,-.09*read+.52*guard);C.elbow[1].rotation.x=(1.37+.21*Math.sin(t*2.4)*reading)*read+.5*guard;
      roll.rotation.x=-2.21*read-1.45*guard;
      tomoe.root.visible=true;
      mira.root.visible=this.scraped&&this.after>0;
      if(mira.root.visible){
        const meet=this.meet||(this.meet=this.stageReunion());
        const step=smooth((this.after-1.3)/meet.walk),before=mira.root.position.clone();
        mira.root.position.copy(sleevePoint).lerp(meet.spot,step);
        mira.root.rotation.y=bearing(mira.root.position,hero);
        const pace=dt>0&&step>0&&step<1?gap(before,mira.root.position)/dt:0;
        const M=act(mira,t,hero,Math.min(2.4,pace)),rise=smooth((this.after-.76)/1.41);
        M.hips.position.y-=.73*(1-rise);
        M.chest.rotation.x=-.84*(1-rise)-.14;
        M.thigh[0].rotation.x=1.38*(1-rise);M.shin[0].rotation.x=-1.5*(1-rise);
        M.thigh[1].rotation.x=.74*(1-rise);M.shin[1].rotation.x=-2.02*(1-rise);
        M.arm[0].rotation.x=.68*(1-rise)+.45;M.elbow[0].rotation.x=.24;
        M.arm[1].rotation.x=.27+.83*smooth((this.after-6.6)/.96);
        M.arm[1].rotation.z=.27+.68*smooth((this.after-6.6)/.96);
        M.head.rotation.y+=.69*smooth((this.after-6.8)/1.06);
        M.head.rotation.x=.34*(1-rise)-.06+.05*Math.sin(t*3);
        this.holdView(dt,mira.root.position,M.head);
      }
    }
    // Bystanders hold their shelter and slip along it when a fight comes close.
    // They never block, hit or draw an attack.
    takeCover(who,dt){
      const p=this.cast[who].root.position,home=shelter[who],want=home.clone();
      const near=this.a.foes.filter(e=>e.hp>0).map(e=>[e.pos,1.7]).concat([[this.p.pos,1.0]]);
      for(const [o,r] of near){
        const d=gap(o,p);
        if(d>=r)continue;
        want.x+=(p.x-o.x)/Math.max(.05,d)*(r-d);
        want.z+=((p.z-o.z)/Math.max(.05,d)||1)*(r-d)*1.8;
      }
      want.x=clamp(want.x,-2.02,-1.5);want.z=clamp(want.z,who==='nao'?-6.4:-4.2,who==='nao'?-4.7:-3.3);
      const d=gap(p,want),move=Math.min(d,2.7*dt);
      if(d<.02||!move)return 0;
      const x=p.x+(want.x-p.x)*move/d,z=p.z+(want.z-p.z)*move/d,floor=this.w.space.support(x,z);
      if(!floor)return 0;
      p.set(x,floor.y,z);
      return move/dt>.6?move/dt:0;
    }
    // Place the siblings apart on open paving where one lens can hold both
    // faces. The spot and view are chosen once, so Mira never slides around.
    stageReunion(){
      const {w,p,a}=this,hero=p.pos.clone(),suit=v(4.16,2.1,-12.49),rail=v(1,2.1,-15.43);
      const nao=this.cast.nao.root.position;
      const near=(o,b,c)=>{
        const x=c.x-b.x,z=c.z-b.z,k=sat(((o.x-b.x)*x+(o.z-b.z)*z)/Math.max(1e-6,x*x+z*z));
        return Math.hypot(o.x-b.x-x*k,o.z-b.z-z*k);
      };
      const head=q=>v(q.x,q.y+1.6,q.z);
      let best=null,spare=null;
      for(const r of [1.36,1.24,1.5,1.6])for(let i=0;i<24;i++){
        const n=i*pi/12,spot=w.space.stand(hero.x-Math.sin(n)*r,hero.z-Math.cos(n)*r,.36);
        if(!spot||Math.abs(spot.y-hero.y)>.2||gap(spot,suit)<.95||gap(spot,nao)<.9)continue;
        if(near(hero,sleevePoint,spot)<Math.min(.8,gap(hero,sleevePoint)-.01))continue;
        const cost=.3*gap(sleevePoint,spot)+(near(spot,hero,rail)<.7?.6:0)+Math.abs(r-1.36);
        if(!spare||cost<spare.cost)spare={spot,cost};
        for(const s of [-1,1]){
          // Look across the pair, with Mira on the right when s is positive.
          const yaw=n+s*pi*.505,side=.5*r*Math.sin(yaw-n);
          const ahead=v(-Math.sin(yaw),0,-Math.cos(yaw)),right=v(Math.cos(yaw),0,-Math.sin(yaw));
          const eye=v(hero.x,hero.y+1.63,hero.z).addScaledVector(ahead,-2.62).addScaledVector(right,side);
          if(w.boomHit(v(hero.x,hero.y+1.55,hero.z),eye)||w.space.trace(eye,head(hero))||w.space.trace(eye,head(spot)))continue;
          if([suit,nao].some(o=>near(o,eye,hero)<.62||near(o,eye,spot)<.62))continue;
          const turn=Math.abs(aim(a.yaw,yaw)),score=cost+.8*turn;
          if(!best||score<best.score)best={spot,yaw,side,eye,score};
        }
      }
      const spot=(best||spare)?.spot||v(3.10,2.1,-11.72);
      return {spot,yaw:best?.yaw,side:best?.side,eye:best?.eye,walk:Math.max(.9,gap(sleevePoint,spot)/1.35)};
    }
    // Offer the two-shot once. A look, a step or a shoulder swap hands it back.
    holdView(dt,mira,head){
      const {a,p,meet}=this,still=p.action.kind==='idle'&&p.speed<.4;
      if(this.after<.95||this.viewDone)return;
      if(!this.view){
        if(!still||meet.yaw==null||this.looked||this.channel)return;
        this.view={shoulder:a.shoulder};this.w.pairSide=meet.side;
        if(this.w.reduced){a.yaw=meet.yaw;this.w.snap=true;}
      }
      if(!still||this.guiding||a.shoulder!==this.view.shoulder)return this.releaseView();
      a.yaw+=aim(a.yaw,meet.yaw)*Math.min(1,dt*3.1);
      p.yaw+=aim(p.yaw,bearing(p.pos,mira))*Math.min(1,dt*5);
      // Turn both heads a little towards the lens without breaking eye contact.
      const open=smooth((this.after-1.4)/1.2)*(1-smooth((this.after-6.6)/.8));
      const cheat=(root,yaw)=>clamp(aim(yaw,bearing(root,meet.eye))*.28,-.44,.44)*open;
      head.rotation.y+=cheat(mira,bearing(mira,p.pos));
      const own=p.model.motionRig?.head;
      if(own)own.rotation.y+=cheat(p.pos,p.yaw);
    }
    releaseView(){
      if(!this.view)return;
      this.view=null;this.viewDone=true;
    }
    makePin(){
      this.pinRig=group(this.group,'Last suit · empty sleeve',...this.target.toArray());
      this.pinRig.visible=false;
      const cuff=this.cuff=group(this.pinRig,'Cuff');
      piece(cuff,blue,.176,-.082,0,.843,.407,.093);
      for(let i=0;i<9;i++){
        const length=.39+.067*Math.cos(i*1.2);
        piece(cuff,i%2?silk:blue,i*.094-.20,.09-length*.5,.053,.102,length,.047);
        piece(cuff,gold,i*.094-.20,.115-length,.08,.095,.031,.027);
      }
      mesh(cuff,'cylinder',gold,0,0,.084,.168,.032,.168,pi/2);
      this.arrow=group(this.pinRig,'Pin');
      mesh(this.arrow,'cylinder',ink,0,0,.205,.025,1.12,.025,pi/2);
      piece(this.arrow,page,0,0,.683,.027,.098,.183);
      piece(this.arrow,red,0,0,.682,.085,.026,.18);
      this.arrow.visible=false;
    }
    suitPose(k,pinned){
      const model=this.spared,root=model.root;
      const d=this.launchPoint||v(4.13,2.1,-12.55);
      const f=smooth(k),rise=Math.sin(pi*sat(k));
      root.position.copy(d).lerp(v(4.16,2.1,-12.49),f);
      root.position.y+=1.73*rise;
      root.rotation.y=pi-.26;
      model.ring.visible=false;
      model.pose({time:this.a.time,phase:'wind',drive:.42});
      const r=model.stageRig;
      if(r){
        r.held.visible=false;
        r.arm[1].rotation.set(.2,0,1.27);
        r.elbow[1].rotation.set(.12,0,-.24);
        r.hips.position.y-=pinned?.26:.13;
        r.chest.rotation.x=pinned?-.43:-.18;
        r.head.rotation.x=-.42;
      }
    }
    spare(e){
      if(this.wave!==2||this.landing.length||this.spared||this.a.foes.some(f=>f!==e&&f.hp>0))return false;
      this.spared=e.model;this.launchPoint=e.pos.clone();
      this.sleeveAge=0;e.hp=0;e.spared=true;
      this.a.combat.reset();
      this.a.combat.event('spared',e,{wave:this.wave,kills:this.a.stats.kills});
      this.a.lock=false;this.a.lockedEnemy=null;
      this.a.arrows.forEach(o=>{if(!o.friendly)o.ttl=0;});
      this.hooks.objective(this.objective());
      this.save();
      return true;
    }
    sight(from,axis,reticle,camera){
      const force=this.p.action.pinAssist;
      if(!this.opening||!force&&!this.a.settings.aimAssist)return;
      const ray=this.target.clone().sub(from);
      const screen=this.target.clone().project(camera);
      const story=this.a.settings.difficulty==='story';
      if(!force&&(axis.angleTo(ray)>(story?.28:.084)||Math.abs(screen.x)>1||Math.abs(screen.y)>1||
          Math.hypot((screen.x-reticle.x)*camera.aspect,screen.y-reticle.y)>(story?.50:.18)))return;
      if(this.a.visibleShot(from,this.target,null)&&(force||this.a.visibleShot(camera.position,this.target,null)))
        return this.target.clone();
    }
    pin(token,point){
      if(!this.opening||token!==this.opening||this.id!=='gateFight')return false;
      this.a.combat.event('pin',null,{wave:this.wave,opening:token.index});
      this.opening=null;this.pinPoint=point.clone();this.arrow.visible=true;
      this.enter('twoKnocks');return true;
    }
    prepare(wave,stats){
      this.wave=wave;this.waveAge=0;this.next=0;
      const a=this.a;
      a.node=nodes.gateFight;a.wave=wave;a.nextWave=0;
      if(stats)a.stats={...a.stats,...stats};
      this.spared=null;this.opening=null;this.sleeveAge=0;
      this.pinRig.visible=false;this.arrow.visible=false;
      this.wait=wave===1?.4:.68;
      this.wavesDone=false;
    }
    launchWave(){
      this.wait=0;
      const a=this.a;
      const lineup=this.wave===1?[[-3.1,-11.46],[.56,-11.87],[5.62,-10.6]]:[[5.73,-10.9],[-3.11,-11.8],[.82,-11.72]];
      this.entrants=nodes.gateFight.waves[this.wave-1].map((id,i)=>{
        const [x,z]=lineup[i],e=a.spawn(id,x,z,true);
        const end=e.pos.clone();
        e.model.root.visible=false;
        return {e,end,x:x+(i===1?.41:-.18),start:i*.49};
      });
      this.landing=this.entrants.slice();
      a.foes.splice(-this.landing.length);
      this.waveAge=0;
      a.formationYaw=bearing(this.p.pos,v(1,2,-13));
      this.a.sound('wash');
    }
    emerge(){
      const a=this.a;
      for(const ent of [...this.landing]){
        const {e,end,x,start}=ent,t=this.waveAge-start;
        if(t<0)continue;
        if(!e.model.root.visible){
          e.model.root.visible=true;
          a.burst(v(x,-.2,-17),0x96cbcb,8,.2,.06);
        }
        const f=smooth((t-.41)/1.18),rise=smooth(t/1.07);
        e.pos.set(x+(end.x-x)*f,-2.4+4.5*rise+2.25*Math.sin(pi*f),-17.21+(end.z+17.21)*f);
        e.model.pose({time:a.time,phase:'wind',drive:1-f});
        if(f===1){
          e.pos.copy(this.w.space.spawn(end.x,end.z,[this.p.pos,...a.foes.filter(e=>e.hp>0).map(e=>e.pos)]));
          e.slot=a.foes.filter(e=>e.hp>0).length;
          e.ready=.82+e.slot*.25;a.foes.push(e);
          this.landing.splice(this.landing.indexOf(ent),1);a.sound('land',e.pos);
        }
      }
    }
    fight(dt){
      this.waveAge+=dt;
      if(this.wait>0){
        this.wait-=dt;if(this.wait<=0)this.launchWave();
      }else this.emerge();
      const living=this.a.foes.filter(e=>e.hp>0);
      if(this.spared){
        this.sleeveAge+=dt;
        const t=this.sleeveAge,k=sat(t/.96);
        this.suitPose(k,false);
        const span=this.a.settings.difficulty==='story'?8:4.5;
        const open=t>=.94&&(t-.94)%(span+1.34)<span;
        if(open&&!this.opening)this.opening={index:++this.windowCount};
        if(!open)this.opening=null;
        this.pinRig.visible=k>.86;
        this.cuff.rotation.z=open?.054*Math.sin(t*5):-1.27;
        this.cuff.scale.x=open?1:.54;
        this.line('','');
        return open?'Hold L to aim at the gold cuff · Release to pin · E for assisted shot':'Wait for the sleeve to unfold';
      }
      if(this.signalAt!=null&&!this.safe){
        this.line('Arun','Go! Both of you, behind the gate!',false,'port-00');
        return 'Cover their retreat';
      }
      if(!this.wait&&this.landing.length===0&&living.length===0){
        if(!this.safe)return 'E · Call the children through the gate';
        if(this.wave===1){
          this.p.hp=Math.min(100,this.p.hp+22);
          this.prepare(2);this.save();this.hooks.objective(this.objective());
        }
      }
      if(this.waveAge<2.9)this.line('At the water','[Water splashes. Iron scrapes over stone.]',false);
      else if(!this.safe)this.line('Nao','Get between them and the children! Call them through!',false,'port-01');
      else this.line('','');
      if(this.a.settings.combatHints!==false){
        const lead=this.a.lead;
        if(lead?.mode==='wind'&&lead.elapsed>.14){
          if(lead.ranged)return 'Break the draw with an arrow or move behind the register wall';
          if(lead.type==='runner')return 'Shoulder down · Sidestep the rush and cut the open side';
          return 'Braced · K to break or tap Q as the blade swings';
        }
      }
      return this.safe?'Wave '+this.wave+' / 2 · J to strike · Q to guard':'Break their charge · E to signal the children';
    }
    use(){
      if(this.p.action.kind!=='idle'){this.a.say('Finish your action, then press E');return;}
      if(this.id==='arrival'){
        if(gap(this.p.pos,lampPoint)<this.marker.reach){
          if(!this.queuedLight){this.queuedLight=true;this.save();}
          this.a.say('Lighting the lamp after the roll is read');
        }else this.a.say('Walk up the ramp · N skips the greeting');
        return;
      }
      if(this.id==='lamp'){
        if(gap(this.p.pos,lampPoint)>this.marker.reach||!this.p.grounded)return this.a.say('Stand beside the lamp at the red gate');
        if(!this.argued){
          if(!this.queuedLight){this.queuedLight=true;this.save();}
          this.a.say('Lighting the lamp after Tomoe finishes');return;
        }
        this.queuedLight=false;this.light(true);this.enter('bellRings');return;
      }
      if(this.id==='gateFight'){
        if(this.spared){
          if(!this.opening)return this.a.say('Wait for the cuff to open');
          const p=this.p.pos.clone().add(v(0,1.15,0));
          if(gap(p,this.target)<1.22||!this.a.visibleShot(p,this.target,null))return this.a.say('Step away from cover and face the front of the post');
          this.a.yaw=bearing(p,this.target);this.a.pitch=clamp(.24-Math.atan2(this.target.y-p.y,gap(p,this.target))/1.35,.035,.59);
          this.a.setAction('draw',{assisted:true,pinAssist:true});return;
        }
        if(!this.safe)return this.signal();
        return this.a.say('Keep the gate clear');
      }
      if(this.id==='twoKnocks'){
        if(this.knocks<2)return this.a.say('Listen for both knocks');
        if(!this.scraped){
          if(gap(this.p.pos,this.target)>2.12||!this.p.grounded)return this.a.say('Move closer to the pinned sleeve');
          this.scraped=true;this.after=0;
          this.p.yaw=bearing(this.p.pos,this.target);
          this.a.sound('scrape',this.target);this.hooks.objective(this.objective());this.save();
          return;
        }
        if(this.after<8.69)return this.skip();
        if(!this.looked){this.guiding=true;this.a.lock=false;}
        else this.hooks.finish(this.a.stats);
        return;
      }
      this.a.say('N · Skip dialogue');
    }
    skip(){
      this.a.hooks.speak?.(null);
      this.clip=null;
      if(this.id==='arrival'){
        this.enter('lamp');this.argument=0;return;
      }
      if(this.id==='lamp'){this.argued=true;this.line('','');this.save();return;}
      if(this.id==='bellRings'){
        this.skipStroke=true;
        if(this.lost)this.save();else this.stroke();
        this.age=15;this.night=1;return;
      }
      if(this.id==='gateFight')return this.a.say('Protect the children and pin the sleeve');
      if(!this.scraped){this.age=2;return;}
      this.after=Math.max(8.7,this.after);
    }
    stroke(){
      if(this.lost)return;
      this.lost=true;this.strokes++;
      this.a.sound('bell',lampPoint);this.save();
    }
    history(dt){
      const z=this.p.pos.z,x=this.p.pos.x;
      if(this.id==='arrival'){
        const t=this.age;
        this.speak('arrival',t<3.7?0:t<6.4?1:t<8.54?2:3);
        if(t>=10.9){
          this.enter('lamp');
          this.argument=0;
        }
        return 'W · Step off Hurry and follow the lanterns';
      }
      if(this.id==='lamp'){
        this.dusk=Math.max(this.dusk,smooth((16-z)/21));
        if(!this.argued&&(this.argument>0||z<1.02||x> -2.96||this.queuedLight)){
          this.argument=(this.argument||0)+this.storyDelta(dt);
          if(this.argument<9.25)this.speak('arrival',this.argument<3.46?4:this.argument<6.58?5:6);
          else{this.argued=true;this.line('','');if(!this.queuedLight)this.save();}
        }
        if(this.queuedLight&&this.argued){
          this.queuedLight=false;this.use();if(this.id==='lamp')this.save();
        }
        if(gap(this.p.pos,lampPoint)<this.marker.reach)return 'E · Set down Mira’s lamp and light the wick';
        return z>5?'Up the ramp · Turn right at the rope rack':z>0&&x<-.8?'Right at the rack · Follow the broad steps':'Cross the court to the red gate';
      }
      if(this.id==='bellRings'){
        const t=this.age;
        if(t>=5.9)this.stroke();
        this.night=smooth((t-5.9)/3.23);
        if(t<1.95)this.speak('bellRings',0);
        else if(t<5.9)this.speak('bellRings',1);
        else if(t<7.15)this.line('First stroke','[The bell sounds. The festival falls silent.]');
        else if(t<10.8)this.speak('bellRings',2);
        else if(t<13.01)this.speak('bellRings',3);
        else if(t<15)this.speak('bellRings',4);
        else{this.prepare(1);this.enter('gateFight');}
        return 'Watch the wall to the left of the gate';
      }
      if(this.id==='gateFight')return this.fight(dt);
      this.suitPose(1,true);
      const t=this.age;
      this.cuff.scale.x=1;
      this.cuff.rotation.z=.32*Math.exp(-1.46*t)*Math.sin(t*25);
      if(!this.scraped){
        if(this.knocks<2&&t>=[.38,.86][this.knocks]){
          this.knocks++;this.a.sound('knock',this.target);this.save();
        }
        if(t<.38)this.line('At the red post','[The sleeve jerks.]');
        else if(t<1.9)this.line('Inside the armour',this.knocks===1?'[Knock.]':'[Knock. Knock.]');
        else if(t<4.6)this.speak('twoKnocks',1);
        else this.line('','');
        return this.knocks<2?'Listen to the sleeve':gap(this.p.pos,this.target)>2.12?'Approach the pinned sleeve':'E · Answer with a scrape';
      }
      this.after+=this.storyDelta(dt);
      this.scrapePose();
      if(this.after<1.45)this.line('Arun','[The blade scrapes along the post.]');
      else if(this.after<5.6)this.speak('twoKnocks',2);
      else if(this.after<8.69)this.speak('twoKnocks',3);
      else{
        this.speak('twoKnocks',4);
        if(!this.waterPrompt){this.waterPrompt=true;this.hooks.objective(this.objective());this.save();}
        const atRail=this.p.pos.z< -14.18&&Math.abs(this.p.pos.x-1)<1.95;
        const goal=bearing(this.p.pos,atRail?v(1.42,0,-20):v(1,0,-15.43));
        this.channel=atRail;
        if(this.guiding){
          this.a.yaw+=aim(this.a.yaw,goal)*Math.min(1,dt*4);
          this.a.pitch+=((atRail?.51:.24)-this.a.pitch)*Math.min(1,dt*4);
        }
        if(!atRail&&!this.looked)return 'Walk through the gate to the rail · E to face the way';
        if(Math.abs(aim(this.a.yaw,goal))<.31){
          this.lookTime=(this.lookTime||0)+dt;
          if(this.lookTime>.8&&!this.looked){
            this.looked=true;this.guiding=false;this.hooks.objective(this.objective());this.save();
          }
        }else this.lookTime=0;
        return this.looked?'E · Listen to Mira':'Right-drag toward the channel · E to look';
      }
      return 'Stay beside the gate';
    }
    scrapePose(){
      const rig=this.p.model.motionRig;
      if(!rig||this.p.action.kind!=='idle')return;
      const t=sat(this.after/.89),r=rig.hand[1];
      const weight=smooth(t*6)*smooth((1-t)*4);
      rig.arm[1].rotation.x+=(1.24-rig.arm[1].rotation.x)*weight;
      rig.elbow[1].rotation.x+=(.32-rig.elbow[1].rotation.x)*weight;
      r.updateWorldMatrix(true,false);
      const rest=smooth((this.after-.52)/.39);
      const low=this.p.model.root.localToWorld(v(.92,.28,-.54));
      const contact=r.worldToLocal(this.target.clone().add(v(0,-.16-.69*t,.10)).lerp(low,rest));
      const angle=new T.Quaternion().setFromUnitVectors(v(0,1,0),contact.normalize());
      rig.held.quaternion.slerp(angle,Math.max(weight,rest));
    }
    tick(dt){
      this.age+=this.storyDelta(dt);
      const hint=this.history(dt);
      if(!this.a.active)return;
      this.updatePeople(dt);this.updateLamp();this.updateExtras(dt);
      this.w.shore.festival(this.dusk,this.night);
      this.ambient-=dt;
      if(this.ambient<=0){
        if(!this.lost||this.night>.98)this.a.sound(this.lost?'wash':'murmur',this.cast.nao.root.position);
        this.ambient=this.lost?2.67:1.69;
      }
      if(this.a.time>=this.surfAt){
        const p=this.p.pos;
        this.a.sound('surf',p.z>0?v(-10.8,0,p.z):v(p.x,0,-18));
        this.surfAt=this.a.time+2.55;
      }
      if(this.a.time>=this.boatAt){
        const boats=this.w.shore.skiffs;
        const nearest=boats?.reduce((best,o)=>!best||gap(o.position,this.p.pos)<gap(best,this.p.pos)?o.position:best,null);
        if(nearest)this.a.sound('boat',nearest);
        this.boatAt=this.a.time+4.39;
      }
      return {hp:this.p.hp,focus:this.p.focus,hint};
    }
    retry(){
      if(!this.a.dead||!this.checkpoint)return false;
      const a=this.a,p=this.p,s=this.checkpoint;
      a.resetKeys();a.poses.tracks.length=0;
      a.combat.reset();a.turnDelay=0;p.deflect=0;p.comboClock=0;
      for(const e of [...a.foes,...this.landing.map(t=>t.e)]){
        if(e.model.dispose)e.model.dispose();else this.w.release(e.model.root);
        e.model.root.removeFromParent?.();this.w.dynamic.remove(e.model.root);
      }
      for(const o of [...a.arrows,...a.effects]){
        this.w.dynamic.remove(o.mesh);
        if(o.type==='edge'||o.type==='shock')o.mesh.geometry.dispose();
      }
      a.foes=[];this.landing=[];a.arrows=[];a.effects=[];a.lockedEnemy=a.lead=null;
      a.hitStop=a.shake=0;a.dead=a.lock=false;a.active=true;
      p.hp=100;p.inv=1;p.recoil=p.focus=p.vy=p.combo=p.speed=p.dodgeCD=0;p.grounded=true;
      p.velocity.set(0,0,0);p.impulse.set(0,0,0);
      a.setAction('idle');this.restorePosition(s,[1,-5.65]);
      this.w.snap=true;this.w.shore.reset();
      this.signalAt=null;this.safe=s.safe;this.prepare(s.wave,s.stats);this.enter('gateFight');
      this.updateExtras(0);return true;
    }
    dispose(){
      for(const {e} of this.landing)e.model.dispose?.();
      this.hooks.caption('','',false);
    }
    extras(){
      this.festival=festival(this.group,this.cast.nao);
      this.offerings=[[-.46,-18.68],[1.71,-19.68],[3.35,-18.39],[.86,-17.21],[4.62,-19.6]].map(([x,z])=>{
        const bowl=group(this.group,'Channel lamp',x,-.27,z);
        mesh(bowl,'taper',red,0,.046,0,.36,.097,.36,pi);
        mesh(bowl,'cylinder',gold,0,.103,0,.38,.028,.38);
        mesh(bowl,'sphere',mat(0xffb141,.06,.73,4),0,.21,0,.086,.21,.086);
        mesh(bowl,'ring',mat(0xf5ab58,.15,.82,.31),0,.012,0,.52,.51,.52,-pi/2);
        return bowl;
      });
      this.faceLight=new T.PointLight(0xffc784,0,4.3,2);
      this.faceLight.position.set(2.41,4.34,-9.96);
      this.group.add(this.faceLight);
    }
    updateExtras(){
      this.festival.update(this);
      this.offerings.forEach((o,i)=>{
        o.visible=this.lost;o.position.y=-.265+.021*Math.sin(this.a.time*1.4+i);
        o.rotation.x=.064*Math.sin(i+this.a.time*1.5);o.rotation.z=.05*Math.cos(i+this.a.time);
      });
      this.faceLight.intensity=AstraLight.bulb(this.scraped?2.86:this.id==='twoKnocks'?1.4:this.opening ? .31 : 0,4.3);
      if(this.signalAt!=null&&!this.safe&&this.a.time-this.signalAt>3.68){
        this.safe=true;this.a.say('Both children are through',1500);
        this.hooks.objective(this.objective());
        // Restart this wave with its entry tally. The evacuation is permanent.
        if(this.id==='gateFight'&&this.wave===1&&this.checkpoint){
          this.checkpoint={...this.checkpoint,safe:true};
          this.hooks.boundary(this.checkpoint);
        }
      }
    }
    signal(){
      if(this.signalAt!=null)return;
      if(this.wait||this.landing.length||!this.a.foes.length)return this.a.say('Wait for the suits to clear the rail');
      if(this.p.pos.z> -3.1)return this.a.say('Return to the court to cover them');
      if(!this.a.foes.some(e=>e.hp<e.max||e.stagger>0)&&this.a.stats.parries===0)
        return this.a.say('Strike or parry to draw the armour away first');
      this.signalAt=this.a.time;
      this.line('Arun','Go! Both of you, behind the gate!',false,'port-00');
    }
  }
  const slots={'arrival-00':3.7,'arrival-01':2.7,'arrival-02':2.14,'arrival-03':2.36,
    'arrival-04':3.46,'arrival-05':3.12,'arrival-06':2.67,'bellRings-00':1.95,
    'bellRings-01':3.95,'bellRings-02':3.65,'bellRings-03':2.21,'bellRings-04':1.99,
    'twoKnocks-01':2.7,'twoKnocks-02':4.15,'twoKnocks-03':3.09};
  A.Port=Port;
})();
