// Physical light, image based sky light, soft shadows and rain film.
// Everything here extends the bundled Three.js build. Nothing is fetched online.
(() => {
  'use strict';
  const T=window.THREE;
  if(!T)return;
  const C=T.ShaderChunk;

  // ---- Shader pieces shared by every material ------------------------------
  // Three dropped its soft PCF filter. This nine-tap tent restores it on the
  // hardware comparison sampler, with no per-pixel noise. A radius under one
  // half asks for a single tap and is what Low uses.
  const start=C.shadowmap_pars_fragment.indexOf('vec2 texelSize = vec2( 1.0 ) / shadowMapSize;'),
    stop=C.shadowmap_pars_fragment.indexOf(') * 0.2;',start);
  if(start<0||stop<0)throw Error('Three.js changed: shadow filter');
  C.shadowmap_pars_fragment=C.shadowmap_pars_fragment.slice(0,start)+`
      if(shadowRadius<.5)shadow=texture(shadowMap,shadowCoord.xyz);
      else{
        vec2 texel=shadowRadius/shadowMapSize,uv=shadowCoord.xy*shadowMapSize,base=floor(uv+.5);
        float s=uv.x+.5-base.x,t=uv.y+.5-base.y;base=(base-.5)/shadowMapSize;
        vec3 u=vec3((3.-2.*s)/(4.-3.*s)-2.,(3.+s)/7.,s/(1.+3.*s)+2.),uw=vec3(4.-3.*s,7.,1.+3.*s);
        vec3 w=vec3((3.-2.*t)/(4.-3.*t)-2.,(3.+t)/7.,t/(1.+3.*t)+2.),vw=vec3(4.-3.*t,7.,1.+3.*t);
        shadow=0.;
        #define ASTRA_TAP(i,j) uw[i]*vw[j]*texture(shadowMap,vec3(base+vec2(u[i],w[j])*texel,shadowCoord.z))
        shadow+=ASTRA_TAP(0,0)+ASTRA_TAP(1,0)+ASTRA_TAP(2,0);
        shadow+=ASTRA_TAP(0,1)+ASTRA_TAP(1,1)+ASTRA_TAP(2,1);
        shadow+=ASTRA_TAP(0,2)+ASTRA_TAP(1,2)+ASTRA_TAP(2,2);
        shadow/=144.;
      }
  `+C.shadowmap_pars_fragment.slice(stop+') * 0.2;'.length);

  // Fog mixes in linear light, before tone mapping, and settles in layers: a
  // clear near field, a low bank over the water, then the far haze.
  C.fog_pars_vertex='#ifdef USE_FOG\nvarying vec3 vFogRay;\n#endif';
  C.fog_vertex='#ifdef USE_FOG\nvFogRay=mvPosition.xyz*mat3(viewMatrix);\n#endif';
  C.fog_pars_fragment=`#ifdef USE_FOG
    uniform vec3 fogColor;varying vec3 vFogRay;
    #ifdef FOG_EXP2
      uniform float fogDensity;
    #else
      uniform float fogNear,fogFar;
    #endif
  #endif`;
  C.fog_fragment='';
  const native=C.tonemapping_fragment;
  C.tonemapping_fragment=`#ifdef USE_FOG
    float fogAway=length(vFogRay);
    #ifdef FOG_EXP2
      float fogRise=clamp(vFogRay.y*.28,-3.,30.);
      float fogBank=abs(fogRise)<.001?1.:(1.-exp(-fogRise))/fogRise;
      fogBank*=.62*fogDensity*fogAway*exp(-.28*clamp(cameraPosition.y,0.,20.))*smoothstep(3.,16.,fogAway);
      float fogAmount=1.-exp(-fogDensity*fogDensity*fogAway*fogAway-fogBank);
    #else
      float fogAmount=smoothstep(fogNear,fogFar,fogAway);
    #endif
    #ifdef TONE_MAPPING
      gl_FragColor.rgb=mix(gl_FragColor.rgb,sRGBTransferEOTF(vec4(fogColor,1.)).rgb,fogAmount);
    #else
      gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,fogAmount);
    #endif
  #endif
  #ifndef TONE_MAPPING
    // Keeps one hot texel from flickering through the multisample resolve.
    gl_FragColor.rgb=clamp(gl_FragColor.rgb,0.,28.);
  #endif
  `+native;

  // Rain film. WET is a per-area define, 0 to 1. Only upward faces hold water:
  // they darken, turn glossy in uneven patches and gain a clear coat on High.
  C.roughnessmap_fragment+=`
  #ifdef WET
    vec3 wetAt=cameraPosition-vViewPosition*mat3(viewMatrix);
    float wetUp=smoothstep(.30,.88,abs((normalize(vNormal)*mat3(viewMatrix)).y));
    float wetPatch=.5+.25*sin(wetAt.x*1.31+1.7*sin(wetAt.z*.83))+.25*sin(wetAt.z*1.67+1.3*sin(wetAt.x*1.19+2.1));
    float wetFilm=float(WET)*wetUp*(.42+.58*smoothstep(.22,.74,wetPatch));
    diffuseColor.rgb*=1.-.36*wetFilm;
    roughnessFactor=mix(roughnessFactor,.15+.22*(1.-wetPatch),.80*wetFilm);
  #endif`;
  C.lights_physical_fragment+=`
  #if defined(WET)&&defined(USE_CLEARCOAT)
    material.clearcoat=.85*wetFilm;material.clearcoatRoughness=mix(.30,.07,wetPatch);
    material.clearcoatF0=vec3(.04);material.clearcoatF90=1.;
  #endif`;

  // ---- Units ---------------------------------------------------------------
  // Authored strengths predate physical units. sun() restores the pi that old
  // releases hid. bulb() turns the same number into candela, matched to its
  // former brightness a fifth of the way out, then left to fall off as 1/d².
  const sun=n=>n*Math.PI,bulb=(n,range)=>n*Math.PI*.0256*range*range;

  // ---- Per-area light ------------------------------------------------------
  // exposure: AgX exposure. sky: image light strength. fill: what the flat
  // hemisphere keeps once image light is on. mist: fog brightness. air: shaft strength, haze density,
  // forward scatter. ground: what the lower half of the sky dome returns.
  // cards: [azimuth, height, width, tall, colour, power] glowing sources around the area.
  const looks={
    storm:{sea:{deep:0x0b2430,shallow:0x2d5c62,chop:1.45},
      exposure:1.32,sky:.95,fill:0.4,mist:0.15,wet:.85,ground:0x182233,air:[.10,.014,.62],
      cards:[[.75,.05,.35,.12,0xffa050,5],[-.8,.05,.35,.12,0xffa050,5]]},
    gate:{sea:{deep:0x0b3640,shallow:0x1f6260,chop:.95},
      exposure:1.22,sky:.80,fill:0.42,mist:0.36,ground:0x6b5140,air:[.085,.012,.70],cards:[]},
    gateNight:{sea:{deep:0x0a2033,shallow:0x1d4a58,chop:.95},
      exposure:1.45,sky:1,fill:0.42,mist:0.18,ground:0x202a3b,air:[.10,.014,.66],
      cards:[[1.4,.06,.5,.16,0xffa24d,5],[-1.4,.06,.5,.16,0xffa24d,5],[3.1,.06,.7,.16,0xffa24d,4]]},
    fire:{sea:{deep:0x1d0f10,shallow:0x5c3626,chop:1.15},
      exposure:1.16,sky:.62,fill:0.30,mist:0.06,wet:.4,ground:0x24120d,air:[.07,.014,.55],
      cards:[[0,.03,1.6,.20,0xff6a22,5],[1.7,.03,1,.2,0xff5a1c,5],[-1.7,.03,1,.2,0xff5a1c,5],[3.1,.03,1.2,.16,0xff7430,3]]},
    market:{sea:{deep:0x06262a,shallow:0x2a7f76,chop:.8},
      exposure:1.35,sky:.95,fill:0.42,mist:0.2,wet:.7,ground:0x0f2f2f,air:[.09,.018,.50],
      cards:[[0,1.25,1.8,1.8,0x62f0d6,1.6],[.9,.28,.24,.24,0xffb35c,7],[-.9,.28,.24,.24,0xffb35c,7],[2.5,.28,.24,.24,0xffb35c,5]]},
    hall:{exposure:1.45,sky:.9,fill:0.36,mist:0.08,room:0x1c1512,ground:0x2a1c14,air:[.20,.026,.52],
      cards:[[-1.57,.42,1.5,.7,0x7fa8e0,2.6],[-.1,.3,.7,.5,0x5f86c8,1.8],[1.57,.34,.8,.4,0xffa860,1.3],[3.1,.35,.3,.3,0xffa050,4]]},
    river:{sea:{deep:0x07202c,shallow:0x265c68,chop:.85},
      exposure:1.42,sky:1,fill:0.42,mist:0.28,wet:.45,ground:0x142435,air:[.09,.014,.66],
      cards:[[.7,.05,.3,.12,0xffb060,5],[-.7,.05,.3,.12,0xffb060,5]]},
    bell:{sea:{deep:0x24152c,shallow:0x43303f,chop:1},
      exposure:1.18,sky:.85,fill:0.42,mist:0.24,ground:0x4a2c30,air:[.12,.013,.74],
      cards:[[1.3,.05,.3,.12,0xffa050,4],[-1.3,.05,.3,.12,0xffa050,4]]}
  };
  const looksOf=stage=>looks[stage]||looks.gate;

  // ---- Image based light ---------------------------------------------------
  // The area's own painted sky dome, its ground and its lamps, prefiltered.
  function capture(renderer,sky,look,{size=128,tone}={}){
    const shot=new T.Scene(),bin=[],add=(geometry,material)=>{const m=new T.Mesh(geometry,material);shot.add(m);bin.push(geometry,material);return m;};
    const flat=color=>new T.MeshBasicMaterial({color,side:T.DoubleSide,fog:false,toneMapped:false});
    if(look.room)add(new T.SphereGeometry(200,16,10),flat(look.room));
    else shot.add(new T.Mesh(sky.geometry,sky.material));
    const ground=add(new T.CircleGeometry(190,24),flat(look.ground));
    if(tone)ground.material.color.lerp(tone,.12);
    ground.rotation.x=-Math.PI/2;ground.position.y=-9;
    for(const [turn,height,wide,tall,color,power] of look.cards){
      const card=add(new T.PlaneGeometry(wide*60,tall*60),flat(color)),lift=Math.min(1.5,height);
      card.material.color.multiplyScalar(power);
      card.position.set(-Math.sin(turn)*Math.cos(lift),Math.sin(lift),-Math.cos(turn)*Math.cos(lift)).multiplyScalar(60);
      card.lookAt(0,0,0);
    }
    const maker=new T.PMREMGenerator(renderer);
    try{return maker.fromScene(shot,.02,.1,400,{size});}
    finally{maker.dispose();for(const o of bin)o.dispose();}
  }
  function equirect(renderer,bytes){
    const data=new T.HDRLoader().parse(bytes);
    const map=new T.DataTexture(data.data,data.width,data.height,T.RGBAFormat,data.type);
    map.mapping=T.EquirectangularReflectionMapping;map.colorSpace=T.LinearSRGBColorSpace;
    map.minFilter=map.magFilter=T.LinearFilter;map.flipY=true;map.needsUpdate=true;
    const maker=new T.PMREMGenerator(renderer);
    try{return maker.fromEquirectangular(map);}finally{maker.dispose();map.dispose();}
  }

  // Some older phones and drivers cannot draw to float pictures. They keep the
  // plain 8-bit ones, the flat fill light and three's own tone curve.
  function floats(r){
    if(r.astraFloats===undefined){
      const gl=r.getContext();
      r.astraFloats=!!(gl.getExtension('EXT_color_buffer_float')||gl.getExtension('EXT_color_buffer_half_float'));
    }
    return r.astraFloats;
  }
  const pixels=r=>floats(r)?T.HalfFloatType:T.UnsignedByteType;

  // Rain film for one area. Character and cloth materials keep their own finish.
  function wetten(root,amount,coat){
    const seen=new Set();
    root.traverse(o=>{
      if(o.isSkinnedMesh)return;
      for(const m of [].concat(o.material||[])){
        if(!m.isMeshStandardMaterial||seen.has(m)||m.userData.dry||m.userData.fitted)continue;
        seen.add(m);
        const wet=amount>0&&m.emissiveIntensity*(m.emissive.r+m.emissive.g+m.emissive.b)<.2?amount.toFixed(2):null;
        const film=!!wet&&coat;
        if((m.defines.WET??null)===wet&&'USE_CLEARCOAT' in m.defines===film)continue;
        if(wet)m.defines.WET=wet;else delete m.defines.WET;
        if(film)m.defines.USE_CLEARCOAT='';else delete m.defines.USE_CLEARCOAT;
        m.needsUpdate=true;
      }
    });
  }
  window.AstraLight={sun,bulb,looks,looksOf,capture,equirect,wetten,floats,pixels};
})();
