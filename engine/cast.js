// How people are finished: skin, hair, leather, woven cloth, lacquer and steel,
// the rim light that lifts them off the scenery, and Mira's spirit look.
(() => {
  'use strict';
  const A=window.Astra3D;
  if(!A)return;
  const {T,v}=A;
  // One number per vertex says what a painted surface is made of.
  const CLOTH=0,SKIN=1,HAIR=2,LEATHER=3,EYE=4,EMBER=5;
  const shared={castTime:{value:0},castRain:{value:0}};
  const noise=`
    float castHash(vec2 p){return fract(sin(dot(p,vec2(41.7,271.9)))*43758.64);}
    float castNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
      return mix(mix(castHash(i),castHash(i+vec2(1.,0.)),f.x),mix(castHash(i+vec2(0.,1.)),castHash(i+1.),f.x),f.y);}`;
  const vertexHead=`
    attribute float finish;
    varying float vFinish;varying vec3 vRest;varying vec3 vRestNormal;
    #ifdef LOOSE
      attribute vec3 rest;
    #endif
    #ifdef SPIRIT
      uniform float castTime,spiritReach;
    #endif
  `;
  const vertexBody=`#include <begin_vertex>
    vFinish=finish;vRest=position;vRestNormal=normal;
    #ifdef LOOSE
      vRest=rest;vRestNormal=vec3(0.,0.,1.);
    #endif
    #ifdef SPIRIT
      // Her outline ripples like a reflection when a hand comes close.
      // Every layer moves together, so cloth and skin never part.
      float castWave=.0012+.0075*spiritReach;
      transformed.x+=castWave*sin(position.y*23.-castTime*4.4);
      transformed.z+=castWave*sin(position.y*17.+castTime*3.3);
    #endif
  `;
  const fragmentHead=`
    varying float vFinish;varying vec3 vRest;varying vec3 vRestNormal;
    uniform float castTime,castRain;
    #ifdef SPIRIT
      uniform float spiritLevel,spiritReach;
    #endif
    ${noise}
    #define IS(n) (1.-step(.5,abs(vFinish-n)))
    vec2 castPlane(){vec3 n=abs(vRestNormal);return n.y>.8?vRest.xz:n.x>n.z?vRest.zy:vRest.xy;}
    // Turns a height change across the pixel into a tilted normal.
    vec3 castTilt(vec3 n,vec2 slope,float face){
      vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition),r1=cross(sy,n),r2=cross(n,sx);
      float det=dot(sx,r1)*face;
      vec3 grad=sign(det)*(slope.x*r1+slope.y*r2);
      return normalize(abs(det)*n-grad);
    }
    // Long soft folds that hang downward and gather where a joint bends.
    float castFold(vec2 p){
      return .0062*castNoise(vec2(p.x*17.+2.*castNoise(p*6.),p.y*4.6))+.0022*castNoise(vec2(p.x*46.,p.y*15.));
    }
  `;
  // Every surface shares one shader. Only the last two switches make variants.
  function finish(material,{kind='painted',spirit=null,loose=false}={}){
    const u={...shared};
    if(spirit){Object.assign(u,{spiritLevel:spirit.level,spiritReach:spirit.reach});material.defines={...material.defines,SPIRIT:''};}
    material.defines={...material.defines,['CAST_'+kind.toUpperCase()]:''};
    material.onBeforeCompile=s=>{
      Object.assign(s.uniforms,u);
      s.vertexShader=vertexHead+s.vertexShader.replace('#include <begin_vertex>',vertexBody);
      s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\n'+fragmentHead)
        .replace('#include <color_fragment>',`#include <color_fragment>
          vec2 castAt=castPlane();float castNear=1.-smoothstep(.10,.55,fwidth(castAt.x*260.)+fwidth(castAt.y*260.));
          float castStroke=castNoise(castAt*vec2(23.,9.)+vRest.z*5.)*.6+castNoise(castAt*61.)*.4;
          vec3 castSkull=vRest-vec3(0.,1.88,0.);
          float castTail=smoothstep(.17,.21,length(castSkull));
          vec2 castHair=castTail>.5?vec2(atan(vRest.x,vRest.z)*1.3,vRest.y):vec2(atan(castSkull.x,dot(castSkull,vec3(0.,.80,-.60))),dot(castSkull,vec3(0.,.60,.80)));
          float isSkin=0.,isHair=0.,isLeather=0.,isEye=0.,isEmber=0.,isCloth=0.;
          #if defined(CAST_PAINTED)
            isSkin=IS(1.);isHair=IS(2.);isLeather=IS(3.);isEye=IS(4.);isEmber=IS(5.);isCloth=IS(0.);
          #elif defined(CAST_SILK)
            isCloth=1.;
          #endif
          #if defined(CAST_PAINTED)||defined(CAST_SILK)
            // Brushwork in the dye, worn light on the folds, road dust at the hem.
            diffuseColor.rgb*=mix(1.,.76+.44*castStroke,isCloth);
            diffuseColor.rgb*=mix(1.,.60+.75*castNoise(castAt*vec2(38.,31.)),isLeather);
            float castDust=smoothstep(.62,.08,vRest.y)*(.35+.65*castStroke)*(isCloth+isLeather);
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.105,.082,.062),.42*castDust*(1.-.6*castRain));
            // Hair is many strands, never one cap of colour.
            float castStrand=castNoise(vec2(castHair.x*47.,castHair.y*7.));
            diffuseColor.rgb*=mix(1.,.45+1.25*castStrand,isHair);
            // Skin carries a little variation and rests in the shade of brow and collar.
            diffuseColor.rgb*=mix(1.,.90+.17*castStroke,isSkin);
          #endif
          #ifdef CAST_MODEL
            diffuseColor.rgb*=1.-.18*castRain;
          #endif
          diffuseColor.rgb*=1.-castRain*(.26*isCloth+.20*isLeather+.12*isHair);`)
        .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
          float castDrop=0.;
          #if defined(CAST_PAINTED)||defined(CAST_SILK)
            roughnessFactor=isSkin*(.58+.07*castStroke)+isHair*.46+isLeather*(.60+.2*castStroke)+isEye*.09+isEmber*.6
              +isCloth*(.87+.08*castStroke);
            #ifdef CAST_SILK
              roughnessFactor=mix(.95,.85,castStroke);
            #endif
            roughnessFactor=mix(roughnessFactor,roughnessFactor*.62,castRain*(1.-isEye));
          #elif defined(CAST_PLATE)
            // Raised plates are worn smooth and the lacing between them stays dull.
            float plate=1.;
            #ifdef USE_MAP
              plate=smoothstep(.008,.11,dot(texture2D(map,vMapUv).rgb,vec3(.34,.55,.11)));
            #endif
            roughnessFactor=mix(.66,.29+.12*castStroke,plate);
          #elif defined(CAST_METAL)
            roughnessFactor=.18+.14*castStroke;
          #endif
          #if defined(CAST_PLATE)||defined(CAST_METAL)
            // Rain beads on lacquer and steel, then runs.
            vec2 bead=castAt*vec2(230.,170.);bead.y+=castTime*1.3*step(.8,castHash(vec2(floor(bead.x),3.)))+5.*castHash(vec2(floor(bead.x),9.));
            vec2 cell=floor(bead);
            castDrop=castRain*castNear*smoothstep(.10+.24*castHash(cell+7.),.04,length(fract(bead)-.32-.36*castHash(cell+2.)))*step(.72,castHash(cell));
            roughnessFactor=mix(roughnessFactor,.07,castDrop);roughnessFactor*=1.-.25*castRain;
          #endif`)
        .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
          #if defined(CAST_PAINTED)||defined(CAST_SILK)
            metalnessFactor=0.;
          #elif defined(CAST_PLATE)
            metalnessFactor=.42*plate;
          #elif defined(CAST_METAL)
            metalnessFactor=.95;
          #endif`)
        .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
          {
            vec2 dx=dFdx(castAt),dy=dFdy(castAt),slope=vec2(0.);
            // A seam between two flat projections has no meaningful slope.
            float whole=step(length(dx)+length(dy),.05);
            #if defined(CAST_PAINTED)||defined(CAST_SILK)
              float drape=isCloth+.45*isLeather;
              if(drape>0.){
                float h=castFold(castAt);
                slope+=drape*vec2(castFold(castAt+dx)-h,castFold(castAt+dy)-h)*1.5;
                // Over-under threads, faded out before they can shimmer.
                vec2 w=castAt*vec2(1500.,1500.);float over=step(0.,sin(w.x*.5)*sin(w.y*.5));
                vec2 thread=.00042*mix(vec2(cos(w.x),0.),vec2(0.,cos(w.y)),over)*1.;
                slope+=castNear*isCloth*vec2(dot(thread*1500.*.5,dx),dot(thread*1500.*.5,dy));
              }
              if(isHair>0.){
                float a=castHair.x*60.,b=castHair.y*8.,s=castNoise(vec2(a,b));
                slope+=isHair*.0012*vec2(castNoise(vec2(a+dFdx(a),b))-s,castNoise(vec2(a+dFdy(a),b))-s)*step(abs(dFdx(a))+abs(dFdy(a)),6.);
              }
              if(isSkin>0.){
                float s=castNoise(castAt*430.);
                slope+=isSkin*castNear*.00016*vec2(castNoise((castAt+dx)*430.)-s,castNoise((castAt+dy)*430.)-s);
              }
            #elif !defined(CAST_MODEL)
              // Hammer marks and old nicks.
              float s=castNoise(castAt*54.);
              slope+=.0003*vec2(castNoise((castAt+dx)*54.)-s,castNoise((castAt+dy)*54.)-s);
            #endif
            normal=castTilt(normal,slope*whole,faceDirection);
          }`)
        .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
          totalEmissiveRadiance+=isEmber*vec3(2.6,1.35,.42);
          #ifdef SPIRIT
            {
              float edge=pow(1.-clamp(abs(dot(normalize(vNormal),normalize(vViewPosition))),0.,1.),3.6);
              float veil=.55+.45*sin(vRest.y*9.-castTime*1.3+3.*castNoise(vRest.xy*5.));
              vec3 moon=mix(vec3(.16,.72,.86),vec3(.95,.86,.55),.35*castNoise(vRest.xy*3.+castTime*.2));
              totalEmissiveRadiance+=moon*edge*(.16+.30*veil)*spiritLevel;
              // Rings of light climb through her as he reaches out.
              float ring=pow(.5+.5*sin(vRest.y*26.-castTime*7.),7.);
              totalEmissiveRadiance+=vec3(.30,.95,1.0)*spiritReach*(.075*ring+.50*edge);
            }
          #endif`)
        .replace('#include <lights_physical_fragment>',`#include <lights_physical_fragment>
          #ifdef CAST_PLATE
            material.specularColorBlended=max(material.specularColorBlended,vec3(.075,.073,.07)*(.4+.6*plate)*(1.-smoothstep(.04,.16,diffuseColor.r-diffuseColor.b)));
          #endif
          #if defined(USE_CLEARCOAT)
            material.clearcoat=castRain*.8;material.clearcoatRoughness=mix(.24,.05,castDrop);
            material.clearcoatF0=vec3(.04);material.clearcoatF90=1.;
          #endif`)
        .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
          {
            #ifndef USE_ENVMAP
              // Low has no captured sky, so polished parts mirror a simple one.
              vec3 bounce=inverseTransformDirection(reflect(-geometryViewDir,normal),viewMatrix);
              reflectedLight.indirectSpecular+=material.specularColorBlended*irradiance*RECIPROCAL_PI*mix(.35,1.7,smoothstep(-.15,.65,bounce.y));
            #endif
            float graze=pow(1.-clamp(dot(normal,geometryViewDir),0.,1.),3.4);
            vec3 rim=vec3(0.),through=vec3(0.),gloss=vec3(0.);
            #if NUM_DIR_LIGHTS>0
              // Moon, storm sky or eclipse: a cool line where the light stands behind.
              vec3 toKey=directionalLights[0].direction,keyColor=directionalLights[0].color;
              float behind=clamp(dot(-geometryViewDir,toKey)*.5+.62,0.,1.);
              float facing=dot(normal,toKey);
              rim+=keyColor*behind*behind*(.35+.65*clamp(facing+.55,0.,1.))*.50;
              // Light bleeds red through skin and glows through thin silk.
              through+=keyColor*isSkin*vec3(.16,.034,.016)*clamp(1.-abs(facing)*3.2,0.,1.);
              #ifdef CAST_SILK
                through+=keyColor*diffuseColor.rgb*clamp(-facing,0.,1.)*.26;
              #endif
              #if defined(CAST_PAINTED)
                vec3 lift=normalize(viewMatrix[1].xyz-normal*dot(viewMatrix[1].xyz,normal)+1e-4);
                float across=dot(lift,normalize(toKey+geometryViewDir));
                gloss+=isHair*keyColor*pow(max(0.,1.-across*across),46.)*clamp(facing+.35,0.,1.)*(.03+.10*castStrand);
              #endif
            #endif
            #if NUM_POINT_LIGHTS>0
              // Lanterns: a warm line on whichever side they hang.
              IncidentLight lampLight;
              for(int i=0;i<NUM_POINT_LIGHTS;i++){
                getPointLightInfo(pointLights[i],geometryPosition,lampLight);
                rim+=lampLight.color*clamp(dot(normal,lampLight.direction)+.45,0.,1.)*.42;
              }
            #endif
            rim=min(rim,vec3(1.5));
            reflectedLight.directSpecular+=rim*graze*mix(vec3(.12),diffuseColor.rgb+.05,.62)+gloss;
            reflectedLight.directDiffuse+=through*RECIPROCAL_PI;
            // A face right under a lantern keeps its colour instead of burning out.
            float castPeak=max(reflectedLight.directDiffuse.r,max(reflectedLight.directDiffuse.g,reflectedLight.directDiffuse.b));
            if(castPeak>.6)reflectedLight.directDiffuse*=(.6+.45*(1.-exp((.6-castPeak)/.45)))/castPeak;
          }`);
    };
    if(loose)material.defines.LOOSE='';
    material.customProgramCacheKey=()=>'cast-1';
    film(material);
    return material;
  }

  // ---- Heads ---------------------------------------------------------------
  // Rings of [height, half width, half depth, cx, cz] give the skull. The front
  // is then modelled: sockets, brow, nose, cheeks, lips and chin. -Z is forward.
  const bump=(x,y,cx,cy,rx,ry)=>Math.exp(-(((x-cx)/rx)**2+((y-cy)/ry)**2));
  function head(rows,{plain=false,age=0,broad=1,across=64,up=0}={}){
    // Rows crowd around the lips, nose and eyes, where a few millimetres matter.
    const heights=[];
    if(up)for(let j=0;j<=up;j++)heights.push(rows[0][0]+(rows.at(-1)[0]-rows[0][0])*j/up);
    else for(const [from,to,n] of [[rows[0][0],-.054,7],[-.054,-.012,20],[-.012,.040,12],[.040,.128,20],[.128,.215,6],[.215,rows.at(-1)[0],7]])
      for(let j=0;j<n;j++)heights.push(from+(to-from)*j/n);
    if(!up){heights.push(rows.at(-1)[0]);up=heights.length-1;}
    const at=[],uv=[],ix=[],low=rows[0][0],high=rows.at(-1)[0];
    const ring=y=>{
      let i=1;while(i<rows.length-1&&rows[i][0]<y)i++;
      const a=rows[i-1],b=rows[i],t=Math.min(1,Math.max(0,(y-a[0])/(b[0]-a[0]))),s=t*t*(3-2*t)*.45+t*.55;
      return [1,2,3,4].map(k=>(a[k]||0)+((b[k]||0)-(a[k]||0))*s);
    };
    for(let j=0;j<=up;j++)for(let i=0;i<=across;i++){
      // Half the columns cover the face.
      const u=i/across,w=u*2-1,a=Math.PI*(w*.55+.45*w*w*w),y=heights[j],t=(y-low)/(high-low);
      const [rx,rz,cx,cz]=ring(y);
      let x=cx-rx*Math.sin(a),z=cz-rz*Math.cos(a);
      const front=Math.max(0,Math.cos(a)),m=Math.abs(x);
      let out=0;
      if(plain)out+=-.0035*bump(m,y,.053,.082,.026,.017)+.004*bump(m,y,.074,.038,.026,.024);
      else{
        out+=-.0125*bump(m,y,.053,.080,.027,.017)+.0065*bump(m,y,.055,.113,.036,.011)+.003*bump(m,y,0,.112,.02,.014);
        out+=.0085*bump(m,y,.074,.040,.026,.023);
        const bridge=Math.min(1,Math.max(0,(.104-y)/.066));
        if(y>.018&&y<.112)out+=(.009+.031*bridge**1.25)*Math.exp(-((x/(.0085+.0060*bridge))**2))*Math.min(1,(y-.018)/.012);
        out+=.0135*bump(m,y,.0150,.030,.0080,.0085);
        out+=.0095*bump(m,y,0,-.0230,.026,.0060)+.0112*bump(m,y,0,-.0405,.0205,.0070)-.0068*bump(m,y,0,-.0314,.033,.0026);
        out+=-.0035*bump(m,y,0,-.055,.03,.007)+.0085*bump(m,y,0,-.080,.027,.015);
        out-=age*(.004*bump(m,y,.045,.006,.007,.03)+.002*bump(m,y,.052,.058,.024,.004));
      }
      const jaw=.006*bump(m,y,.092,-.045,.022,.024)*broad;
      z-=out*front;x+=Math.sign(x)*jaw;
      at.push(x,y,z);uv.push(u,t);
      if(i&&j){const d=j*(across+1)+i,c=d-1,b=c-across-1;ix.push(b,c,b+1,b+1,c,d);}
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(at,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.setIndex(ix);g.computeVertexNormals();
    const n=g.attributes.normal;
    for(let j=0;j<=up;j++){
      const i=j*(across+1),k=i+across,q=v().fromBufferAttribute(n,i).add(v().fromBufferAttribute(n,k)).normalize();
      n.setXYZ(i,q.x,q.y,q.z);n.setXYZ(k,q.x,q.y,q.z);
    }
    return g;
  }
  // Hair as a shell over the same skull. `line` gives the hairline height by angle
  // (0 at the face, pi at the nape). It starts flush and gains volume.
  function scalp(rows,{thick=.014,front=.158,side=.085,ear=.070,nape=-.055,peak=.006,across=56,up=20}={}){
    const at=[],uv=[],ix=[],high=rows.at(-1)[0]+thick*1.2;
    const ring=y=>{
      let i=1;while(i<rows.length-1&&rows[i][0]<y)i++;
      const a=rows[i-1],b=rows[i],t=Math.min(1,Math.max(0,(y-a[0])/(b[0]-a[0]))),s=t*t*(3-2*t)*.45+t*.55;
      return [1,2,3,4].map(k=>(a[k]||0)+((b[k]||0)-(a[k]||0))*s);
    };
    const S=(a,b,x)=>{const t=A.clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
    const line=a=>{
      a=Math.abs(a);
      const brow=front-peak*Math.exp(-((a/.16)**2))+.008*Math.exp(-(((a-.42)/.22)**2));
      return a<1.42?brow+(side-brow)*S(.62,1.18,a)+(ear-.10-side)*S(1.22,1.36,a)*(1-S(1.38,1.42,a)):ear+(nape-ear)*S(1.75,2.35,a);
    };
    for(let j=0;j<=up;j++)for(let i=0;i<=across;i++){
      const a=(i/across*2-1)*Math.PI,t=j/up,l=line(a)+.0022*Math.sin(a*37),y=l+(high-l)*(1-(1-t)**1.35);
      const [rx,rz,cx,cz]=ring(Math.min(y,rows.at(-1)[0])),grow=thick*S(0,.32,t)+.0018;
      // Above the brow the crown closes as one round dome.
      const dome=rows.find(r=>r[0]>=.15),cap=y>dome[0]?Math.sqrt(Math.max(0,1-((y-dome[0])/(high-dome[0]))**2)):1;
      const [bx,bz]=y>dome[0]?[dome[1],dome[2]]:[rx,rz];
      const lump=1+.012*Math.sin(a*11+t*2)*t;
      at.push(cx-(bx+grow)*cap*Math.sin(a)*lump,y,cz-(bz+grow)*cap*Math.cos(a)*lump);uv.push(i/across,t);
      if(i&&j){const d=j*(across+1)+i,c=d-1,b=c-across-1;ix.push(b,c,b+1,b+1,c,d);}
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(at,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.setIndex(ix);g.computeVertexNormals();
    const n=g.attributes.normal;
    for(let j=0;j<=up;j++){
      const i=j*(across+1),k=i+across,q=v().fromBufferAttribute(n,i).add(v().fromBufferAttribute(n,k)).normalize();
      n.setXYZ(i,q.x,q.y,q.z);n.setXYZ(k,q.x,q.y,q.z);
    }
    return g;
  }
  // Paint for that head: warmth on cheeks, nose and ears, shade in the sockets, lips.
  function complexion(base,{plain=false,lip='#8c4438',blush=1,shadow='#6a3426'}={}){
    const c=new T.Color(),skin=new T.Color(base),red=new T.Color(base).lerp(new T.Color('#c2452f'),.42),dark=new T.Color(shadow),mouth=new T.Color(lip);
    return (x,y,z)=>{
      const m=Math.abs(x),front=z<-.03?1:0;
      c.copy(skin);
      c.lerp(red,front*blush*Math.min(.46,.34*bump(m,y,.072,.030,.030,.024)+.42*bump(m,y,0,.034,.017,.016)+.12*bump(m,y,0,-.08,.03,.018)));
      c.lerp(dark,front*(.42*bump(m,y,.053,.081,.034,.017)+.20*bump(m,y,.105,.005,.03,.05)+.16*bump(m,y,.018,.050,.006,.03)+.30*bump(m,y,0,-.056,.026,.005)));
      if(!plain){
        // Lips with an edge: a bow above, a fuller curve below, a dark line between.
        const half=Math.max(0,1-(m/.0305)**2),top=-.0312+.0098*Math.sqrt(half)-.0026*Math.exp(-((m/.0055)**2)),base=-.0312-.0132*Math.sqrt(half);
        if(half>0)c.lerp(mouth,front*.74*Math.min(1,Math.max(0,(top-y)/.0025+.5))*Math.min(1,Math.max(0,(y-base)/.0030+.5)));
      }
      if(!plain)c.lerp(dark,front*.85*bump(m,y+.05*m*m,0,-.0314,.029,.0017));
      c.lerp(dark,.55*Math.min(1,Math.max(0,(-.070-y)/.05)));
      return c;
    };
  }

  // Eyes, lids, lashes and brows laid on the modelled face.
  function features({head,side,put,oval,cord,skull,hair,woman,young,brow,skin}){
    const p=skull.attributes.position;
    const depth=(x,y)=>{
      let sum=0,all=0;
      for(let i=0;i<p.count;i++){
        if(p.getZ(i)>-.03)continue;
        const d=(p.getX(i)-x)**2+(p.getY(i)-y)**2;
        if(d<1.6e-4){const w=1/(d+1e-7);sum+=w*p.getZ(i);all+=w;}
      }
      return all?sum/all:-.12;
    };
    const lid='#'+new T.Color(skin).lerp(new T.Color('#6a3426'),.30).getHexString();
    const ink='#1c1315',big=woman?1.08:young?1.12:.94;
    for(const s of side){
      const at=(x,y,lift)=>[s*x,y,depth(s*x,y)-lift],eye=depth(s*.052,.079);
      oval(head,s*.052,.0775,eye+.0085,.0225*big,.0095*big,.0165,'#a8988a',0,s*.10,0,EYE);
      oval(head,s*.0505,.0782,eye-.0058,.0094*big,.0090*big,.0034,'#2c1711',0,0,0,EYE);
      oval(head,s*.0505,.0782,eye-.0082,.0048,.0050,.0018,'#080506',0,0,0,EYE);
      // The upper lid rests over the iris, so nobody stares.
      const upper=[at(.0275,.0745,.0030),at(.039,.0835,.0085),at(.055,.0862,.0090),at(.069,.0830,.0060),at(.0795,.0775,.002)];
      cord(head,upper.map(([x,y,z])=>[x,y+.0052,z+.0030]),.0062,lid);
      cord(head,upper,woman?.0028:.0019,ink);
      if(woman)cord(head,[upper[4],at(.090,.0825,.002)],.0020,ink);
      cord(head,[at(.029,.0725,.003),at(.044,.0680,.0055),at(.060,.0680,.0055),at(.077,.0745,.002)],woman?.0014:.0030,woman?ink:lid);
      const lift=woman?.004:0,arch=[at(.021,.1055,.002),at(.045,.1165+lift,.0035),at(.070,.1175+lift,.003),at(.094,.1065+lift,.001)];
      cord(head,arch,woman?.0034:young?.0036:.0043,brow);
      if(!woman)cord(head,arch.slice(0,3).map(([x,y,z])=>[x,y-.0045,z+.0005]),young?.0026:.0034,brow);
      // Nostrils keep the nose from reading as a wedge.
      oval(head,s*.0085,.0225,depth(s*.0085,.0225)+.0012,.0045,.0028,.003,'#4a221a',0,0,0,SKIN);
    }
  }
  // One light head for a whole crowd, drawn once per townsperson.
  function townsface(){
    const parts=[],bone=null,skin='#b0744f',hair='#231a1c',local=new T.Matrix4();
    const put=(b,g,colour,mat=0,m=null,blend=null,kind=colour===hair?HAIR:SKIN)=>{if(m)g.applyMatrix4(m);parts.push([g,colour,kind]);};
    const oval=(b,x,y,z,w,h,d,col,mat=0,rz=0,rx=0,kind)=>{
      local.compose(v(x,y,z),new T.Quaternion().setFromEuler(new T.Euler(rx,0,rz)),v(w,h,d));
      put(b,new T.SphereGeometry(1,7,5),col,mat,local,null,kind);
    };
    const cord=(b,points,r,col)=>put(b,new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>v(...p))),4,r,3,false),col,0,null,null,col===hair?HAIR:SKIN);
    const rows=[[-.112,.040,.056,0,-.036],[-.094,.066,.079,0,-.030],[-.066,.088,.100,0,-.020],[-.026,.107,.118,0,-.004],
      [.036,.121,.129],[.095,.129,.133],[.150,.130,.130],[.207,.117,.115],[.248,.083,.09],[.266,.012,.018]];
    const face=head(rows,{across:28,up:24}),low=face.clone();
    put(bone,face,complexion(skin),0,null,null,SKIN);
    features({head:bone,side:[-1,1],put,oval,cord,skull:low,hair,woman:false,young:true,brow:hair,skin});
    put(bone,scalp(rows,{across:22,up:8}),hair);oval(bone,0,.235,.125,.075,.070,.070,hair);
    const at=[],normal=[],tint=[],finish=[],ix=[],c=new T.Color();
    for(const [g,colour,kind] of parts){
      const o=at.length/3,p=g.attributes.position;
      for(const i of g.index.array)ix.push(i+o);
      at.push(...p.array);normal.push(...g.attributes.normal.array);
      for(let i=0;i<p.count;i++){
        if(typeof colour==='function')c.copy(colour(p.getX(i),p.getY(i),p.getZ(i)));else c.set(colour);
        tint.push(c.r,c.g,c.b);finish.push(kind);
      }
      g.dispose();
    }
    low.dispose();
    const g=new T.BufferGeometry();
    for(const [name,list,size] of [['position',at,3],['normal',normal,3],['color',tint,3],['finish',finish,1]])g.setAttribute(name,new T.Float32BufferAttribute(list,size));
    g.setIndex(ix);return g;
  }
  const painted=(options={})=>{
    const m=new T.MeshStandardMaterial({vertexColors:true,metalness:0,roughness:.85,...options});
    m.userData.dry=true;return finish(m,{kind:'painted'});
  };
  // Palm, four jointed fingers and a thumb. `flat` spreads the fingers across x,
  // as a shaft or hoop needs. Otherwise the palm faces the thigh.
  function hand({h,s,put,oval,skin,closed=false,flat=false}){
    const back=-.017,w0=closed?back:0;
    const map=(u,y,w)=>flat?v(-s*u,y,-w):v(-s*w,y,-u);
    const up=v(0,1,0),m=new T.Matrix4();
    function limb(a,b,r){
      const p=map(...a),q=map(...b),d=q.clone().sub(p),len=d.length();
      m.compose(p.lerp(q,.5),new T.Quaternion().setFromUnitVectors(up,d.normalize()),v(1,1,1));
      put(h,new T.CapsuleGeometry(r,len,3,8),skin,0,m);
    }
    const palm=new T.SphereGeometry(1,14,10);
    palm.scale(...(flat?[.043,.050,.0185]:[.0185,.050,.043]));palm.translate(...map(0,-.044,w0).toArray());
    put(h,palm,skin);
    const heel=new T.SphereGeometry(1,10,8);
    heel.scale(...(flat?[.031,.034,.024]:[.024,.034,.031]));heel.translate(...map(0,-.012,w0).toArray());
    put(h,heel,skin);
    for(let j=0;j<4;j++){
      const u=(1.5-j)*.0186,size=[.94,1.06,1,.84][j];
      let y=-.080-(j===1||j===2?.004:0),w=w0,turn=0;
      const bends=closed?[.75,1.35,1.0]:[.20+.05*j,.28+.05*j,.22];
      [.036,.026,.019].forEach((length,k)=>{
        turn+=bends[k];
        const y1=y-Math.cos(turn)*length*size,w1=w+Math.sin(turn)*length*size;
        limb([u,y,w],[u*(closed?1:.96),y1,w1],(.0118-.0010*k)*size);y=y1;w=w1;
      });
    }
    const a=[.030,-.026,w0+.004],b=[.049,-.056,w0+.017],c=closed?[.040,-.082,w0+.037]:[.054,-.084,w0+.021];
    limb(a,b,.0135);limb(b,c,.0105);
  }

  // ---- Steel, brass and iron -----------------------------------------------
  const metals=new Map();
  function metal(color,roughness=.26,{painted=false}={}){
    const key=[color,roughness,painted].join('/');
    if(!metals.has(key)){
      const m=new T.MeshStandardMaterial({color,metalness:.95,roughness,vertexColors:painted,side:painted?T.DoubleSide:T.FrontSide});
      m.userData.fitted=true;metals.set(key,A.glint(finish(m,{kind:'metal'})));
    }
    return metals.get(key);
  }
  const steel=()=>metal(0xffffff,.2,{painted:true});

  // ---- Loose cloth ---------------------------------------------------------
  // Two chains of points per ribbon, joined across. They hang from a bone, trail
  // behind movement, catch the wind and slide off the body.
  let silk=null;
  function ribbon(world,{root,bone,left,right,length,colour,trim,rows=9,flutter=1,taper=1,body}){
    const cols=6,count=(rows+1)*(cols+1),at=new Float32Array(count*3),rest=[],tint=[],uv=[],ix=[];
    const a=new T.Color(colour),b=new T.Color(trim),width=Math.hypot(...left.map((n,i)=>n-right[i]));
    for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
      const u=i/cols,t=j/rows,k=j*(cols+1)+i,c=i===0||i===cols||j===rows?b:a;
      rest.push((u-.5)*width,1.45-t*length,.2);tint.push(c.r,c.g,c.b);uv.push(u,t);
      if(i&&j)ix.push(k-cols-2,k-1,k,k-cols-2,k,k-cols-1);
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.BufferAttribute(at,3).setUsage(T.DynamicDrawUsage));
    g.setAttribute('normal',new T.BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage));
    for(const [name,list,size] of [['rest',rest,3],['color',tint,3],['uv',uv,2]])g.setAttribute(name,new T.Float32BufferAttribute(list,size));
    g.setIndex(ix);
    if(!silk){
      const maps=window.AstraMaterials?.silk;
      silk=new T.MeshStandardMaterial({map:maps?.map||null,normalMap:maps?.normalMap||null,normalScale:new T.Vector2(.3,.3),vertexColors:true,metalness:0,roughness:.85,side:T.DoubleSide});
      silk.userData.fitted=true;finish(silk,{kind:'silk',loose:true});
    }
    const mesh=new T.Mesh(g,silk);
    mesh.name='Loose silk';mesh.frustumCulled=false;mesh.castShadow=mesh.receiveShadow=true;mesh.visible=false;
    world.dynamic.add(mesh);
    const points=[0,1].map(()=>Array.from({length:rows+1},()=>({p:v(),q:v()}))),step=length/rows;
    const pins=[v(...left),v(...right)],anchor=[v(),v()],delta=v(),low=v(),high=v(),mid=v(),side=v(),across=v(),along=v();
    let ready=false,seed=rest.length*.13+length*7;
    function settle(){
      for(const c of [0,1])for(let j=0;j<=rows;j++){
        const o=points[c][j];o.p.copy(anchor[c]);o.p.y-=j*step;o.q.copy(o.p);
      }
      ready=true;
    }
    function shove(o,from,to,radius){
      // Push out of a leaning column between two joints.
      delta.copy(to).sub(from);const l=delta.lengthSq();
      const t=A.clamp(mid.copy(o.p).sub(from).dot(delta)/l,0,1);
      mid.copy(from).addScaledVector(delta,t);side.copy(o.p).sub(mid);
      const d=side.length();
      if(d<radius&&d>1e-5)o.p.addScaledVector(side,(radius-d)/d);
    }
    function update(dt,time,wind,reduced){
      mesh.visible=root.visible&&root.parent!==null;
      if(!mesh.visible){ready=false;return;}
      bone.updateWorldMatrix(true,false);
      for(const c of [0,1])bone.localToWorld(anchor[c].copy(pins[c]));
      if(!ready||anchor[0].distanceToSquared(points[0][0].p)>1.4)settle();
      body.hips.getWorldPosition(low);body.chest.getWorldPosition(high);
      const floor=root.position.y+.03,steps=A.clamp(Math.ceil(dt*120),1,6),h=Math.min(dt,.05)/steps;
      for(let n=0;n<steps&&h>0;n++){
        const now=time+n*h;
        for(const c of [0,1])for(let j=0;j<=rows;j++){
          const o=points[c][j];
          if(!j){o.p.copy(anchor[c]);o.q.copy(o.p);continue;}
          const t=j/rows,gust=reduced?0:flutter*(.55+.45*Math.sin(now*1.3+seed));
          const drag=Math.exp(-2.6*h);
          delta.copy(o.p).sub(o.q).multiplyScalar(drag);
          if(delta.lengthSq()>.04)delta.setLength(.2);
          o.q.copy(o.p);o.p.add(delta);
          const hh=h*h;
          o.p.y-=6.4*hh;
          o.p.x+=hh*gust*(wind.x+1.7*Math.sin(now*5.1-t*5.3+c*.7+seed))*t;
          o.p.z+=hh*gust*(wind.z+1.5*Math.sin(now*4.3-t*4.7+c*.9+seed*2.))*t;
        }
        for(let pass=0;pass<4;pass++){
          for(const c of [0,1])for(let j=1;j<=rows;j++){
            const p=points[c][j-1].p,q=points[c][j].p;delta.copy(q).sub(p);const d=delta.length()||1e-5,k=(d-step)/d;
            if(j===1)q.addScaledVector(delta,-k);else{p.addScaledVector(delta,k*.5);q.addScaledVector(delta,-k*.5);}
          }
          for(let j=1;j<=rows;j++){
            const p=points[0][j].p,q=points[1][j].p,want=width*(1+(taper-1)*j/rows);
            delta.copy(q).sub(p);const d=delta.length()||1e-5,k=(d-want)/d*.5;
            p.addScaledVector(delta,k);q.addScaledVector(delta,-k);
          }
          for(const c of [0,1])for(let j=2;j<=rows;j++){
            const o=points[c][j];shove(o,low,high,body.radius);
            mid.set(root.position.x,root.position.y+.1,root.position.z);
            along.copy(mid);shove(o,along.clone(),low,body.radius*.82);
            if(o.p.y<floor){o.p.y=floor;o.q.x+=(o.p.x-o.q.x)*.5;o.q.z+=(o.p.z-o.q.z)*.5;}
          }
        }
      }
      // A soft fold runs down the strip between the two chains.
      for(let j=0;j<=rows;j++){
        const p=points[0][j].p,q=points[1][j].p,before=points[0][Math.max(0,j-1)].p,after=points[0][Math.min(rows,j+1)].p;
        across.copy(q).sub(p);along.copy(after).sub(before);side.crossVectors(across,along).normalize();
        for(let i=0;i<=cols;i++){
          const u=i/cols,k=(j*(cols+1)+i)*3,fold=Math.sin(u*Math.PI*3+j*.33)*.011*(1-.35*j/rows)*Math.sin(Math.PI*Math.min(1,Math.max(0,u)));
          at[k]=p.x+across.x*u+side.x*fold;at[k+1]=p.y+across.y*u+side.y*fold;at[k+2]=p.z+across.z*u+side.z*fold;
        }
      }
      g.attributes.position.needsUpdate=true;g.computeVertexNormals();
    }
    return {mesh,points,update,reset(){ready=false;}};
  }

  // ---- Mira ----------------------------------------------------------------
  // She is a spirit after the Prologue. Light gathers at her edges, motes rise
  // from her, and she shimmers when Arun's hand comes near.
  function spirit(){return {level:{value:.6},reach:{value:0},smoke:0};}
  function motes(state,count=46){
    const at=[],life=[],r=A.rng(4417);
    for(let i=0;i<count;i++){
      const a=r()*6.283,d=.22+.30*Math.sqrt(r());
      at.push(Math.cos(a)*d,.15+r()*1.35,Math.sin(a)*d);life.push(r(),.07+.10*r(),r()*6.283,.5+r());
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(at,3));g.setAttribute('life',new T.Float32BufferAttribute(life,4));
    const o=new T.Points(g,new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,
      uniforms:{castTime:shared.castTime,spiritLevel:state.level,spiritReach:state.reach},
      vertexShader:`uniform float castTime,spiritReach;attribute vec4 life;varying float glow;
      void main(){
        float k=fract(life.x+castTime*life.y);vec3 p=position;
        p.y+=k*.75;p.xz+=.07*vec2(sin(castTime*.9+life.z),cos(castTime*.7+life.z*1.7))*(.4+k);
        p.xz*=1.-.35*spiritReach*sin(k*3.14);
        glow=sin(k*3.1416)*(.55+.45*sin(castTime*3.+life.z*5.));
        vec4 q=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*q;gl_PointSize=clamp(15.*life.w/max(.5,-q.z),1.,9.);
      }`,
      fragmentShader:`uniform float spiritLevel,spiritReach;varying float glow;
      void main(){
        float a=smoothstep(.5,.05,length(gl_PointCoord-.5))*max(0.,glow)*spiritLevel;
        gl_FragColor=vec4(mix(vec3(.55,1.5,1.7),vec3(2.2,1.7,.8),.35)*a*(.8+1.4*spiritReach),a*.25);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`}));
    o.name='Spirit motes';o.frustumCulled=false;o.renderOrder=6;
    return o;
  }

  // ---- Per area and per frame ----------------------------------------------
  const showers={storm:1,fire:.22,river:.30,market:.35};
  const near=v(),reach=v();
  function weather(world){
    shared.castRain.value=showers[world.stage]??0;
    // Rainwater gets its own reflective layer on lacquer and steel, on High and up.
    const coat=shared.castRain.value>.5&&(world.quality==='native'||world.quality==='ultra');
    world.scene?.traverse(o=>{for(const m of [].concat(o.material||[]))film(m,coat);});
    weather.coat=coat;
    for(const m of metals.values())film(m,coat);
    if(silk)film(silk,coat);
  }
  function film(m,coat=weather.coat){
    if(!m?.defines||!('CAST_PLATE' in m.defines||'CAST_METAL' in m.defines)||('USE_CLEARCOAT' in m.defines)===!!coat)return;
    if(coat)m.defines.USE_CLEARCOAT='';else delete m.defines.USE_CLEARCOAT;
    m.needsUpdate=true;
  }
  // Everyone on stage is listed here, so cloth and Mira's light know their bodies.
  const presence={gate:.85,gateNight:.95,river:.8,bell:1,market:.62,storm:.75,fire:.7,hall:.6};
  function join(world,name,rig){
    const people=world.people??=new Set(),me={name,world,...rig,cloth:[],input:null,exact:!!rig.exact};
    people.add(me);
    me.regard=()=>regard(me);
    me.motion=A.animate?new A.animate.AnimationController(me):null;
    me.costume=A.characters?.has(name)?A.characters.dress(world,name,me):null;
    const girth={hips:rig.hips,chest:rig.chest,radius:name==='Nao'?.17:.205};
    const tail=spec=>me.cloth.push(ribbon(world,{root:rig.root,body:girth,...spec}));
    if(name==='Arun'){
      tail({bone:rig.chest,left:[-.235,.31,.150],right:[-.095,.335,.185],length:.98,colour:'#a92f37',trim:'#c79a5c',taper:1.25});
      tail({bone:rig.chest,left:[-.175,.325,.165],right:[-.055,.335,.190],length:.72,colour:'#8d2630',trim:'#b98b50',taper:1.2,rows:8});
    }else if(name==='Nao'){
      for(const s of [-1,1])tail({bone:rig.head,left:[.012*s-.018,.10,.150],right:[.012*s+.018,.098,.152],length:.40+.05*s,colour:'#e2a63a',trim:'#c98a2c',rows:6,flutter:1.5});
    }else if(name==='Mira'&&rig.spirit){
      rig.spirit.level.value=presence[world.stage]??.6;
      me.motes=motes(rig.spirit);rig.root.add(me.motes);
    }
    return me;
  }
  // Heroes watch the nearest foe, foes watch the hero, everyone else looks at company.
  const hero=p=>p.name==='Arun'||p.name==='Mira',friend=new Set(['Arun','Mira','Nao','aunt','child','deckhand']);
  function regard(me){
    let best=null,score=64;
    for(const p of me.world.people){
      if(p===me||!p.root.visible||(p.input?.life??1)<1)continue;
      const d=p.root.position.distanceToSquared(me.root.position),foe=friend.has(p.name)!==friend.has(me.name);
      const s=foe?d:hero(p)?d*2.2+4:d*4+8;
      if(s<score&&d>.09){score=s;best=p;}
    }
    // Last frame's joint is close enough, and costs nothing.
    return best?near.setFromMatrixPosition(best.head.matrixWorld).setY(near.y+.05*best.scale):null;
  }
  // Take the finishing pose off again, so the simulation continues from its own.
  function rest(world){if(world.people)for(const p of world.people)p.motion?.rest();}
  // A group can leave with its people inside, so look all the way up.
  function onStage(o,scene){while(o.parent)o=o.parent;return o===scene;}
  function retire(people,p){
    for(const c of p.cloth){c.mesh.removeFromParent();c.mesh.geometry.dispose();}
    p.costume?.dispose();people.delete(p);
  }
  // Leaving an area lets go of everyone who left with it.
  function clear(world){
    if(world.people)for(const p of world.people)if(!onStage(p.root,world.scene))retire(world.people,p);
  }
  function wear(p,dt){
    if(!p.costume)return;
    try{p.costume.update(dt,p.world);}
    catch(error){p.costume.remove();p.costume=null;A.characters.reject(p.name,error);}
  }
  const wind=v();
  let last=0;
  function tick(world){
    shared.castTime.value=world.reduced?world.time*.35:world.time;
    const people=world.people,dt=A.clamp(world.time-last,0,.1);
    last=world.time;
    if(!people)return;
    for(const p of people)if(!onStage(p.root,world.scene))retire(people,p);
    for(const p of people){p.motion?.update(dt,world);wear(p,dt);p.follow?.();}
    const blow=world.stage==='storm'?3.2:world.stage.startsWith('gate')||world.stage==='bell'?1.5:world.stage==='hall'||world.stage==='market'?.25:.9;
    wind.set(blow*(.7+.3*Math.sin(world.time*.7)),0,blow*.5*Math.sin(world.time*.41));
    for(const p of people)for(const c of p.cloth)c.update(dt,world.time,wind,world.reduced);
    for(const mira of people){
      if(!mira.spirit)continue;
      let gap=9;
      mira.chest.getWorldPosition(near);
      for(const p of people)if(p.name==='Arun'&&p.root.visible)for(const h of p.hand)gap=Math.min(gap,h.getWorldPosition(reach).distanceTo(near));
      const want=A.clamp(1-(gap-.34)/.42,0,1);
      mira.spirit.reach.value+=(want*(world.reduced?.45:1)-mira.spirit.reach.value)*.08;
    }
  }
  A.cast={clear,townsface,painted,rest,features,scalp,hand,metal,steel,ribbon,join,CLOTH,SKIN,HAIR,LEATHER,EYE,EMBER,shared,finish,head,complexion,spirit,motes,weather,film,tick};
})();
