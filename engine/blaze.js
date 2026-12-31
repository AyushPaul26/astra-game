// Fire, smoke and wreckage. The burning harbor of Chapter II stands on the
// Prologue pier, so its skyline, cargo, planks and air are all rebuilt here.
(() => {
  'use strict';
  const A=window.Astra3D;
  if(!A)return;
  const {T,v,mat,mesh}=A;
  const shown='\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
  const noise=`float hash(vec2 p){return fract(sin(dot(p,vec2(41.7,271.9)))*43758.64);}
    float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);}`;
  const blend=clock=>({transparent:true,depthWrite:false,blending:T.CustomBlending,blendSrc:T.OneFactor,
    blendDst:T.OneMinusSrcAlphaFactor,uniforms:{time:clock}});
  const make=(data,index)=>{
    const g=new T.BufferGeometry();
    for(const [name,[size,list]] of Object.entries(data))g.setAttribute(name,new T.Float32BufferAttribute(list,size));
    if(index)g.setIndex(index);
    return g;
  };
  // Upright camera-facing cards. Each entry is [x, y, z, half width, height, seed].
  function cards(list){
    const base=[],card=[],size=[],faces=[];
    for(const [x,y,z,w,h,seed] of list){
      const n=base.length/3;
      for(const [a,b] of [[-1,0],[1,0],[1,1],[-1,1]]){base.push(x,y,z);card.push(a,b,seed);size.push(w,h);}
      faces.push(n,n+1,n+2,n,n+2,n+3);
    }
    return make({position:[3,base],card:[3,card],size:[2,size]},faces);
  }
  const facing=`attribute vec3 card;attribute vec2 size;varying vec3 q;varying float away;
    void main(){
      q=card;vec3 side=normalize(vec3(viewMatrix[0][0],0.,viewMatrix[2][0]));
      vec4 p=viewMatrix*vec4(position+side*card.x*size.x+vec3(0.,card.y*size.y,0.),1.);
      away=-p.z;gl_Position=projectionMatrix*p;
    }`;
  function flames(list,clock){
    const o=new T.Mesh(cards(list),new T.ShaderMaterial({...blend(clock),side:T.DoubleSide,vertexShader:facing,
      fragmentShader:`uniform float time;varying vec3 q;varying float away;${noise}
      void main(){
        float t=time*(1.+.3*q.z),y=q.y;
        float sway=(noise(vec2(q.z*31.,y*1.4-t*1.3))-.5)*1.1*y;
        float n=noise(vec2(q.x*1.8+q.z*17.,y*2.4-t*2.5))*.6+noise(vec2(q.x*4.2-q.z*7.,y*5.2-t*4.3))*.4;
        float width=mix(.92,.05,pow(y,.8))*(.7+.65*n);
        float heat=1.-abs(q.x+sway)/width-y*.42+(n-.5)*.95;
        float a=smoothstep(.02,.4,heat)*(1.-smoothstep(.86,1.,y))*smoothstep(0.,.07,y)*smoothstep(.6,1.7,away);
        // Only the root of a flame is hot enough to bloom. Its tongues stay deep orange.
        vec3 c=mix(vec3(.55,.035,.004),vec3(2.2,.36,.022),smoothstep(.10,.55,heat));
        c=mix(c,vec3(4.6,1.75,.30),smoothstep(.55,1.05,heat)*(1.-.45*y));
        gl_FragColor=vec4(c*a,a*.62);${shown}
      }`}));
    o.frustumCulled=false;o.renderOrder=4;
    return o;
  }

  // ---- Chapter II ------------------------------------------------------------
  // Where each part opens, and which way the camera first looks.
  const openings={burningPier:[5.4,11.8,.46],rescueCrews:[-5.6,11.4,-.44],rescueTower:[-1.2,12.2,-.10]};
  // Scorched planks: [x, z, radius].
  const scorched=[[-3.8,6,2.6],[3.15,1.45,2.6],[-4.85,-3.5,2.5],[1.7,-8.3,2.7],[6.8,-11.4,2.6],[-9.3,-1.6,4.4],[9.6,-6.2,4.0],[-1.5,-15.6,4.6]];
  // Burnt boards lose their wet shine, crack, and still glow along the seams.
  function charDeck(material,clock){
    material.onBeforeCompile=s=>{
      s.uniforms.emberTime=clock;
      const spots=scorched.map(([x,z,r])=>`burn=max(burn,1.-length(deck-vec2(${x.toFixed(2)},${z.toFixed(2)}))/${r.toFixed(2)});`).join('');
      s.fragmentShader='uniform float emberTime;\n'+noise+'\n'+s.fragmentShader
        .replace('#include <color_fragment>',`#include <color_fragment>
          vec2 deck=(cameraPosition-vViewPosition*mat3(viewMatrix)).xz;float burn=0.;${spots}
          float ragged=noise(deck*2.3)*.6+noise(deck*6.1)*.4;
          burn=smoothstep(.06,.46,burn+(ragged-.5)*.42);
          // Soot carries over the rest of the deck in thin drifts.
          float soot=.45*smoothstep(.45,.8,noise(deck*.42+3.)*.7+ragged*.3);
          float flake=smoothstep(.40,.56,noise(deck*vec2(17.,8.)));
          diffuseColor.rgb=mix(diffuseColor.rgb*(1.-soot),mix(vec3(.010,.008,.008),vec3(.045,.040,.040),flake*.6),burn);`)
        .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.90-.18*flake,burn);')
        .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
          float seam=smoothstep(.030,.0,abs(noise(deck*vec2(3.1,9.4)+7.)-.5))*smoothstep(.55,1.,burn)*smoothstep(.42,.7,noise(deck*1.9+11.));
          totalEmissiveRadiance+=vec3(1.5,.20,.018)*seam*(.35+.65*noise(deck*1.4+vec2(emberTime*.5,0.)));`);
    };
    material.customProgramCacheKey=()=>'burnt-deck';
  }
  const char=mat(0x17110f,.04,.94),ash=mat(0x3b3431,.03,.97),scorchedWood=mat(0x3a241b,.05,.88),ember=mat(0xff4a12,0,.9,1.5),
    rope=mat(0x4a3a2b,.03,.95),iron=mat(0x2b2a2e,.55,.55),tarp=mat(0x4b2622,.02,.93);
  // Cargo borrows the deck's painted grain once the page has loaded it.
  let cratewood,balecloth;
  function cargoWood(){
    const maps=window.AstraMaterials?.wood||{};
    cratewood=new T.MeshStandardMaterial({...maps,color:0x8a6248,roughness:.86,metalness:.03});
    balecloth=new T.MeshStandardMaterial({color:0x6b5138,roughness:.96,normalMap:maps.normalMap||null});
  }
  function strut(p,a,b,r,m=char,type='box'){
    const d=b.clone().sub(a),c=a.clone().lerp(b,.5),o=mesh(p,type,m,c.x,c.y,c.z,r,d.length(),r);
    o.quaternion.setFromUnitVectors(v(0,1,0),d.normalize());return o;
  }
  function hull(length,beam,height){
    const at=[],uv=[],ix=[];
    for(let j=0;j<=6;j++)for(let k=0;k<=36;k++){
      const a=k/36*Math.PI*2,h=j/6,flare=.34+.66*Math.pow(h,.55);
      at.push(Math.sin(a)*beam*flare*(.62+.38*Math.sin(a)**2),h*height+.42*Math.cos(a)**6*h*height*.5,Math.cos(a)*length*(.80+.20*h));
      uv.push(k/6,j/3);
      if(j&&k){const d=j*37+k;ix.push(d-38,d-37,d,d-38,d,d-1);}
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(at,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(ix);g.computeVertexNormals();
    return g;
  }
  function wreck(p,x,y,z,yaw,roll,pitch,[length,beam,height],wood){
    const g=new T.Group();g.position.set(x,y,z);g.rotation.set(pitch,yaw,roll,'YXZ');p.add(g);
    mesh(g,hull(length,beam,height),wood,0,0,0,1,1,1);
    for(let i=-3;i<=3;i++){
      const w=beam*(1.72-Math.abs(i)*.18);
      mesh(g,'box',i%2?char:scorchedWood,0,height*.82,i*length*.23,w,.16,.24);
      for(const s of [-1,1])if((i+s)%3)strut(g,v(s*w*.47,height*.6,i*length*.23),v(s*w*.55,height*(1.18+.12*(i&1)),i*length*.23),.15,char);
    }
    // Burnt-through strakes along the exposed side.
    for(const s of [-1,1])for(let i=0;i<4;i++)mesh(g,'box',char,s*beam*.90,height*(.58+.1*(i%2)),(i-1.5)*length*.36,.12,height*.24,length*.24,0,0,s*.22);
    return g;
  }
  function cargo(p,x,z,yaw,rows,rand){
    const g=new T.Group();g.position.set(x,0,z);g.rotation.y=yaw;p.add(g);
    rows.forEach((row,j)=>row.forEach((kind,i)=>{
      if(!kind)return;
      const cx=(i-(row.length-1)/2)*1.18+(rand()-.5)*.10,cy=.52+j*1.04,cz=(rand()-.5)*.16,t=(rand()-.5)*.16;
      if(kind===2){
        mesh(g,'cylinder',balecloth,cx,cy,cz,.98,1.04,.98,Math.PI/2,0,t);
        for(const s of [-.3,.3])mesh(g,'cylinder',rope,cx,cy,cz+s,1.01,.05,1.01,Math.PI/2);
        return;
      }
      const m=kind===3?char:cratewood;
      mesh(g,'box',m,cx,cy,cz,1.02,1.0,1.02,0,t);
      for(const s of [-1,1]){
        for(const h of [-.42,.42])mesh(g,'box',kind===3?ash:scorchedWood,cx,cy+h,cz+s*.52,1.08,.14,.07,0,t);
        strut(g,v(cx-.44,cy-.38,cz+s*.525),v(cx+.44,cy+.38,cz+s*.525),.09,scorchedWood);
      }
    }));
    return g;
  }
  function dress(world,p,block,rand){
    const low=world.quality==='performance',clock={value:0},fire=[],smoke=[];
    const lick=(x,y,z,n,spread,tall,wide=.55)=>{
      for(let i=0;i<n;i++){
        const a=rand()*6.283,d=spread*Math.sqrt(rand());
        fire.push([x+Math.cos(a)*d,y+(rand()-.5)*.1,z+Math.sin(a)*d*.6,wide*(.7+.6*rand()),tall*(.65+.6*rand()),rand()]);
      }
    };
    cargoWood();
    const planks=new T.MeshStandardMaterial({...(window.AstraMaterials?.wood||{}),color:0x4a332a,roughness:.92,metalness:.03,side:T.DoubleSide});
    // West: the net loft's scaffold has come down across its row of shops.
    const west=new T.Group();west.position.set(-11.6,-.1,-1.8);west.rotation.set(.05,.13,-.40,'YXZ');p.add(west);
    for(let i=0;i<4;i++)for(const s of [0,1]){
      const z=-4.8+i*3.2;
      strut(west,v(s*2.1,-1.2,z),v(s*2.1+.1*(i%2),7.5-((i*3+s*2)%5)*.7,z+.12),.21,char);
    }
    for(let j=1;j<5;j++){
      for(const s of [0,1])if((j+s)%4)strut(west,v(s*2.1,j*1.6,-5.2),v(s*2.1,j*1.6+(j===3?-.7:0),5.2-(j%2)*2.4),.16,j%2?char:scorchedWood);
      for(let i=0;i<4;i++)if((i+j)%3)strut(west,v(0,j*1.6,-4.8+i*3.2),v(2.1,j*1.6,-4.8+i*3.2),.13,scorchedWood);
      if(j<4)for(let k=0;k<3;k++)mesh(west,'box',(j+k)%2?char:ash,1.05,j*1.6+.12,-3.6+k*3+j*.4,2.2,.07,1.5,0,(rand()-.5)*.24,(rand()-.5)*.2);
    }
    for(let i=0;i<3;i++)strut(west,v(2.1,.2,-4.8+i*3.2),v(2.1,4.6,-1.6+i*3.2),.12,char);
    for(const [y,z] of [[2.1,-3],[3.6,.4],[4.9,2.7],[1.4,3.8]])mesh(west,'box',ember,1.2,y,z,.10,.09,1.3,0,.1,.12);
    // Loose timber slid to the edge of the walkable boards.
    for(let i=0;i<8;i++){
      const z=-5.4+i*1.15,l=2.6+rand()*1.6;
      strut(p,v(-11.3+rand()*.6,.1+rand()*.5,z),v(-11.3+l*.62,.12+.35*rand(),z+(rand()-.5)*2),.16+.05*rand(),i%3?char:scorchedWood);
    }
    for(const z of [-4.4,-2.2,0,2.2])block(-10.1,z,1.15,3);
    lick(-10.3,.2,-3.1,9,1.3,2.3,.7);lick(-10.6,.25,1.2,7,1.1,1.8,.6);lick(-9.4,4.1,-.9,4,1.2,1.2,.5);
    // East: a cargo ship driven aground, leaning over the pier with its mast down.
    wreck(p,14.1,-1.1,-6.6,.20,.42,-.05,[7.4,2.9,3.9],planks);
    strut(p,v(12.8,2.6,-6.2),v(3.4,7.7,-11.6),.34,char,'cylinder');
    strut(p,v(8.4,3.1,-6.4),v(6.0,7.6,-12.4),.17,scorchedWood,'cylinder');
    for(const [a,b] of [[[12.6,3.4,-8.6],[4.4,7.2,-11]],[[10.6,.1,-10.6],[6.6,6.1,-9.8]]])strut(p,v(...a),v(...b),.045,rope,'cylinder');
    const sail=new T.PlaneGeometry(3.6,3.4,10,8),sp=sail.attributes.position;
    for(let i=0;i<sp.count;i++){
      const x=sp.getX(i)/3.6,y=.5-sp.getY(i)/3.4;
      sp.setZ(i,.30*Math.sin(x*9+y*3)*y);sp.setY(i,sp.getY(i)-(y>.95?.6*Math.abs(Math.sin(x*23)):0));
    }
    sail.computeVertexNormals();
    const cloth=new T.MeshStandardMaterial({color:0x4b2622,roughness:.95,side:T.DoubleSide});
    mesh(p,sail,cloth,7.3,4.5,-9.4,1,1,1,.12,.55,-.20);
    for(const z of [-9.6,-7.4,-5.2,-3])block(11.2,z,1.25,3);
    lick(11.2,1.7,-8.4,8,1.2,2.2,.7);lick(11.6,2.1,-4.6,7,1.1,1.9,.6);lick(10.6,.1,-2.5,5,.8,1.3,.5);
    // North: a capsized hull and fallen beams close the old view of the arcade.
    wreck(p,-5.6,1.7,-22.3,1.34,2.72,.10,[7.9,3,3.7],planks);
    wreck(p,8.2,-2.0,-24.5,-1.05,-.30,.16,[6.6,2.6,3.5],planks);
    for(const [a,b,r] of [[[-9.8,-.1,-17.6],[-1.2,5.9,-19.6],.34],[[-5.4,-.1,-18.9],[3.4,4.7,-18.4],.28],[[2.6,-.1,-17.8],[-4.6,4.3,-20.2],.26],
      [[4.9,-.1,-19.4],[7.4,6.3,-20.6],.32],[[9.2,-.1,-18.4],[4.2,3.6,-19.9],.24],[[-9.2,2.3,-18.2],[7.2,3.0,-19.7],.20]])strut(p,v(...a),v(...b),r,r>.27?char:scorchedWood);
    for(let i=0;i<6;i++)mesh(p,'box',i%2?char:ash,-6+i*2.4,.16+.1*(i%3),-18.3-(i%2)*.5,1.9,.22,.7,.1*(i%2),i*.7,(rand()-.5)*.3);
    lick(-5.2,.1,-18.1,9,1.7,2.7,.8);lick(3.2,.1,-18.3,8,1.6,2.4,.75);lick(-2,3.2,-20.6,5,1.8,1.5,.6);
    // Cargo dragged clear of the holds, tight against the rails.
    cargo(p,-9.6,7.6,.24,[[1,2,1],[2,1],[1]],rand);block(-9.6,7.6,1.75,2.9);
    cargo(p,9.7,4.6,-.32,[[2,1,3],[1,2]],rand);block(9.7,4.6,1.75,2.1);
    cargo(p,-9.9,-11.4,.5,[[3,1,3],[3,1],[3]],rand);block(-9.9,-11.4,1.75,2.9);
    mesh(p,'box',tarp,9.75,2.16,4.55,3.1,.07,1.3,.03,-.32,.05);
    lick(-9.9,3.0,-11.4,5,.8,1.5,.5);
    for(const [x,z] of [[8.7,9.7],[-8.6,12.1]]){mesh(p,'ring',iron,x,.09,z,1.05,1.05,2.4,Math.PI/2);mesh(p,'ring',rope,x,.2,z,.86,.86,2.6,Math.PI/2);}

    // ---- Air ----
    const root=new T.Group();root.name='Harbor fire';
    root.add(flames(low?fire.filter((_,i)=>i%2===0):fire,clock));
    // Smoke stands behind the fires and drifts high over the pier.
    const bank=(x,y,z,w,h)=>smoke.push([x,y,z,w,h,rand()]);
    for(const [x,z] of [[-14.5,-9],[-14,-1],[-15,7],[15.5,-12],[16,-3],[15.5,6]])bank(x,-1.2,z,6.4+rand()*2,11+rand()*4);
    for(let i=0;i<5;i++)bank(-12+i*6,-1.4,-23.5-(i%2)*4,7+rand()*2,12+rand()*5);
    if(!low)for(const [x,y,z] of [[-9,5.6,-9],[6.5,6.4,-13],[-3,7,-16],[10,6,1]])bank(x,y,z,5.4,5.4);
    if(!low)for(const [x,z] of [[-7,27],[8,28]])bank(x,2.4,z,7,8);
    const o=new T.Mesh(cards(smoke),new T.ShaderMaterial({...blend(clock),side:T.DoubleSide,vertexShader:facing,
      fragmentShader:`uniform float time;varying vec3 q;varying float away;${noise}
      void main(){
        vec2 p=vec2(q.x*1.5+q.z*19.,q.y*2.1-time*.13);
        float bend=noise(p*.8+vec2(0.,time*.05));
        float n=noise(p+bend*1.3)*.52+noise(p*2.4+vec2(time*.05,-time*.10)+bend)*.30+noise(p*5.3-vec2(0.,time*.19))*.18;
        float edge=(1.-smoothstep(.30,1.,abs(q.x+.35*(bend-.5))))*smoothstep(0.,.16,q.y)*(1.-smoothstep(.45,1.,q.y));
        float a=smoothstep(.30,.74,n+.18*edge)*edge*smoothstep(4.,13.,away)*.86;
        // Lit from below: amber at the root, crimson in the body, plum on top.
        float low=1.-smoothstep(.02,.62,q.y+.25*(n-.5));
        vec3 c=mix(vec3(.013,.007,.011),vec3(.085,.014,.012),low);
        c=mix(c,vec3(.52,.085,.014),low*low*low*smoothstep(.46,.84,n));
        gl_FragColor=vec4(c*a,a);${shown}
      }`}));
    o.name='Smoke';o.frustumCulled=false;o.renderOrder=3;root.add(o);
    const spark=[],life=[],count=low?90:300;
    for(let i=0;i<count;i++){
      const [x,y,z]=fire[Math.floor(rand()*fire.length)],near=rand()<.55;
      spark.push(near?x:(rand()-.5)*25,near?y:.2,near?z:-19+rand()*35);life.push(rand(),.10+rand()*.17,rand()*6.283,3.5+rand()*6.5);
    }
    const e=new T.Points(make({position:[3,spark],life:[4,life]}),new T.ShaderMaterial({...blend(clock),
      vertexShader:`uniform float time;attribute vec4 life;varying float k;varying float wink;
      void main(){
        k=fract(life.x+time*life.y);vec3 p=position;float t=k*life.w;
        p.x+=t*.42+.5*sin(t*1.7+life.z);p.z+=.5*cos(t*1.3+life.z*1.7);p.y+=t;
        wink=.55+.45*sin(time*9.+life.z*13.);
        vec4 q=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*q;gl_PointSize=clamp(30./max(.6,-q.z),1.2,6.);
      }`,
      fragmentShader:`varying float k;varying float wink;void main(){
        float a=smoothstep(.5,.10,length(gl_PointCoord-.5))*smoothstep(0.,.05,k)*(1.-k)*wink;
        gl_FragColor=vec4(mix(vec3(5.,2.,.35),vec3(2.4,.18,.015),k)*a,a*.2);${shown}}`}));
    e.name='Embers';e.frustumCulled=false;e.renderOrder=5;root.add(e);
    const lights=[];
    if(!low)for(const [x,y,z,power] of [[-8.6,1.7,-1.6,4.2],[9.2,2.4,-6.4,4.2],[-1.4,2.2,-16.6,4.6]]){
      const l=new T.PointLight(0xff6a24,0,11,2);l.position.set(x,y,z);l.userData.power=AstraLight.bulb(power,11);root.add(l);lights.push(l);
    }
    world.scene.add(root);
    return {root,update(time){
      clock.value=world.reduced?time*.25:time;
      const t=world.reduced?0:time;
      lights.forEach((l,i)=>l.intensity=l.userData.power*(1+.11*Math.sin(t*(7.3+i)+i*2)+.08*Math.sin(t*(13.1+i*1.7))));
    }};
  }
  A.blaze={flames,charDeck,dress,openings,noise,shown};
})();
