(() => {
  'use strict';
  const T = window.THREE;
  if (!T) return;
  // The optional texture loader can be missing from a damaged offline copy.
  window.AstraMaterials??={};
  const v = (x=0,y=0,z=0) => new T.Vector3(x,y,z);
  const mix = (a,b,t) => a+(b-a)*t;
  const clamp = (n,a,b) => Math.max(a,Math.min(b,n));
  const damp = (a,b,d,dt) => mix(a,b,1-Math.exp(-d*dt));
  const linear = c => new T.Color(c);
  function rng(seed) {
    return () => {
      seed = (Math.imul(seed,1664525)+1013904223) >>> 0;
      return seed/4294967296;
    };
  }
  const G = {
    box:new T.BoxGeometry(1,1,1), sphere:new T.SphereGeometry(.5,16,12),
    ico:new T.IcosahedronGeometry(.5,1), shard:new T.IcosahedronGeometry(.5,0),
    cylinder:new T.CylinderGeometry(.5,.5,1,12), taper:new T.CylinderGeometry(.28,.5,1,10),
    ring:new T.TorusGeometry(.5,.045,6,24), plane:new T.PlaneGeometry(1,1)
  };
  const materials = new Map();
  // Characters' metal and lacquered plates reflect the area's own sky. Props
  // keep their lighting: each extra shader variant adds loading time.
  const sheen={map:null,level:.6},polished=new Set();
  let losing=false;
  function glint(m){
    if(!(m.metalness>=.3))return m;
    if(!polished.has(m)){
      polished.add(m);
      m.addEventListener('dispose',()=>{if(!losing)polished.delete(m);});
    }
    if(!!m.envMap!==!!sheen.map)m.needsUpdate=true;
    m.envMap=sheen.map;m.envMapIntensity=sheen.level;
    return m;
  }
  function mat(color, metalness=.1, roughness=.65, glow=0) {
    const key = [color,metalness,roughness,glow].join('/');
    if (!materials.has(key)) materials.set(key,new T.MeshStandardMaterial({
      color:linear(color), metalness, roughness, emissive:glow ? linear(color) : 0, emissiveIntensity:glow
    }));
    return materials.get(key);
  }
  function mesh(parent, geo, material, x,y,z,sx,sy,sz,rx=0,ry=0,rz=0) {
    const m = new T.Mesh(G[geo] || geo, material);
    m.position.set(x,y,z);
    m.scale.set(sx,sy,sz);
    m.rotation.set(rx,ry,rz);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  function joint(parent,x,y,z) {
    const p = new T.Group();
    p.position.set(x,y,z);
    parent.add(p);
    return p;
  }
  function beam(parent, a, b, width, material, type='box', depth=width) {
    const delta = b.clone().sub(a);
    const p = a.clone().addScaledVector(delta,.5);
    const m = mesh(parent,type,material,p.x,p.y,p.z,width,delta.length(),depth);
    m.quaternion.setFromUnitVectors(v(0,1,0),delta.normalize());
    return m;
  }
  function batch(group){
    group.updateMatrixWorld(true);
    const bins=new Map(),combined=new T.Group();
    group.traverse(o=>{
      if(!o.isMesh)return;
      const key=o.material.uuid+o.castShadow+o.receiveShadow;
      if(!bins.has(key))bins.set(key,new Map());
      const shapes=bins.get(key);
      if(!shapes.has(o.geometry))shapes.set(o.geometry,[]);
      shapes.get(o.geometry).push(o);
    });
    for(const shapes of bins.values()){
      const unique=[];
      for(const [geometry,list] of shapes){
        if(list.length<12){unique.push(...list);continue;}
        const first=list[0],inst=new T.InstancedMesh(geometry,first.material,list.length);
        inst.castShadow=first.castShadow;inst.receiveShadow=first.receiveShadow;
        list.forEach((o,i)=>inst.setMatrixAt(i,o.matrixWorld));
        if(first.customDepthMaterial)inst.customDepthMaterial=first.customDepthMaterial;
        inst.instanceMatrix.needsUpdate=true;inst.frustumCulled=false;combined.add(inst);
      }
      if(!unique.length)continue;
      const first=unique[0],geometry=new T.BufferGeometry();
      const attributes={position:3,normal:3,uv:2};
      if(first.material.vertexColors)attributes.color=3;
      const vertices=unique.reduce((n,o)=>n+o.geometry.attributes.position.count,0);
      for(const [name,size] of Object.entries(attributes))
        geometry.setAttribute(name,new T.BufferAttribute(new Float32Array(vertices*size),size));
      const indices=[];let offset=0;
      for(const o of unique){
        const g=o.geometry.clone().applyMatrix4(o.matrixWorld),count=g.attributes.position.count;
        for(const [name,size] of Object.entries(attributes)){
          const src=g.attributes[name];
          if(src)geometry.attributes[name].array.set(src.array,offset*size);
        }
        if(g.index)for(const n of g.index.array)indices.push(n+offset);
        else for(let i=0;i<count;i++)indices.push(i+offset);
        offset+=count;g.dispose();
      }
      geometry.setIndex(indices);
      const surface=new T.Mesh(geometry,first.material);
      if(first.customDepthMaterial)surface.customDepthMaterial=first.customDepthMaterial;
      surface.castShadow=first.castShadow;surface.receiveShadow=first.receiveShadow;combined.add(surface);
    }
    return combined;
  }
  const themes = {
    storm: {sky:0x14243f, horizon:0x526477, fog:0x536071, sun:0xabc7ec, glow:0x90b8df, lamp:0xffad64, wood:true, rain:1, light:1.33, turns:1, art:'storm'},
    gate: {sky:0x2b6579, horizon:0xf2be80, fog:0xc8af97, sun:0xffd298, glow:0xeeb174, lamp:0xffad58, leaves:1, light:2.65, turns:2, art:'gate'},
    gateNight: {sky:0x203354, horizon:0x6b7d9c, fog:0x63708b, sun:0xc0d4ff, glow:0x929dcc, lamp:0xffab55, leaves:1, light:1.92, turns:2},
    fire: {sky:0x182b47, horizon:0xd87e50, fog:0x9c5b50, sun:0xcc909c, glow:0xff9956, lamp:0xff8240, wood:true, rain:.32, light:1.05, turns:3, art:'fire'},
    market: {sky:0x0e3345, horizon:0x3f8f83, fog:0x397c7c, sun:0x9cf4e3, glow:0x57e6ce, lamp:0x80f7cb, aquatic:true, light:1.95, turns:4, art:'market'},
    hall: {sky:0x131c35, horizon:0x553d46, fog:0x414557, sun:0xc0dbff, glow:0xff9a5b, lamp:0xffaf6e, wood:true, indoor:true, light:1.82, turns:5, art:'hall'},
    river: {sky:0x19365e, horizon:0x6c91a0, fog:0x698899, sun:0xbbdefb, glow:0xa3baff, lamp:0xffbb65, aquatic:true, light:1.8, turns:6, art:'river'},
    bell: {sky:0x241943, horizon:0xfe9664, fog:0xbd8084, sun:0xffc38d, glow:0xffbd82, lamp:0xff9c48, leaves:.5, light:2.45, turns:7, art:'bell'}
  };

  const vistas = new Map();
  const vistaStages={storm:'storm',gate:'gold',gateNight:'storm',fire:'eclipse',market:'jade',river:'jade',bell:'eclipse'};
  function landscapeTexture(stage){
    const key=vistaStages[stage];
    if(!key||!window.AstraVistas?.[key])return {map:null,ready:{value:0}};
    if(!vistas.has(key)){
      const ready={value:0};
      const map=new T.TextureLoader().load(window.AstraVistas[key],()=>ready.value=1);
      vistas.set(key,{map,ready});
    }
    return vistas.get(key);
  }

  const skyFragment = `
  uniform vec3 topColor, horizon, sunlight;
  uniform vec3 sunDir;
  uniform float eclipse, night, vistaReady, vistaNight;
  uniform sampler2D vista;
  varying vec3 ray;
  float hash(vec2 p) { return fract(sin(dot(p,vec2(41.7,271.9)))*43758.64); }
  float noise(vec2 p) {
    vec2 i=floor(p), f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
  }
  void main(){
    vec3 d=normalize(ray);
    float y=max(0.,d.y);
    vec3 c=mix(horizon,topColor,pow(clamp(y*2.1,0.,1.),.55));
    float s=max(0.,dot(d,sunDir));
    c+=sunlight*pow(s,14.)*.42;
    vec2 p=d.xz/(max(.045,d.y)+.14)*3.5;
    float f=(noise(p)*.53+noise(p*2.1)*.26+noise(p*4.3)*.14+noise(p*8.7)*.07);
    float cloud=smoothstep(.39,.73,f)*(smoothstep(.01,.25,y))*(1.-smoothstep(.72,1.,y));
    c=mix(c,mix(horizon*.47,sunlight,pow(s,7.)*.65),cloud*.55);
    // The painting brings its own moon or eclipse, so none is drawn beneath it.
    float angle=atan(d.x,-d.z),fade=vistaReady*(1.-smoothstep(.62,1.42,abs(angle)))*smoothstep(-.13,.015,d.y)*(1.-smoothstep(.31,.43,d.y));
    float size=mix(.9981,.9935,eclipse),bare=1.-smoothstep(0.,.35,fade);
    float disc=smoothstep(size,size+.00055,s)*bare;
    c=mix(c,sunlight*vec3(1.2,1.12,.96),disc);
    c=mix(c,topColor*.22,smoothstep(size+.00085,size+.00164,s)*eclipse*bare);
    // Cells in sky angles keep each star round down to the horizon.
    float lift=asin(clamp(d.y,0.,1.)),ring=floor(lift*95.);
    vec2 cell=vec2(atan(d.x,-d.z)*95.*cos((ring+.5)/95.),lift*95.);
    vec2 id=floor(cell),off=.5+.28*(vec2(hash(id+3.7),hash(id+9.1))*2.-1.);
    float star=step(.982,hash(id))*(.35+.65*hash(id+5.3))*smoothstep(.17,.04,length(fract(cell)-off));
    star*=smoothstep(.05,.32,y)*night*(1.-cloud);
    c+=star*vec3(.86,.93,1.);
    if(vistaReady>.5){
      vec2 uv=vec2(.5+angle*.58,.31+(d.y+.013)*1.99);
      // Past its edge the painting carries on mirrored and drawn out, thinning
      // away before a second moon or eclipse could show.
      uv.x=uv.x>1.?1.-(uv.x-1.)*.35:uv.x<0.?-uv.x*.35:uv.x;
      vec3 art=pow(texture2D(vista,clamp(uv,.004,.996)).rgb,vec3(2.15));
      // One painting serves dusk and night. Keep its shapes, lose its sun.
      art=mix(art,vec3(.055,.10,.21)*(.16+1.05*dot(art,vec3(.3,.58,.12))),vistaNight);
      c=mix(c,art,fade*.93);
    }
    gl_FragColor=vec4(c,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
  const skyVertex=`
  varying vec3 ray;
  void main(){ ray=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }
  `;

  function lamp(group,x,y,z,theme,lightList,pole=true,scale=1) {
    const root=joint(group,x,y,z);
    root.scale.setScalar(scale);
    const column=mat(0x3a363b,.12,.8), brass=mat(0x5f3d2d,.45,.58), flame=mat(theme.lamp,.13,.32,2.5);
    if(pole){
      mesh(root,'box',column,0,.16,0,.79,.32,.73);
      mesh(root,'taper',column,0,.72,0,.46,1.04,.46);
      mesh(root,'box',brass,0,1.19,0,.68,.13,.64);
      root.position.y+=.02;
    }
    const top=pole?1.5:.27;
    mesh(root,'box',flame,0,top,0,.42,.43,.42).castShadow=false;
    for(const xx of [-.21,.21]) for(const zz of [-.21,.21])
      mesh(root,'box',column,xx,top,zz,.055,.55,.055);
    mesh(root,'box',brass,0,top-.24,0,.61,.09,.59);
    mesh(root,'taper',column,0,top+.3,0,.83,.27,.79);
    mesh(root,'sphere',brass,0,top+.47,0,.18,.22,.18);
    lightList.push(v(x,y+(top+.02)*scale,z));
  }
  function roof(group,x,y,z,w,d){window.Astra3D.places.roof(group,x,y,z,w,d);}
  function pagoda(group,x,y,z,scale,lights,tone) {
    const p=joint(group,x,y,z);
    p.scale.setScalar(scale);
    const red=mat(tone || 0x6c3c37,.12,.75), edge=mat(0x372e31), dark=mat(0x202d3d,.2,.56), amber=mat(lights,.02,.45,1.8);
    mesh(p,'box',edge,0,.23,0,4.6,.46,4.2);
    for(let i=0;i<4;i++){
      const width=3.55-i*.58, height=1.23-i*.13, offset=i*1.35+.47;
      mesh(p,'box',red,0,offset+height/2,0,width,height,width*.88);
      for(let n=-2;n<=2;n++){
        mesh(p,'box',amber,n*width*.158,offset+height*.52,width*.445,width*.095,height*.46,.03);
        mesh(p,'box',amber,-width*.5,offset+height*.52,n*width*.153,.03,height*.46,width*.092);
      }
      roof(p,0,offset+height,0,width*1.28,width*1.13,dark,edge);
    }
    mesh(p,'taper',edge,0,6.4,0,.25,1.45,.25);
  }
  function shikhara(group,x,y,z,scale,tone) {
    const p=joint(group,x,y,z);p.scale.setScalar(scale);
    const gold=mat(tone || 0x9b6e4d,.3,.66), umber=mat(0x584447);
    mesh(p,'box',umber,0,.1,0,4,.4,3.5);
    mesh(p,'box',gold,0,.8,0,3.3,1.2,3);
    for(let i=0;i<11;i++){
      const k=i/10;
      const w=2.2*(1-k*.78)**.84;
      mesh(p,'box',gold,0,1.43+i*.34,0,w,.34,w);
      for(let n=-1;n<=1;n++){
        mesh(p,'box',umber,n*w*.27,1.43+i*.34,w*.506,w*.11,.27,.09);
        mesh(p,'box',umber,w*.506,1.43+i*.34,n*w*.27,.09,.27,w*.11);
      }
    }
    mesh(p,'sphere',gold,0,4.98,0,.53,.22,.52);
    mesh(p,'taper',gold,0,5.32,0,.32,.63,.32);
  }
  function torii(group,x,y,z,scale=1,weather=false) {
    const p=joint(group,x,y,z);p.scale.setScalar(scale);
    const red=mat(weather?0x814636:0xa8372a,.12,.65);
    const dark=mat(0x202b2e,.22,.63);
    const gold=mat(0xaa784b,.35,.51);
    for(const side of [-1,1]){
      mesh(p,'cylinder',dark,side*2.3,.28,0,.8,.56,.8);
      mesh(p,'cylinder',red,side*2.3,2.48,0,.62,4.54,.62,0,0,side*.036);
      mesh(p,'cylinder',gold,side*2.22,3.68,0,.7,.13,.7);
      beam(p,v(side*2.13,3.7,.12),v(side*3.23,3.39,.12),.13,gold,'cylinder');
    }
    mesh(p,'box',red,0,3.7,0,5.82,.32,.49);
    for(const [height,depth,width,material,thick] of [[4.41,.64,6.55,red,.30],[4.66,.88,6.86,dark,.16]]){
      const outline=new T.Shape();
      const rim=x=>height+.24*Math.pow(Math.abs(x)/(width*.5),3.3);
      outline.moveTo(-width*.5,rim(-width*.5));
      for(let i=1;i<=30;i++){const x=(i/30-.5)*width;outline.lineTo(x,rim(x));}
      for(let i=30;i>=0;i--){const x=(i/30-.5)*width;outline.lineTo(x,rim(x)-thick);}
      const g=new T.ExtrudeGeometry(outline,{depth,bevelEnabled:true,bevelSegments:2,bevelThickness:.028,bevelSize:.031,steps:1});
      mesh(p,g,material,0,0,-depth*.5,1,1,1);
    }
    mesh(p,'box',dark,0,4.09,.43,.48,.67,.12);
    mesh(p,'ring',gold,0,4.07,.51,.34,.34,.22);
    const r=rng(224);
    for(let i=0;i<20;i++) {
      const q=i/19,xx=(q-.5)*4.6,yy=3.65-Math.sin(q*Math.PI)*.56;
      mesh(p,'sphere',gold,xx,yy,.37,.32,.13+r()*.042,.13);
      if(i%5===2) mesh(p,'box',mat(0xdad0b8),xx,yy-.23,.4,.12,.36,.045,0,0,(r()-.5)*.75);
    }
  }
  function tree(...args){window.Astra3D.places.tree(...args);}
  function ridge(group,r,theme,painted) {
    const col=linear(theme.fog);
    const steps=69;
    for(let band=3;band>=0;band--){
      const vertices=[], colors=[], cross=[];
      for(let i=0;i<steps;i++){
        const x=(i-steps/2)*5.45;
        const basin=Math.exp(-(x*x)/(painted?1450:530))*(painted?17:band<2?7.5:5);
        const y=3.2+band*2.69+(1+Math.sin(i*.29+band*1.6))*3.57+
          Math.cos(i*.61+band)*2.66+Math.sin(i*.92+band)*1.4-basin+r()*2.4;
        const z=-58-band*30+Math.cos(i*.44+band)*8;
        cross.push([x,y,z]);
      }
      const hue=col.clone().lerp(linear(band===0?0x263a49:theme.horizon),band===0?.54:.1+band*.085);
      for(let i=0;i<steps-1;i++){
        const a=cross[i],b=cross[i+1];
        const c=[a[0]-3,-19,a[2]+11],d=[b[0]-3,-19,b[2]+11];
        const tint=.95+r()*.1;
        for(const [p,m] of [[a,1.15],[c,.62],[b,1.04],[b,1.04],[c,.62],[d,.70]]){
          vertices.push(...p); colors.push(hue.r*m*tint,hue.g*m*tint,hue.b*m*tint);
        }
      }
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
      g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
      g.computeVertexNormals();
      const m=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
      const range=new T.Mesh(g,m); group.add(range);
    }
  }
  function ship(parent,x,y,z,sc,r,fire=false) {
    const p=joint(parent,x,y,z);
    p.scale.setScalar(sc);p.rotation.y=r;
    const hull=mat(0x49312d), trim=mat(0x765449,.14,.7), cloth=mat(fire?0x9e361e:0x6a5b5b),
      light=mat(0xf2b36c,.1,.43,1.35);
    mesh(p,'sphere',hull,0,-.19,0,2.4,1.05,8.1);
    mesh(p,'box',trim,0,.09,0,1.5,.22,5.9);
    for(let n=-2;n<=2;n++) mesh(p,'box',hull,0,.23,n*1.17,1.65,.12,.11);
    for(const x of [-1,1]) {
      beam(p,v(x*.77,.65,-2.74),v(x*.77,.65,2.74),.11,trim);
      for(let i=-2;i<=2;i++) mesh(p,'box',trim,x*.78,.41,i*1.2,.12,.5,.1);
    }
    mesh(p,'cylinder',trim,0,2.1,0,.23,4.2,.23);
    mesh(p,'box',cloth,0,2.67,-.08,2.24,2.17,.09,.05,0,.05);
    mesh(p,'cylinder',trim,0,3.77,-.08,.095,2.43,.095,0,0,Math.PI/2);
    mesh(p,'box',light,0,1.17,2.12,.29,.46,.29);
  }
  function templeBell(parent,x,y,z) {
    const p=joint(parent,x,y,z);
    const bronze=mat(0x78603f,.48,.36);
    const gold=mat(0xc99a50,.42,.42);
    const iron=mat(0x211f26,.32,.63);
    let profile=[];
    for(let i=0;i<=13;i++){
      const t=i/13;
      profile.push(new T.Vector2(1.64-(t**.66)*.9 + Math.exp(-t*21)*.3,3.45*t));
    }
    mesh(p,new T.LatheGeometry(profile,40),bronze,0,0,0,1,1,1);
    for(const height of [.05,.29,.86,1.53,2.35,2.88,3.32]){
      const rad=1.64-(height/3.45)**.66*.9+Math.exp(-height/3.45*21)*.3;
      mesh(p,'ring',gold,0,height,0,rad*2,rad*2,.6,Math.PI/2);
    }
    for(let i=0;i<8;i++) {
      const a=i*Math.PI/4;
      mesh(p,'ring',gold,Math.sin(a)*1.28,1.12,Math.cos(a)*1.28,.55,.73,.25,.0,a);
    }
    for(let j=0;j<6;j++) mesh(p,'ring',iron,0,3.56+j*.36,0,.38,.59,.32,0,j%2*Math.PI/2);
    return p;
  }
  function lanternGlow(theme) {
    return new T.ShaderMaterial({
      transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      uniforms:{color:{value:new T.Color(theme.lamp)},time:{value:0}},
      vertexShader:`varying vec2 q; void main(){q=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec2 q; uniform vec3 color; uniform float time;
      void main(){ float r=length(q);float a=pow(max(0.,1.-r*2.),2.3)*(.47+sin(time*6.)*.065);
      gl_FragColor=vec4(color*1.7,a*.55);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`
    });
  }
  function addStageDetails(group,stage,theme,r,positions) {
    const dark=mat(0x3c3639), wooden=mat(0x50382e,.08,.69), copper=mat(0xa8774c,.34,.5);
    const cushion=mat(0x572a36);
    let z;
    for(let i=0;i<9;i++){
      z=-18+i*4.0;
      for(const s of [-1,1]) {
        if(!theme.indoor){
          mesh(group,'box',dark,s*12,.14,z,1.05,.38,3.98);
          mesh(group,'box',mat(theme.wood?0x785344:0x635b57),s*12,.395,z,1.15,.15,3.98);
          if(i%2===0) lamp(group,s*10.85,0,z,theme,positions,true,theme.wood?.79:.89);
        } else {
          const x=s*10.45;
          mesh(group,'box',woody(),x,3.25,z,.88,6.5,.83);
          mesh(group,'box',copper,x,.23,z,1.13,.46,1.08);
          mesh(group,'box',copper,x,6.1,z,1.12,.18,1.05);
          mesh(group,'box',mat(0x655953,.05,.92),s*11.77,3.4,z,0.35,6.64,3.99);
          if(i%2===0) lamp(group,s*9.35,0,z,theme,positions,true,1.1);
          else {
            mesh(group,'box',cushion,s*9.6,.19,z,1.1,.24,.7);
            mesh(group,'box',wooden,s*10.5,.58,z,1.18,.16,1.08);
          }
        }
      }
    }
    if(stage.startsWith('gate')||stage==='river'||stage==='bell'){
      const dry=[mat(0x7b743d),mat(0x4d663b),mat(0xa28e58),mat(0x793f31)];
      for(const side of [-1,1])for(let i=0;i<39;i++){
        const x=side*(10.67+r()*.53),z=-17.8+r()*33;
        for(let j=0;j<4;j++){
          let top=v(x+(r()-.5)*.47,.16+r()*.54,z+(r()-.5)*.58);
          beam(group,v(x+(r()-.5)*.11,.011,z),top,.025+r()*.021,dry[j],'taper',.024);
          if(j===3&&stage!=='river'){
            mesh(group,'sphere',mat(0x9d3728),top.x,top.y+.023,top.z,.092,.065,.085);
          }
        }
      }
    }
    if(stage.startsWith('gate')){
      torii(group,0,0,-15.1,1.53);
      torii(group,0,.9,-27,1.3,true);
      for(const s of [-1,1]){
        tree(group,s*11.6,-.2,-5.7,'red',r,1.27);
        tree(group,s*13.55,-1.7,7.2,'red',r,1.2);
        tree(group,s*17.4,-.7,-20,'red',r,1.25);
        pagoda(group,s*20,-.2,-27,1.12,theme.lamp);
      }
    } else if(stage==='bell'){
      for(const s of [-1,1]){
        mesh(group,'box',dark,s*5.3,3.62,-16.75,1.3,7.24,1.25);
        mesh(group,'box',copper,s*5.3,.4,-16.75,1.62,.8,1.52);
        mesh(group,'box',copper,s*5.3,5.99,-16.75,1.49,.37,1.47);
        mesh(group,'box',mat(0x723739),s*4.1,4.9,-16.57,.64,2.57,.13);
        lamp(group,s*6.7,.02,-14.2,theme,positions,true,1.23);
        mesh(group,'ico',mat(0x54464d,.12,.96),s*18,-1.12,-32,9.4,12.6,8.7,.07,s*.4,s*.15);
        mesh(group,'box',dark,s*18,3.59,-32,6.9,.83,6.18);
        shikhara(group,s*18,4,-32,1.56);
      }
      mesh(group,'box',dark,0,7.31,-16.75,12.4,.66,1.56);
      templeBell(group,0,1.93,-16.68);
      const emblem=mesh(group,'ring',mat(0x8a6844,.42,.5),0,.028,-9.85,10.4,10.4,.07,Math.PI/2);
      emblem.castShadow=false;
      for(let i=0;i<12;i++){
        const a=i*Math.PI/6;
        mesh(group,'ring',mat(0x816044,.4,.53),Math.cos(a)*2.1,.022,-9.85+Math.sin(a)*2.1,2.4,1.2,.045,Math.PI/2,0,a);
      }
    } else if(stage==='storm' || stage==='fire'){
      const burning=stage==='fire';
      for(let i=0;i<7;i++){
        const s=i%2===0?-1:1;
        ship(group,(10.8+i%3*4)*s,-1.17,-22+(i%3)*9,.88+r()*.34,r()*.9-.4,burning);
      }
      const kiosk=joint(group,-7.9,0,-17.4);
      for(const s of [-1,1])for(const zz of [-1,1])
        mesh(kiosk,'box',wooden,s*1.28,2.43,zz, .27,4.8,.29,0,0,s*.09);
      for(let i=0;i<3;i++) mesh(kiosk,'box',copper,0,1.6+i*1.31,0,3.07,.14,2.45);
      roof(kiosk,0,4.8,0,3.9,3.45,mat(0x29283b),wooden);
      lamp(kiosk,0,4.55,0,theme,[],false,1.35);
      for(const s of [-1,1]){
        for(let i=0;i<4;i++) {
          mesh(group,'box',wooden,s*(9.7+r()),.41,2-i*4,.92,.8,.97,0,r()*.45,0);
          mesh(group,'box',copper,s*(9.7+r()),.08,2-i*4,.89,.13,.12);
        }
      }
    } else if(stage==='market'){
      const awning=[mat(0x484b6f),mat(0x3d7777),mat(0x8b454b)];
      for(let i=0;i<5;i++) for(const side of [-1,1]){
        const p=joint(group,side*9.7,0,i*4.9-13.5);p.rotation.y=side*Math.PI/2;
        for(let k=-1;k<2;k++) mesh(p,'box',awing(i,k),k*.86,2.85,-.39,.84,.1,2.4,.19,0,0);
        for(const x of [-1.05,1.05]) for(const zz of [-1,1])
          mesh(p,'box',wooden,x,1.34,zz*.94,.14,2.7,.18);
        mesh(p,'box',copper,0,.77,-.18,2.55,.15,1.63);
        for(let n=0;n<4;n++) mesh(p,'sphere',awning[n%3],n*.53-.8,1.04,-.4,.35,.49,.36);
      }
      function awing(i,k){return awning[(i+k+4)%3];}
      torii(group,0,-.07,-19,1.19,true);
      for(let i=0;i<5;i++) shikhara(group,16-i*7,-2,-28-r()*4,1+r()*.55,0x4a6768);
    } else if(stage==='river'){
      for(const s of [-1,1]){
        shikhara(group,s*14.8,-1.2,-22.5,1.41);
        pagoda(group,s*21,-1.42,-28,1.41,theme.lamp);
        tree(group,s*12.65,0,-4.25,'teal',r,1.48);
      }
      for(let i=0;i<28;i++){
        const s=i%2?1:-1;
        lamp(group,s*(13+r()*17),-1.37,r()*53-33,theme,[],false,.46+r()*.3);
      }
      ship(group,0,-1.17,-20.8,1.35,Math.PI/2,false);
    }
    function woody(){return wooden;}
  }

  function deck(stage){
    const plane=new T.PlaneGeometry(25.1,37.3);
    if(stage!=='storm'&&stage!=='fire')return plane;
    plane.dispose();
    const outline=new T.Shape();
    outline.moveTo(-12.55,-18.65);outline.lineTo(12.55,-18.65);outline.lineTo(12.55,18.65);outline.lineTo(-12.55,18.65);outline.closePath();
    const slip=new T.Path();
    slip.moveTo(-6.13,-3.49);slip.lineTo(-6.13,6.95);slip.lineTo(-2.10,6.95);slip.lineTo(-2.10,-3.49);slip.closePath();
    outline.holes.push(slip);
    const g=new T.ShapeGeometry(outline),uv=g.attributes.uv,pos=g.attributes.position;
    for(let i=0;i<pos.count;i++)uv.setXY(i,pos.getX(i)/25.1+.5,pos.getY(i)/37.3+.5);
    return g;
  }
  // Static query layer. Positions are feet in metres, normals point out of solids.
  const up=v(0,1,0),skin=.0001;
  function localBox(b,p,delta){
    const x=p.x-b.x,z=p.z-b.z,k=b.grade||0;
    return {x:b.c*x-b.s*z,z:b.s*x+b.c*z,y:p.y-b.base-k*z,
      dx:b.c*delta.x-b.s*delta.z,dz:b.s*delta.x+b.c*delta.z,dy:delta.y-k*delta.z};
  }
  function interval(pair,x,dx,lo,hi){
    if(Math.abs(dx)<1e-9)return x>=lo&&x<=hi;
    const a=(lo-x)/dx,b=(hi-x)/dx;
    pair[0]=Math.max(pair[0],Math.min(a,b));
    pair[1]=Math.min(pair[1],Math.max(a,b));
    return pair[0]<=pair[1];
  }
  function traceBox(b,from,d,r){
    const l=localBox(b,from,d),t=[0,1];
    return interval(t,l.x,l.dx,-b.hx-r,b.hx+r)&&interval(t,l.z,l.dz,-b.hz-r,b.hz+r)&&
      interval(t,l.y,l.dy,-r,b.height+r)?t[0]:Infinity;
  }
  function contactRadiusSq(b,y,r,height){
    const gap=b.edge?0:Math.max(0,y+r-b.height,r-height-y);
    return Math.max(0,r*r-gap*gap);
  }
  // Horizontal capsule sweep. Test the four offset faces and four round
  // corners in box space, clipping the end caps against its vertical span.
  function sweepBox(b,p,d,r,height){
    const {x,z,y,dx,dz}=localBox(b,p,d);
    const radius=Math.sqrt(contactRadiusSq(b,y,r,height));
    if(radius<1e-7)return null;
    let t=Infinity,nx=0,nz=0;
    function hit(time,a,c){
      if(time< -1e-7||time>1||time>=t||dx*a+dz*c>=-1e-9)return;
      t=Math.max(0,time);nx=b.c*a+b.s*c;nz=-b.s*a+b.c*c;
    }
    for(const sign of [-1,1]){
      if(Math.abs(dx)>1e-9){
        const u=(sign*(b.hx+radius)-x)/dx;
        if(Math.abs(z+dz*u)<=b.hz)hit(u,sign,0);
      }
      if(Math.abs(dz)>1e-9){
        const u=(sign*(b.hz+radius)-z)/dz;
        if(Math.abs(x+dx*u)<=b.hx)hit(u,0,sign);
      }
    }
    const a=dx*dx+dz*dz;
    if(a>1e-12)for(const sx of [-1,1])for(const sz of [-1,1]){
      const xx=x-sx*b.hx,zz=z-sz*b.hz,k=xx*dx+zz*dz;
      const disc=k*k-a*(xx*xx+zz*zz-radius*radius);
      if(disc<0)continue;
      const u=(-k-Math.sqrt(disc))/a,rx=xx+dx*u,rz=zz+dz*u;
      if(rx*sx>=0&&rz*sz>=0)hit(u,rx/radius,rz/radius);
    }
    return t===Infinity?null:{t,nx,nz,id:b.id};
  }
  class Terrain {
    constructor(level,boxes){
      this.level=level;
      this.solids=level?level.colliders:boxes;
      this.stepHeight=.24;
      this.slopeLimit=30;
      this.safe=new WeakMap();
      if(level)this.buildNavigation();
    }
    support(x,z){
      if(!this.level)return {y:0,normal:up,surface:null};
      let result=null;
      for(const s of this.level.surfaces){
        if(x<s.x0||x>s.x1||z<s.z0||z>s.z1)continue;
        const y=s.h0+(z-s.z0)*s.grade;
        if(!result||result.y<y)result={y,normal:s.normal,surface:s};
      }
      return result;
    }
    walkable(h){return !!h&&h.normal.y>=Math.cos(this.slopeLimit*Math.PI/180);}
    footing(p){
      let floor=this.support(p.x,p.z);
      for(const b of this.solids){
        const y=b.base+b.height;
        if(b.edge||y>p.y+1e-6||y<=floor.y)continue;
        const l=localBox(b,p,v());
        if(Math.abs(l.x)<=b.hx&&Math.abs(l.z)<=b.hz)floor={y,normal:up,surface:b};
      }
      return floor;
    }
    overlaps(p,r=.34,height=1.9){
      for(const b of this.solids){
        const l=localBox(b,p,v());
        const x=Math.max(0,Math.abs(l.x)-b.hx),z=Math.max(0,Math.abs(l.z)-b.hz);
        if(x*x+z*z<contactRadiusSq(b,l.y,r,height)-1e-8)return true;
      }
      return false;
    }
    // A falling capsule widens at the lip of a prop even with no XZ input.
    // Footing handles landings over the top. Slide the rounded cap off its sides.
    settleSides(p,r=.34,height=1.9){
      for(const b of this.solids){
        const l=localBox(b,p,v()),r2=contactRadiusSq(b,l.y,r,height);
        if(!r2)continue;
        const dx=l.x-clamp(l.x,-b.hx,b.hx),dz=l.z-clamp(l.z,-b.hz,b.hz);
        const d2=dx*dx+dz*dz;
        if(d2<1e-16||d2>=r2-1e-8)continue;
        const scale=(Math.sqrt(r2)+skin)/Math.sqrt(d2)-1;
        p.x+=(b.c*dx+b.s*dz)*scale;p.z+=(b.c*dz-b.s*dx)*scale;
      }
    }
    stand(x,z,r=.34){
      const h=this.support(x,z);
      if(!this.walkable(h))return null;
      const p=v(x,h.y,z);
      return this.overlaps(p,r)?null:p;
    }
    spawn(x,z,others=[]){
      const free=(a,b)=>{
        const p=this.stand(a,b);
        return p&&!others.some(q=>Math.hypot(q.x-a,q.z-b)<1.35)?p:null;
      };
      const exact=free(x,z);
      if(exact)return exact;
      for(let i=1;i<=10;i++)for(let n=0;n<16;n++){
        const p=free(x+i*.4*Math.sin(n*Math.PI/8),z+i*.4*Math.cos(n*Math.PI/8));
        if(p)return p;
      }
      throw new Error('No free spawn at '+[x,z]);
    }
    trace(from,to,r=0){
      const d=to.clone().sub(from);
      let first=null;
      const add=(id,t)=>{if(t<=1&&(!first||t<first.t))first={id,t};};
      for(const b of this.solids)add(b.id,traceBox(b,from,d,r));
      // The segment can strike a raised tread from the side as well as above.
      for(const s of this.level?.surfaces||[]){
        const t=[0,1],y=from.y-s.h0-(from.z-s.z0)*s.grade;
        if(interval(t,from.x,d.x,s.x0-r,s.x1+r)&&interval(t,from.z,d.z,s.z0-r,s.z1+r)&&
          interval(t,y,d.y-d.z*s.grade,-20,r+.01))add(s.id,t[0]);
      }
      return first;
    }
    sweep(p,d,r=.34,height=1.9){
      let best=null;
      for(const b of this.solids){
        if(Math.abs(p.x-b.x)>b.hx+b.hz+r+Math.abs(d.x)||Math.abs(p.z-b.z)>b.hx+b.hz+r+Math.abs(d.z))continue;
        const hit=sweepBox(b,p,d,r,height);
        if(hit&&(!best||hit.t<best.t))best=hit;
      }
      return best;
    }
    passable(a,b){
      return this.walkable(b)&&Math.abs(a.y-b.y)<=this.stepHeight+1e-6;
    }
    move(p,dx,dz,r=.34,grounded=true,height=1.9){
      let ground=this.support(p.x,p.z);
      if(this.level&&(!this.walkable(ground)||p.y<ground.y-.35||this.overlaps(p,r,height))){
        const saved=this.safe.get(p);
        p.copy(saved||this.spawn(...(this.level.spawns.hall||this.level.spawns.gate)));
        ground=this.support(p.x,p.z);
      }
      if(grounded)p.y=ground.y;
      // Split long displacements at sub-tread scale for changing support.
      const count=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.12));
      for(let i=0;i<count;i++){
        const d=v(dx/count,0,dz/count);
        for(let n=0;n<4&&d.lengthSq()>1e-12;n++){
          const hit=this.sweep(p,d,r,height);
          const t=hit?Math.max(0,hit.t-skin/d.length()):1;
          const x=p.x+d.x*t,z=p.z+d.z*t;
          const next=this.support(x,z);
          if(!this.passable(ground,next)&&!(this.walkable(next)&&!grounded&&p.y>=next.y))break;
          const y=grounded?next.y:Math.max(p.y,next.y);
          if(this.overlaps(v(x,y,z),r,height))break;
          p.set(x,y,z);ground=next;
          if(!hit)break;
          d.multiplyScalar(1-t);
          const inward=d.x*hit.nx+d.z*hit.nz;
          d.x-=inward*hit.nx;d.z-=inward*hit.nz;
        }
      }
      if(this.level&&grounded){
        if(!this.safe.has(p))this.safe.set(p,p.clone());
        else this.safe.get(p).copy(p);
      }
      return ground;
    }
    canWalk(from,to){
      const d=to.clone().sub(from);d.y=0;
      // Authored points have a little extra clearance. Live endpoints can
      // be flush with a rail, so a link uses the actual moving capsule.
      const contact=this.sweep(from,d);
      if(contact&&contact.t<1-1e-8)return false;
      let h=this.support(from.x,from.z);
      if(!h)return false;
      const steps=Math.ceil(d.length()/.32);
      for(let i=1;i<=steps;i++){
        const next=this.support(from.x+d.x*i/steps,from.z+d.z*i/steps);
        if(!this.passable(h,next))return false;
        h=next;
      }
      return true;
    }
    buildNavigation(){
      const nav=this.level.navigation;
      this.points=nav.points.map(([x,z],i)=>{
        const p=this.stand(x,z,.36);
        if(!p)throw new Error('Obstructed navigation point '+i);
        return p;
      });
      const cost=this.points.map((_,i)=>this.points.map((_,j)=>i===j?0:Infinity));
      for(const [i,j] of nav.links){
        if(!this.canWalk(this.points[i],this.points[j]))throw new Error('Blocked navigation link '+[i,j]);
        cost[i][j]=cost[j][i]=this.points[i].distanceTo(this.points[j]);
      }
      // Precompute distances on the small authored graph. A live endpoint
      // connects only to nodes reachable with the same capsule clearance.
      for(let k=0;k<cost.length;k++)for(let i=0;i<cost.length;i++)for(let j=0;j<cost.length;j++)
        cost[i][j]=Math.min(cost[i][j],cost[i][k]+cost[k][j]);
      this.cost=cost;
    }
    steer(from,to){
      if(!this.level||this.canWalk(from,to))return to;
      // A fighter on a low prop is reachable from beside it. Route the
      // pursuer to clear ground in striking range instead of into the box.
      if(to.y>this.support(to.x,to.z)?.y&&!this.stand(to.x,to.z)){
        let nearest=Infinity,approach=null;
        for(let i=0;i<12;i++){
          const a=i*Math.PI/6,p=this.stand(to.x+1.12*Math.cos(a),to.z+1.12*Math.sin(a));
          if(!p||p.distanceToSquared(from)>=nearest)continue;
          if(this.trace(v(p.x,p.y+1,p.z),v(to.x,to.y+1,to.z)))continue;
          nearest=p.distanceToSquared(from);approach=p;
        }
        if(approach)to=approach;
        if(this.canWalk(from,to))return to;
      }
      const targets=[];
      this.points.forEach((p,i)=>{if(this.canWalk(p,to))targets.push(i);});
      let best=Infinity,via=from;
      this.points.forEach((p,i)=>{
        const distance=from.distanceTo(p);
        if(distance<.18||distance>best||!this.canWalk(from,p))return;
        for(const j of targets){
          const cost=distance+this.cost[i][j]+this.points[j].distanceTo(to);
          if(cost<best){best=cost;via=p;}
        }
      });
      return via;
    }
  }
  // Ratios are linear, relative to the display backing pixels. HUD and
  // pointer coordinates always use the CSS viewport, including on high DPI.
  const budgets={
    native:{scale:1,shadow:2048,water:'original'},
    balanced:{scale:.8,shadow:1024,water:'local'},
    performance:{scale:.6,shadow:512,water:'off'}
  };
  class World {
    constructor(canvas) {
      // Every frame ends in one composite, so multisampling belongs to its target.
      this.renderer=new T.WebGLRenderer({canvas, antialias:false, alpha:false, powerPreference:'high-performance'});
      const gl=this.renderer.getContext();
      const info=gl.getExtension('WEBGL_debug_renderer_info');
      this.software=info && /swiftshader|llvmpipe|software rasterizer|basic render/i.test(
        gl.getParameter(info.UNMASKED_RENDERER_WEBGL));
      this.configure({quality:'auto'});
      this.renderer.outputColorSpace=T.SRGBColorSpace;
      this.renderer.toneMapping=T.AgXToneMapping;
      this.renderer.toneMappingExposure=1.2;
      this.renderer.shadowMap.enabled=true;
      this.renderer.shadowMap.type=T.PCFShadowMap;
      this.camera=new T.PerspectiveCamera(55,16/9,.16,260);
      this.reflectCamera=new T.PerspectiveCamera(55,16/9,.16,260);
      this.reflectTexture=new T.WebGLRenderTarget(512,288,{minFilter:T.LinearFilter,magFilter:T.LinearFilter,type:AstraLight.pixels(this.renderer)});
      this.reflectMatrix=new T.Matrix4();
      this.camTarget=v();this.kick=v();this.kickVelocity=v();
      this.focusFeet={value:v()};
      this.reduced=false;
      this.time=0;
      this.reflectionFrame=0;
      this.land=new T.Group();
      this.dynamic=new T.Group();
      this.timeLight={value:0};
      this.displayLimits();
      // Three keeps dispose listeners on objects across GL generations. Retire
      // handles while their context is lost, before GL can reject old names.
      canvas?.addEventListener('webglcontextlost',()=>this.dropContext());
      // Three rebuilds the GL state before our listener. Force the maps to
      // refresh even when the camera stayed still during loss.
      canvas?.addEventListener('webglcontextrestored',()=>{
        this.displayLimits();
        this.renderer.shadowMap.enabled=true;
        this.renderer.shadowMap.type=T.PCFShadowMap;
        this.invalidateMaps(true);
        this.bakeSky(true);
        this.size(true);
      });
    }
    configure(settings){
      const q=settings.quality;
      this.quality=q==='high'?'native':q==='low'?'performance':
        Object.hasOwn(budgets,q)?q:(this.software?'performance':'balanced');
      const budget=budgets[this.quality],scale=Number(settings.renderScale);
      this.scale=scale>=.5&&scale<=1?scale:budget.scale;
      this.shadowSize=budget.shadow;this.shadowSoft=1;
      const mode=settings.reflections;
      this.reflections=settings.waterReflection===false?'off':
        ['mirror','local','off'].includes(mode)?mode:budget.water;
      const plan=window.AstraDisplay?.resolve(settings,this.software);
      if(plan){
        this.display=plan;
        this.quality=plan.quality;
        this.scale=plan.scale;
        this.reflections=plan.reflections;
        this.shadowSize=plan.shadowSize;
        this.shadowSoft=plan.shadowSoft;
        this.shakeScale=plan.shake;
        this.slowShadows=plan.shadow==='economy';
        if(!plan.shake){this.kick?.set(0,0,0);this.kickVelocity?.set(0,0,0);}
        if(this.renderer)AstraDisplay.detail(this);
      }else this.slowShadows=this.quality==='performance';
      this.invalidateMaps(false);
      this.finishSurfaces();
      this.bakeSky();
    }
    get look(){return AstraLight.looksOf(this.stage);}
    // Rain film follows the area, its clear coat follows the preset.
    finishSurfaces(){
      if(this.scene)AstraLight.wetten(this.scene,this.look.wet||0,this.quality==='native'||this.quality==='ultra');
      window.Astra3D.cast?.weather(this);
    }
    // Sky light for the area, evening and night where both exist. Low has none.
    bakeSky(force=false){
      if(!this.scene||!this.skyMesh)return;
      const on=this.quality!=='performance'&&AstraLight.floats(this.renderer);
      if(!on||force||this.skyStage!==this.scene){
        for(const target of Object.values(this.skies||{}))target.dispose();
        this.skies=null;
      }
      if(on&&!this.skies){
        // A failed capture only costs the sky light, never the area.
        const skies={},R=this.renderer,hour=this.shore?.hour.slice(),sky=this.skyMesh,L=AstraLight;
        const held=[R.toneMapping,R.toneMappingExposure];
        this.skies=null;this.skyStage=this.scene;
        try{
          const tone=sky.material.uniforms.horizon.value;
          const take=stage=>L.capture(R,sky,L.looksOf(stage),{tone,size:this.quality==='balanced'?128:256});
          if(hour){
            this.shore.festival(1,1);skies.night=take('gateNight');
            this.shore.festival(1,0);
          }
          skies.day=take(this.stage);
        }catch(error){
          [R.toneMapping,R.toneMappingExposure]=held;R.setRenderTarget?.(null);
          for(const target of Object.values(skies))target.dispose();
          delete skies.day;delete skies.night;
        }
        if(hour)this.shore.festival(...hour);
        this.skies=skies;
        this.photographSky(skies);
      }
      this.scene.traverse(o=>{for(const m of [].concat(o.material||[]))if(m.isMeshStandardMaterial&&m.userData.fitted&&!polished.has(m))glint(m);});
      this.lightSky(this.shore?.hour[1]??0);
    }
    // An optional .hdr replaces the captured dome once it has been read.
    photographSky(skies){
      const want=this.shore?{day:'gate',night:'gateNight'}:{day:this.stage};
      for(const [slot,name] of Object.entries(want)){
        if(!window.AstraAssets?.has('hdri',name))continue;
        AstraAssets.load('hdri',name).then(bytes=>{
          if(!bytes||this.skies!==skies)return;
          try{
            const target=AstraLight.equirect(this.renderer,bytes);
            skies[slot]?.dispose();skies[slot]=target;
            this.lightSky(this.shore?.hour[1]??0);
          }catch(error){console.info('[ASTRA] '+name+'.hdr could not be used. The built-in sky light stays.');}
        });
      }
    }
    lightSky(stroke){
      // Swap captures while the reflection is faint, so nothing pops.
      const s=this.skies,look=this.look;
      sheen.map=(stroke>.5&&s?.night||s?.day)?.texture||null;
      sheen.level=look.sky*(s?.night?Math.max(.30,Math.abs(1-2*stroke)):1);
      if(this.scene){
        this.scene.environment=sheen.map;this.scene.environmentIntensity=sheen.level;
      }
      for(const m of polished)glint(m);
      this.fillLight&&this.ambient();
    }
    // The flat fill gives way to the sky capture. Low keeps all of it.
    ambient(n=this.fillBase){
      this.fillBase=n;
      this.fillLight.intensity=AstraLight.sun(n)*(sheen.map?this.look.fill:1);
    }
    get exposure(){
      const night=this.shore?.hour[1]??0,look=this.look;
      return night?mix(look.exposure,AstraLight.looks.gateNight.exposure,night):look.exposure;
    }
    displayLimits(){
      const gl=this.renderer.getContext(),dims=gl.getParameter?.(gl.MAX_VIEWPORT_DIMS);
      const max=gl.getParameter?.(gl.MAX_RENDERBUFFER_SIZE)||Infinity;
      this.maxWidth=Math.min(max,dims?.[0]||Infinity);
      this.maxHeight=Math.min(max,dims?.[1]||Infinity);
    }
    dropContext(){
      // Three's dispose event drops GPU buffers. The scene, image data,
      // skeletons, leases and simulation state stay alive for re-upload.
      const shadow=this.keyLight?.shadow;
      if(shadow){shadow.map?.dispose();shadow.map=null;}
      this.reflectTexture.dispose();
      this.finish?.dispose();this.finish=null;
      this.retire();
      this.shore?.dropContext();
      const objects=new Set([...Object.values(G),...materials.values(),...(this.fitted?.values()||[]),
        ...(this.effectResources||[])]);
      this.scene?.traverse(o=>{
        if(o.geometry)objects.add(o.geometry);
        if(o.isInstancedMesh)objects.add(o);
        if(o.skeleton?.boneTexture)objects.add(o.skeleton.boneTexture);
        if(o.customDepthMaterial)objects.add(o.customDepthMaterial);
        for(const m of Array.isArray(o.material)?o.material:[o.material])if(m)objects.add(m);
      });
      for(const m of objects)if(m.isMaterial){
        for(const tex of Object.values(m))if(tex?.isTexture)objects.add(tex);
        for(const u of Object.values(m.uniforms||{}))if(u?.value?.isTexture)objects.add(u.value);
      }
      for(const target of Object.values(this.skies||{}))target.dispose();
      this.skies=null;
      losing=true;
      try{for(const obj of objects)obj.dispose?.();}finally{losing=false;}
    }
    invalidateMaps(restored){
      const shadow=this.keyLight?.shadow;
      if(shadow&&(restored||shadow.mapSize.x!==this.shadowSize)){
        if(!restored)shadow.map?.dispose();
        shadow.map=null;
        shadow.mapSize.set(this.shadowSize,this.shadowSize);
        shadow.radius=this.shadowSoft;
      }
      this.reflectNeeded=true;
      this.shore?.invalidate();
    }
    clearDynamic() {
      // Keep old program references alive until the replacement actors have
      // drawn once. Three otherwise deletes and relinks identical programs.
      this.release(this.dynamic,true);
      this.dynamic.clear();
      window.Astra3D.cast?.clear(this);
    }
    // Built on first use, so node checks can make a World without a renderer.
    get disposer(){
      return this._disposer??=new AstraMemory.SceneDisposer(()=>({
        geometries:new Set([...Object.values(G),...(this.fitted?.values()||[])]),
        materials:new Set(materials.values()),
        textures:new Set(Object.values(window.AstraMaterials||{}).flatMap(o=>Object.values(o)))
      }));
    }
    retire(){this._disposer?.flush(this.scene);}
    release(group,defer=false,textures=false){this.disposer.release(group,{defer,textures});}
    load(stage,greybox=false,coast=false,resident=false,market=false) {
      const gate=stage==='gate'||stage==='gateNight';
      const dressed=!!(gate&&coast&&Astra3D.shore&&!greybox);
      const hall=stage==='hall';
      const river=stage==='river'&&!!Astra3D.Tide,summit=stage==='bell'&&!!Astra3D.Summit;
      const revised=river||summit||hall||gate&&(!!greybox||dressed);
      if(this.stage===stage&&!!this.level===revised&&!!this.shore===dressed&&!!this.resident===resident&&!!this.kitchen===market) {
        this.clearDynamic();
        this.resetDressing();
        this.shore?.reset();
        this.hall?.carry(false);
        this.hall?.key(false);
        this.summit?.reset();
        this.tide?.reset?.();
        return;
      }
      if(this.scene){
        this.shore?.dispose();
        this.keyLight.shadow.map?.dispose();
        this.release(this.scene,false,true);
        if(this.fitted){
          for(const g of this.fitted.values())g.dispose();
          this.fitted.clear();
        }
      }
      this.shore=null;this.blaze=null;this.kitchen=null;this.hall=null;this.tide=null;this.summit=null;
      this.stage=stage;
      this.resident=resident;
      this.level=river?Astra3D.Tide.level():summit?Astra3D.Summit.level():
        hall?Astra3D.places.hall():revised?Astra3D.places.strait(resident):null;
      this.overlay=null;
      this.theme=themes[stage];
      const theme=this.theme;
      this.scene=new T.Scene();

      this.dressing=new T.Group();this.scene.add(this.dressing);
      this.scene.fog=new T.FogExp2(linear(theme.fog).multiplyScalar(this.look.mist),theme.indoor?.022:.0145);
      this.dynamic=new T.Group();
      this.scene.add(this.dynamic);
      const r=rng(830113+theme.turns*11);
      const sunDir=v(-.48,.27,-.92).normalize();
      if(stage==='bell') sunDir.set(.08,.21,-.96).normalize();
      const painting=revised&&!dressed&&!summit?{map:null,ready:{value:0}}:landscapeTexture(stage);
      const sky=new T.Mesh(new T.SphereGeometry(205,32,18),new T.ShaderMaterial({
        side:T.BackSide,depthWrite:false,
        uniforms:{topColor:{value:linear(theme.sky)},horizon:{value:linear(theme.horizon)},
          sunlight:{value:linear(theme.sun)},sunDir:{value:sunDir},eclipse:{value:stage==='bell'?1:0},
          night:{value:stage==='gate'?.05:.65},vista:{value:painting.map},vistaReady:painting.ready,vistaNight:{value:0}},
        vertexShader:skyVertex,fragmentShader:skyFragment
      }));
      sky.renderOrder=-12;
      this.skyMesh=sky;
      this.scene.add(sky);
      const night=hall||['storm','gateNight','bell','market'].includes(stage);
      const fill=new T.HemisphereLight(linear(night?0xa9c6df:0xffe8c9),linear(night?0x664d4a:0x8a7264),night?.79:1.04);
      this.fillLight=fill;this.fillBase=fill.intensity;this.scene.add(fill);
      const key=new T.DirectionalLight(linear(theme.sun),AstraLight.sun(theme.light*.86));
      key.position.set(-13,17,-15);
      key.target.position.set(0,0,-4);
      key.castShadow=true;
      const shadowSize=this.shadowSize;
      key.shadow.mapSize.set(shadowSize,shadowSize);key.shadow.radius=this.shadowSoft;
      key.shadow.camera.left=-19;key.shadow.camera.right=19;
      key.shadow.camera.top=22;key.shadow.camera.bottom=-22;
      key.shadow.camera.far=76;key.shadow.normalBias=.027;key.shadow.bias=-.00014;
      this.scene.add(key,key.target);
      this.keyLight=key;
      const rim=new T.DirectionalLight(linear(theme.indoor?0xffcb95:night?0xadc6ed:0xffe6cb),AstraLight.sun(night?.62:.80));
      rim.position.set(13,5,12);this.scene.add(rim);
      const group=new T.Group();
      let tide;
      if(!theme.indoor&&!river){
        if(!revised)ridge(group,r,theme,Boolean(painting.map));
        for(let i=0;!revised&&i<21;i++){
          const s=i%2?1:-1;
          const x=(26+r()*23)*s,z=r()*72-62,y=-6-r();
          const stone=mat(i%2===0?0x344551:0x455260,.16,.91);
          const k=3+r()*12;
          mesh(group,'ico',stone,x,y,z,k,.69*k,k*1.5,r(),r(),r()*.63);
          if(i%5===0) pagoda(group,x,y+k*.25,z,.72+r()*.5,theme.lamp);
          if(i%4===1) shikhara(group,x,y+k*.26,z,.69+r()*.4);
        }
        const lake=new T.Mesh(new T.PlaneGeometry(220,190),dressed?new T.MeshBasicMaterial():this.sea(stage,sky));
        lake.rotation.x=-Math.PI/2;lake.position.set(0,this.level?.water??-1.54,-33);
        tide=lake;this.scene.add(lake);
      }
      const lights=[];
      if(river)this.tide=Astra3D.Tide.dress(this,group,lights,batch);
      else if(summit)this.summit=Astra3D.Summit.dress(this,batch);
      else if(hall){
        this.hall=Astra3D.places.dressHall(this,group,lights,batch);
      }else if(dressed){
        this.shore=Astra3D.shore.build(this,group,{sky,tide,key,fill,rim,batch});
      }else if(revised)Astra3D.places.greybox(this,group,this.level,lights);
      else if(market)this.kitchen=Astra3D.kitchen(this,group,batch);
      else{
        addStageDetails(group,stage,theme,r,lights);
        Astra3D.places.detail(this,group,stage,theme,r,lights);
      }
      this.space=new Terrain(this.level,this.kitchen?.colliders??Astra3D.places.furniture(stage));
      this.scene.add(batch(group));
      // Keep local solid geometry for flight and line-of-sight queries. Testing
      // the rendered batches directly would traverse distant scenery every shot.
      const playArea=new T.Box3(v(-12,.02,-18),v(12,8,15));
      this.shotSurfaces=[];
      group.traverse(o=>{
        if(revised||market||!o.isMesh||o.material.transparent||!o.visible)return;
        if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();
        const box=o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld);
        if(!box.intersectsBox(playArea))return;
        const surface=new T.Mesh(o.geometry,o.material);
        surface.matrixWorld.copy(o.matrixWorld);
        this.shotSurfaces.push({box,surface});
      });
      this.cameraSolids=this.shotSurfaces.filter(({box})=>box.max.y>1.25);
      this.floor=this.mirror=null;
      if(!revised)this.makeDeck(stage,theme,night);
      this.glows=[];
      const glow=lanternGlow(theme);
      const floorGlow=glow.clone();
      floorGlow.uniforms.color.value.set(theme.lamp);
      for(const p of lights){
        const halo=mesh(this.scene,'plane',glow,p.x,p.y,p.z,2.35,2.35,1);
        halo.castShadow=false;halo.receiveShadow=false;
        this.glows.push(halo);
        if(revised)continue;
        const pool=mesh(this.scene,'plane',floorGlow,p.x,.05,p.z,2.9,2.9,1,-Math.PI/2);
        pool.castShadow=false;pool.receiveShadow=false;
      }
      const nearLights=lights.filter(l=>Math.abs(l.z)<14).sort((a,b)=>Math.abs(a.x)-Math.abs(b.x)).slice(0,revised?1:6);
      for(const p of nearLights){
        const light=new T.PointLight(linear(theme.lamp),AstraLight.bulb(2.10,8.7),8.7,2);
        light.position.copy(p);this.scene.add(light);
      }
      this.glowMaterial=glow;
      const shore=tide?.material.uniforms?.lamps;
      if(shore&&!dressed)lights.slice().sort((a,b)=>Math.abs(b.x)-Math.abs(a.x)).slice(0,shore.value.length)
        .forEach((p,i)=>shore.value[i].set(p.x,p.y,p.z,1));
      this.createWeather(theme,r);
      this.finishSurfaces();
      window.AstraDisplay?.detail(this);
      this.resetDressing();
      this.snap=true;
      this.reflectionFrame=0;
    }
    makeDeck(stage,theme,night){
      const surface=window.AstraMaterials[theme.wood?'wood':'stone'];
      this.floor=new T.Mesh(deck(stage),new T.MeshStandardMaterial({
        color:linear(theme.indoor?0xf4dac6:theme.wood?0xf1d3bd:0xe0e7db),
        ...surface,roughness:theme.wood?.74:.82,metalness:.09,normalScale:new T.Vector2(.62,.62)
      }));
      this.floor.rotation.x=-Math.PI/2;this.floor.position.set(0,0,-2.1);
      this.floor.material.color.multiplyScalar(night?.75:.94);
      if(stage==='fire')Astra3D.blaze?.charDeck(this.floor.material,this.timeLight);
      this.floor.receiveShadow=true;
      this.scene.add(this.floor);
      this.makeMirror(theme);
    }
    // Solid footprints give the sea its shallows, light nets and foam line.
    sea(stage,sky,extra={}){
      const solids=this.level?this.level.surfaces.map(s=>[(s.x0+s.x1)/2,(s.z0+s.z1)/2,(s.x1-s.x0)/2,(s.z1-s.z0)/2]):[[0,-2.1,12.55,18.65]];
      const holes=!this.level&&(stage==='storm'||stage==='fire')?[[-4.115,-3.83,2.015,5.22]]:[];
      const m=AstraWater.material(this,{sky:sky.material,solids,holes,centre:[0,-4],lampTone:this.theme.lamp,...this.look.sea,...extra});
      m.uniforms.time=this.timeLight;
      return m;
    }
    setOverlay(show){
      if(!this.level)return;
      if(show&&!this.overlay){
        this.overlay=Astra3D.places.overlay(this);
        this.scene.add(this.overlay);
      }
      if(this.overlay)this.overlay.visible=show;
    }
    resetDressing(){
      for(const prop of this.loose){
        if(!prop.home)prop.home=prop.mesh.position.clone();
        prop.mesh.position.copy(prop.home);prop.mesh.rotation.set(0,0,0);
        prop.vx=prop.vz=prop.vy=prop.tilt=prop.angular=0;
      }
      this.tethers.forEach(t=>t.visible=true);this.released=0;
    }
    makeMirror(theme){
      const material=new T.ShaderMaterial({
        transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,
        uniforms:{reflection:{value:this.reflectTexture.texture},matrix:{value:this.reflectMatrix},
          shimmer:{value:0},strength:{value:theme.wood?.23:.39}},
        vertexShader:`uniform mat4 matrix;varying vec4 reflected;varying vec2 pos;
        void main(){vec4 p=modelMatrix*vec4(position,1.);reflected=matrix*p;pos=p.xz;gl_Position=projectionMatrix*viewMatrix*p;}`,
        fragmentShader:`uniform sampler2D reflection;uniform float shimmer,strength;varying vec4 reflected;varying vec2 pos;
        void main(){vec2 uv=reflected.xy/reflected.w;
        uv+=.0011*vec2(sin(pos.x*3.1+shimmer*.8+1.7*sin(pos.y*2.3)),cos(pos.y*2.7+shimmer*.6+1.4*sin(pos.x*1.9)));
        // A rough floor draws reflections out towards the viewer and softens them.
        vec3 c=vec3(0.);float sum=0.;
        for(int i=-4;i<=4;i++){
          float k=float(i),w=exp(-k*k*.11);vec2 at=uv+vec2(mod(k,2.)*.0022,k*.0068);
          vec3 s=texture2D(reflection,clamp(at,.002,.998)).rgb;
          c+=min(s,vec3(2.4))*w;sum+=w;
        }
        c/=sum;
        float puddle=.36+.53*smoothstep(.17,.7,.5+.25*sin(pos.x*1.9+pos.y)+.22*sin(pos.y*2.7-pos.x*1.8));
        gl_FragColor=vec4(c,strength*puddle*.78);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`
      });
      this.mirror=new T.Mesh(this.floor.geometry,material);
      this.mirror.position.copy(this.floor.position);this.mirror.position.y=.013;
      this.mirror.rotation.copy(this.floor.rotation);
      this.mirror.renderOrder=1;
      this.scene.add(this.mirror);
    }
    createWeather(theme,r){
      const count=theme.rain?420:theme.leaves?270:185;
      this.weather=new Float32Array(count*3);
      this.speeds=new Float32Array(count);
      for(let i=0;i<count;i++){
        this.weather[i*3]=(r()-.5)*56;
        this.weather[i*3+1]=r()*17;
        this.weather[i*3+2]=r()*57-32;
        this.speeds[i]=.55+r()*1.1;
      }
      const geometry=new T.BufferGeometry();
      geometry.setAttribute('position',new T.BufferAttribute(this.weather,3));
      const weatherMaterial=new T.ShaderMaterial({
        transparent:true, depthWrite:false,blending:theme.leaves?T.NormalBlending:T.AdditiveBlending,
        uniforms:{rain:{value:theme.rain||0},leaves:{value:theme.leaves||0},color:{value:new T.Color(theme.leaves?0xe4684a:theme.glow)}},
        vertexShader:`uniform float rain,leaves; varying float depth;
        void main(){vec4 q=modelViewMatrix*vec4(position,1.);depth=-q.z;gl_Position=projectionMatrix*q;
        gl_PointSize=clamp((rain>.1?320.:leaves>.1?145.:112.)/max(depth,1.),1.8,rain>.1?21.:10.);}`,
        fragmentShader:`uniform vec3 color;uniform float rain,leaves;varying float depth;
        void main(){vec2 p=gl_PointCoord-.5;float a;
        if(rain>.1) a=max(0.,1.-abs(p.x+p.y*.25)*8.)*max(0.,1.-abs(p.y)*2.)*.31;
        else if(leaves>.1) a=smoothstep(.48,.22,length(p*vec2(1.3,1.)))*.83;
        else a=pow(max(0.,1.-length(p)*2.),2.)*.74;
        gl_FragColor=vec4(color,a*smoothstep(.1,3.,depth)*(1.-smoothstep(35.,72.,depth)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`
      });
      this.weatherPoints=new T.Points(geometry,weatherMaterial);
      this.weatherPoints.frustumCulled=false;
      this.scene.add(this.weatherPoints);
    }
    size(force=false) {
      const canvas=this.renderer.domElement;
      if(!canvas?.clientWidth||!canvas.clientHeight)return;
      const width=canvas.clientWidth,height=canvas.clientHeight,aspect=width/height;
      const factor=Math.min((window.devicePixelRatio||1)*this.scale,this.maxWidth/width,this.maxHeight/height);
      const w=Math.max(1,Math.round(width*factor)),h=Math.max(1,Math.round(height*factor));
      if(force||canvas.width!==w||canvas.height!==h){
        this.renderer.setSize(w,h,false);
        this.reflectNeeded=true;
        this.shore?.invalidate();
      }
      if(this.camera.aspect!==aspect)for(const camera of [this.camera,this.reflectCamera]){
        camera.aspect=aspect;camera.updateProjectionMatrix();
      }
    }
    impact(dx,dz,weight){
      if(this.reduced)return;
      this.kickVelocity.addScaledVector(v(dx,.25,dz),weight*(this.shakeScale??1));
      this.kickVelocity.clampLength(0,2.8);
    }
    shotDistance(start,end){
      const dir=end.clone().sub(start),length=dir.length();
      if(length<1e-7)return Infinity;
      let solid=this.space.trace(start,end);
      if(this.kitchen)solid=this.kitchen.viewHit(start,end,0,solid);
      const limit=solid?solid.t*length:Infinity;
      if(this.level)return limit;
      const ray=new T.Raycaster(start,dir.normalize(),0,length);
      const bounds=new T.Box3().setFromPoints([start,end]);
      const hits=[];
      for(const {box,surface} of this.shotSurfaces){
        if(bounds.intersectsBox(box)&&ray.ray.intersectsBox(box))surface.raycast(ray,hits);
      }
      this.dressing.updateMatrixWorld(true);
      ray.intersectObjects(this.dressing.children,true,hits);
      return Math.min(limit,hits.length?hits[0].distance:Infinity);
    }
    boomHit(from,to,r=.20){
      // Sweep the camera near plane against Chapter I slabs and oriented props.
      let hit=this.space.trace(from,to,r);
      if(this.kitchen)hit=this.kitchen.viewHit(from,to,r,hit);
      if(this.level)return hit;
      const d=to.clone().sub(from),len=d.length();
      if(len<1e-7)return hit;
      const accept=(t,id)=>{if(t>=0&&t<=1&&(!hit||t<hit.t))hit={t,id};};
      // The legacy movement posts have a finite top. A high boom clears a barrel.
      for(const o of this.obstacles){
        const x=from.x-o.x,z=from.z-o.z,radius=o.radius+r;
        const a=d.x*d.x+d.z*d.z,b=x*d.x+z*d.z,c=x*x+z*z-radius*radius;
        const disc=b*b-a*c;
        if(disc<0||a<1e-9)continue;
        const u=Math.sqrt(disc),span=[Math.max(0,(-b-u)/a),Math.min(1,(-b+u)/a)];
        if(span[0]<=span[1]&&interval(span,from.y,d.y,-r,(o.height??1.46)+r))accept(span[0],'post');
      }
      // Tall scenery in the original layouts also has rendered mesh surfaces.
      const ray=new T.Raycaster(from,d.divideScalar(len),0,len+r),hits=[];
      for(const {box,surface} of this.cameraSolids){
        if(ray.ray.intersectsBox(box))surface.raycast(ray,hits);
      }
      for(const h of hits)accept(Math.max(0,h.distance-r)/len,'scenery');
      return hit;
    }
    clipView(hero){
      // Linear interpolation can cut a corner. Project back to free space,
      // without touching spring state or advancing the simulation a second time.
      const c=this.camera,pivot=v(hero.x,hero.y+1.55,hero.z);
      const hit=this.boomHit(pivot,c.position);
      if(hit)c.position.lerp(pivot,1-Math.max(0,hit.t-.006));
      const direction=v(0,0,-1).applyQuaternion(c.quaternion);
      c.lookAt(direction.add(c.position));
    }
    follow(hero,yaw,pitch,dt,shake=0,mode='travel',shoulder=1){
      const snap=this.snap,combat=mode==='lock'||mode==='combat',aiming=mode==='aim';
      const track=(old,target,rate)=>snap?target:damp(old,target,rate,dt);
      const ground=this.space.support(hero.x,hero.z)?.y??hero.y;
      this.rigY=track(this.rigY,ground,16);
      const keepsake=mode==='keepsake';
      // Frame opposing hands on opposite sides of Arun's shoulder. Only
      // approach the palm after surrender, never drive the orbit in combat.
      const palm=mode==='surrender'&&!this.reduced;
      // Port chooses the side. Centre the lens between the two siblings.
      const pair=mode==='reunion';
      const turnIn=!!this.hall&&(combat||mode==='surrender');
      const lateral=palm?1.27:turnIn?2.04:keepsake?.28:combat?.74:aiming?.94:1;
      const lengthTarget=pair?2.62:palm?.79:turnIn?3.04+pitch*1.28:keepsake?1.95:mode==='channel'?1.47:3.56+pitch*1.28+(combat?.86:aiming?-.58:0);
      this.side=track(this.side,pair?this.pairSide:shoulder*lateral,pair?4:palm?2.95:14);
      this.range=track(this.range,lengthTarget,pair?4:palm?2.6:10);
      this.viewPitch=track(this.viewPitch,pair?-.07:palm?-.054:keepsake?.048:pitch,pair?4:palm?2.6:keepsake?6:26);
      // Soft lock already limits yaw at the input layer. Manual turns settle here.
      if(snap||mode==='lock')this.viewYaw=yaw;
      else this.viewYaw+=Math.atan2(Math.sin(yaw-this.viewYaw),Math.cos(yaw-this.viewYaw))*(1-Math.exp(-27*dt));
      const right=v(Math.cos(this.viewYaw),0,-Math.sin(this.viewYaw));
      const ahead=v(right.z,0,-right.x);
      const lift=hero.y-ground,base=this.rigY;
      const pivot=v(hero.x,hero.y+1.55,hero.z);
      const desired=v(hero.x,base+1.85+this.viewPitch*3.14+lift*.61,hero.z)
        .addScaledVector(ahead,-this.range).addScaledVector(right,this.side);
      if(this.theme.indoor)desired.y=Math.min(5.9,desired.y);
      this.rigClock=snap?0:this.rigClock+dt;
      if(!this.reduced)desired.y+=Math.sin(this.rigClock*53)*shake*.047*(this.shakeScale??1);
      const length=pivot.distanceTo(desired);
      this.contact=this.boomHit(pivot,desired);
      const limit=this.contact?Math.max(0,this.contact.t*length-.035):length;
      if(snap||limit<this.boom){
        this.boom=limit;this.hold=this.contact ? .065 : 0;
      }else if(this.hold>0)this.hold-=dt;
      else if(!this.contact||limit-this.boom>.045)this.boom=damp(this.boom,limit,6.5,dt);
      const camera=this.camera,fraction=length>1e-6?Math.min(1,this.boom/length):0;
      // Reserve space for a trailing boot and a raised weapon in close combat.
      // Lens choice follows the stance, independent of speed and wall contact.
      const zoom=track(camera.zoom,palm?1.13:(combat||turnIn) ? .82 : 1,palm?2.6:9);
      if(Math.abs(camera.zoom-zoom)>1e-5||snap){
        for(const lens of [camera,this.reflectCamera]){lens.zoom=zoom;lens.updateProjectionMatrix();}
      }
      camera.position.lerpVectors(pivot,desired,fraction);
      const aimY=track(this.aimY,pair?1.27:palm?.96:turnIn?1.02:mode==='channel'?-1.36:aiming?1.57:combat?1.21:1.40,pair?4:palm?3:13);
      this.aimY=aimY;
      this.camTarget.set(hero.x,base+aimY+lift*.53,hero.z)
        .addScaledVector(ahead,1.96*fraction).addScaledVector(right,this.side*(pair?1:palm?0:turnIn?.12:.57)*fraction);
      if(this.reduced||snap){this.kick.set(0,0,0);this.kickVelocity.set(0,0,0);}
      else{
        this.kickVelocity.addScaledVector(this.kick,-115*dt).multiplyScalar(Math.exp(-12*dt));
        this.kick.addScaledVector(this.kickVelocity,dt);
      }
      this.camTarget.add(this.kick);
      // Keep boot contact within the lower frame when a wall shortens the boom.
      const distance=(p)=>Math.hypot(p.x-camera.position.x,p.z-camera.position.z);
      const down=Math.atan2(camera.position.y-hero.y,distance(hero))-camera.fov*Math.PI/432;
      if(down>0&&!keepsake&&!palm&&!pair)this.camTarget.y=Math.min(this.camTarget.y,camera.position.y-distance(this.camTarget)*Math.tan(down));
      camera.lookAt(this.camTarget);
      this.snap=false;
    }
    drawMain(){
      if(this.display)AstraDisplay.render(this);
      else this.renderer.render(this.scene,this.camera);
      this.retire();
    }
    draw(dt,hero) {
      if(hero)this.focusFeet.value.copy(hero);
      this.size();
      this.time+=dt;
      this.timeLight.value=this.time;
      this.renderer.toneMappingExposure=this.exposure;
      window.Astra3D.places.breeze.value=this.reduced?0:this.time;
      // Low refreshes shadows every other frame, so its leaf shade stays still.
      window.Astra3D.places.shade.value=this.reduced||this.slowShadows?0:this.time;
      this.kitchen?.update(this.time);
      this.hall?.update(this.reduced?0:this.time);
      this.summit?.update(this.reduced?0:this.time);
      this.blaze?.update(this.time);
      window.Astra3D.cast?.tick(this);
      if(this.moored){
        this.moored.rotation.z=.032*Math.sin(this.time*1.6);
        this.moored.position.y=-.59+.055*Math.sin(this.time*1.9);
        this.moored.position.z=-3.95-this.released;
      }
      this.glowMaterial.uniforms.time.value=this.time;
      if(this.shore){
        this.weatherPoints.visible=false;
        this.shore.draw(dt);
        this.renderer.shadowMap.autoUpdate=!this.slowShadows||!this.keyLight.shadow.map||this.reflectionFrame%2===0;
        this.drawMain();
        window.Astra3D.cast?.rest(this);
        this.reflectionFrame++;
        return;
      }
      if(this.mirror)this.mirror.material.uniforms.shimmer.value=this.time;
      if(!this.reduced){
        for(let i=0;i<this.speeds.length;i++){
          const j=i*3,s=this.speeds[i];
          this.weather[j]+=dt*s*(this.theme.rain?2.33:.48);
          this.weather[j+1]-=dt*s*(this.theme.rain?11.3:this.theme.leaves?.68:-.19);
          if(this.weather[j]>28)this.weather[j]=-28;
          if(this.weather[j+1]<.1)this.weather[j+1]=17;
          if(this.weather[j+1]>18)this.weather[j+1]=.15;
        }
        this.weatherPoints.geometry.attributes.position.needsUpdate=true;
      }
      for(const halo of this.glows) halo.quaternion.copy(this.camera.quaternion);
      const reflections=!!this.mirror&&(this.reflections==='original'||this.reflections==='mirror');
      if((this.reflectionFrame++%3===0 || this.reflectNeeded) && reflections){
        const camera=this.reflectCamera;
        const cp=this.camera.position;
        camera.position.set(cp.x,-cp.y,cp.z);
        camera.up.set(0,-1,0);
        camera.lookAt(this.camTarget.x,-this.camTarget.y,this.camTarget.z);
        camera.updateMatrixWorld();
        this.reflectMatrix.set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1)
          .multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse);
        this.mirror.visible=false;
        this.weatherPoints.visible=false;
        this.renderer.shadowMap.autoUpdate=false;
        this.renderer.setRenderTarget(this.reflectTexture);
        this.renderer.render(this.scene,camera);
        this.renderer.setRenderTarget(null);
        this.renderer.shadowMap.autoUpdate=true;
        this.weatherPoints.visible=true;
        this.reflectNeeded=false;
      }
      if(this.mirror)this.mirror.visible=reflections;
      this.weatherPoints.visible=!this.level;
      this.renderer.shadowMap.autoUpdate=!this.slowShadows||!this.keyLight.shadow.map||this.reflectionFrame%2===1;
      this.drawMain();
      window.Astra3D.cast?.rest(this);
    }
  }

  function sword(hand, mode, palette) {
    const g=joint(hand,0,-.075,0);
    const cast=window.Astra3D.cast;
    const iron=cast?cast.metal(mode==='oni'?0x59422e:0xa4b6be,.30):mat(mode==='oni'?0x59422e:0xa4b6be,.58,.29);
    const gold=cast?cast.metal(palette.gold,.27):mat(palette.gold,.54,.35);
    const grip=mat(palette.dark,.26,.68);
    if(mode==='ring'){
      mesh(g,'ring',gold,0,-.08,-.1,.46,.46,.64,Math.PI*.38,-.1,0);
      mesh(g,'ring',mat(0xffda84,.37,.32,.2),0,-.08,-.1,.382,.382,.24,Math.PI*.38,-.1,0);
    } else if(mode==='bow'){
      for(let n=0;n<12;n++){
        const a=n/12,b=(n+1)/12;
        const pos=t=>v(0,-.62+t*1.49,-Math.sin(Math.PI*t)*.31+.08);
        beam(g,pos(a),pos(b),n%4===0?.043:.033,n%3?gold:grip,'cylinder');
      }
      beam(g,v(0,-.62,.08),v(0,.87,.08),.012,mat(0xd6c7a0),'cylinder');
    } else if(mode==='oni'){
      mesh(g,'cylinder',grip,0,.05,0,.113,.76,.111);
      mesh(g,'taper',iron,0,.73,0,.42,1.05,.43,0,0,Math.PI);
      for(let i=0;i<16;i++){
        const a=(i%4)*Math.PI/2;
        mesh(g,'taper',gold,Math.cos(a)*.204,.38+(i>>2)*.23,Math.sin(a)*.204,.15,.24,.13,Math.PI/2,a,0);
      }
    } else {
      const pole=mode==='naginata';
      mesh(g,'cylinder',grip,0,pole?.15:.04,0,pole?.058:.082,pole?1.16:.27,pole?.057:.076);
      mesh(g,'cylinder',gold,0,pole?.71:.19,0,pole?.11:.155,pole?.053:.018,pole?.12:.155);
      // Half widths in metres: a real blade is narrow, with a ridge and a tempered edge.
      const spine=pole?[[.72,.030,0],[.85,.036,.004],[1.11,.045,.040],[1.29,.034,.096],[1.38,.002,.116]]:
        [[.199,.0215,0],[.46,.0205,.005],[.77,.0195,.020],[1.08,.0175,.042],[1.175,.0165,.055],[1.215,.011,.068],[1.26,.0015,.084]];
      const slim=pole?.55:.36;
      const pos=[],col=[],ix=[];
      const hues=[0x59636b,0x6f7a81,0xd4d6d0,0x6f7a81,0x59636b].map(n=>linear(n));
      for(let j=0;j<spine.length;j++){
        const [y,w,x]=spine[j];
        for(const [k,[off,depth]] of [[-1,0],[-.73,.020],[1,0],[-.73,-.020],[-1,0]].entries()){
          pos.push(x+off*w,y,depth*slim);col.push(hues[k].r,hues[k].g,hues[k].b);
          if(j&&k){const i=j*5+k;ix.push(i-6,i-5,i,i-6,i,i-1);}
        }
      }
      const blade=new T.BufferGeometry();blade.setAttribute('position',new T.Float32BufferAttribute(pos,3));
      blade.setAttribute('color',new T.Float32BufferAttribute(col,3));blade.setIndex(ix);blade.computeVertexNormals();
      const steel=cast?cast.steel():new T.MeshStandardMaterial({vertexColors:true,metalness:.39,roughness:.24,side:T.DoubleSide});
      mesh(g,blade,steel,0,0,0,1,1,1);
      if(!pole)for(let j=0;j<5;j++)mesh(g,'cylinder',gold,0,-.084+j*.052,0,.086,.014,.078);
    }
    return g;
  }

  function symbol(world, color=0xf6c271, mode='marker'){
    const g=joint(world.dynamic,0,0,0);
    const m=mat(color,.28,.38,.86);
    const core=mesh(g,mode==='clasp'?'ring':'shard',m,0,.9,0,.47,.58,.42,
      mode==='clasp'?0:.15,0,mode==='clasp'?0:Math.PI/4);
    const stand=mesh(g,'ring',m,0,.032,0,.95,.95,.13,Math.PI/2);
    if(mode==='clasp'){
      mesh(g,'box',mat(0x3b3c49),0,.59,0,.26,.4,.19);
      mesh(g,'box',m,0,.6,.106,.12,.24,.037);
    }
    if(mode==='rope'){
      mesh(g,'cylinder',mat(0x594031),0,.53,0,.48,1.15,.48);
      for(let i=0;i<4;i++)mesh(g,'ring',mat(0xa76b4b),0,.71+i*.09,0,.56,.54,.51,Math.PI/2,.09);
    }
    return {root:g,core,stand};
  }
  window.Astra3D = { World, weapon:sword, symbol, T, v, mesh, mat, clamp, damp, rng, batch, glint };
})();
