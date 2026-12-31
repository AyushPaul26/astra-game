// Chapter VI. Metres, north towards the ferry. The terrace stays loaded
// through dawn, the three clasps, the voices and the final minute.
(()=>{
  'use strict';
  const A=window.Astra3D;
  if(!A)return;
  const {T,mesh,mat,v,clamp,batch}=A,P=Math.PI;
  const palette={red:0x932e20,wood:0x4e2923,iron:0x282b3c,gold:0xcf8742};
  const wood=mat(palette.wood),red=mat(palette.red),iron=mat(palette.iron,.35,.54),
    gold=mat(palette.gold,.46,.37),bronze=mat(0x866235,.54,.46),
    stone=mat(0x777885,.12,.67),paper=mat(0xffbc5a,.03,.85,1.45),ink=mat(0x111f32);
  const spots=[[-4.8,-9],[.4,-14.2],[5.1,-8.5]];
  const voices=[
    ['Kavi','I saved half a mango for the boat.',-4.6,2.5,'voiceKavi'],
    ['Fumi','I brought the jar. Can you see me?',3.82,-2.1,'voiceFumi'],
    ['Emi','The window seat. Can my aunt hear me?',-2.14,-8,'voiceEmi']
  ];
  const rise=(id,x0,x1,z0,z1,h0)=>({id,x0,x1,z0,z1,h0,h1:h0,grade:0,normal:v(0,1,0)});
  const box=(id,x,z,w,d,height,base=0)=>({id,x,z,hx:w/2,hz:d/2,base,height,yaw:0,c:1,s:0});
  function group(parent,x=0,y=0,z=0){
    const g=new T.Group();g.position.set(x,y,z);parent.add(g);return g;
  }
  const beam=(g,x,y,z,w,h,d,m=wood,angle=0)=>mesh(g,'box',m,x,y,z,w,h,d,0,0,angle);
  const hoop=(g,x,y,z,r,thick,m)=>mesh(g,'ring',m,x,y,z,r,r,thick,P/2);
  function link(m,p,q){
    const axis=q.clone().sub(p);
    m.position.copy(p).lerp(q,.5);m.scale.y=axis.length();
    m.quaternion.setFromUnitVectors(v(0,1,0),axis.normalize());
  }
  function rod(g,p,q,r,m){
    const o=mesh(g,'cylinder',m,0,0,0,r,1,r);link(o,p,q);return o;
  }
  function level(){
    const surfaces=[rise('bell flags',-10,10,-15.4,6.4,0),rise('lower plinth',-6,6,11.2,14,-1.44)];
    for(let i=0;i<8;i++)surfaces.push(rise('riser'+i,-6,6,6.4+i*.6,7.001+i*.6,-.18*(i+1)));
    const colliders=[box('bell',-7.05,-10.65,2.46,2.45,4.95),
      box('west post',-9.2,-10.65,.55,.55,5.8),box('east post',-4.98,-10.65,.42,.42,5.8),
      box('stone lantern',6.91,-2.2,.95,.95,2.05),box('votive',-6.9,-1.7,.97,.97,2.05)];
    for(const s of [-1,1]){
      colliders.push(box('stair '+s,s*6,10.3,.28,8.1,2.7,-1.6),
        box('parapet '+s,s*9.79,-4.5,.4,22,.94),
        box('return '+s,s*7.87,6.27,3.96,.3,.91));
    }
    colliders.push(box('quay',0,-15.32,19.8,.24,.49),box('bottom',0,14,12,.24,1.7,-1.45));
    const points=[[0,12],[0,5],[0,1],[0,-5],[0,-12],[-4,-12],[-4,-5],[5,-11],[5,-4],[5,2],[-5,2],[8.4,-5],[8.4,1]];
    return {water:-1.45,surfaces,colliders,spawns:{bell:[0,11.87],gate:[0,11.87],
      waves:[[[-2.65,5.2],[.1,4.3],[2.86,5.1]],[[.4,-6],[-2.41,-1.9],[2.17,-2.3]]]},
      navigation:{points,links:[[0,1],[1,2],[2,3],[3,4],[4,5],[5,6],[6,3],[4,7],[7,8],[8,9],[9,1],[1,10],[10,6],[2,10],[2,9],[8,11],[11,12],[12,9]]},
      interactions:voices.map(([, ,x,z])=>({x,z,reach:2.24}))};
  }
  function lantern(g,x,y,z,s=1){
    const p=group(g,x,y,z);p.scale.setScalar(s);
    mesh(p,'cylinder',paper,0,0,0,.4,.61,.40);
    for(let j=-3;j<=3;j++)mesh(p,'cylinder',j%3?bronze:iron,0,j*.107,0,.43,j%3?.012:.064,.43);
    mesh(p,'taper',red,0,-.47,0,.072,.29,.072);
  }
  function bellAt(g){
    const b=group(g,-7.05,0,-10.65);
    const profile=[[1.18,.63],[1.21,.52],[1.39,.53],[1.42,.62],[1.36,.82],[1.17,1],[1.1,1.52],[1.03,2.54],[.9,3.02],[.66,3.24],[0,3.37]];
    mesh(b,new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),56),bronze,0,0,0,1,1,1);
    for(const [y,r] of [[.57,2.65],[.82,2.5],[1.02,2.18],[1.26,2.12],[2.44,1.96],[2.64,1.9],[2.97,1.73]])
      hoop(b,0,y,0,r,.63,gold);
    for(let i=0;i<20;i++){
      const group1=group(b);group1.rotation.y=i*P/10;
      mesh(group1,'sphere',gold,0,1.83,1.08,.14,.14,.095);
      for(const s of [-1,1])mesh(group1,'shard',gold,.057*s,1.48,1.11,.10,.37,.084,0,0,-.3*s);
      mesh(group1,'ico',gold,0,2.27,1.045,.145,.15,.12);
    }
    for(const s of [-1,1]){
      mesh(b,'cylinder',red,2.07*s,2.82,0,.51,5.64,.51);
      for(const y of [.23,.47,4.02,4.9])mesh(b,'cylinder',gold,2.07*s,y,0,.58,.16,.58);
      beam(b,s*2.69,5.13,0,1.68,.34,.62,wood,s*.21);
      beam(b,s*2.33,4.7,0,1.6,.23,.52,red);
      beam(b,s*2.71,3.41,0,.45,2.5,.066,red,s*.045);
      lantern(b,s*1.58,3.64,.2);
    }
    beam(b,0,4.86,0,5.21,.48,.66,iron);
    for(let i=0;i<5;i++)mesh(b,'ring',gold,0,3.35+i*.28,0,.51,.46,.74,0,(i%2)*P/2);
  }
  function ferryAt(g){
    const f=group(g,0,0,-18.6);
    for(let i=0;i<6;i++){
      const z=i*.18;
      beam(f,0,-1.21+z,0,11.3+z*2,.178,2.21+z,wood);
      beam(f,0,-1.16+z,1.1+z*.5,11.3+z*2,.026,.06,i===5?gold:iron);
    }
    for(const s of [-1,1]){
      beam(f,s*6.39,-.31,0,1.73,.6,2.81,wood,s*.52);
      beam(f,s*6.32,.09,0,1.8,.12,2.98,gold,s*.52);
      for(const z of [-1.16,1.16])for(const x of [1.55,4.88]){
        beam(f,s*x,.87,z,.126,2.5,.126,red);
        lantern(f,s*x,1.43,z+.13,.65);
      }
      beam(f,0,2.39,s*.78,10.9,.19,1.77,iron).rotation.x=s*.31;
      beam(f,s*5.12,2.33,1.61,1.51,.17,.23,gold,s*.27);
    }
    for(let j=-5;j<=5;j++){
      const p=group(f,j*.82,.07,.86);
      mesh(p,'sphere',ink,0,.93,0,.31,.39,.31);
      mesh(p,'taper',ink,0,.39,0,.53,.82,.48);
    }
    beam(f,0,2.12,1.33,10.89,.18,.24,red);
    beam(f,0,2.69,0,11.2,.22,.32,bronze);
    return f;
  }
  function dress(w,pack){
    w.loose=[];w.tethers=[];w.obstacles=[];w.moored=null;
    const root=group(w.dressing),g=new T.Group(),rand=A.rng(7331);
    const slate=[0x9295a4,0x9d9eac,0xb1afc0].map((c,i)=>new T.MeshStandardMaterial({
      ...(window.AstraMaterials?.stone||{}),color:new T.Color(c),
      roughness:.58+i*.09,metalness:.04,normalScale:new T.Vector2(.53,.53)}));
    // Joints hold grit and shade, never a bright cut edge.
    const joint=new T.MeshStandardMaterial({color:0x26242b,roughness:.98});
    for(const s of w.level.surfaces){
      const y=s.h0,z=(s.z1+s.z0)/2,d=s.z1-s.z0,width=s.x1-s.x0;
      beam(g,0,y-.47,z,width,.86,d,iron);
      const rows=Math.max(1,Math.round(d/1.21)),cols=width/2;
      for(let j=0;j<rows;j++){
        let x=s.x0;
        const depth=d/rows,z=s.z0+(j+.5)*depth;
        for(let i=0;i<cols;i++){
          const right=i===cols-1?s.x1:s.x0+2*(i+1)+rand()*.71-.36;
          const slab=new T.PlaneGeometry(right-x-.018,depth-.019),uv=slab.attributes.uv;
          for(let n=0;n<uv.count;n++)uv.setXY(n,.5+(x+(right-x)*uv.getX(n))/25,
            .5+(depth*(uv.getY(n)-.5)-z)/37);
          beam(g,(x+right)/2,y-.046,z,right-x-.012,.084,depth-.012,joint);
          mesh(g,slab,slate[Math.floor(rand()*3)],(x+right)/2,y,z,1,1,1,-P/2).castShadow=false;
          x=right;
        }
      }
      if(s.id.startsWith('riser'))beam(g,0,y+.002,s.z1-.075,11.97,.014,.082,bronze);
    }
    for(const r of [4.32,4.58,8.25,8.54]){
      const geo=new T.RingGeometry(r*.5-.023,r*.5,88);
      mesh(g,geo,bronze,0,.009,-3,1,1,1,-P/2);
    }
    for(let i=0;i<43;i++){
      const a=i*P*2/43;
      const slot=group(g,0,.013,-3);slot.rotation.y=a;
      beam(slot,0,0,3.18,.042,.013,1.79,ink);
      mesh(slot,'shard',gold,0,0,3.61,.18,.027,.41);
    }
    bellAt(g);
    for(const s of [-1,1]){
      const x=s*9.8;
      for(const h of [.16,.79])beam(g,x,h,-4.5,.29,.19,21.4,stone);
      for(let i=0;i<=8;i++){
        const z=6.06-i*2.62;
        beam(g,x,.55,z,.37,1.1,.38,stone);
        mesh(g,'taper',bronze,x,1.19,z,.45,.21,.45);
        if(i%3===0)lantern(g,x,1.64,z,.79);
      }
      for(const z of [6.27,7.5,8.7,9.9,11.19,13.5]){
        const h=clamp(-(z-6.4)*.3,-1.44,0);
        beam(g,s*6,h+.15,z,.32,1.82,.37,stone);
        beam(g,s*6,h+1,z,.47,.12,.5,gold);
      }
      rod(g,v(s*6,.87,6.3),v(s*6,-.58,11.2),.22,stone);
      beam(g,s*7.9,.42,6.23,3.95,.76,.27,stone);
      const post=group(g,s*6.9,0,s>0?-2.2:-1.7);
      for(const [y,r,h] of [[.15,1.04,.3],[.67,.48,.76],[1.1,.86,.19],[1.97,1.12,.21]])
        beam(post,0,y,0,r,h,r,stone);
      lantern(post,0,1.54,0);
      mesh(post,'taper',iron,0,2.18,0,1.31,.38,1.31);
      for(let i=0;i<8;i++){
        const p=group(g,s*(29+rand()*15),-.25,15-i*8);
        const high=2+rand()*5;
        // Houses stand on black basalt terraces above the channel.
        for(let k=0;k<7;k++){
          const y=k?high*(.16+.71*rand()):high;
          const x=k?-s*(3+4*rand()):0,z=k?rand()*7-3.5:0,r=k?1+2*rand():7.2;
          beam(p,x,(y-3)/2,z,r,y+3,r*1.1,k%2?ink:iron);
          beam(p,x,y,z,r+.12,.1,r*1.1+.11,wood);
        }
        for(let n=0;n<1+i%4;n++){
          const y=high+1+2.13*n,r=5.1-n*.63;
          beam(p,0,y,0,r,2,r,wood);
          for(const h of [-1,1]){
            for(const j of [-1,0,1]){
              beam(p,h*r*.505,y+.16,j*r*.29,.07,.74,r*.202,paper);
              beam(p,j*r*.29,y+.16,h*r*.505,r*.202,.74,.07,paper);
            }
            beam(p,h*r*.52,y+.13,0,.12,.13,r,red);
            beam(p,0,y+.13,h*r*.52,r,.13,.12,red);
          }
          for(let k=0;k<4;k++){
            const width=r+1.8-k*.91;
            beam(p,0,y+.95+.25*k,0,width,.27,width,k===0?red:iron);
          }
        }
      }
      for(const z of [5,-4,-13]){
        const p=group(g,s*10.9,0,z);
        beam(p,0,2.12,0,.21,7,.21,wood);
        beam(p,0,5.44,0,1.66,.15,.18,gold);
        beam(p,0,3.9,0,1.02,2.96,.054,red);
        mesh(p,'ring',gold,0,4.5,.051,.6,.6,.12);
        for(let i=0;i<3;i++)beam(p,0,3.28-i*.14,.044,.78,.031,.032,gold);
      }
    }
    beam(g,0,.18,-15.33,19.6,.48,.28,stone);
    root.add(pack(g));
    const vessel=group(root),hull=ferryAt(new T.Group());
    vessel.add(pack(hull));
    let draw=0;
    const tethers=spots.map(([x,z],i)=>{
      const knot=v(x,1.08,z),far=v((i-1)*4.8,.58,-17);
      return {knot,far,rope:mesh(root,'cylinder',mat(0xb6783d),0,0,0,.074,1,.074),
        shadow:mesh(root,'cylinder',ink,0,0,0,.15,1,.15)};
    });
    function update(time){
      vessel.position.y=.071*Math.sin(time*1.64);
      vessel.position.z=draw+.09*Math.cos(time*.92);
      for(const {knot,far,rope,shadow} of tethers){
        const target=far.clone().add(vessel.position);
        link(rope,knot,target);link(shadow,knot.clone().add(v(0,-.14,0)),target.clone().add(v(0,-.14,0)));
      }
    }
    function reset(){
      draw=0;root.visible=true;
      for(const tether of tethers)tether.rope.visible=tether.shadow.visible=true;
      update(0);
    }
    reset();
    return {root,vessel,tethers,reset,update,approach(distance){draw=distance;}};
  }
  function anchor(root){
    beam(root,0,.48,0,.168,.95,.18,iron);
    for(const y of [.11,.78])beam(root,0,y,0,.33,.11,.29,bronze);
    mesh(root,'ring',iron,0,1.08,0,.77,.77,1.3);
    for(const s of [-1,1])beam(root,s*.36,1.08,0,.11,.24,.15,gold);
  }
  function actor(w,name,x,z,yaw=0){
    const f=A.fighter(w,name,name==='oni'?'oni':name==='Mira'?'ring':'sword');
    f.root.position.copy(w.space.spawn(x,z));f.root.rotation.y=yaw;
    if(f.perform)f.perform('idle',0,0);
    else f.pose({time:0,phase:'idle',speed:0});
    return f;
  }
  function scroll(w){
    const g=group(w.dynamic);
    mesh(g,'cylinder',mat(0xd5b57e),0,0,0,.14,.66,.14,0,0,P/2);
    for(let s of [-1,1]){
      mesh(g,'cylinder',bronze,.351*s,0,0,.095,.08,.095,0,0,P/2);
      mesh(g,'cylinder',red,.109*s,0,0,.16,.046,.16,0,0,P/2);
      beam(g,.115*s,-.092,.047,.041,.16,.034,red,.32*s);
    }
    return g;
  }
  function carry(f,roll){
    const p=f.palm(0),q=f.palm(1);
    roll.position.copy(p).lerp(q,.5);roll.position.y+=.04;
    roll.quaternion.setFromUnitVectors(v(1,0,0),q.sub(p).normalize());
  }
  function lamp(w){
    const g=group(w.dynamic);
    mesh(g,'taper',bronze,0,.073,0,.216,.088,.216,P);
    hoop(g,0,.111,0,.212,.31,gold);
    mesh(g,'sphere',paper,0,.163,0,.052,.121,.052);
    mesh(g,'shard',paper,0,.234,0,.046,.083,.052);
    const light=new T.PointLight(0xffad4e,AstraLight.bulb(2.4,1.95),1.95);light.position.y=.19;g.add(light);
    return g;
  }
  function free(set,index){
    const tether=set.tethers[index];
    tether.rope.visible=tether.shadow.visible=false;
  }
  class Summit{
    static level=level;
    static dress=dress;
    static scene=scene;
    constructor(a){
      const w=a.world;
      this.a=a;this.set=w.summit;this.task=a.node.task;
      // The lines belong to fixed irons, visible even before the defense ends.
      if(this.task==='fight')for(const [x,z] of spots)anchor(group(w.dynamic,x,0,z));
      this.safe=this.task==='oni';this.interceptions=0;this.slams=0;
      if(this.task==='fight'){
        this.nao=actor(w,'Nao',2.42,12.48);
        this.roll=scroll(w);this.walk=0;
      }else if(this.task==='flame'){
        this.index=0;
        this.bowl=lamp(w);a.player.pos.copy(w.space.spawn(0,5.3));
        this.children=voices.map(([, ,x,z],i)=>{
          free(this.set,i);
          const f=actor(w,'child',x,z,P);
          f.root.scale.setScalar(.87+.038*i);
          a.markers[i].core.visible=a.markers[i].stand.visible=false;
          return f;
        });
        this.gust=group(w.dynamic);
        for(let j=0;j<15;j++)beam(this.gust,0,0,0,.53+j%4*.15,.018,.019,mat(0x8cf4fb,0,.53,1.05));
        this.gust.visible=false;this.grip();
      }else{
        for(const m of a.markers)anchor(m.root);
      }
    }
    grip(){
      if(this.bowl)this.bowl.position.copy(this.a.player.model.palm(0));
    }
    objective(){
      const a=this.a,m=a.markers.find(m=>!m.done);
      if(!m){
        if(this.nao&&!this.safe&&!a.foes.some(e=>e.hp>0))return {point:v(2.42,1,-5.95),label:'Lead Nao here'};
        return;
      }
      const key=this.task==='flame'&&a.player.pos.distanceTo(m.root.position)<=m.reach&&!a.wind?'use':null;
      return {point:m.root.position.clone().add(v(0,1.48,0)),label:a.wind?'Shelter':m.label,key};
    }
    slam(e){
      const a=this.a,index=a.markers.findIndex(m=>!m.done);
      if(index<0)return;
      const point=e.model.slamPoint();point.y=0;
      const speed=[11,14,12][index]*(a.settings.difficulty==='story'?.81:1);
      a.shock(point,0xffa362,25,25/speed,true,e);
      if(index===2)this.echo={at:a.time+1.03,point,e,speed};
      a.burst(point,0xffdc99,26,.69,.05);
      this.slams++;
    }
    release(m){
      free(this.set,this.a.markers.indexOf(m));
      if(!this.a.activeClasp()){
        this.echo=null;
        // The instant the last line breaks the ferryman stops resisting.
        for(const wave of this.a.effects)if(wave.source?.type==='oni'){
          wave.damage=false;wave.faint=true;
        }
      }
    }
    guardLine(dt){
      const a=this.a,p=this.nao.root.position;
      const blocked=a.foes.some(e=>e.hp>0&&Math.abs(e.pos.x-p.x)<1.9&&Math.abs(e.pos.z-p.z+.68)<2.2);
      const ahead=Math.max(-4.82,a.player.pos.z+1.03);
      const moving=!blocked&&p.z>ahead+.02;
      this.walk=clamp(this.walk+(moving?1:-1)*dt*4,0,1);
      p.z=Math.max(Math.min(p.z,ahead),p.z-dt*this.walk*2.17);
      p.y=a.world.space.support(p.x,p.z).y;
      this.safe=p.z<=-4.75;
      this.nao.perform(this.walk?'walk':'hold',1,a.time);
      if(this.walk){
        const h=p.clone().add(v(0,1.12+.028*Math.sin(a.time*9),-.34));
        this.nao.grip(h.clone().add(v(-.19,0,0)),h.add(v(.19,0,0)));
      }
      carry(this.nao,this.roll);
      a.hint=blocked?'Break through the guard beside Nao':this.safe?'Hold the landing':'Lead Nao up to the bronze circle';
      a.extra='Roll  '+Math.round(100*(12.48-p.z)/17.3)+'%';
    }
    use(){
      const a=this.a,i=this.index;
      if(i>=3||a.wind)return;
      const m=a.markers[i];
      if(!a.player.grounded||a.player.pos.distanceTo(m.root.position)>m.reach){
        a.say('Step closer to '+voices[i][0]);return;
      }
      const duration=a.settings.difficulty==='story'||a.settings.timingAssist?2.35:1.55;
      a.wind={time:0,duration};
      this.call(i);a.sound('wash',m.root.position);
    }
    call(i){
      const [name,line,,,cue]=voices[i],source=this.children[i].root.position;
      const clip='summit-0'+i;
      this.voice={name,line,source};this.fade=this.a.time+Math.max(2.82,(this.a.hooks.voiceLength?.(clip)||0)+1.3);
      this.a.sound(cue,source);this.called=i;
      this.a.hooks.speak?.(clip,1.2);
    }
    vigil(dt){
      const a=this.a,p=a.player,i=this.index,wind=a.wind;
      this.grip();this.gust.visible=!!wind;
      this.children.forEach((f,j)=>{
        const q=f.root.position;
        f.root.rotation.y=Math.atan2(q.x-p.pos.x,q.z-p.pos.z);
        f.perform(j<i?'nod':i===j?'answer':'idle',j<i?clamp((a.time-this.answered)/1.2,0,1):1,a.time);
      });
      if(this.voice&&a.time>this.fade)this.voice=null;
      if(i>=3){
        this.safe=a.time-this.answered>1.46;
        a.hint='Emi calls across the water';return;
      }
      const m=a.markers[i],near=p.pos.distanceTo(m.root.position)<=m.reach;
      if(this.called!==i&&a.time>(this.answered??-1)+.77)this.call(i);
      a.hint=near?'E  '+m.label+'  ·  Hold Q through the gust':'Follow '+voices[i][0]+'’s voice  ·  Approach the child';
      a.extra='Lamp  '+p.lamp+'%';
      if(!wind)return;
      wind.time+=dt;
      const remaining=wind.duration-wind.time;
      a.hint=(p.action.kind==='guard'?'Keep sheltering':'Hold Q  ·  Shelter the flame')+'  ·  '+Math.max(0,remaining).toFixed(1)+' s';
      this.gust.position.copy(this.bowl.position);
      this.gust.children.forEach((m,j)=>m.position.set(((wind.time*8+j*.9)%7)-3.5,.25*Math.sin(j*12+wind.time*3)+.26,Math.cos(j*13)*1.4));
      if(remaining>0)return;
      a.wind=null;this.gust.visible=false;
      if(near&&p.action.kind==='guard'){
        a.finishMarker(m);this.answered=a.time;this.index++;
      }else{
        p.lamp=Math.max(20,p.lamp-25);
        a.burst(p.pos,0x82c7ce,12,.58,1);
        a.say('The wind caught it. Stay close and hold guard. Call again.',1900);
      }
    }
    tick(dt){
      const a=this.a,p=a.player;
      a.extra='';
      if(this.task==='flame')return this.vigil(dt);
      p.focus=Math.min(100,p.focus+dt*(a.settings.difficulty==='story'?10:6.5));
      if(this.task==='fight')this.guardLine(dt);
      else{
        const echo=this.echo;
        if(echo&&a.time>=echo.at){
          a.shock(echo.point,0xf9d395,25,25/echo.speed,true,echo.e);
          a.sound('wash',echo.point);this.echo=null;
        }
        const i=a.markers.findIndex(m=>!m.done);
        this.pull=clamp((this.pull||0)+(a.claspsOpen?dt:-dt)*2.12,0,1);
        this.set.approach(.84*this.pull);
        if(i>=0){
          const side=['Left line','Centre line  ·  Move off his axis','Right line  ·  Two waves'][i];
          a.hint=a.claspsOpen?side+'  ·  L  Draw and release  ·  '+a.claspsOpen.toFixed(1)+' s':side+'  ·  Space / Shift over the surge';
        }else a.hint='The ferry is free';
      }
      if(p.focus>=100)a.extra=(a.extra?a.extra+'  ·  ':'')+'R  Bell Resonance  ·  Shield';
    }
  }
  function scene(a,id){
    const w=a.world,g=w.dynamic,end=id==='lowerBow',first=id==='dawn',loose=end||id==='names';
    const cast={},add=(name,x,z,r=0)=>cast[name]=actor(w,name,x,z,r);
    const guardian=add('oni',first?0:1.7,-6.94,first?P:2.34);
    const nao=add('Nao',first?1.22:-.59,first?10:-1.74,first?.78:-.16);
    const arun=add('Arun',first?-.7:-2.56,first?9.86:-2.55,first?-1.22:-.91);
    const mira=!first&&add('Mira',end?-4.16:-3.92,end?-3.8:-4.78,-1.87);
    const roll=scroll(w),flame=mira&&lamp(w);
    const emi=loose&&add('child',-2.91,-5.02,-2.47);
    if(emi)emi.root.scale.setScalar(.945);
    let shaft,tip,plate;
    if(end){
      add('aunt',-1.41,-5.89,1.07);
      plate=group(g,-3.47,0,-3.43);
      mesh(plate,'cylinder',bronze,0,.73,0,.241,1.46,.241);
      for(const h of [.11,.24,1.19,1.36,1.46])mesh(plate,'cylinder',gold,0,h,0,.277,.044,.277);
      shaft=rod(g,v(),v(0,1,0),.026,gold);
      tip=mesh(g,'shard',paper,0,0,0,.056,.146,.056);
    }
    const pool=group(g,0,.024,-3);
    if(first){
      const channels=new T.Group();
      for(let i=0;i<43;i++){
        const p=group(channels);p.rotation.y=i*P*2/43;
        beam(p,0,0,3.19,.074,.011,1.81,mat(0x0a1d2c,.66,.2));
      }
      pool.add(batch(channels));
      for(const [x,z] of [[-2,1.45],[2.5,-.26]]){
        const armor=actor(w,'shade',x,z,P);pool.add(armor.root);
      }
    }
    if(loose)spots.forEach((_,i)=>free(w.summit,i));
    else for(const [x,z] of spots)anchor(group(g,x,0,z));
    const rim=new T.PointLight(0xffc88a,AstraLight.bulb(2.2,7),7);g.add(rim);
    const minute=mesh(g,'cylinder',ink,-5,.023,-7,1,.013,1);
    let index=0,t=0,time=0,last=-1;
    return {line(i){index=i;t=0;last=-1;},finish(){},tick(dt){
      t+=dt;time+=dt;
      const u=clamp(t/1.5,0,1),speaker=AstraStory.nodes[id].lines[index][0];
      const signal=end&&index===2;
      if(signal){
        for(const [when,cue] of [[.28,'knock'],[.64,'knock'],[1.16,'scrape']])
          if(last<when&&t>=when)a.sound(cue);
      }
      last=t;
      const offer=end&&index===7;
      minute.visible=offer;
      if(offer){
        minute.rotation.y=-.92;
        minute.position.set(-1.4-u*1.69,.023,-7.7-u*.68);
        minute.scale.set(4+u*9,.013,3.81*u);
      }
      const opening=first&&index===0;
      pool.scale.y=opening?Math.max(.014,u):1;
      guardian.perform(offer?'drop':opening?'slam':'guardClub',u,time);
      for(const [name,f] of Object.entries(cast)){
        if(f===guardian)continue;
        let pose=name===speaker||name==='aunt'&&index===1||name==='child'&&end&&!index?'talk':'idle',at=u;
        if(f===nao)pose='hold';
        if(f===mira&&signal){pose='knock';at=clamp((t-(t<.46?.1:.46))/.36,0,1);}
        if(f===arun&&end&&index<=3){
          pose=index<2?'draw':'lowerBow';at=index<2?1:index===2?clamp((t-1.07)/1.27,0,1):1;
        }
        f.perform(pose,at,time);
      }
      carry(nao,roll);
      if(mira)flame.position.copy(mira.palm(0));
      if(end){
        // The bronze shaft stays in Arun’s left hand. Nothing flies during the answer.
        const nock=arun.palm(0),rest=arun.palm(1).sub(nock).normalize();
        const touch=plate.position.clone().add(v(.102,1.47-.221*clamp((t-1.16)/.53,0,1),.07));
        const scrape=clamp((t-.84)/.32,0,1);
        const axis=rest.lerp(touch.sub(nock).normalize(),signal?scrape:0).normalize();
        shaft.visible=tip.visible=index<=2;
        const point=nock.clone().addScaledVector(axis,1.186);
        link(shaft,nock,point);tip.position.copy(point);tip.quaternion.copy(shaft.quaternion);
      }
      const cam=w.camera;
      let from,at;
      if(first){
        from=opening?[3.7,2.22,2.1]:[1.72,1.14,7.03];at=opening?[0,1,-5]:[.31,.12,10];
      }else if(id==='ironTalk'){
        from=index===1?[-4.1,2.56,-5.1]:[2.75,2.07,-1.77];
        at=index===1?[-2.72,1.09,-12.7]:[-2.21,1.14,-3.17];
      }else if(end&&!index){
        from=[-1.13,1.37,-4.52];at=[-2.86,.94,-5.18];
      }else if((end&&index===1)||id==='names'&&index){
        from=end?[-3.8,1.54,-6.74]:[-4.51,1.69,-7.13];at=end?[-2.13,1.26,-5.58]:[-2.86,1.12,-4.76];
      }else if(signal){
        from=[-4.18,1.81,-1.69];at=[-3.37,1.43,-3.32];
      }else if(end&&index===4){
        from=[-1.39,1.86,-3.99];at=[-2.69,1.57,-2.69];
      }else if(end&&index>=5&&index!==6){
        from=[-.44,1.71,-3.35];at=[1.51,1.73,-6.96];
      }else{
        from=end?[-5.64,1.83,-.92]:[2.54,1.75,-4.26];at=end?[-3.42,1.23,-3.28]:[-2.11,1.16,-2.88];
      }
      cam.position.set(...from);cam.lookAt(...at);cam.updateMatrixWorld();
      rim.position.copy(cam.position).lerp(v(...at),.6);rim.position.y=2.54;
    }};
  }
  A.Summit=Summit;
})();
