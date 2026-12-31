// The last crossing. Staging is a pure consequence of the accepted story ID.
// Each line can be entered directly. No callbacks advance or save a choice here.
(()=>{
  'use strict';
  const A=window.Astra3D;
  if(!A)return;
  const {T,v,mesh,mat,clamp}=A,pi=Math.PI,up=v(0,1,0);
  const mix=(a,b,t)=>a+(b-a)*t;
  const ease=t=>(t=clamp(t,0,1),t*t*(3-2*t));
  const yaw=(x,z,tx,tz)=>Math.atan2(x-tx,z-tz);
  const bronze=mat(0x805026,.59,.38,.065),gold=mat(0xe4ae5b,.64,.32,.19);
  const jade=mat(0x386057,.42,.59),dark=mat(0x251f29,.28,.71);
  const wood=mat(0x623630,.04,.78),lacquer=mat(0x973730,.23,.56),red=mat(0xd44224,.07,.6,.15);
  const lamp=mat(0xffb346,.05,.66,1.74),silk=mat(0xf7cd88,.08,.73,.27),paper=mat(0xe2c591,.01,.78);
  const stroke=mat(0x48312b,.05,.88),lineGold=mat(0xffaf3a,.47,.36,2.65);
  const wet=[0x4d3942,0x714d43,0x79564b,0x594045].map(c=>mat(c,.07,.49));
  const group=(parent,x=0,y=0,z=0)=>{
    const g=new T.Group();
    g.position.set(x,y,z);parent.add(g);return g;
  };
  const box=(g,m,...args)=>mesh(g,'box',m,...args);
  const rod=(g,m,...args)=>mesh(g,'cylinder',m,...args);
  const bead=(g,m,...args)=>mesh(g,'sphere',m,...args);
  const loop=(g,m,...args)=>mesh(g,'ring',m,...args);
  const batch=g=>A.batch?A.batch(g):g;
  function align(o,p,q){
    const d=q.clone().sub(p);
    o.position.lerpVectors(p,q,.5);
    o.scale.y=d.length();
    o.quaternion.setFromUnitVectors(up,d.normalize());
  }
  function spar(g,m,r,p,q){
    const o=rod(g,m,0,0,0,r,1,r);
    align(o,p,q);return o;
  }
  function lantern(g,x,y,z,s=1){
    const lampion=group(g,x,y,z);
    lampion.scale.setScalar(s);
    bead(lampion,silk,0,0,0,.35,.48,.35);
    for(const h of [-.209,.209])rod(lampion,dark,0,h,0,.20,.057,.20);
    for(let i=-2;i<=2;i++)loop(lampion,gold,0,i*.078,0,.35-.019*i*i,.35-.019*i*i,.12,pi/2);
    rod(lampion,red,0,-.31,0,.04,.16,.04);
  }
  function bowl(g){
    const o=group(g);
    mesh(o,'taper',jade,0,.059,0,.285,.13,.285,pi);
    bead(o,paper,0,.124,0,.246,.092,.246);
    loop(o,gold,0,.124,0,.286,.286,.09,pi/2);
    box(o,lacquer,.03,.167,.015,.047,.015,.064,0,.3);
    o.spoon=rod(o,wood,-.126,.176,0,.018,.23,.018,0,0,1.04);
    return o;
  }
  function shore(){
    const set=new T.Group(),rnd=A.rng(4665);
    for(let i=0;i<31;i++){
      const z=4.02-i*.345;
      box(set,wet[i%4],-.87,-.102,z,10.5,.203,.339);
      for(const x of [-5.91,4.17])rod(set,gold,x,.004,z,.034,.009,.034);
    }
    for(let i=0;i<9;i++){
      const x=-6.02+i*1.19;
      rod(set,dark,x,-.89,-6.29,.42,2.07,.42);
      for(let j=0;j<4;j++)loop(set,bronze,x,-.38-j*.042,-6.29,.44,.44,.44,pi/2);
    }
    for(const x of [-5.79,4.21])for(const z of [-5.18,3.9]){
      rod(set,wood,x,-.52,z,.28,3.67,.28);
      for(const h of [.33,1.23])rod(set,gold,x,h,z,.30,.057,.30);
      lantern(set,x,1.57,z);
    }
    // A second, farther pier and both shores. The spaces between roofs frame dawn.
    for(let i=0;i<28;i++){
      const x=(i-14)*3.25,z=-21-rnd()*11,h=1+rnd()*2.48;
      if(Math.abs(x)<7||rnd()<.12)continue;
      box(set,wet[i%4],x,.5*h+.05,z,2.93,h-.10,3.55);
      box(set,dark,x,-.125,z,3.19,.27,3.875);
      for(const s of [-1,1]){
        for(const r of [-1,1]){
          rod(set,wood,x+1.234*s,-.759,z+1.648*r,.265,1.70,.265);
          rod(set,bronze,x+1.234*s,-.579,z+1.648*r,.284,.135,.284);
        }
        box(set,wood,x+1.383*s,.5*h,z+1.783,.172,h,.26);
      }
      box(set,wood,x,h-.943,z+1.816,3.41,.116,.321);
      box(set,dark,x,h+.845,z,.212,.216,5.044);
      for(let j=-1;j<=1;j++){
        box(set,mat(0xe7ae70,.03,.85,.38),x+.81*j,h-.54,z+1.805,.57,.75,.055);
        box(set,dark,x+.81*j,h-.54,z+1.86,.047,.83,.025);
      }
      for(const s of [-1,1]){
        box(set,dark,x+.87*s,h+.44,z,2.18,.23,4.64,0,0,-s*.42);
        box(set,wood,x+1.83*s,h+.039,z,.148,.151,4.78);
      }
      if(i%3===0)lantern(set,x+1.36,h-.71,z+2.134,1.41);
    }
    for(let i=0;i<98;i++){
      const x=(rnd()-.5)*42,z=-9-22*rnd();
      rod(set,wood,x,-1.34,z,.38,.16,.38);
      rod(set,lamp,x,-1.18,z,.214,.25,.214);
    }
    for(let i=0;i<400;i++){
      const x=(rnd()-.5)*68,z=6-rnd()*60;
      if(Math.abs(x)<5&&z>-6)continue;
      box(set,i%3===0?mat(0xe6ad79,.23,.55,.44):mat(0x6e9091,.43,.55),x,-1.432,z,.16+1.08*rnd(),.012,.016+.047*rnd(),0,(rnd()-.5)*.11);
    }
    return batch(set);
  }
  function ferry(beam){
    const set=new T.Group();
    // The threshold stays open beside the blue cloth on the port rail.
    for(let i=0;i<31;i++){
      const z=(i-15)*.296,f=1-.55*Math.pow(Math.abs(z)/4.45,4);
      box(set,wet[(i+1)%4],0,-.065,z,3.26*f,.13,.291);
      box(set,wood,0,-.596,z,3.09*f,1.07,.297);
      for(const s of [-1,1]){
        box(set,lacquer,1.58*f*s,-.17,z,.122,.265,.30);
        if(s<0&&Math.abs(z)<.91)continue;
        if(i%3===0)rod(set,bronze,1.56*f*s,.23,z,.068,.46,.068);
        box(set,wood,1.56*f*s,.445,z,.088,.078,.306,0,-s*.14*Math.pow(z/4,3));
      }
    }
    for(const x of [-1.29,1.29]){
      rod(set,wood,x,beam/2,-2.26,.095,beam,.095);
      rod(set,red,x,1.923+(beam-1.923)*.5,-2.09,.028,beam-1.923,.028);
      lantern(set,x,1.79,-2.09,.84);
    }
    box(set,lacquer,0,beam,-2.26,3.14,.12,.18);
    box(set,wood,0,.305,-3.51,2.30,.18,.55);
    const cloth=mat(0x2a5d7c,.09,.67);
    for(const x of [-1.49,1.49]){
      box(set,cloth,x,.171,-1.74,.087,.52,.93);
      box(set,gold,x,.017,-1.74,.093,.043,.94);
    }
    return batch(set);
  }
  // Half shells are closed at the rim. Irregular longitudinal boundaries meet
  // at rest, then follow separate pivots when Kurogane's iron club strikes.
  function halfBell(s){
    const r=new T.Group(),g=new T.Group();
    const profile=[[.0,1.12],[.14,1.16],[.22,1.09],[.44,.971],[.62,.943],[.85,.919],
      [1.12,.91],[1.23,.904],[1.48,.9],[1.71,.886],[1.89,.84],[2.04,.69],[2.16,.47],[2.2,.11]];
    const verts=[],faces=[],n=24,m=profile.length;
    const crack=[-.18,.03,-.07,.082,-.04,-.03,.12,-.04,.044,.1,-.014,.085,-.1,0];
    for(let k=0;k<2;k++)for(let i=0;i<m;i++)for(let j=0;j<=n;j++){
      const a=j*pi/n+(s<0?pi:0)+crack[i],d=profile[i][1]-(k?.095:0);
      verts.push(Math.sin(a)*d,profile[i][0],Math.cos(a)*d);
    }
    const at=(k,i,j)=>(k*m+i)*(n+1)+j;
    const quad=(a,b,c,d)=>faces.push(a,b,c,a,c,d);
    for(let i=0;i<m-1;i++){
      for(let j=0;j<n;j++){
        quad(at(0,i,j),at(0,i,j+1),at(0,i+1,j+1),at(0,i+1,j));
        quad(at(1,i,j+1),at(1,i,j),at(1,i+1,j),at(1,i+1,j+1));
      }
      for(const j of [0,n])quad(at(0,i,j),at(1,i,j),at(1,i+1,j),at(0,i+1,j));
    }
    for(const i of [0,m-1])for(let j=0;j<n;j++)quad(at(0,i,j),at(0,i,j+1),at(1,i,j+1),at(1,i,j));
    const form=new T.BufferGeometry();
    form.setAttribute('position',new T.Float32BufferAttribute(verts,3));form.setIndex(faces);form.computeVertexNormals();
    const metal=mat(0x84572f,.56,.5,.09).clone();metal.side=T.DoubleSide;
    mesh(r,form,metal,0,0,0,1,1,1);
    for(const [h,radius] of [[.046,1.148],[.171,1.149],[.48,.974],[1.657,.906],[1.769,.893]]){
      mesh(r,new T.TorusGeometry(radius,.028,6,32,pi-.21),gold,0,h,0,1,1,1,pi/2,0,s<0?1.676:-1.466);
    }
    for(let i=0;i<6;i++){
      const a=s*(i+.5)*pi/6;
      const z=group(g,.918*Math.sin(a),.78,.918*Math.cos(a));
      z.rotation.y=a;
      for(const j of [-1,0,1])bead(z,j===0?gold:jade,.097*j,.05-.035*Math.abs(j),0,.102,.36-.055*Math.abs(j),.102,0,0,-j*.72);
      for(const h of [.52,.695])bead(z,gold,0,h,-.027,.093,.093,.085);
    }
    r.add(batch(g));return r;
  }
  function gantry(){
    const g=new T.Group();
    for(const s of [-1,1]){
      const x=s*2.25;
      rod(g,lacquer,x,2.33,0,.27,4.66,.27);
      for(const y of [.125,.35,3.94,4.19])rod(g,bronze,x,y,0,.31,.109,.31);
      box(g,dark,x,.12,0,.52,.24,.52);
      spar(g,wood,.147,v(x,3.13,0),v(s*1.15,4.42,0));
      rod(g,red,s*1.73,3.76,0,.024,1.14,.024);
      lantern(g,s*1.73,3.09,0,1.15);
    }
    box(g,wood,0,4.23,0,5.73,.25,.34);
    box(g,lacquer,0,4.55,0,6.04,.32,.43);
    box(g,gold,0,4.46,.235,5.93,.046,.07);
    loop(g,bronze,0,3.55,0,.64,.72,.83);
    rod(g,bronze,0,3.96,0,.136,.64,.136);
    return batch(g);
  }
  function threshold(){
    const g=new T.Group(),slab=mat(0x817572,.12,.78);
    for(let i=0;i<4;i++){
      box(g,slab,0,i*.18+.086,-.89-i*.69,7.8,.174,.688);
      for(let j=0;j<(i===3?10:11);j++){
        const x=(j-5)*.62;
        for(let k=0;k<5;k++)box(g,bronze,x+k*.029,i*.18+.095,-.539-i*.69,.013,.025+.014*((i+j+k)%4),.013,0,0,.3*(k%3-1));
      }
    }
    for(const x of [-2.67,2.67])rod(g,wood,x,2.1,-2.49,.32,4.2,.32);
    box(g,lacquer,0,4.12,-2.49,6.48,.33,.49);
    return batch(g);
  }
  function gateLeaf(s){
    const g=new T.Group();
    for(let i=0;i<9;i++)box(g,wet[i%4],-s*(.15+.284*i),1.64,0,.272,3.25,.125);
    for(const y of [.37,1.61,2.9]){
      box(g,wood,-s*1.30,y,0,2.55,.147,.24);
      box(g,bronze,-s*.49,y,.144,.962,.203,.074);
      rod(g,gold,-s*.02,y,.134,.18,.395,.18);
      for(let j=0;j<3;j++)bead(g,gold,-s*(.26+.281*j),y,.198,.093,.093,.073);
    }
    loop(g,bronze,-s*2.29,1.36,.166,.26,.26,.48);
    return batch(g);
  }
  const boarding={shared:7,keeper:6,silence:5};
  const years={shared:8,keeper:7,silence:7};
  const fire={shared:4,keeper:1};
  const signals={shared:9,silence:6};
  const cast={arun:['Arun','sword'],mira:['Mira','ring'],nao:['Nao','sword'],tomoe:['tomoe','naginata'],
    iron:['oni','oni'],boy:['child','sword'],port:['deckhand','sword'],starboard:['deckhand','sword']};
  const bellX=.58,bellZ=-3.86;
  class Oath {
    constructor(a,id,choices){
      this.a=a;this.id=id;this.choices=choices;
      const w=this.w=a.world;
      this.shown=w.summit?.root.visible;
      const sky=w.scene?.children.find(o=>o.material?.uniforms?.eclipse);
      this.eclipse=sky?.material.uniforms.eclipse;this.shadow=this.eclipse?.value;
      if(w.summit)w.summit.root.visible=false;
      this.zoom=w.camera.zoom;this.fov=w.camera.fov;
      this.index=-1;this.clock=0;this.elapsed=0;
      this.actors={};
      const root=this.root=group(w.dynamic);
      root.add(shore());
      // Warm return from the lanterns illuminates the faces against the water.
      const fill=new T.DirectionalLight(0xffd1a0,AstraLight.sun(.62));
      fill.position.set(-3,4,6);root.add(fill);
      const moon=this.ferry=group(root);
      moon.add(ferry(id==='silence'?3.62:2.39));
      this.plank=box(root,wood,4.71,-.236,0,1.32,.116,.88,0,0,-.357);
      const post=this.post=group(root,bellX,0,bellZ);
      this.gantry=gantry();post.add(this.gantry);
      this.shell=[-1,1].map(s=>{const g=halfBell(s);post.add(g);return g;});
      this.scroll=new T.Group();
      box(this.scroll,paper,0,0,0,.664,1.13,.027);
      for(const h of [-.577,.577])rod(this.scroll,bronze,0,h,0,.058,.81,.058,0,0,pi/2);
      for(let i=0;i<43;i++){
        const x=.264-Math.floor(i/8)*.092,y=.446-(i%8)*.12;
        box(this.scroll,stroke,x,y,.019,.041,.016,.009);
        box(this.scroll,stroke,x-.012,y,.019,.008,.057,.009,0,0,(i%3-1)*.27);
      }
      box(this.scroll,lacquer,-.226,-.379,.019,.10,.093,.009);
      this.scroll=batch(this.scroll);post.add(this.scroll);
      this.riser=group(root,bellX+.42,0,-.155);
      box(this.riser,wood,0,.164,0,1.14,.327,1.14);
      box(this.riser,wet[2],0,.356,0,1.17,.068,1.17);
      box(this.riser,bronze,0,.298,0,1.153,.058,1.153);
      const tables=this.tables=group(root);
      tables.add(threshold());
      this.doors=[-1,1].map(s=>{const leaf=group(tables,s*2.67,.699,-2.49);leaf.add(gateLeaf(s));return leaf;});
      const striker=this.striker=group(root);
      rod(striker,wood,0,0,0,.167,1.48,.167,0,0,pi/2);
      this.binding=group(striker);
      for(let i=-2;i<=2;i++)rod(this.binding,red,.043*i,0,0,.197,.036,.197,0,0,pi/2);
      this.effects=[];
      const prop=(o)=>{this.effects.push(o);return o;};
      this.ray=prop(rod(root,lineGold,0,0,0,.019,1,.019));
      this.cuff=prop(loop(root,lineGold,0,0,0,.256,.256,.344,pi/2));
      this.lamp=prop(group(root));
      mesh(this.lamp,'taper',bronze,0,0,0,.26,.096,.26,pi);
      this.flame=bead(this.lamp,lamp,0,.137,0,.062,.217,.072);
      this.paddle=prop(group(root));
      rod(this.paddle,wood,0,0,0,.057,2.67,.057);
      bead(this.paddle,gold,0,-1.25,0,.31,.91,.079);
      this.bowls=[prop(bowl(root)),prop(bowl(root))];
      this.bench=group(root,6.513,.549,-.045);
      box(this.bench,wood,0,0,0,2.83,.109,.55);
      for(const x of [1.092,-1.092])box(this.bench,bronze,x,-.498,0,.112,1,.182);
      if(id!=='silence'){
        const arrow=this.arrow=prop(group(root));
        rod(arrow,gold,0,.452,0,.024,.911,.024);
        mesh(arrow,'taper',lineGold,0,.937,0,.079,.142,.079);
        for(let i=0;i<3;i++)bead(arrow,red,.02*Math.cos(i*2.09),.081,.02*Math.sin(i*2.09),.05,.198,.056);
      }
      this.ropes=Array.from({length:3},()=>prop(rod(root,red,0,0,0,.061,1,.061)));
      this.home=new T.InstancedMesh(new T.SphereGeometry(.067,6,4),lamp,43);
      this.home.frustumCulled=false;root.add(this.home);
      this.gleam=new T.Matrix4();
      const oarsmen=['port','starboard'];
      for(const k of (id==='shared'?['tomoe',...oarsmen]:[])){
        const actor=this.get(k);
        if(k==='tomoe')continue;
        const cap=group(actor.stageRig.head,0,.236,0);
        cap.rotation.x=-.12;
        const straw=k==='port'?mat(0xcea064,.03,.78):mat(0x906036,.03,.81);
        mesh(cap,'taper',straw,0,0,0,.546,.113,.546);
        loop(cap,bronze,0,-.054,0,.54,.54,.21,pi/2);
        box(cap,k==='port'?jade:red,0,.09,0,.22,.054,.198);
      }
    }
    get(k){
      if(!this.actors[k]){
        const m=A.fighter(this.w,...cast[k]);m.ring.visible=false;
        this.root.add(m.root);this.actors[k]=m;
        if(k==='nao'&&this.id==='keeper'){
          const grey=mat(0xa09892,.05,.84);
          this.temples=group(m.stageRig.head);
          for(const s of [-1,1])for(let i=0;i<3;i++){
            const z=-.058+i*.019;
            spar(this.temples,grey,.012,v(.125*s,.011+.012*i,z),v(.144*s,.139,z+.01));
            spar(this.temples,grey,.015,v((.107+.014*i)*s,.223,z),v(.066*s,.249,z+.086));
          }
        }
      }
      return this.actors[k];
    }
    set(k,x,z,angle,action='idle',t=this.progress,y=0){
      const m=this.get(k);
      m.root.visible=true;m.root.position.set(x,y,z);m.root.rotation.y=angle;
      m.perform(action,t,this.clock);
      return m;
    }
    frame(cx,cy,cz,tx,ty,tz,angle=38){
      const c=this.w.camera;
      // Leave the lower quarter for the transcript and keep the horizontal
      // action safe on narrow screens as well as wide desktop displays.
      c.position.set(cx,cy,cz);
      const scale=Math.min(1,Math.max(.44,c.aspect/1.59));
      c.fov=angle;c.zoom=scale;c.updateProjectionMatrix();
      c.lookAt(tx,ty,tz);c.updateMatrixWorld(true);
    }
    line(index){
      if(this.finished||this.index===index)return;
      this.index=index;this.elapsed=0;this.tick(0);
    }
    cue(at,kind){
      if(this.elapsed>=at&&this.prior<at)this.a.sound?.(kind);
    }
    // Draw one physical arrow on the string, then on the single trajectory
    // ending just through the sheet. Never spawn a projectile on the boss.
    shot(actor,draw,progress){
      const o=this.arrow,point=v(bellX,1.966,bellZ+1.052);
      o.visible=true;
      const dir=v(1.39,.42,-3.01).normalize();
      const muzzle=point.clone().addScaledVector(dir,-.933);
      if(draw){
        o.position.copy(actor.palm(0));dir.copy(actor.palm(1)).sub(o.position).normalize();
      }else{
        o.position.copy(muzzle);
        if(progress<1)o.position.lerp(actor.palm(0),1-progress);
      }
      o.quaternion.setFromUnitVectors(up,dir);
    }
    lineOnAnkle(actor){
      const leg=actor.stageRig.shin[1];
      leg.updateWorldMatrix(true,false);
      const foot=leg.localToWorld(v(0,-.353,0));
      this.cuff.visible=this.ray.visible=true;this.cuff.position.copy(foot);
      align(this.ray,foot,v(bellX,.043,bellZ+.87));
    }
    motes(t){
      this.home.visible=t>0&&t<1;
      if(!this.home.visible)return;
      for(let i=0;i<43;i++){
        const a=ease(1.47*t-.46*i/42),x=Math.sin(2.4*i),y=Math.cos(3.77*i);
        const s=.36+.82*Math.sin(pi*a);
        this.gleam.makeScale(s,s,s);
        this.gleam.setPosition(mix(bellX,6.61,a)+x,.9+y*.72+(1.65-.51*x)*Math.sin(pi*a),mix(bellZ,i%7-3,a));
        this.home.setMatrixAt(i,this.gleam);
      }
      this.home.instanceMatrix.needsUpdate=true;
    }
    strikeBell(at){
      const n=this.set('nao',1.845,-1.76,.61,'hold');
      const t=this.elapsed-at;
      const reach=ease((t+.32)/.32)-.63*ease(t/.23);
      const axis=v(Math.sin(.501),0,Math.cos(.501));
      const s=this.striker;
      s.visible=true;
      s.rotation.y=.501-pi/2;
      s.position.set(bellX,1.15,bellZ).addScaledVector(axis,1.90+.23*(1-reach));
      n.grip(s.position.clone().addScaledVector(axis,.112),s.position.clone().addScaledVector(axis,.309));
      this.binding.children.forEach((r,i)=>r.visible=this.id==='keeper'||this.elapsed>.906+i*.079);
    }
    answer(){
      const t=this.elapsed,l=this.index;
      if(this.id==='shared'&&l<=3){
        this.set('tomoe',.94,-1.09,2.63,l===0?'talk':'nod');
        const port=this.set('port',-1.28,.37,-2.29,l===1?'talk':'hold');
        const right=this.set('starboard',1.496,.448,2.33,'hold');
        const nao=this.set('nao',.03,.302,pi,l===2?'talk':'hold');
        const hands=[port.palm(0),nao.palm(1),nao.palm(0),right.palm(1)];
        this.ropes.forEach((o,i)=>{o.visible=l>0;align(o,hands[i],hands[i+1]);});
        if(l===0)this.frame(.589,1.805,.112,.902,1.77,-1.16,44);
        else if(l===1)this.frame(.42,1.45,3.18,-.682,1.365,.327,39);
        else this.frame(.44,1.55,4.12,0,1.23,.13,38);
        if(l===3)this.cue(.16,'cloth');
        return;
      }
      const shared=this.id==='shared';
      const drawing=!shared&&l===0;
      const shotAt=shared?.58:.12;
      const firing=l===fire[this.id],flight=firing?clamp((t-shotAt)/.292,0,1):1;
      const draw=drawing||firing&&t<shotAt;
      const tug=!shared&&firing?ease((t-.73)/.77)-.67*ease((t-1.48)/.339):0;
      const x=-.81+tug*1.48,z=.307+.751*tug;
      const action=draw?'draw':firing&&t<shotAt+.72?'release':tug>.05?'walk':'talk';
      const hero=this.set('arun',x,z,tug>.01?-2.193:yaw(x,z,bellX,bellZ),action,
        draw?shared?.53+this.progress:this.progress:action==='release'?(t-shotAt)/.61:this.progress);
      this.shot(hero,draw,flight);
      if(firing){
        this.cue(shotAt,'bow');this.cue(shotAt+.292,'hit');
        if(!shared)this.cue(1.5,'snap');
        else this.cue(1.29,'bell');
      }
      if(shared||l>=2)this.strikeBell(shared?1.29:Infinity);
      if(!shared&&(l>1||l===1&&flight>=1))this.lineOnAnkle(hero);
      if(shared&&t>.888&&t<1.823)this.frame(3.99,1.52,-2.204,1.403,1.153,-2.49,37);
      else if(!shared&&l===1&&t>1.03)this.frame(2.19,.662,2.312,.39,-.014,.823,34);
      else this.frame(4.21,2.01,2.85,-.283,1.24,-1.315,39);
    }
    breakBell(){
      const t=this.elapsed,l=this.index;
      if(l<2){
        const m=this.set('mira',-.54,0,-2.6,'hold');
        this.set('arun',.583,.02,2.36,l===1?'talk':'nod');
        this.lamp.visible=true;this.lamp.position.lerpVectors(m.palm(0),m.palm(1),.5);
        this.flame.scale.y=.217*(1-(l===1?ease(t/.52):0));
        this.frame(.51,1.628,2.8,-.03,1.303,.11,33);
      }else if(l===2){
        const swing=clamp(t/1.59,0,1);
        const k=this.set('iron',bellX,.685,0,'smash',swing);
        const a=this.set('arun',bellX+.42,-.155,1.75,'smash',swing,.39);
        a.grip(k.clubPoint(-.133),k.clubPoint(-.053));
        if(swing<.75)this.frame(6.96,2.31,-.614,.74,1.481,-1.517,41);
        else this.frame(3.87,2.273,2.6,.67,1.392,-1.933,41);
        this.cue(.97,'swing');this.cue(1.17,'slam');this.cue(1.235,'crack');
      }else if(l<5){
        const k=this.set('iron',6.435,-1.45,1.23,l===3?'talk':'sit',this.progress,-.445);
        this.set('mira',4.085,0,-1.043,l===4?'talk':'hold');
        this.oar(k.palm(0),-.46);
        this.frame(4.66,2.108,4.524,5.355,1.43,-.57,47);
      }else{
        const sail=ease(t/4.24);
        this.ferry.position.z=-10.54*sail;
        this.plank.visible=false;
        this.boarded();
        const tap=this.tap();
        const a=this.set('arun',1.844,-1.865,.03,'knock',tap);
        this.shell[1].updateWorldMatrix(true,false);
        a.grip(null,this.shell[1].localToWorld(v(.20,1.386,.93+.16*(1-Math.sin(pi*tap)))));
        this.frame(2.55,2.6,3.13,4.13,.28,-3.063,45);
      }
    }
    oar(palm,tilt){
      const o=this.paddle;
      o.visible=true;o.position.copy(palm);
      o.rotation.set(-.133,.14,tilt);o.translateY(-.42);
    }
    tap(){
      this.cue(.37,'knock');this.cue(.865,'knock');this.cue(1.485,'scrape');
      return clamp((this.elapsed-(this.elapsed<.66?.147:.638))/.455,0,1);
    }
    boarded(){
      const {x,y,z}=this.ferry.position;
      this.set('boy',x+.31,z-1.71,-2.97,'hold',1,y);
      if(this.id==='silence'){
        this.set('iron',x-.31,z-2.95,pi,'sit',1,y+.109);
        const m=this.set('mira',x-.48,z,-1.91,'hold',1,y);
        this.oar(m.palm(1),1.262+.234*Math.sin(this.elapsed*2.11));
      }
    }
    departure(){
      const t=this.elapsed,l=this.index,leaves=l===boarding[this.id];
      const keeper=this.id==='keeper';
      if(!leaves&&keeper){
        const a=this.set('arun',-.32,.1,-1.68,l===5?'talk':'idle');
        const m=this.set('mira',.306,.13,1.571,l===3?'open':l===4?'talk':'idle');
        if(l===3){
          this.strikeBell(.36);
          this.cue(.36,'bell');
          m.stageRig.chest.rotation.x=-.095;
          a.stageRig.chest.rotation.x=-.22;
          const head=a.stageRig.head;
          head.updateWorldMatrix(true,false);
          const cheek=(i)=>m.palm(i).lerp(head.localToWorld(v(i?-.129:.129,-.034,-.092)),ease(t/.722));
          m.grip(cheek(0),cheek(1));
        }
        this.lineOnAnkle(a);
        if(l===3&&t<.542)this.frame(3.99,1.52,-2.204,1.403,1.153,-2.49,37);
        else this.frame(.236,1.655,2.784,.022,1.394,.031,34);
        return;
      }
      const movement=leaves?clamp((t-.345)/1.88,0,1):0;
      const lower=ease((movement-.167)/.45);
      const x=mix(3.883,6.021,movement);
      const aboard=movement===1;
      const m=this.set('mira',x,0,mix(-1.57,1.281,ease((movement-.78)/.22)),
        aboard?'hold':movement?'walk':l===6?'talk':'nod',this.progress,-.448*lower);
      if(!keeper){
        this.set('arun',2.69,.01,-1.6,l===5&&!leaves?'talk':'idle');
      }else{
        const a=this.set('arun',.65,.11,-1.6,'answer');
        this.lineOnAnkle(a);
      }
      if(leaves){
        this.cue(1.62,'stepWood');
        this.frame(4.924,1.717,3.641,4.577,.947,.074,43);
        if(this.id==='silence'){
          this.set('iron',6.22,-2.95,pi,'sit',1,-.333);
          if(aboard)this.oar(m.palm(1),1.083);
        }
        this.set('boy',6.923,-1.828,2.897,'hold',1,-.442);
      }else{
        this.frame(3.221,1.73,3.058,3.301,1.341,.05,32);
      }
    }
    later(){
      const t=this.elapsed,l=this.index;
      if(this.id==='silence'){
        const open=l===7?ease(t/1.68):1;
        this.doors.forEach((door,i)=>door.rotation.y=(i?-1:1)*1.473*open);
        this.set('nao',-2.034,-1.621,-2.544,'answer',this.progress,.36);
        const a=this.set('arun',-.47,.45,-1.798,l===7?'offer':'hold');
        const boy=this.set('boy',1.076-.54*open,.55,1.349,l===8?'talk':'hold');
        const dish=this.bowls[0];
        dish.visible=true;
        const end=boy.palm(0).lerp(boy.palm(1),.5);
        const begin=a.palm(0).lerp(a.palm(1),.5);
        dish.position.lerpVectors(begin,end,l===9?ease(t/1.29):0);
        if(l===7){this.cue(.38,'wood');this.frame(.935,1.52,5.26,0,1.495,-1.2,48);}
        else this.frame(1.502,1.55,3.529,.13,1.152,.491,38);
        return;
      }
      // A fresh crossing beside the public steps. Years later Nao is free to
      // read the register. Only Shared still has both siblings at this meal.
      const shared=this.id==='shared',first=l===years[this.id];
      const nao=this.set('nao',2.861,.354,-1.157,shared?'talk':'write');
      if(first){
        this.scroll.visible=true;
        this.scroll.position.copy(nao.palm(0)).sub(this.post.position);
        this.scroll.scale.setScalar(.514);
        this.scroll.rotation.set(-.751,1.096,.25);
      }
      if(shared){
        const tap=l===9?this.tap():0;
        const a=this.set('arun',5.99,-.781,-2.64,l===9?'knock':'idle',tap,-.441);
        if(l===9){
          a.stageRig.chest.rotation.x=-.32;
          a.grip(null,v(6.03,.648+.184*(1-Math.sin(pi*tap)),-.291));
        }
        this.bench.visible=true;
        const taken=l===10?ease(t/.78):0;
        const m=l===10?this.set('mira',7.094,-.684,2.396,'hold',1,-.441):null;
        this.bowls.forEach((o,i)=>{
          o.visible=true;o.position.set(6.221+.528*i,.603,-.057);
          if(i){
            const scrape=l===9?ease((t-1.42)/.31):l===10?1:0;
            o.spoon.position.x=mix(-.126,.075,scrape);
            o.spoon.rotation.z=1.04-1.66*scrape;
            if(m)o.position.lerp(m.palm(1).lerp(m.palm(0),.5),taken);
          }
        });
        if(first)this.frame(8.754,2.361,3.591,4.289,.44,-.347,43);
        else this.frame(6.481,1.40,2.552,6.491,.829,-.511,36);
      }else{
        if(first)this.frame(5.919,1.752,2.768,2.549,1.267,-.036,35);
        else{
          this.set('arun',5.856,.301,-1.662,l===9?'talk':'hold',1,-.445);
          const m=this.set('mira',7.049,.227,1.601,l===8?'talk':'hold',1,-.445);
          this.oar(m.palm(0),-.58);
          this.frame(6.499,1.342,3.933,6.598,.741,-.15,35);
        }
      }
    }
    tick(dt){
      if(this.finished||this.index<0)return;
      this.prior=this.elapsed;this.clock+=dt;this.elapsed+=dt;
      const t=this.elapsed,l=this.index,id=this.id,after=l>=years[id];
      this.progress=clamp(t/1.36,0,1);
      if(this.eclipse){
        const dawn={shared:4,keeper:3,silence:2}[id];
        this.eclipse.value=this.shadow*(l<dawn?1:l===dawn?1-ease((t-1.14)/2.06):0);
      }
      for(const m of Object.values(this.actors))m.root.visible=false;
      for(const o of this.effects)o.visible=false;
      this.riser.visible=id==='silence'&&l===2;
      this.tables.visible=after;this.striker.visible=false;
      this.post.visible=true;
      this.scroll.visible=!after&&id!=='silence';
      this.scroll.rotation.set(0,0,0);this.scroll.position.set(0,1.81,1.17);this.scroll.scale.setScalar(1);
      this.ferry.position.set(6.527,-.445,0);this.plank.visible=true;this.bench.visible=false;
      const broken=id==='silence'?(l===2?ease((t-1.194)/.845):l>2?1:0):0;
      this.shell.forEach((part,i)=>{
        part.visible=!after;
        const s=i?1:-1;
        part.position.set(s*.857*broken,1.046*(1-broken*broken)+.251*broken,.52*broken);
        part.rotation.set(.13*broken,.091*s*broken,-s*.311*broken);
      });
      this.gantry.visible=!after;
      this.motes(l===({shared:4,keeper:3,silence:2})[id]?(t-(id==='keeper'?.317:1.215))/1.72:0);
      if(after)this.later();
      else if(l===boarding[id]||id!=='silence'&&l>fire[id]+(id==='keeper'?1:0)){
        if(this.arrow)this.shot(null,false,1);
        this.departure();
      }else if(id==='silence')this.breakBell();
      else this.answer();
      if(this.temples)this.temples.visible=after;
    }
    finish(){
      if(this.finished)return;
      this.finished=true;
      if(this.w.summit)this.w.summit.root.visible=this.shown;
      if(this.eclipse)this.eclipse.value=this.shadow;
      const c=this.w.camera;
      c.zoom=this.zoom;c.fov=this.fov;c.updateProjectionMatrix();
      // Keep the subtree attached so World.clearDynamic disposes its GPU data.
      this.root.traverse(o=>{if(o.isInstancedMesh)o.dispose();});
      this.root.visible=false;
    }
  }
  A.Oath={scene:(a,id,choices)=>new Oath(a,id,choices)};
})();
