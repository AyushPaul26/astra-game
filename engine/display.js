// Legacy save names retain their original pixel budgets.
(() => {
  'use strict';
  const tiers={
    performance:{title:'Low',scale:.6,shadow:'economy',reflections:'off',texture:'full'},
    balanced:{title:'Medium',scale:.8,shadow:'standard',reflections:'local',texture:'full'},
    native:{title:'High',scale:1,shadow:'fine',reflections:'original',texture:'full'},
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
  const fragment=`
    uniform sampler2D sceneColor, sceneDepth;
    uniform vec2 pixel;
    uniform float useAA, useAO, detailGain, nearClip, farClip, invLens;
    varying vec2 at;
    float eye(vec2 uv){
      float z=texture2D(sceneDepth,uv).r;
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
      this.quad.frustumCulled=false;this.scene.add(this.quad);
    }
    dispose(){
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
      u.detailGain.value=cfg.post==='detail'?.28:0;
      r.setRenderTarget(this.target);
      try{r.render(scene,cam);}finally{r.setRenderTarget(null);}
      const shadows=r.shadowMap.autoUpdate;
      r.shadowMap.autoUpdate=false;
      try{r.render(this.scene,this.lens);}finally{r.shadowMap.autoUpdate=shadows;}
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
