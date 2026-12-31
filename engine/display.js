// Legacy save names retain their original pixel budgets.
(() => {
  'use strict';
  const tiers={
    performance:{title:'Low',scale:.6,shadow:'economy',reflections:'off',texture:'full'},
    balanced:{title:'Medium',scale:.8,shadow:'standard',reflections:'local',texture:'full',post:'glow'},
    native:{title:'High',scale:1,shadow:'fine',reflections:'original',texture:'full',post:'glow'},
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
      fps:options.fps??0,shadowSize:({economy:512,standard:1024,fine:1536,ultra:2048})[plan.shadow]};
  }
  // Keep original images for lossless switching and preserve each texture's encoding.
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

  // The standard path renders straight to the multisampled canvas. Filters
  // and non-native AA share one intermediate target and a single composite.
  // Each chapter's mood: shadow tint, light tint, saturation, contrast, corner
  // shade, glow. Kept slight so warning colours read the same in every chapter.
  const moods={
    storm:[[.93,.99,1.08],[.98,1.0,1.03],.93,.16,.20,.55],
    dusk:[[1.0,.97,1.03],[1.04,1.0,.95],1.05,.10,.16,.50],
    night:[[.92,.98,1.10],[1.02,1.0,.97],1.0,.14,.22,.72],
    fire:[[1.0,.94,.98],[1.02,1.0,.96],1.03,.17,.22,.30,.03],
    market:[[.94,1.02,1.03],[1.05,1.01,.93],1.04,.10,.18,.60],
    hall:[[.96,.97,1.07],[1.05,1.0,.93],1.02,.13,.20,.60],
    river:[[.92,1.0,1.08],[1.03,1.0,.96],.98,.14,.20,.70],
    bell:[[1.0,.95,1.05],[1.05,.99,.95],1.05,.15,.21,.45,.06]
  };
  const blurVertex='varying vec2 at;void main(){at=uv;gl_Position=vec4(position.xy,0.,1.);}';
  const fragment=`
    #ifndef texture2DLodEXT
    #define texture2DLodEXT(a,b,c) texture2D(a,b)
    #endif
    uniform sampler2D sceneColor, sceneDepth, glowMap;
    uniform vec2 pixel;
    uniform vec3 shadeTint, lightTint;
    uniform vec4 look;
    uniform float useGlow;
    uniform float useAA, useAO, detailGain, nearClip, farClip, invLens;
    varying vec2 at;
    float eye(vec2 uv){
      float z=texture2DLodEXT(sceneDepth,uv,0.).r;
      return nearClip*farClip/(farClip-z*(farClip-nearClip));
    }
    float lum(vec3 c){return dot(c,vec3(.299,.587,.114));}
    float occlusion(float z){
      if(z>38.)return 1.;
      vec2 radius=pixel*clamp(.30/(max(z,.1)*invLens*pixel.y),2.,26.);
      float sum=0.;
      for(int i=0;i<8;i++){
        float theta=2.39996323*float(i);
        vec2 offset=vec2(cos(theta),sin(theta))*radius*sqrt((float(i)+.5)/8.);
        float a=z-eye(at+offset),b=z-eye(at-offset);
        // Opposed taps reject a continuous slope. Fade across disjoint surfaces.
        sum+=smoothstep(.012,.12,(a+b)*.5)*(1.-smoothstep(.18,.62,max(abs(a),abs(b))));
      }
      return 1.-.036*sum*(1.-smoothstep(20.,38.,z));
    }
    void main(){
      vec3 c=texture2D(sceneColor,at).rgb;
      if(useAA+detailGain>0.){
        vec3 n=texture2D(sceneColor,at+vec2(0.,pixel.y)).rgb;
        vec3 s=texture2D(sceneColor,at-vec2(0.,pixel.y)).rgb;
        vec3 w=texture2D(sceneColor,at-vec2(pixel.x,0.)).rgb;
        vec3 e=texture2D(sceneColor,at+vec2(pixel.x,0.)).rgb;
        float hi=max(max(lum(n),lum(s)),max(lum(e),lum(w)));
        float lo=min(min(lum(n),lum(s)),min(lum(e),lum(w)));
        float edge=smoothstep(.06,.24,hi-lo);
        if(useAA>.5&&edge>0.){
          vec2 tangent=vec2(lum(n)-lum(s),lum(w)-lum(e));
          tangent*=pixel*.68/max(length(tangent),.001);
          vec3 line=.5*(texture2D(sceneColor,at+tangent).rgb+texture2D(sceneColor,at-tangent).rgb);
          c=mix(c,line,.82*edge);
        }
        c+=clamp((c-.25*(n+s+w+e))*detailGain*(1.-.6*edge),-.045,.045);
      }
      if(useAO>.5)c*=occlusion(eye(at));
      if(useGlow>0.){
        // Add light in linear space, easing off towards white.
        vec3 lin=c*c,g=texture2D(glowMap,at).rgb*useGlow;
        c=sqrt(1.-(1.-lin)*exp(-g));
        float l=lum(c);
        c=max(mix(vec3(l),c,look.x),0.);
        c=mix(c,c*c*(3.-2.*c),look.y);
        c*=mix(shadeTint,lightTint,smoothstep(.04,.72,l));
        vec2 d=at-.5;c*=1.-look.z*smoothstep(.18,.62,dot(d,d)*1.25);
        c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.;
      }
      gl_FragColor=vec4(c,1.);
    }`;
  class Finish {
    constructor(w){
      this.w=w;
      const T=window.THREE;
      this.scene=new T.Scene();
      this.lens=new T.OrthographicCamera(-1,1,1,-1,0,1);
      this.u={pixel:{value:new T.Vector2()},sceneColor:{value:null},sceneDepth:{value:null}};
      for(const key of ['nearClip','farClip','invLens','useAA','useAO','detailGain'])this.u[key]={value:0};
      this.quad=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
        uniforms:this.u,depthTest:false,depthWrite:false,toneMapped:false,
        vertexShader:'varying vec2 at; void main(){at=uv;gl_Position=vec4(position.xy,0.,1.);}',
        fragmentShader:fragment
      }));
      Object.assign(this.u,{glowMap:{value:null},useGlow:{value:0},look:{value:new T.Vector4()},
        shadeTint:{value:new T.Vector3(1,1,1)},lightTint:{value:new T.Vector3(1,1,1)}});
      Object.assign(this.quad.material.uniforms,this.u);
      this.quad.frustumCulled=false;this.scene.add(this.quad);
    }
    // Quarter size and below: keep what is brighter than lit cloth, spread it
    // down four levels and gather it back up.
    glow(){
      const T=window.THREE,r=this.w.renderer,{width,height}=this.target;
      if(!this.steps){
        const float=r.capabilities.isWebGL2&&r.getContext().getExtension('EXT_color_buffer_float');
        const type=float?T.HalfFloatType:T.UnsignedByteType;
        const pass=(body,extra={})=>new T.ShaderMaterial({uniforms:{map:{value:null},px:{value:new T.Vector2()},...extra},
          depthTest:false,depthWrite:false,toneMapped:false,vertexShader:blurVertex,
          fragmentShader:'uniform sampler2D map;uniform vec2 px;varying vec2 at;'+body});
        const four='vec3 c=vec3(0.);for(int i=0;i<4;i++){vec2 o=vec2(i<2?-1.:1.,i==1||i==3?1.:-1.);';
        this.bright=pass('uniform float warmth;void main(){'+four+`vec3 s=texture2D(map,at+o*px).rgb;float m=max(s.r,max(s.g,s.b));
          float warm=clamp((s.r-s.b)*1.6,0.,1.);float k=smoothstep(.88-warmth*warm,1.02-.5*warmth*warm,m);c+=s*s*k/(1.+.35*m);}
          gl_FragColor=vec4(c*.25,1.);}`,{warmth:{value:.04}});
        this.spread=pass('void main(){'+four+'c+=texture2D(map,at+o*px).rgb;}gl_FragColor=vec4(c*.25,1.);}');
        this.gather=pass(`uniform sampler2D below;uniform vec2 reach;void main(){vec3 c=texture2D(below,at).rgb*4.;
          for(int i=0;i<4;i++){float s=i<2?-1.:1.,t=i==1||i==3?1.:-1.;c+=2.*texture2D(below,at+reach*(i<2?vec2(t,0.):vec2(0.,t))).rgb
          +texture2D(below,at+reach*vec2(s,t)).rgb;}gl_FragColor=vec4(texture2D(map,at).rgb+c/16.*.92,1.);}`,
          {below:{value:null},reach:{value:new T.Vector2()}});
        this.card=new T.Mesh(this.quad.geometry,this.bright);this.card.frustumCulled=false;
        this.cardScene=new T.Scene();this.cardScene.add(this.card);
        const make=()=>new T.WebGLRenderTarget(4,4,{type,depthBuffer:false,stencilBuffer:false,
          minFilter:T.LinearFilter,magFilter:T.LinearFilter,generateMipmaps:false});
        this.steps=Array.from({length:4},make);this.sums=Array.from({length:3},make);
      }
      const draw=(material,from,to)=>{
        material.uniforms.map.value=from.texture;material.uniforms.px.value.set(1/from.width,1/from.height);
        this.card.material=material;r.setRenderTarget(to);r.render(this.cardScene,this.lens);
      };
      this.steps.forEach((t,i)=>{
        const w=Math.max(2,width>>i+2),h=Math.max(2,height>>i+2);
        t.setSize(w,h);this.sums[i]?.setSize(w,h);
      });
      this.bright.uniforms.warmth.value=this.warmth;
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
      const w=this.w,u=this.u,stage=w.stage||'',hour=w.shore?.hour;
      const night=hour?hour[1]:0,gate=stage.startsWith('gate');
      const a=moods[gate?'dusk':stage]||moods.dusk,b=gate?moods.night:a,mix=(x,y)=>x+(y-x)*night;
      u.shadeTint.value.set(...a[0].map((x,i)=>mix(x,b[0][i])));
      u.lightTint.value.set(...a[1].map((x,i)=>mix(x,b[1][i])));
      u.look.value.set(mix(a[2],b[2]),mix(a[3],b[3]),mix(a[4],b[4]),0);
      this.warmth=mix(a[6]??.04,b[6]??.04);
      return mix(a[5],b[5]);
    }
    dispose(){
      for(const t of [...this.steps||[],...this.sums||[]])t.dispose();
      for(const m of [this.bright,this.spread,this.gather])m?.dispose();
      this.steps=this.sums=null;
      this.target?.dispose();this.target=null;
      this.quad.geometry.dispose();this.quad.material.dispose();
    }
    render(cfg,ao){
      const {renderer:r,camera:cam,scene}=this.w,T=window.THREE;
      const {width,height}=r.domElement;
      const ms=cfg.aa==='hardware'&&r.capabilities.isWebGL2;
      if(!this.target||this.ms!==ms||this.depth!==ao){
        this.target?.dispose();
        const Kind=ms?T.WebGLMultisampleRenderTarget:T.WebGLRenderTarget;
        const target=this.target=new Kind(width,height,{depthBuffer:true,stencilBuffer:false});
        if(ms)target.samples=Math.min(4,r.capabilities.maxSamples);
        if(ao)target.depthTexture=new T.DepthTexture(width,height,T.UnsignedIntType);
        target.texture.encoding=r.outputEncoding;
        target.texture.generateMipmaps=false;
        this.ms=ms;this.depth=ao;
      }
      this.target.setSize(width,height);
      const u=this.u;
      u.sceneColor.value=this.target.texture;u.sceneDepth.value=this.target.depthTexture;
      u.nearClip.value=cam.near;u.farClip.value=cam.far;
      u.invLens.value=2*Math.tan(cam.fov*Math.PI/360)/cam.zoom;
      u.pixel.value.set(1/width,1/height);
      u.useAO.value=ao?1:0;u.useAA.value=cfg.aa==='edge'||cfg.aa==='hardware'&&!ms?1:0;
      u.detailGain.value=cfg.post==='detail'?.28:0;u.useGlow.value=cfg.post==='off'?0:this.mood();
      r.setRenderTarget(this.target);
      try{r.render(scene,cam);}finally{r.setRenderTarget(null);}
      const shadows=r.shadowMap.autoUpdate;
      r.shadowMap.autoUpdate=false;
      try{
        if(u.useGlow.value){u.glowMap.value=this.glow();r.setRenderTarget(null);}
        r.render(this.scene,this.lens);
      }finally{r.setRenderTarget(null);r.shadowMap.autoUpdate=shadows;}
    }
  }
  function render(w){
    const cfg=w.display,ao=cfg.ao==='on'&&!!w.renderer.capabilities?.isWebGL2;
    if(!ao&&cfg.post==='off'&&cfg.aa==='hardware'){
      if(w.finish){w.finish.dispose();w.finish=null;}
      w.renderer.render(w.scene,w.camera);
    }else (w.finish??=new Finish(w)).render(cfg,ao);
  }
  function loaded(tex){
    const task=deferred.get(tex);
    if(task)texture(tex,task.level,task.max);
  }
  window.AstraDisplay={resolve,detail,render,tiers,loaded};
})();
