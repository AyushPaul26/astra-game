// One sea for every shore: scrolling ripple maps, Fresnel sky and lamp
// reflections, depth colour, foam along solid edges and light nets in the shallows.
(() => {
  'use strict';
  const T=window.THREE;
  if(!T)return;
  const LAMPS=8,SPAN=72,CELLS=192;
  let ripple=null;
  // A tiling normal map from whole-number waves, so it repeats without a seam.
  function ripples(){
    if(ripple)return ripple;
    const n=128,data=new Uint8Array(n*n*4),waves=[];
    let seed=4127;
    const rand=()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
    for(let i=0;i<26;i++){
      const k=1+Math.floor(rand()*rand()*13),a=rand()*Math.PI*2;
      const x=Math.round(k*Math.cos(a)),y=Math.round(k*Math.sin(a));
      if(x||y)waves.push([x,y,rand()*Math.PI*2,1/Math.pow(Math.hypot(x,y),.62)]);
    }
    const sum=waves.reduce((s,w)=>s+w[3],0),turn=Math.PI*2/n;
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){
      let dx=0,dy=0;
      // A sharpened crest reads as wind chop rather than a smooth swell.
      for(const [x,y,phase,size] of waves){
        const s=Math.cos((x*i+y*j)*turn+phase),l=Math.hypot(x,y),slope=size*s*(1+.45*Math.abs(s));
        dx+=slope*x/l;dy+=slope*y/l;
      }
      const o=(j*n+i)*4,v=q=>Math.max(0,Math.min(255,Math.round(127.5+127.5*q*3.4/sum)));
      data[o]=v(dx);data[o+1]=v(dy);data[o+2]=255;data[o+3]=255;
    }
    ripple=new T.DataTexture(data,n,n,T.RGBAFormat);
    ripple.wrapS=ripple.wrapT=T.RepeatWrapping;ripple.minFilter=T.LinearMipmapLinearFilter;ripple.magFilter=T.LinearFilter;
    ripple.generateMipmaps=true;ripple.anisotropy=4;ripple.needsUpdate=true;
    return ripple;
  }
  // Distance from every water cell to the nearest solid edge, up to eight metres.
  function shoreline(solids,holes,[cx,cz]){
    const data=new Uint8Array(CELLS*CELLS*4);
    const box=(x,z,b)=>{const dx=Math.abs(x-b[0])-b[2],dz=Math.abs(z-b[1])-b[3];
      return Math.hypot(Math.max(dx,0),Math.max(dz,0))+Math.min(Math.max(dx,dz),0);};
    for(let j=0;j<CELLS;j++)for(let i=0;i<CELLS;i++){
      const x=cx+((i+.5)/CELLS-.5)*SPAN,z=cz+((j+.5)/CELLS-.5)*SPAN;
      let d=8;
      for(const b of solids)d=Math.min(d,box(x,z,b));
      for(const b of holes)d=Math.max(d,-box(x,z,b));
      const o=(j*CELLS+i)*4;data[o]=data[o+1]=data[o+2]=Math.max(0,Math.min(255,d/8*255));data[o+3]=255;
    }
    const map=new T.DataTexture(data,CELLS,CELLS,T.RGBAFormat);
    map.minFilter=map.magFilter=T.LinearFilter;map.needsUpdate=true;
    return map;
  }
  // F1 distance field on a jittered grid. Shared by the sea bed and the market.
  const caustic=`
    vec2 netHash(vec2 p){p=vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3)));return fract(sin(p)*43758.5453);}
    float netCell(vec2 p,float t){
      vec2 i=floor(p),f=fract(p);float a=8.,b=8.;
      for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
        vec2 g=vec2(float(x),float(y)),o=.5+.42*sin(t+6.2831*netHash(i+g));
        float d=length(g+o-f);
        if(d<a){b=a;a=d;}else if(d<b)b=d;
      }
      return b-a;
    }
    float lightNet(vec2 p,float t){
      // The bent lookup keeps edges flowing instead of looking like tiles.
      p+=.17*vec2(sin(p.y*2.1+t*.7),cos(p.x*1.9-t*.6));
      float e=1.-smoothstep(0.,.17,netCell(p,t));
      float f=1.-smoothstep(0.,.13,netCell(p*1.73+4.1,t*1.21));
      return e*e*.72+f*f*.42;
    }`;
  function material(world,{sky,solids=[],holes=[],centre=[0,0],lamps=[],lampTone=0xffa050,deep=0x0a2730,shallow=0x2f6d66,
    chop=1,foam=1,light=1,glitter=1,mirror=null}){
    const lights=lamps.slice().sort((a,b)=>Math.hypot(a.x,a.z)-Math.hypot(b.x,b.z)).slice(0,LAMPS);
    const spots=Array.from({length:LAMPS},(_,i)=>lights[i]?new T.Vector4(lights[i].x,lights[i].y,lights[i].z,1):new T.Vector4());
    const s=sky.uniforms,uniforms={...T.UniformsUtils.clone(T.UniformsLib.fog),time:{value:0},ripple:{value:ripples()},
      shore:{value:shoreline(solids,holes,centre)},centre:{value:new T.Vector2(...centre)},
      topColor:s.topColor,horizon:s.horizon,sunlight:s.sunlight,sunDir:s.sunDir,
      deep:{value:new T.Color(deep)},shallow:{value:new T.Color(shallow)},lampTone:{value:new T.Color(lampTone)},
      lamps:{value:spots},chop:{value:chop},foam:{value:foam},light:{value:light},glitter:{value:glitter},lampPower:{value:1},
      fine:{value:world.quality==='performance'?0:1},
      mirror:{value:mirror?.map??null},mirrorMatrix:{value:mirror?.matrix??new T.Matrix4()},mirrorAmount:mirror?.amount??{value:0}};
    const m=new T.ShaderMaterial({uniforms,fog:true,defines:mirror?{MIRROR:''}:{},
      vertexShader:`varying vec3 at;varying vec4 held;uniform mat4 mirrorMatrix;
      #include <fog_pars_vertex>
      void main(){
        vec4 here=modelMatrix*vec4(position,1.);at=here.xyz;held=mirrorMatrix*here;
        vec4 mvPosition=viewMatrix*here;gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
      fragmentShader:`varying vec3 at;varying vec4 held;
      uniform sampler2D ripple,shore,mirror;uniform vec2 centre;
      uniform vec3 topColor,horizon,sunlight,sunDir,deep,shallow,lampTone;uniform vec4 lamps[${LAMPS}];
      uniform float time,chop,foam,light,glitter,fine,mirrorAmount,lampPower;
      #include <fog_pars_fragment>
      ${caustic}
      void main(){
        vec2 p=at.xz;vec3 away=cameraPosition-at;float far=length(away);vec3 view=away/far;
        vec2 a=texture2D(ripple,p*.13+vec2(.021,.013)*time).xy*2.-1.;
        vec2 b=texture2D(ripple,vec2(p.y,-p.x)*.31+vec2(-.034,.027)*time).xy*2.-1.;
        vec2 swell=texture2D(ripple,p*.027+vec2(.006,-.004)*time).xy*2.-1.;
        vec2 slope=(a*.42+vec2(-b.y,b.x)*.30+swell*.36)*chop/(1.+.020*far);
        vec3 n=normalize(vec3(-slope.x,1.,-slope.y));
        float facing=max(dot(n,view),0.),fresnel=.02+.98*pow(1.-facing,5.);
        // Long grazing views average many wave faces, so they never turn to a full mirror.
        fresnel=min(fresnel,.78);
        vec3 r=reflect(-view,n);r.y=abs(r.y)+.012;r=normalize(r);
        float s=max(dot(r,sunDir),0.);
        vec3 sky=mix(horizon,topColor,pow(clamp(r.y*2.1,0.,1.),.55))+sunlight*(.42*pow(s,14.)+glitter*(1.6*pow(s,90.)+15.*pow(s,900.)));
        #ifdef MIRROR
          vec2 uv=held.xy/max(.001,held.w)+slope*vec2(.045,.085);
          vec4 seen=texture2D(mirror,clamp(uv,.002,.998));
          sky=mix(sky,seen.rgb,clamp(seen.a,0.,1.)*mirrorAmount*.9);
        #endif
        vec2 cell=(p-centre)/${SPAN}.+.5;
        float edge=texture2D(shore,cell).r*8.;
        if(cell.x<0.||cell.y<0.||cell.x>1.||cell.y>1.)edge=8.;
        // Light falls off through the water column: red first, then green.
        float depth=.22+.62*edge;
        vec3 clear=exp(-depth*vec3(1.05,.42,.34)*(1.+.7*(1.-facing)));
        float day=light*(.30+1.15*dot(horizon,vec3(.25,.55,.2)));
        vec3 body=mix(deep,shallow,clear)*day*(1.+.9*slope.x+.6*swell.y);
        if(fine>.5&&edge<3.2)body+=shallow*lightNet(p*1.25+slope*.7,time*.9)*clear.g*day*.8*smoothstep(3.2,.4,edge);
        vec3 glow=vec3(0.);
        for(int i=0;i<${LAMPS};i++){
          if(lamps[i].w<=0.)continue;
          vec3 to=lamps[i].xyz-at;float d=length(to);
          // Ripples smear a lamp towards the viewer far more than sideways.
          vec3 u=normalize(vec3(r.x,r.y*.30,r.z)),v=normalize(vec3(to.x,to.y*.30,to.z));
          glow+=lampTone*lamps[i].w*(2.6*pow(max(dot(u,v),0.),420.)+.22*pow(max(dot(u,v),0.),46.))/(1.+.010*d*d);
        }
        vec3 c=mix(body,sky,fresnel)+glow*lampPower*(.22+.78*fresnel);
        float broken=.5+.5*(a.x*.9+b.y*1.1);
        float wash=edge+.16*sin(time*.85+p.x*.7+p.y*.55)+.30*(broken-.5);
        float lace=(1.-smoothstep(.06,.34,wash))*smoothstep(.22,.62,broken+.25*(1.-smoothstep(0.,.2,wash)));
        lace+=.42*(1.-smoothstep(.0,.07,abs(wash-.62-.12*sin(time*.6+p.y*.4))))*smoothstep(.45,.8,broken);
        float crest=smoothstep(.62,.95,length(slope)*1.25)*.10*fine;
        c=mix(c,mix(horizon,vec3(.62,.72,.76),.55)*(day*.62+.015),clamp((lace+crest)*foam,0.,.72));
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`});
    m.userData.dry=true;
    return m;
  }
  window.AstraWater={material,ripples,caustic,shoreline};
})();
