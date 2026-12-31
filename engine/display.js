// Legacy save names retain their original pixel budgets.
(() => {
  'use strict';
  const tiers={
    performance:{title:'Low',scale:.6,shadow:'economy',reflections:'off',texture:'full'},
    balanced:{title:'Medium',scale:.8,shadow:'standard',reflections:'local',texture:'full',post:'glow'},
    native:{title:'High',scale:1,shadow:'fine',reflections:'original',texture:'full',ao:'on',post:'glow'},
    ultra:{title:'Ultra',scale:1,shadow:'ultra',reflections:'mirror',texture:'sharp',ao:'on',post:'detail'}
  };
  const defaults={aa:'hardware',ao:'off',post:'off',particles:'full',vegetation:'full'};
  function resolve(s,software=false){
    const options=s.display||{},custom=s.quality==='custom';
    const requested=custom?options.base:s.quality;
    const quality=Object.hasOwn(tiers,requested)?requested:
      requested==='high'?'native':requested==='low'||software?'performance':'balanced';
    const plan={...defaults,...tiers[quality]};
    if(custom)for(const id of ['aa','ao','post','shadow','texture','vegetation','particles'])
      if(options[id])plan[id]=options[id];
    const scale=Number(s.renderScale);
    if(scale>=.5&&scale<=1)plan.scale=scale;
    if(s.waterReflection===false)plan.reflections='off';
    else if(['off','local','mirror'].includes(s.reflections))plan.reflections=s.reflections;
    return {...plan,quality,fov:options.fov??(s.cameraWide?61:54),shake:s.motion?0:(options.shake??1),
      fps:options.fps??0,shadowSize:({economy:512,standard:1024,fine:2048,ultra:4096})[plan.shadow],
      shadowSoft:({economy:.4,standard:1,fine:1.25,ultra:1.7})[plan.shadow]};
  }
  // Keep original images for lossless switching and preserve each texture's colour space.
  const originals=new WeakMap(),deferred=new WeakMap();
  function texture(tex,level,max){
    if(!tex.image?.width){deferred.set(tex,{level,max});return;}
    deferred.delete(tex);
    let source=originals.get(tex);
    if(!source){source={image:tex.image};originals.set(tex,source);}
    const half=level==='compact';
    if(half&&!source.small){
      const c=document.createElement('canvas');
      c.width=Math.max(1,source.image.width>>1);c.height=Math.max(1,source.image.height>>1);
      c.getContext('2d').drawImage(source.image,0,0,c.width,c.height);
      source.small=c;
    }
    const image=half?source.small:source.image;
    const filter=Math.min(max||1,half?1:level==='sharp'?8:4);
    if(tex.image===image&&tex.anisotropy===filter)return;
    tex.image=image;tex.anisotropy=filter;tex.needsUpdate=true;
  }
  function detail(w){
    const cfg=w.display;
    if(!cfg)return;
    const max=w.renderer.capabilities?.getMaxAnisotropy?.()||1;
    for(const set of Object.values(window.AstraMaterials||{}))
      for(const tex of Object.values(set))if(tex?.isTexture)texture(tex,cfg.texture,max);
    if(!w.scene)return;
    w.scene.traverse(o=>{
      if(!o.material?.userData?.canopy)return;
      const count=o.geometry.index.count;
      o.geometry.setDrawRange(0,Math.floor(count*(cfg.vegetation==='sparse'?.5:1)/6)*6);
    });
    const weather=w.weatherPoints?.geometry;
    if(weather)weather.setDrawRange(0,Math.floor(weather.attributes.position.count*(cfg.particles==='light'?.5:1)));
  }

  // The scene is drawn in linear light to a half-float target. One composite
  // then adds contact shade, sun and moon shafts and bloom, applies the AgX
  // curve at the area's exposure, and grades the result.
  // Each chapter's mood: shadow tint, light tint, saturation, contrast, corner
  // shade, bloom. Kept slight so warning colours read the same in every chapter.
  const moods={
    storm:[[.90,.99,1.10],[1.02,1.0,.99],1.20,.54,.20,.55],
    dusk:[[1.0,.96,1.02],[1.04,1.0,.94],1.24,.52,.16,.50],
    night:[[.90,.98,1.12],[1.04,1.0,.95],1.22,.54,.22,.62],
    fire:[[.98,.93,1.0],[1.05,.99,.92],1.22,.56,.24,.55],
    market:[[.92,1.02,1.03],[1.05,1.01,.92],1.20,.52,.18,.55],
    hall:[[.93,.97,1.08],[1.05,1.0,.92],1.20,.52,.20,.60],
    river:[[.90,1.0,1.10],[1.04,1.0,.94],1.20,.54,.20,.62],
    bell:[[.98,.94,1.07],[1.06,.99,.93],1.24,.54,.21,.58]
  };
  const flat='varying vec2 at;void main(){at=uv;gl_Position=vec4(position.xy,0.,1.);}';
  // Contact shade and shafts share one half-size pass over the depth buffer.
  const airShader=`
    varying vec2 at;
    uniform highp sampler2D depthMap;uniform highp sampler2DShadow sunMap;
    uniform mat4 sunMatrix,eyeMatrix;uniform vec2 lens,px;uniform vec3 sunDir,air;
    uniform float nearClip,farClip,useAO,useAir,floorY;
    float eyeZ(vec2 uv){float z=texture2D(depthMap,uv).r;return nearClip*farClip/(farClip-z*(farClip-nearClip));}
    vec3 eyeAt(vec2 uv){float z=eyeZ(uv);return vec3((uv*2.-1.)*lens*z,-z);}
    float grain(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
    void main(){
      vec3 p=eyeAt(at);float z=-p.z,noise=grain(gl_FragCoord.xy),shade=1.,shaft=0.;
      if(useAO>.5&&z<42.){
        vec3 r=eyeAt(at+vec2(px.x,0.))-p,l=p-eyeAt(at-vec2(px.x,0.)),u=eyeAt(at+vec2(0.,px.y))-p,d=p-eyeAt(at-vec2(0.,px.y));
        vec3 n=normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(u.z)<abs(d.z)?u:d));
        float reach=clamp(.62/(z*lens.y*2.*px.y),3.,64.),sum=0.;
        for(int i=0;i<AO_TAPS;i++){
          float a=2.39996323*float(i)+6.2831853*noise,k=(float(i)+.5)/float(AO_TAPS);
          vec3 v=eyeAt(at+vec2(cos(a),sin(a))*px*reach*k)-p;float q=dot(v,v);
          sum+=max(0.,dot(v,n)/sqrt(q+1e-5)-.10)*max(0.,1.-q/.62);
        }
        shade=clamp(1.-1.75*sum/float(AO_TAPS),0.,1.);
        shade=mix(shade,1.,smoothstep(22.,42.,z));
      }
      if(useAir>.5){
        vec3 ray=(eyeMatrix*vec4((at*2.-1.)*lens,-1.,0.)).xyz;
        float span=min(z,46.),step=span/float(AIR_STEPS),clear=1.,g=air.z;
        for(int i=0;i<AIR_STEPS;i++){
          vec3 q=cameraPosition+ray*step*(float(i)+noise);
          vec3 s=(sunMatrix*vec4(q,1.)).xyz;
          float lit=1.;
          if(s.x>0.&&s.x<1.&&s.y>0.&&s.y<1.&&s.z<1.)lit=texture(sunMap,vec3(s.xy,s.z-.0012));
          float haze=air.y*exp(-.13*max(0.,q.y-floorY))*step*length(ray);
          shaft+=lit*haze*clear;clear*=1.-min(.9,haze);
        }
        float c=dot(normalize(ray),sunDir);
        shaft*=air.x*(.22+.78*(1.-g*g)/pow(1.+g*g-2.*g*c,1.5)*.30);
      }
      gl_FragColor=vec4(shaft,shade,min(z,240.),1.);
    }`;
  // Four by four covers the whole noise tile. Depth keeps edges apart.
  const smoothShader=`varying vec2 at;uniform sampler2D map;uniform vec2 px;
    void main(){
      vec4 mid=texture2D(map,at);vec2 sum=vec2(0.);float weight=0.;
      for(int y=-2;y<2;y++)for(int x=-2;x<2;x++){
        vec4 s=texture2D(map,at+(vec2(float(x),float(y))+.5)*px);
        float w=1./(.02+abs(s.b-mid.b)/max(.4,mid.b*.05));sum+=s.rg*w;weight+=w;
      }
      gl_FragColor=vec4(sum/weight,mid.b,1.);
    }`;
  const fragment=`
    varying vec2 at;
    uniform sampler2D sceneColor,glowMap,airMap;uniform highp sampler2D sceneDepth;
    uniform vec2 pixel,airPixel;uniform vec3 shadeTint,lightTint,airTone;uniform vec4 look;
    uniform float useGlow,useAA,useDepth,detailGain,nearClip,farClip;
    float lum(vec3 c){return dot(c,vec3(.299,.587,.114));}
    vec3 shown(vec3 c){return sqrt(c/(1.+c));}
    vec4 airAt(vec2 uv){
      float z=texture2D(sceneDepth,uv).r;z=min(240.,nearClip*farClip/(farClip-z*(farClip-nearClip)));
      vec2 q=uv/airPixel-.5,f=fract(q),b=(floor(q)+.5)*airPixel;vec4 sum=vec4(0.);float weight=0.;
      for(int i=0;i<4;i++){
        vec2 o=vec2(mod(float(i),2.),floor(float(i)*.5));vec4 s=texture2D(airMap,b+o*airPixel);
        float w=(.02+mix(1.-f.x,f.x,o.x)*mix(1.-f.y,f.y,o.y))/(.01+abs(s.b-z)/max(.4,z*.05));sum+=s*w;weight+=w;
      }
      return sum/weight;
    }
    void main(){
      vec3 c=texture2D(sceneColor,at).rgb;
      if(useAA+detailGain>0.){
        vec3 hn=texture2D(sceneColor,at+vec2(0.,pixel.y)).rgb,hs=texture2D(sceneColor,at-vec2(0.,pixel.y)).rgb;
        vec3 hw=texture2D(sceneColor,at-vec2(pixel.x,0.)).rgb,he=texture2D(sceneColor,at+vec2(pixel.x,0.)).rgb;
        vec3 n=shown(hn),s=shown(hs),w=shown(hw),e=shown(he),own=shown(c);
        float hi=max(max(lum(n),lum(s)),max(lum(e),lum(w))),lo=min(min(lum(n),lum(s)),min(lum(e),lum(w)));
        float edge=smoothstep(.06,.24,hi-lo);
        if(useAA>.5&&edge>0.){
          vec2 tangent=vec2(lum(n)-lum(s),lum(w)-lum(e));tangent*=pixel*.68/max(length(tangent),.001);
          own=mix(own,.5*(shown(texture2D(sceneColor,at+tangent).rgb)+shown(texture2D(sceneColor,at-tangent).rgb)),.82*edge);
        }
        own+=clamp((own-.25*(n+s+w+e))*detailGain*(1.-.6*edge),-.03,.03);
        own=clamp(own,0.,.985);own*=own;c=own/(1.-own);
      }
      if(useDepth>.5){
        vec4 a=airAt(at);
        c*=mix(a.g,1.,smoothstep(.9,3.,lum(c)));
        c+=airTone*a.r;
      }
      if(useGlow>0.)c+=texture2D(glowMap,at).rgb*useGlow;
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      c=gl_FragColor.rgb;
      float l=lum(c);
      c=max(mix(vec3(l),c,look.x),0.);
      c=mix(c,c*c*(3.-2.*c),look.y);
      c*=mix(shadeTint,lightTint,smoothstep(.04,.72,l));
      vec2 d=at-.5;c*=1.-look.z*smoothstep(.18,.62,dot(d,d)*1.25);
      c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.;
      gl_FragColor=vec4(c,1.);
    }`;
  class Finish {
    constructor(w){
      this.w=w;
      const T=window.THREE;
      this.scene=new T.Scene();
      this.lens=new T.OrthographicCamera(-1,1,1,-1,0,1);
      const u=this.u={},V2=()=>({value:new T.Vector2()}),V3=()=>({value:new T.Vector3(1,1,1)});
      for(const key of ['nearClip','farClip','useAA','useDepth','detailGain','useGlow'])u[key]={value:0};
      for(const key of ['sceneColor','sceneDepth','glowMap','airMap'])u[key]={value:null};
      Object.assign(u,{pixel:V2(),airPixel:V2(),look:{value:new T.Vector4()},shadeTint:V3(),lightTint:V3(),airTone:V3()});
      this.quad=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({uniforms:u,depthTest:false,depthWrite:false,
        vertexShader:flat,fragmentShader:fragment}));
      this.quad.frustumCulled=false;this.scene.add(this.quad);
      this.card=new T.Mesh(this.quad.geometry,null);this.card.frustumCulled=false;
      this.cardScene=new T.Scene();this.cardScene.add(this.card);
    }
    pass(material,to){
      const r=this.w.renderer;
      this.card.material=material;r.setRenderTarget(to);r.render(this.cardScene,this.lens);
    }
    buffer(depth=false){
      const T=window.THREE;
      return new T.WebGLRenderTarget(4,4,{type:T.HalfFloatType,depthBuffer:depth,stencilBuffer:false,
        minFilter:T.LinearFilter,magFilter:T.LinearFilter,generateMipmaps:false});
    }
    air(cfg,ao,shafts){
      const T=window.THREE,w=this.w,cam=w.camera,key=w.keyLight,{width,height}=this.target;
      const steps=cfg.quality==='balanced'?12:cfg.quality==='ultra'?26:18,taps=cfg.quality==='ultra'?16:10;
      const grade=steps+'/'+taps;
      if(!this.airMat||this.airGrade!==grade){
        this.airMat?.dispose();this.airGrade=grade;
        const value=x=>({value:x});
        this.airMat=new T.ShaderMaterial({depthTest:false,depthWrite:false,toneMapped:false,defines:{AIR_STEPS:steps,AO_TAPS:taps},
          uniforms:{depthMap:value(null),sunMap:value(null),sunMatrix:value(null),eyeMatrix:value(null),lens:value(new T.Vector2()),
            px:value(new T.Vector2()),sunDir:value(new T.Vector3()),air:value(new T.Vector3()),nearClip:value(0),farClip:value(0),
            useAO:value(0),useAir:value(0),floorY:value(0)},vertexShader:flat,fragmentShader:airShader});
        this.smoothMat??=new T.ShaderMaterial({depthTest:false,depthWrite:false,toneMapped:false,
          uniforms:{map:value(null),px:value(new T.Vector2())},vertexShader:flat,fragmentShader:smoothShader});
      }
      if(!this.airRaw){
        this.airRaw=this.buffer();this.airOut=this.buffer();
        this.airRaw.texture.minFilter=this.airRaw.texture.magFilter=T.NearestFilter;
        this.airOut.texture.minFilter=this.airOut.texture.magFilter=T.NearestFilter;
      }
      const aw=Math.max(2,width>>1),ah=Math.max(2,height>>1),u=this.airMat.uniforms,look=w.look.air;
      this.airRaw.setSize(aw,ah);this.airOut.setSize(aw,ah);
      const tall=Math.tan(cam.fov*Math.PI/360)/cam.zoom;
      u.depthMap.value=this.target.depthTexture;u.lens.value.set(tall*cam.aspect,tall);u.px.value.set(1/aw,1/ah);
      u.eyeMatrix.value=cam.matrixWorld;u.nearClip.value=cam.near;u.farClip.value=cam.far;
      u.useAO.value=ao?1:0;u.useAir.value=shafts?1:0;
      if(shafts){
        u.sunMap.value=key.shadow.map.depthTexture;u.sunMatrix.value=key.shadow.matrix;
        u.sunDir.value.copy(key.position).sub(key.target.position).normalize();
        u.air.value.set(...look);u.floorY.value=w.level?.water??-1;
        // Shaft light is the key's own colour, so dusk to night carries over.
        this.u.airTone.value.set(key.color.r,key.color.g,key.color.b).multiplyScalar(key.intensity);
      }
      this.pass(this.airMat,this.airRaw);
      this.smoothMat.uniforms.map.value=this.airRaw.texture;this.smoothMat.uniforms.px.value.set(1/aw,1/ah);
      this.pass(this.smoothMat,this.airOut);
      this.u.airMap.value=this.airOut.texture;this.u.airPixel.value.set(1/aw,1/ah);
    }
    // Quarter size and below: keep only what is hotter than lit cloth or stone,
    // spread it down four levels and gather it back up.
    glow(){
      const T=window.THREE,{width,height}=this.target;
      if(!this.steps){
        const pass=(body,extra={})=>new T.ShaderMaterial({uniforms:{map:{value:null},px:{value:new T.Vector2()},...extra},
          depthTest:false,depthWrite:false,toneMapped:false,vertexShader:flat,
          fragmentShader:'uniform sampler2D map;uniform vec2 px;varying vec2 at;'+body});
        const four='vec3 c=vec3(0.);for(int i=0;i<4;i++){vec2 o=vec2(i<2?-1.:1.,i==1||i==3?1.:-1.);';
        this.bright=pass('uniform float exposure;void main(){'+four+`vec3 s=texture2D(map,at+o*px).rgb*exposure;float m=max(s.r,max(s.g,s.b));
          c+=s*smoothstep(1.15,2.6,m)/(1.+.28*m);}gl_FragColor=vec4(c*.25/exposure,1.);}`,{exposure:{value:1}});
        this.spread=pass('void main(){'+four+'c+=texture2D(map,at+o*px).rgb;}gl_FragColor=vec4(c*.25,1.);}');
        this.gather=pass(`uniform sampler2D below;uniform vec2 reach;void main(){vec3 c=texture2D(below,at).rgb*4.;
          for(int i=0;i<4;i++){float s=i<2?-1.:1.,t=i==1||i==3?1.:-1.;c+=2.*texture2D(below,at+reach*(i<2?vec2(t,0.):vec2(0.,t))).rgb
          +texture2D(below,at+reach*vec2(s,t)).rgb;}gl_FragColor=vec4(texture2D(map,at).rgb+c/16.*.92,1.);}`,
          {below:{value:null},reach:{value:new T.Vector2()}});
        this.steps=Array.from({length:4},()=>this.buffer());this.sums=Array.from({length:3},()=>this.buffer());
      }
      const draw=(material,from,to)=>{
        material.uniforms.map.value=from.texture;material.uniforms.px.value.set(1/from.width,1/from.height);
        this.pass(material,to);
      };
      this.steps.forEach((t,i)=>{
        const w=Math.max(2,width>>i+2),h=Math.max(2,height>>i+2);
        t.setSize(w,h);this.sums[i]?.setSize(w,h);
      });
      this.bright.uniforms.exposure.value=this.w.renderer.toneMappingExposure;
      draw(this.bright,this.target,this.steps[0]);
      for(let i=1;i<4;i++)draw(this.spread,this.steps[i-1],this.steps[i]);
      let last=this.steps[3];
      for(let i=2;i>=0;i--){
        const u=this.gather.uniforms;u.below.value=last.texture;u.reach.value.set(1/last.width,1/last.height);
        draw(this.gather,this.steps[i],this.sums[i]);last=this.sums[i];
      }
      return last.texture;
    }
    mood(){
      const w=this.w,u=this.u,stage=w.stage||'',night=w.shore?.hour?.[1]??0,gate=stage.startsWith('gate');
      const a=moods[gate?'dusk':stage]||moods.dusk,b=gate?moods.night:a,mix=(x,y)=>x+(y-x)*night;
      u.shadeTint.value.set(...a[0].map((x,i)=>mix(x,b[0][i])));
      u.lightTint.value.set(...a[1].map((x,i)=>mix(x,b[1][i])));
      u.look.value.set(mix(a[2],b[2]),mix(a[3],b[3]),mix(a[4],b[4]),0);
      return mix(a[5],b[5]);
    }
    drop(){
      this.target?.depthTexture?.dispose();this.target?.dispose();this.target=null;
    }
    dispose(){
      for(const t of [...this.steps||[],...this.sums||[],this.airRaw,this.airOut])t?.dispose();
      for(const m of [this.bright,this.spread,this.gather,this.airMat,this.smoothMat])m?.dispose();
      this.steps=this.sums=this.airRaw=this.airOut=this.airMat=this.smoothMat=null;
      this.drop();
      this.quad.geometry.dispose();this.quad.material.dispose();
    }
    aim(cfg){
      const r=this.w.renderer,T=window.THREE,{width,height}=r.domElement;
      const ao=cfg.ao==='on',haze=cfg.post!=='off'&&cfg.quality!=='performance';
      const samples=cfg.aa==='hardware'?Math.min(4,r.capabilities.maxSamples):0,depth=ao||haze;
      if(!this.target||this.ms!==samples||this.depth!==depth){
        this.drop();
        this.target=new T.WebGLRenderTarget(width,height,{type:T.HalfFloatType,depthBuffer:true,stencilBuffer:false,samples,generateMipmaps:false,
          depthTexture:depth?new T.DepthTexture(width,height,T.UnsignedIntType):null});
        this.ms=samples;this.depth=depth;
      }
      this.target.setSize(width,height);
      return {ao,haze};
    }
    render(cfg){
      const {renderer:r,camera:cam,scene}=this.w,{ao,haze}=this.aim(cfg),{width,height}=this.target;
      const u=this.u,shadows=r.shadowMap.autoUpdate;
      u.sceneColor.value=this.target.texture;u.sceneDepth.value=this.target.depthTexture;
      u.nearClip.value=cam.near;u.farClip.value=cam.far;u.pixel.value.set(1/width,1/height);
      u.useAA.value=cfg.aa==='edge'?1:0;u.detailGain.value=cfg.post==='detail'?.28:0;
      const bloom=this.mood();
      u.useGlow.value=cfg.post==='off'?0:bloom;
      r.setRenderTarget(this.target);
      try{
        r.render(scene,cam);
        r.shadowMap.autoUpdate=false;
        const shafts=haze&&!!this.w.keyLight?.shadow.map?.depthTexture&&this.w.look.air[0]>0;
        u.useDepth.value=ao||shafts?1:0;
        if(u.useDepth.value)this.air(cfg,ao,shafts);
        if(u.useGlow.value)u.glowMap.value=this.glow();
        r.setRenderTarget(null);
        r.render(this.scene,this.lens);
      }finally{r.setRenderTarget(null);r.shadowMap.autoUpdate=shadows;}
    }
  }
  // Without half-float targets the materials tone map straight to the canvas.
  const floats=r=>AstraLight.floats(r);
  function render(w){
    if(floats(w.renderer))(w.finish??=new Finish(w)).render(w.display);
    else w.renderer.render(w.scene,w.camera);
  }
  // Hand every shader of a new area to the driver at once. It builds them side
  // by side, where the first draw would wait for each in turn.
  function prepare(w){
    const r=w.renderer;
    if(!r.compile||!w.display||!floats(r))return;
    w.finish??=new Finish(w);w.finish.aim(w.display);
    r.setRenderTarget(w.finish.target);
    try{r.compile(w.scene,w.camera);}finally{r.setRenderTarget(null);}
  }
  function loaded(tex){
    const task=deferred.get(tex);
    if(task)texture(tex,task.level,task.max);
  }
  window.AstraDisplay={resolve,detail,render,prepare,tiers,loaded};
})();
