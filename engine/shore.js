// East port, Chapter I. The route, camera and physics stay in World / Terrain.
// Review tiers 1–4 are selected only by the isolated capture driver.
(()=>{
  'use strict';
  const A=Astra3D,{T,mesh,v,rng,clamp}=A,{group,tube,slab,foregroundRail,posts,roofGeometry}=A.places.kit;
  const pi=Math.PI,tau=pi*2,linear=hex=>new T.Color(hex).convertSRGBToLinear();
  const build=(w,land,{sky,tide,key,fill,rim,batch})=>{
    const tier=A.shore.review?.tier??4,night=w.stage==='gateNight'&&!A.shore.review?.sunset,lit=tier>=3,air=tier===4;
    const level=w.level,rand=rng(3367),wind=A.places.breeze,scene=w.scene;
    w.obstacles=[];w.loose=[];w.tethers=[];w.moored=null;
    const extras=group(scene,0,0,0),sites=posts(level),moving=[],woven=new Map();
    const mCache={},catalog={};
    const shade=new T.MeshStandardMaterial({color:linear(0xafa99b),roughness:.9,side:T.DoubleSide});
    function material(name,color,rough=.83,metal=0,map=null,bump=.50,glow=0){
      const maps=map?AstraMaterials[map]:null;
      catalog[name]={color,rough,metal,map,bump,glow};
      const m=new T.MeshStandardMaterial(tier===1?{color:linear(0xb5afa2),roughness:.87}:
        {color:linear(color),roughness:rough,metalness:metal,...(maps||{}),normalScale:new T.Vector2(bump,bump),
          emissive:lit&&glow?linear(color):0,emissiveIntensity:glow});
      m.name=name;mCache[name]=m;
      return m;
    }
    const oak=material('Oiled oak',0x694334,.72),dark=material('Charred beam',0x392d30,.85),
      sap=material('New splice',0xad7850),tar=material('Tide line',0x2b3838,.42),
      red=material('Vermilion lacquer',0xa73722,.39,.045),wine=material('Undercoat',0x692a23,.45),
      bronze=material('Rubbed bronze',0xd7994c,.34,.76),patina=material('Bell bronze',0x90704b,.47,.66),
      iron=material('Strap',0x474244,.58,.54),rope=material('Hemp',0xc0915a,.94),
      wax=material('Rice paper',0xff9a3e,.84,0,null,0,night?1.48:.62),
      flame=material('Oil wick',0xffcf72,.88,0,null,0,3.1),
      lime=material('Lime plaster',0xc7a989,.93),clay=material('Exposed clay',0x95684e,.94),
      tile=material('Fired roof',0xcad2d9,1.12,.01,'tile',.72),
      eaves=material('Slate ridge',0x364048,.65),screen=material('Screen',0xffead0,1.14,0,'shutters'),
      paving=material('Grey sandstone',0xcbd5ef,1.12,.015,'stone',.36),
      pier=material('Salted planks',0xffebd7,1.2,.01,'wood',.52),
      stepMat=material('Stair block',0x998d7a),worn=material('Step lip',0xb4a995,.65),
      rock=material('Seawall',0x54565b),rock2=material('Repair stone',0x6b6964),
      moss=material('Lichen',0x526052,.93),
      alabaster=material('Distant masonry',0x958271),mount=material('Far shore',0x4c5962),
      curtain=material('Dyed linen',0xb73626,.91),navy=material('Washed indigo',0x354e61,.93),
      sail=material('Sailcloth',0xd6af7b,.96);
    for(const m of [tile,screen,curtain,navy,sail])m.side=T.DoubleSide;
    // Apply the salt-darkened tide band only to low timber and masonry.
    function patchShader(m,id,fragment){
      if(tier===1)return;
      m.onBeforeCompile=shader=>{
        shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',
          '#include <color_fragment>\nvec3 quay=cameraPosition-vViewPosition*mat3(viewMatrix);\n'+fragment);
      };
      m.customProgramCacheKey=()=>id;
    }
    const grain='float grain=sin(quay.y*29.+sin(quay.x*13.+quay.z*11.))*.035+sin(quay.x*97.+quay.z*73.+quay.y*1.6)*.04;';
    function weather(m,timber){
      if(tier===1||!AstraMaterials[timber?'wood':'stone']?.map)return;
      m.onBeforeCompile=s=>{
        s.uniforms.surface={value:AstraMaterials[timber?'wood':'stone'].map};
        const uv=timber?'vec2(quay.y*.24,(quay.x+quay.z)*.6)':'vec2((quay.x+quay.z)*.36,quay.y*.36)';
        const code=[
          '#include <color_fragment>',
          'vec3 quay=cameraPosition-vViewPosition*mat3(viewMatrix);',grain,
          'vec3 pat=texture2D(surface,'+uv+').rgb;',
          'float relief=dot(pat,vec3(.32,.60,.08));',
          'diffuseColor.rgb*=clamp(.23+relief*'+(timber?'3.14':'1.71')+',.29,1.45)*(.98+grain);',
          'diffuseColor.rgb*=.51+.49*smoothstep(-.16,.29,quay.y+grain);'
        ].join('\n');
        s.fragmentShader='uniform sampler2D surface;\n'+s.fragmentShader.replace('#include <color_fragment>',code);
      };
      m.customProgramCacheKey=()=>'quay-weather'+timber;
    }
    for(const m of [oak,dark,sap])weather(m,true);
    for(const m of [rock,rock2,lime,clay,stepMat,worn])weather(m,false);
    const paper=material('Printed lantern paper',0xffb96d,.91,0,'silk',.12,night?1.86:1.01);
    // Texture coordinates exist only while the material has a map.
    if(tier>1&&paper.map){
      // Original three-petal seal repeated on the lathed paper. Emission stays in the paper.
      paper.onBeforeCompile=s=>{
        s.fragmentShader=s.fragmentShader.replace('#include <emissivemap_fragment>',[
          '#include <emissivemap_fragment>',
          'vec2 mark=vec2(fract(vUv.x*4.+.5)-.5,vUv.y-.48);',
          'float curl=sin(vUv.x*181.+4.*sin(vUv.y*13.+vUv.x*57.));',
          'float spine=smoothstep(.36,.49,abs(fract(12.*vUv.x+.5)-.5));',
          'vec2 petals=vec2(abs(mark.x),mark.y);',
          'float leaf=min(length(vec2(petals.x*1.9,petals.y-.025)),length(vec2((petals.x-.14-petals.y*.85)*1.76,petals.y*1.25)));',
          'float seal=1.-smoothstep(.123,.143,leaf);',
          'float light=.36+.64*pow(max(sin(vUv.y*3.14159),0.),.64);',
          'vec3 ink=mix(vec3(1.),vec3(.27,.062,.038),seal*.84);',
          'totalEmissiveRadiance*=ink*light*(.88+.068*curl-.16*spine)*vec3(1.,.62,.38);',
          'diffuseColor.rgb*=ink;'
        ].join('\n'));
      };
      paper.customProgramCacheKey=()=>'paper-seal';
    }
    patchShader(rope,'twine','float weave=sin(dot(quay,vec3(165.,161.,112.)));diffuseColor.rgb*=.71+.13*weave;');
    for(const m of [bronze,patina,red,wine])if(tier>1){
      m.onBeforeCompile=s=>{
        s.fragmentShader=s.fragmentShader.replace('gl_FragColor = vec4( outgoingLight, diffuseColor.a );',
          'outgoingLight+=vec3(.27,.22,.16)*pow(1.-abs(dot(normal,normalize(vViewPosition))),3.)*(.13+.8*metalnessFactor); gl_FragColor = vec4( outgoingLight, diffuseColor.a );');
      };
      m.customProgramCacheKey=()=>'quay-edge';
    }
    // A few shallow hollows, in world metres. Leave the high stone and deck diffuse.
    // Standing water returns the hour's sky, never light of its own.
    const wetSky={value:new T.Color(.145,.19,.215)};
    const hollows=[[-7.85,13.28,.64,.95],[-5.27,10.97,.57,.43],[-4.94,2.7,1.05,.45],
      [2.7,-4.05,.82,.66],[-2.65,-8.55,1.25,.72],[4.97,-10.07,.91,1.55],[.38,-11.4,1.17,.64],[8.78,-6.35,.7,1.08]];
    for(const [m,rows] of [[pier,hollows.slice(0,2)],[paving,hollows.slice(2)]])if(tier>1){
      m.onBeforeCompile=s=>{
        s.uniforms.wetSky=wetSky;
        const shape=rows.map(([x,z,a,b])=>'pool=min(pool,length((q-vec2('+x+','+z+'))/vec2('+a+','+b+')));').join('\n');
        s.fragmentShader='uniform vec3 wetSky;\n'+s.fragmentShader.replace('#include <roughnessmap_fragment>',[
          '#include <roughnessmap_fragment>',
          'vec2 q=(cameraPosition-vViewPosition*mat3(viewMatrix)).xz; float pool=100.;',shape,
          'pool+=.14*sin(q.y*15.+q.x*7.)+.08*cos(q.x*17.-q.y*12.)+.04*sin(q.x*49.+q.y*58.);',
          'float wet=1.-smoothstep(.77,1.19,pool); diffuseColor.rgb*=1.-.48*wet;',
          'roughnessFactor=mix(clamp(roughnessFactor,.50,.96),.18,wet);'
        ].join('\n')).replace('#include <normal_fragment_maps>',
          '#include <normal_fragment_maps>\n normal=normalize(mix(normal,normalize(vNormal),.89*wet));')
          .replace('gl_FragColor = vec4( outgoingLight, diffuseColor.a );',
            'outgoingLight+=wet*wetSky*(.25+.75*pow(1.-abs(dot(normal,normalize(vViewPosition))),2.));gl_FragColor = vec4( outgoingLight, diffuseColor.a );');
      };
      m.customProgramCacheKey=()=>'quay-hollows-'+m.name;
    }
    const box=(g,m,x,y,z,a,b,c,rx=0,ry=0,rz=0)=>mesh(g,'box',m,x,y,z,a,b,c,rx,ry,rz);
    const rod=(g,m,x,y,z,d,h,rx=0,rz=0)=>mesh(g,'cylinder',m,x,y,z,d,h,d,rx,0,rz);
    const orb=(g,m,x,y,z,a,b,c)=>mesh(g,'sphere',m,x,y,z,a,b,c);
    const line=(g,m,a,b,width,round=false)=>{
      const u=v(...a),d=v(...b).sub(u),p=u.addScaledVector(d,.5);
      const o=mesh(g,round?'cylinder':'box',m,p.x,p.y,p.z,width,d.length(),width);
      o.quaternion.setFromUnitVectors(v(0,1,0),d.normalize());return o;
    };
    const cord=(g,pts,r=.024,m=rope)=>tube(g,pts.map(p=>v(...p)),r,m,5);
    const torus=(g,m,x,y,z,d,r=.02,vertical=false)=>{
      const geo=new T.TorusGeometry(d/2,r,5,18);
      return mesh(g,geo,m,x,y,z,1,1,1,vertical?0:pi/2);
    };
    function face(g,m,pts,x=0,y=0,z=0){
      const poly=new T.Shape(pts.map(p=>new T.Vector2(...p)));
      return mesh(g,new T.ShapeGeometry(poly),m,x,y,z,1,1,1);
    }
    function lathe(g,m,x,y,z,points,n=18){
      const geom=new T.LatheGeometry(points.map(p=>new T.Vector2(...p)),n);
      return mesh(g,geom,m,x,y,z,1,1,1);
    }
    function bevel(g,m,x,y,z,a,b,c,k=.045){
      const pts=[[-a/2,-b/2],[a/2,-b/2],[a/2,b/2],[-a/2,b/2]];
      const shape=new T.Shape(pts.map(p=>new T.Vector2(...p)));
      const geo=new T.ExtrudeGeometry(shape,{steps:1,depth:c-2*k,bevelThickness:k,bevelSize:k,bevelSegments:1});
      return mesh(g,geo,m,x,y,z-c/2+k,1-2*k/a,1-2*k/b,1);
    }
    // Match the loaded wood and stone UV transforms without altering other stages' textures.
    for(const f of level.surfaces){
      const width=f.x1-f.x0,depth=f.z1-f.z0,x=(f.x1+f.x0)/2,z=(f.z1+f.z0)/2,y=(f.h1+f.h0)/2;
      const deck=['jetty','Hurry','gangway'].includes(f.id),stair=f.id.startsWith('step');
      const mat=deck?pier:paving;
      const geo=new T.BoxGeometry(width,.155,depth),pos=geo.attributes.position,uv=geo.attributes.uv;
      for(let i=0;i<pos.count;i++){
        const u=pos.getX(i)+x,zz=pos.getZ(i)+z;
        pos.setY(i,pos.getY(i)+pos.getZ(i)*f.grade);
        const rim=Math.abs(geo.attributes.normal.getY(i))<.5;
        uv.setXY(i,(rim?u+zz+16:u+16)/(deck?5*3.35:7*2.65),
          (rim?pos.getY(i)+y:20-zz)/(deck?9*1.78:10*2.65));
      }
      geo.computeVertexNormals();mesh(land,geo,mat,x,y-.078,z,1,1,1);
      if(!deck){
        slab(land,rock,x,y-1.6,z,width,2.96,depth,f.grade);
      }else{
        for(const s of [-1,1]){
          const edge=x+s*(width*.5-.11);
          slab(land,oak,edge,y-.155,z,.22,.36,depth,f.grade);
          for(let j=0;j<depth/.54;j++){
            const p=f.z0+.22+j*.54;
            if(p<f.z1)rod(land,iron,edge,y+(p-z)*f.grade+.027,p,.055,.014);
          }
        }
        for(let j=0;j<Math.floor(depth/.30);j++){
          const dz=(j+.5)*depth/Math.floor(depth/.30)-depth/2;
          box(land,dark,x,y+f.grade*dz+.001,z+dz,width-.43,.004,.009);
        }
      }
      if(stair){
        for(let j=0;j<7;j++){
          const xx=f.x0+(j+.5)*width/7,k=width/7-.012;
          bevel(land,j===2?rock2:stepMat,xx,y-.088,f.z1-.083,k,.184,.196,.025);
          const wear=.009+.009*rand();
          bevel(land,worn,xx,y-.006,f.z1-.056,k-.025,.018,.129,wear*.43);
          if((j+f.z1)%3===0)box(land,rock,xx-.15,y-.016,f.z1+.015,.085,.031,.023,0,0,.15);
        }
      }
    }
    const rail=foregroundRail(tier===1?shade:dark,w.focusFeet);
    const trim=foregroundRail(tier===1?shade:oak,w.focusFeet);
    for(const b of level.colliders.filter(b=>b.edge)){
      const horizontal=b.hx>b.hz,l=2*Math.max(b.hx,b.hz),lo=b.height<.5;
      const gap=horizontal?0:b.grade||0;
      const n=Math.max(1,Math.ceil(l/2.38));
      const pos=t=>[b.x+(horizontal?t:0),b.base+gap*t,b.z+(horizontal?0:t)];
      for(let j=0;j<=n;j++){
        const [x,y,z]=pos(l*(j/n-.5));
        box(land,trim,x,y+b.height*.5,z,.16,b.height+.13,.16);
        box(land,iron,x,y+b.height+.046,z,.184,.069,.184);
        if(!lo){
          box(land,patina,x,y+.85,z,.175,.052,.175);
          mesh(land,'taper',dark,x,y+b.height+.126,z,.194,.099,.194);
        }
        if(!lo)box(land,rail,x,y+.14,z,.26,.29,.26);
      }
      for(const y of lo?[.27]:[.34,.97,1.1]){
        const a=pos(-l/2),c=pos(l/2);a[1]+=y;c[1]+=y;
        line(land,y>1?trim:rail,a,c,y===.97?.065:.114);
      }
    }
    // Sailcloth lashed over two sections of the back rail keeps the dark
    // shoulders readable against the shuttered houses after the bell.
    const drape=foregroundRail(tier===1?shade:sail,w.focusFeet);
    if(tier>1){
      drape.map=AstraMaterials.silk?.map??null;
      // Bleached version of the ochre sail pattern, with a darker bound hem.
      drape.color.copy(linear(0xffefdb)).multiplyScalar(2.12);
    }
    for(const [start,end,drop] of [[-5.85,-2.17,.91],[4.31,6.54,.83]]){
      const width=end-start;
      const panels=Math.round(width);
      for(let i=0;i<panels;i++){
        const dx=width/panels,c=start+dx*(i+.5),h=drop-.083*(i%2);
        box(land,drape,c,3.243-h*.5,-15.913,dx-.043,h,.022);
        box(land,drape,c,3.239,-16,dx-.043,.037,.191);
        for(const e of [.044,.108])
          box(land,trim,c,3.243-h+e,-15.897,dx-.043,.021,.012);
        for(const k of [-1,1])box(land,trim,c+k*(dx*.5-.107),3.217,-16,.052,.139,.225);
      }
    }
    // Stone quay faces and tide-cut ends below the walkable courses.
    for(const [x,z,l,angle,top] of [[-1.65,4.98,5,0,1.5],[5.36,4.98,9.3,0,1.5],
      [-6.01,-9.6,12.7,-pi/2,2.1],[10,-10.5,11,pi/2,2.1],[2,-16,16,pi,2.1]]){
      const g=group(land,x,0,z);g.rotation.y=angle;
      for(let h=top-.36;h>-.52;h-=.46)for(let j=0;j<Math.floor(l/1.34);j++){
        const off=h<.18?.16:.11;
        box(g,h<.18?tar:rand()<.45?rock2:rock,(j+.5)*1.34-l*.5,h,.015,1.311,.43,off,0,0,(rand()-.5)*.016);
      }
    }
    // Two parts salt, one part festival. The key post keeps its Stage 03 occlusion.
    function pile(x,z,h,d=.34,close=false){
      const g=group(land,x,0,z);
      rod(g,oak,0,h*.5-.26,0,d,h+.52);
      rod(g,tar,0,-.13,0,d+.012,.6);
      rod(g,sap,0,h+.003,0,d*.89,.015);
      if(close){
        for(let twist=0;twist<3;twist++){
          const points=[];
          for(let i=0;i<=288;i++){
            const a=tau*i/72,b=11*a+twist*tau/3,t=d*.5+.014+.011*Math.cos(b);
            points.push([t*Math.sin(a),h-.154-.059*i/72+.011*Math.sin(b),t*Math.cos(a)]);
          }
          cord(g,points,.017,twist===1?sap:rope);
        }
      }else for(let j=0;j<4;j++)torus(g,rope,0,h-.16-j*.053,0,d+.023,.029);
      for(let j=0;j<6;j++){
        const a=j*1.04;
        const t=box(g,dark,Math.sin(a)*d*.48,h*.49,Math.cos(a)*d*.48,.024,h*.71,.038);
        t.rotation.y=a;
      }
      return g;
    }
    for(const x of [-8.98,-4.22]){
      for(const z of [15.97,12.9,9.84,5.23])pile(x,z,z>10?1.02:z>6?1.28:2.12);
      cord(land,[[x,.86,15.94],[x,.58,14.41],[x,.83,12.9],[x,.64,11.54],[x,1,9.84]],.042);
    }
    const pierPost=group(land,-4.2,-.30,6.9);
    for(const k of [-1,1]){
      box(pierPost,oak,.51*k,3.08,0,1.006,6.16,1.22);
      for(const j of [-1,1])box(pierPost,dark,.82*k,3,j*.604,.153,5.96,.096);
      rod(pierPost,bronze,.5*k,3.34,.659,.1,.05,pi/2);
    }
    for(const y of [.49,1.17,3.3,5.64,6.07]){
      box(pierPost,y===3.3?wine:iron,0,y,0,2.143,y===3.3?.46:.15,1.31);
      if(y>3)box(pierPost,patina,0,y+.095,0,2.158,.032,1.33);
    }
    box(pierPost,dark,0,6.18,0,2.32,.18,1.49);
    for(let i=0;i<5;i++){
      const y=2.35+i*.068;
      box(pierPost,rope,0,y,0,2.11,.06,1.37,-.028,0,.024);
    }
    const rack=group(land,-6.67,1.5,.71);rack.rotation.y=.13;
    for(const k of [-1,1]){
      box(rack,oak,k*1.47,.78,0,.22,1.56,.28);
      box(rack,iron,k*1.47,.38,0,.25,.18,.32);
      box(rack,sap,k*1.46,.9,.17,.16,.77,.09,0,0,-.08*k);
    }
    box(rack,oak,0,1.34,0,3.25,.19,.24);
    for(const [x,l] of [[-.95,1.11],[-.21,.78],[.51,1.24],[.97,.93]]){
      for(let i=0;i<4;i++){
        const t=torus(rack,i===3?sap:rope,x+i*.014,1.37-l*.47,.17+i*.041,.45,.027,true);
        t.scale.set(1,l/.45,1);t.rotation.z=.07*x;
      }
      cord(rack,[[x,.77,.27],[x-.24,.57,.26],[x-.21,.16,.22]],.019);
    }
    const cover=group(land,-4.4,2.10,-9);cover.rotation.y=-.17;
    for(const i of [-1,0,1]){
      bevel(cover,oak,0,.37,i*1.02,.84,.736,.99,.025);
      for(const z of [-.31,.31])box(cover,iron,0,.39,i*1.02+z,.861,.75,.054);
      box(cover,sap,0,.748,i*1.02,.78,.025,.15);
    }
    // Folded and wet hems use the same eased wind phase as the crowns and water.
    function fabric(g,x,y,z,width,height,m,angle=0,ragged=true){
      const geometry=new T.PlaneGeometry(width,height,14,12),p=geometry.attributes.position,uv=geometry.attributes.uv;
      for(let i=0;i<p.count;i++){
        const u=uv.getX(i),t=1-uv.getY(i);
        p.setZ(i,t*(.065*Math.sin(u*19)+.067*Math.sin(8*u)+.05*t));
        p.setY(i,p.getY(i)+t*t*(.028*Math.sin(u*10)+(ragged&&t>.99?rand()*.098:0)));
      }
      geometry.computeVertexNormals();
      if(!woven.has(m))woven.set(m,m.clone());
      m=woven.get(m);
      if(!m.userData.woven){
        m.userData.woven=true;m.side=T.DoubleSide;
        m.onBeforeCompile=s=>{
          s.uniforms.eastWind=wind;
          s.vertexShader='uniform float eastWind;\n'+s.vertexShader.replace('#include <begin_vertex>',
            '#include <begin_vertex>\n float hem=pow(1.-uv.y,1.65);transformed.x+=hem*(.12+.13*sin(eastWind*1.6+position.x*.84+position.y*2.));transformed.z+=hem*.115*cos(position.y*3.+eastWind*1.1);');
          if(tier>1&&AstraMaterials.silk?.map)s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>',
            '#include <color_fragment>\n diffuseColor.rgb*=.50+.5*smoothstep(.05,.27,vUv.y+.042*sin(vUv.x*13.));');
        };
        if(tier>1)m.map=AstraMaterials.silk?.map??null;
        m.customProgramCacheKey=()=>'quay-woven'+tier;
      }
      mesh(g,geometry,m,x,y-height*.5,z,1,1,1,0,angle);
    }
    function lantern(g,x,y,z,scale=1){
      const o=group(g,x,y,z);o.scale.setScalar(scale);
      // The suspension point sits at the origin, so a swing cannot tear the cord.
      rod(o,dark,0,-.126,0,.023,.25);
      lathe(o,paper,0,-.54,0,[[.09,-.3],[.186,-.24],[.222,-.16],[.233,-.08],[.236,0],[.233,.08],[.222,.16],[.186,.24],[.09,.3]],16);
      for(const i of [-1,1]){
        rod(o,dark,0,-.54+i*.282,0,.263,.063);
        rod(o,bronze,0,-.54+i*.259,0,.281,.014);
        rod(o,patina,0,-.54+i*.164,0,.452,.009);
      }
      rod(o,wine,0,-.925,0,.046,.21);
      return o;
    }
    for(const [x,z,y] of sites){
      const post=group(land,x,y,z);
      rod(post,dark,0,.54,0,.139,1.08);
      rod(post,patina,0,.11,0,.23,.22);
      box(post,iron,0,1.04,0,.37,.073,.37);
      box(post,iron,0,1.67,0,.46,.084,.46);
      lantern(land,x,y+1.831,z,.87);
    }
    // Close fairlead on Hurry, angled toward the mooring rather than into the travel lane.
    const fair=pile(-4.39,19.36,2.79,.335,true);
    line(fair,dark,[-.85,2.69,-.33],[.11,2.69,.02],.103);
    line(fair,oak,[0,2.12,0],[-.49,2.69,-.19],.077);
    const flying=lantern(extras,-5.04,2.69,19.10,1.02);
    moving.push(t=>{flying.rotation.z=.095*Math.sin(t*1.6);flying.rotation.x=.08*Math.cos(t*1.4);});
    const loop=[[-4.27,2.48,19.29],[-4.13,1.79,18.92],[-4.05,.71,17.36],[-4.25,.92,15.91]];
    cord(land,loop,.031);
    for(let i=0;i<11;i++)cord(land,[[-4.51,2.51,19.53],[-4.68+.08*rand(),2.31,19.67],
      [-4.64+rand()*.20,2.04+rand()*.21,19.75+rand()*.074]],.0065,i%2?sap:rope);
    // Low freight winch on a pair of splayed legs. The drum, fall and load share one travel curve.
    const winch=group(land,-9.64,.45,10.13);
    for(const sign of [-1,1]){
      line(winch,oak,[0,-.76,sign*1.32],[0,3.69,0],.23);
      line(winch,dark,[0,.53,sign*.61],[-1.75,3.82,sign*.07],.137);
    }
    line(winch,oak,[.29,3.15,0],[-3.49,4.62,0],.27);
    cord(winch,[[.17,1,.09],[-.14,3.62,.09],[-3.32,4.72,.09]],.036);
    const drum=group(extras,-9.52,1.61,10.25);
    rod(drum,oak,0,0,0,.46,.91,pi/2);
    for(let i=-4;i<=4;i++)torus(drum,rope,0,0,i*.054,.51,.026,true);
    line(drum,bronze,[0,0,.47],[0,.47,.47],.064);
    const tackle=group(extras,-12.95,5.13,10.13);
    torus(tackle,patina,0,0,0,.44,.063,true);
    const fall=rod(tackle,rope,0,-1,0,.044,2);
    const load=group(tackle,0,-2,0);
    box(load,oak,0,-.48,0,.94,.59,.78);
    for(const x of [-.32,.32]){
      box(load,iron,x,-.48,0,.072,.621,.80);
      line(load,rope,[x,-.21,0],[0,.22,0],.044,true);
    }
    moving.push(t=>{
      const h=2.86+.66*Math.sin(t*.65);
      drum.rotation.z=3.4*h;
      fall.scale.y=h;fall.position.y=-h*.5;
      load.position.y=-h-.22;load.rotation.y=.24*Math.sin(t*.72);
    });
    // Occupied wharf behind the rope rack, outside the playable railing.
    const jet=group(land,-7.4,1.5,-.96);
    box(jet,oak,0,-.15,0,3.45,.26,2.18);
    for(const s of [-1,1])rod(jet,dark,s*1.53,.3,-.73,.17,4.27);
    cord(jet,[[-1.53,2.36,-.73],[0,2.22,-.73],[1.53,2.36,-.73]],.022);
    fabric(jet,-.91,2.29,-.71,.95,1.34,navy);
    fabric(jet,.02,2.23,-.71,.57,.91,sail);
    fabric(jet,.72,2.28,-.71,.67,1.47,curtain);
    box(jet,oak,.1,.59,.57,1.78,.11,.61);
    for(const s of [-1,1])box(jet,dark,.1+.76*s,.30,.57,.12,.6,.45);
    for(let i=0;i<3;i++){
      const x=-.38+i*.45;
      rod(jet,patina,x,.69,.57,.26,.092);
      orb(jet,flame,x,.813,.57,.064,.172,.059);
    }
    if(!night){
      const faceMat=material('Tender skin',0xa96842,.86),hair=material('Tied hair',0x261d1f);
      const human=group(land,-7.1,1.5,-.87);human.rotation.y=-.46;
      for(const side of [-1,1]){
        rod(human,dark,.14*side,.31,0,.16,.58);
        orb(human,dark,.14*side,.067,.05,.21,.12,.34);
      }
      lathe(human,navy,0,0,0,[[.329,.18],[.296,.51],[.21,.97],[.269,1.21],[.237,1.41],[.118,1.47]],14);
      rod(human,wine,0,.98,0,.458,.167);
      line(human,sail,[-.15,1.41,.115],[.13,1.057,.173],.051);
      rod(human,faceMat,0,1.5,.056,.174,.212);
      orb(human,faceMat,0,1.64,.094,.279,.367,.28);
      orb(human,hair,0,1.715,.021,.318,.302,.307);
      orb(human,hair,0,1.855,-.069,.175,.16,.19);
      rod(human,sail,0,1.754,.044,.316,.056);
      orb(human,faceMat,0,1.612,.235,.062,.067,.071);
      for(const sign of [-1,1]){
        orb(human,hair,sign*.061,1.65,.211,.041,.013,.027);
        line(human,navy,[sign*.19,1.341,.016],[sign*.32,1.071,.18],.224,true);
      }
      const forearm=group(extras,-7.1,1.5,-.87);forearm.rotation.y=human.rotation.y;
      const arm=group(forearm,.32,1.071,.18);
      line(arm,navy,[0,0,0],[-.185,-.123,.211],.17,true);
      orb(arm,faceMat,-.222,-.152,.25,.136,.11,.142);
      rod(arm,bronze,-.203,-.182,.27,.166,.114);
      line(arm,bronze,[-.215,-.19,.27],[-.34,-.21,.32],.036,true);
      line(human,navy,[-.32,1.071,.18],[-.18,.85,.354],.153,true);
      orb(human,faceMat,-.174,.841,.362,.128,.135,.11);
      moving.push(t=>{arm.rotation.x=.06+.54*(.5+.5*Math.sin(t*1.42));arm.rotation.z=.18*Math.sin(t*1.42);});
    }
    // Custom pitched and swept roof profile with real eaves, purlins and exposed ridge ends.
    function roof(g,x,y,z,width,depth,h,rich=false){
      const o=group(g,x,y,z);
      mesh(o,roofGeometry,tile,0,0,0,width,h,depth);
      line(o,eaves,[-width*.53,h,0],[width*.53,h,0],.19,true);
      for(const s of [-1,1]){
        const end=width*s*.51;
        line(o,eaves,[end*.93,h,0],[end,h+.25,0],.115);
        if(rich)orb(o,bronze,end,h+.25,0,.122,.154,.122);
        for(const f of [-1,1]){
          const p=depth*.5*f;
          line(o,eaves,[end*.70,-.007,p],[end,.252*h,p],.124);
          line(o,eaves,[end,h,0],[end,.252*h,p],.145);
          if(rich){
            line(o,patina,[end*.93,.13*h,p],[end*1.031,.37*h,p],.052);
            line(o,dark,[end*.83,-.26,p*.65],[end*.96,.12*h,p],.14);
          }
        }
        box(o,dark,0,-.045,s*depth*.5,width*.74,.156,.136);
      }
      if(rich)for(let i=-5;i<=5;i++){
        const xx=width*i*.081;
        box(o,oak,xx,-.126,0,.113,.125,depth*.976);
        box(o,sap,xx,-.125,depth*.486,.094,.098,.04);
      }
    }
    // Modular 3.15 metre bays. Omitted infill leaves passages through to the water.
    function house(x,z,angle,bays,base,high,variant){
      const b=group(land,x,base,z);b.rotation.y=angle;
      const width=3.15*bays;
      box(b,rock,0,-(base+.49)/2,-1.56,width+.37,base+.49,3.84);
      box(b,oak,0,.11,-1.41,width+.24,.21,3.72);
      for(let i=0;i<=bays;i++){
        const xx=(i-bays*.5)*3.15;
        box(b,dark,xx,high*.5,0,.197,high,.24);
        box(b,rock2,xx,.39,0,.327,.51,.36);
        line(b,oak,[xx,high-.86,0],[xx,high-.07,.57],.121);
        if(i!==bays&&i%2===0)lantern(b,xx+.36,high-.28,.53,.85);
      }
      for(let j=0;j<bays;j++){
        const xx=(j+.5-bays*.5)*3.15,vary=(j+variant)%5;
        if(vary===3){
          line(b,oak,[xx-1.53,.32,-.22],[xx-.76,high,-.22],.151);
          box(b,oak,xx,high*.63,-2.33,3.1,.15,.16);
          continue;
        }
        box(b,vary===1?clay:lime,xx,high*.5,-.35,3.12,high,.17);
        if(vary===1){
          face(b,lime,[[-1.52,.16],[1.5,.16],[1.5,high-.21],[.2,high-.21],[.23,high-.71],
            [-.34,high-.68],[-.47,high-1.19],[-.93,high-1.11],[-1.52,high-1.55]],xx,0,-.255);
          for(let k=0;k<5;k++)box(b,sap,xx-1.14,high-.33-k*.146,-.23,.78,.053,.05);
          line(b,sap,[xx-1.5,high-1.72,.13],[xx-.64,high-.51,.13],.122);
        }
        if(vary===0||vary===4){
          mesh(b,'plane',screen,xx,1.34,-.18,2.89,2.29,1);
          for(const s of [-1,1])box(b,oak,xx+s*1.38,1.43,-.132,.109,2.49,.117);
        }else{
          box(b,dark,xx,1.66,-.153,1.77,1.49,.15);
          box(b,vary===2?wax:oak,xx,1.65,-.068,1.55,1.31,.052);
          for(let k=-4;k<=4;k++)box(b,dark,xx+k*.18,1.66,.007,.046,1.43,.078);
          for(const h of [1,1.59,2.302])box(b,dark,xx,h,.01,1.83,.068,.082);
          if(vary===2)fabric(b,xx+.69,high-.41,.241,.71,1.46,curtain);
        }
      }
      for(const h of [.28,high-.25])box(b,dark,0,h,-.059,width+.32,.23,.33);
      roof(b,0,high+.045,-1.3,width+1.22,4.96,.75+width*.066,true);
    }
    house(-7.56,-9.74,pi/2,2,1.9,3.11,0);
    house(11.54,-8.86,-pi/2,3,1.95,3.63,2);
    house(12.21,1.81,-pi/2+.08,2,1.34,2.94,1);
    // Leave the four-metre camera orbit behind the rope rack clear.
    house(-13.25,1.86,1.24,1,1.21,2.91,4);
    house(9.76,-19.23,-.33,2,1.35,3.14,1);
    house(-8.14,-21.2,.12,3,1.19,4.17,3);
    house(1.23,25.12,pi-.18,3,.59,3.66,2);
    house(-13.51,25.69,pi+.09,2,.63,3.1,1);
    // Gate posts, cross tie and crown match the four collision members.
    const gate=group(land,1,2.10,-13);
    for(const side of [-1,1]){
      const x=side*2.52;
      rod(gate,red,x,2.16,0,.675,4.32);
      rod(gate,dark,x,.39,0,.715,.78);
      rod(gate,rock2,x,.132,0,.831,.264);
      for(const y of [.31,.76,.84,3.1,3.62])rod(gate,bronze,x,y,0,.723,.051);
      for(const y of [1.1,2.86,3.02])rod(gate,wine,x,y,0,.688,.026);
      for(let j=0;j<3;j++)torus(gate,rope,x,2.95+.058*j,0,.69,.024);
      for(const sign of [-1,1]){
        line(gate,bronze,[x+sign*.198,1.04,.275],[x+sign*.198,2.81,.275],.017);
        box(gate,wine,x+sign*.204,3.746,.411,.16,.412,.137);
      }
      for(let j=-3;j<=3;j++){
        const a=j*.52;
        orb(gate,patina,x+.36*Math.sin(a),.608,.36*Math.cos(a),.046,.056,.046);
      }
      box(gate,wine,x,3.882,0,1.106,.233,.746);
      for(const s of [-1,1])line(gate,wine,[x,3.5,0],[x+s*.61,4.06,0],.195);
      lantern(gate,x*.76,3.31,.11,.94);
      fabric(gate,x*1.24,3.4,.12,.47,2.23,curtain,side*.11);
    }
    box(gate,red,0,3.42,0,6.12,.244,.389);
    box(gate,red,0,4.17,0,7.51,.455,.63);
    box(gate,bronze,0,4.346,.317,7.42,.032,.036);
    box(gate,patina,0,3.813,.25,.766,1.02,.19);
    box(gate,wine,0,3.818,.356,.64,.94,.031);
    function lotus(g,x,y,z,s){
      const k=group(g,x,y,z);k.scale.setScalar(s);
      for(let i=-2;i<=2;i++){
        const a=i*.56;
        const o=orb(k,bronze,.15*Math.sin(a),.14*Math.cos(a),0,.12,.351,.066);o.rotation.z=-a;
      }
      orb(k,patina,0,-.011,.014,.38,.112,.07);
    }
    lotus(gate,0,3.737,.379,1.26);
    roof(gate,0,4.53,0,8.14,1.532,.668,true);
    for(const s of [-1,1]){
      const pts=[];
      for(let k=0;k<=16;k++){
        const t=k/16,x=s*(.16+2.44*t),y=3.356-.354*Math.sin(pi*t);
        pts.push([x,y,.285]);
        if(k%4===2)box(gate,sail,x,y-.133,.27,.091,.28,.016,0,0,s*.23);
        orb(gate,k%4?bronze:sap,x,y,.28,.134,.149,.136);
      }
      cord(gate,pts,.05);
    }
    // Only one bell. A shadowed open pavilion sits across the channel on axis.
    const shrine=group(land,1,0,-24.6);
    for(let j=0;j<4;j++)box(shrine,j===3?stepMat:rock,0,.41+j*.694,0,10.53-.5*j,1.04,7.12-j*.35);
    box(shrine,wine,0,3.03,0,9.58,.22,6.72);
    for(const s of [-1,1])for(const k of [-1,1]){
      const x=s*3.14,z=k*2.15;
      rod(shrine,red,x,5.84,z,.53,5.72);
      rod(shrine,patina,x,3.55,z,.74,.78);
      box(shrine,dark,x,8.26,z,1.14,.64,.92);
      line(shrine,oak,[x,7.23,z],[x-s*1.21,8.61,z],.284);
      if(k===1)lantern(shrine,x-s*.78,8.01,z,1.53);
    }
    for(const z of [-2.23,0,2.23])box(shrine,red,0,8.56,z,8.38,.43,.48);
    roof(shrine,0,9,0,11.73,8.38,2.16,true);
    roof(shrine,0,10.98,0,7.47,5.3,1.62);
    rod(shrine,patina,0,13.26,0,.181,2.85);
    for(let i=0;i<4;i++)rod(shrine,bronze,0,12.85+i*.337,0,.94-i*.169,.115);
    const bell=group(shrine,0,8.33,1.52);
    rod(bell,iron,0,-.429,0,.237,.92);
    torus(bell,bronze,0,-.85,0,.62,.109,true);
    lathe(bell,patina,0,-4.05,0,[[1.13,.11],[1.41,0],[1.46,.12],[1.422,.24],[1.23,.41],
      [1.091,1.36],[1.042,2.29],[.924,2.72],[.678,2.925],[.32,3.01],[.16,3.18],[0,3.19]],32);
    for(const [y,r] of [[.16,1.44],[.43,1.23],[.64,1.193],[2.13,1.058],[2.37,1.029],[2.765,.868]])
      torus(bell,bronze,0,y-4.05,0,r*2,.052);
    for(let i=0;i<12;i++){
      const a=i*tau/12;
      for(const h of [1.07,1.82])orb(bell,bronze,Math.sin(a)*1.12,h-4.05,Math.cos(a)*1.12,.091,.123,.091);
    }
    lotus(bell,0,-2.94,1.16,2.34);
    for(let i=-3;i<=3;i++){
      const a=i*.42;
      line(bell,bronze,[1.17*Math.sin(a),-3.37,1.17*Math.cos(a)],
        [1.066*Math.sin(a),-1.89,1.066*Math.cos(a)],.039);
    }
    orb(bell,dark,0,-4.13,0,.29,.45,.29);
    if(night){
      const bowl=group(land,1,2.10,-7.25);
      lathe(bowl,rock2,0,0,0,[[.41,0],[.38,.136],[.235,.19],[.235,.492],[.34,.58]],16);
      lathe(bowl,bronze,0,.51,0,[[.11,0],[.32,.22],[.357,.25],[.31,.25],[.15,.11]],18);
      const fire=orb(extras,flame,1,2.991,-7.25,.126,.331,.126);
      moving.push(t=>{fire.scale.y=.283+.052*Math.sin(t*9.5);fire.rotation.z=.145*Math.sin(1.6*t);});
    }
    // Harbor silhouettes are solid meshes with depth and gaps. Haze hides the end of the kit.
    const far=group(land,0,0,0);
    function watch(x,z,s,style){
      const a=group(far,x,0,z);a.scale.setScalar(s);
      a.rotation.y=Math.atan2(-x,-z)+(x<0?.24:-.21);
      // Stepped landing, dark openings under the pier and a breakwater at
      // different heights. The approach side faces the channel on every island.
      box(a,mount,0,.69,-.15,6.48,2.35,6.11);
      box(a,rock,0,2.04,0,7.28,.39,6.95);
      box(a,alabaster,0,2.26,0,7.47,.12,7.26);
      for(let i=0;i<8;i++)
        box(a,i%3===1?rock2:rock,.14,2.12-i*.319,3.68+i*.394,3.29,.36,.66);
      for(const sign of [-1,1]){
        const xx=sign*2.85;
        box(a,rock2,xx,.79,3.47,1.86,2.17,1.33);
        box(a,dark,xx,.86,4.14,1.31,1.2,.06);
        box(a,rock,xx,2.03,3.77,2.04,.425,1.84);
        for(const k of [-1,1])box(a,mount,xx+k*.678,.74,4.24,.23,2.11,.43);
        box(a,rock,xx,1.47,4.43,1.67,.17,.38);
        box(a,rock2,xx,2.545,3.53,.38,.61,.38);
        mesh(a,'taper',patina,xx,3.03,3.53,.49,.47,.49);
        const pierhead=group(a,sign*5.08,0,-.63);
        box(pierhead,mount,0,.51,0,3.66,1.9,4.39);
        box(pierhead,rock,0,1.55,0,4.06,.26,4.68);
        for(const k of [-1,0,1]){
          box(pierhead,dark,k*1.47,2.58,1.34,.17,1.93,.17);
          box(pierhead,rock,k*1.47,.51,2.21,.39,2.23,.43);
        }
        box(pierhead,alabaster,0,2.55,-.95,3.29,2.1,1.64);
        roof(pierhead,0,3.38,0,4.56,4.41,1.01);
      }
      if(style){
        // Split parapets, deep shadow bands and projecting shrines. The upper
        // profiles remain legible against the sky even at a glancing angle.
        for(let i=0;i<5;i++){
          const width=5.46-i*.78,y=3.03+i*1.41;
          box(a,alabaster,0,y,0,width,1.42,width*.81);
          box(a,eaves,0,y+.47,0,width+.29,.35,width*.81+.3);
          box(a,rock,0,y+.63,0,width+.68,.19,width*.81+.63);
          for(const face of [0,pi/2,-pi/2]){
            const panel=group(a,0,y,0);panel.rotation.y=face;
            const front=width*(face?.5:.405),span=width*(face?.81:1);
            for(const k of [-1,0,1]){
              box(panel,dark,k*span*.364,-.167,front,.197*span,.966,.23);
              box(panel,patina,k*span*.364,.32,front+.158,.219*span,.123,.49);
            }
            for(const k of [-1,1]){
              box(panel,rock2,k*span*.192,-.193,front+.127,.106*span,1.17,.397);
              box(panel,alabaster,k*span*.516,.76,front-.08,.44,.336,.52);
              mesh(panel,'taper',rock,k*span*.516,1.14,front-.08,.546,.433,.605);
            }
          }
        }
        lathe(a,rock2,0,9.34,0,[[1.34,0],[1.34,.19],[1.07,.27],[1.21,.65],[1.05,1.08],[.7,1.43],[.18,1.62]],12);
        rod(a,patina,0,11.41,0,.162,1.17);
        for(let i=0;i<3;i++)rod(a,bronze,0,11.08+.22*i,0,.83-i*.21,.113);
      }else{
        for(let i=0;i<3;i++){
          const y=2+i*2.18,d=4.14-.56*i;
          box(a,alabaster,0,y+.91,0,d,2,d);
          box(a,dark,0,y+1.13,0,d+.018,.522,d+.018);
          roof(a,0,y+1.81,0,d+2.32,d+1.7,1.66);
        }
        rod(a,bronze,0,9.62,0,.157,2.85);
      }
    }
    for(const spec of [[-28,-38,1.41,1],[-15,-33,.92,1],[14,-38,1.32,0],[32,-25,1.14,0],
      [-31,11,.93,0],[26,17,1.18,1],[-33,34,1.57,1],[11,32,.97,0]])watch(...spec);
    for(let j=0;j<34;j++){
      const a=tau*j/34,xx=Math.sin(a),zz=Math.cos(a),dist=45+rand()*8,h=6+rand()*13;
      const breadth=13+rand()*9;
      if(Math.abs(xx)>.41)mesh(far,'ico',mount,xx*(dist+11),-3,zz*(dist+11),breadth,h*.69,15,.19,a,.17);
      if(j%4!==0&&Math.abs(xx)>.22){
        const o=group(far,xx*(dist-7),0,zz*(dist-7));o.rotation.y=a+pi+Math.cos(4*j)*.25;
        const top=3.41+.69*Math.sin(j*2);
        box(o,rock,0,.35,0,8,1.77,5);
        box(o,alabaster,0,top*.5,0,6.24,top,3.86);
        box(o,dark,0,top-.6,1.948,6.27,.563,.083);
        for(let i=-2;i<=2;i++)box(o,rock,i*1.51,top*.5,2.02,.17,top,.32);
        roof(o,0,top,0,7.631,5.22,1.24+.18*Math.cos(j));
      }
    }
    for(const [x,z,h,s] of [[-4.5,-15,2.12,1.04],[8.15,-15.1,2.12,.83],[10.72,-1.1,1.03,.85],
      [-12.69,5.93,1.34,.83],[-8.7,-17.98,.56,1.35],[7.69,-21.72,1.02,1.04]]){
      // Roots sit beyond the rails, except for the two trunks behind the court.
      const cx=x===-4.5?-6.6:x===8.15?10.77:x;
      rod(land,rock,cx,h*.5-.26,z,1.44,h+.54);
      A.places.tree(land,cx,h,z,x<0?'red':'green',rand,s);
    }
    far.traverse(o=>{if(o.isMesh)o.receiveShadow=o.castShadow=false;});
    // Bows, sheer strakes and recessed cargo in actual three-dimensional skiffs.
    function hull(g,width,length,paint,decked=false){
      const n=13,sides=[];
      for(let i=0;i<=n;i++){
        const f=2*i/n-1;
        sides.push([width*.5*(1-(decked?.10:.865)*Math.pow(Math.abs(f),2.53)),.51+.378*f*f,f*length*.5]);
      }
      for(const s of [-1,1]){
        const pts=[],ix=[];
        for(const [x,y,z] of sides){
          const j=pts.length/3;
          pts.push(x*s*.68,-.136,z,x*s,y,z,x*s*.87,y-.044,z,x*s*.65,.21,z);
          if(j)for(let k=0;k<3;k++){
            const a=j+k;ix.push(a-4,a,a-3,a-3,a,a+1);
          }
        }
        const geom=new T.BufferGeometry();
        geom.setAttribute('position',new T.Float32BufferAttribute(pts,3));geom.setIndex(ix);geom.computeVertexNormals();
        mesh(g,geom,paint,0,0,0,1,1,1);
        cord(g,sides.map(([x,y,z])=>[x*s,y,z]),.046,sap);
      }
      if(decked)return;
      box(g,oak,0,.16,0,width*.49,.20,length*.55);
      for(let i=1;i<=6;i++){
        const [x,y,z]=sides[i*2];
        box(g,oak,0,y-.21,z,1.62*x,.093,.198);
      }
    }
    const hullMat=material('Hull',0x6e3523,.58);hullMat.side=T.DoubleSide;
    const hurry=group(land,-6.6,-.295,17.97);
    hull(hurry,3.605,4.29,hullMat,true);
    for(const s of [-1,1]){
      line(hurry,wine,[1.581*s,.92,-1.87],[1.581*s,.92,1.68],.144);
      for(const z of [-1.65,.06,1.61])rod(hurry,dark,1.58*s,.73,z,.14,.41);
    }
    const skiffs=[];
    function boat(x,z,scale,yaw,range,speed,phase){
      const template=new T.Group();
      hull(template,1.66,5.47,hullMat);
      rod(template,dark,0,2.31,0,.082,4.07);
      line(template,oak,[0,4.15,-.96],[0,3.84,1.35],.074);
      const g=group(template,0,0,0);g.rotation.y=pi/2;
      fabric(g,0,3.82,0,2.06,2.59,phase>2?curtain:sail,0,false);
      cord(template,[[0,.746,-2.55],[0,4.22,0],[0,.746,2.55]],.018);
      lantern(template,0,1.76,1.69,.68);
      rod(template,oak,0,.95,1.69,.053,1.55);
      const o=batch(template);extras.add(o);o.scale.setScalar(scale);
      o.traverse(m=>{if(m.isMesh){m.castShadow=false;m.receiveShadow=false;m.layers.enable(2);}});
      skiffs.push(o);
      moving.push(t=>{
        const travel=range*Math.sin(speed*t+phase);
        o.position.set(x+Math.sin(yaw)*travel,level.water+.054*Math.sin(t*1.6+phase),z+Math.cos(yaw)*travel);
        o.rotation.set(.019*Math.sin(t+phase),yaw,.031*Math.sin(t*1.62+phase));
      });
    }
    boat(2.5,9.26,.99,1.41,3.86,.103,.15);
    boat(-19.57,6.64,.87,.24,3,.132,1.33);
    boat(16.45,6.15,1.14,.17,6.32,.052,2.66);
    boat(-15.6,-21.55,.985,1.49,6.79,.075,3.66);
    boat(9.1,16.62,.63,1.3,4.11,.087,5.29);
    boat(-3.25,-31.44,1.14,1.52,9.88,.041,4.821);
    // Small, wind-sorted litter collects on the leeward edge of a curb.
    const leaf=material('Maple',0xb75529,.84);
    leaf.side=T.DoubleSide;
    const fallen=face(new T.Group(),leaf,[[-.025,0],[-.046,.025],[-.012,.022],[0,.071],[.012,.024],[.05,.034],[.02,-.01],[0,-.035]]).geometry;
    const debris=rng(733);
    for(const [x,y,z,sx,sz] of [[-8.42,.45,13.03,.31,2.59],[-6.6,1.5,1.35,1.99,.28],[-1.17,1.5,.52,2.28,.37],
      [3.07,2.1,-3.69,.58,.61],[-3.26,2.1,-8.93,.61,2.32],[-2.11,2.1,-12.37,1.24,.56],[6.15,2.1,-13.74,2.85,1.82]])
      for(let i=0;i<27;i++){
        const sc=.44+debris()*1.02;
        const o=mesh(land,fallen,leaf,x+sx*(2*debris()-1),y+.012,z+sz*(2*debris()-1),sc,sc,sc,-pi/2,0,debris()*tau);
        o.castShadow=false;
      }
    // Lighting changes only at the chapter cut. A single key owns the shadow map.
    scene.remove(rim);
    const colors=(a,b)=>linear(night?b:a);
    sky.material.uniforms.topColor.value.copy(air?colors(0x49678b,0x13233d):linear(0xa6a9ad));
    sky.material.uniforms.horizon.value.copy(air?colors(0xf8b177,0x748fa6):linear(0xc9c6c2));
    sky.material.uniforms.sunlight.value.copy(air?colors(0xffdaa4,0xb9e2ff):linear(0x92969a));
    sky.material.uniforms.sunDir.value.set(-.49,.28,-.843).normalize();
    sky.material.fragmentShader=sky.material.fragmentShader.replace('fade*.93','fade*'+(air?(night?'.52':'.63'):'0.'))
      .replace('mix(.9981,.9935,eclipse)','mix(.99932,.9935,eclipse)');
    scene.fog=air?new T.FogExp2(colors(0xd0aaa0,0x627c97),night?.026:.0265):null;
    if(tier===1){
      for(const root of [land,extras])root.traverse(o=>{
        if(!o.isMesh)return;
        if(o.material!==rail&&o.material!==trim&&o.material!==drape)o.material=shade;
      });
      tide.material.color.copy(shade.color);
    }
    key.name='LGT_Key_Port';fill.name='LGT_Fill_Sky';
    key.color.copy(lit?colors(0xffd3a0,0xc4ddff):linear(0xfffaf4));
    key.intensity=lit?(night?1.92:2.73):1.64;
    key.position.set(-14,lit?18:25,lit?-12:9);
    key.target.position.set(0,1,1);
    key.shadow.camera.top=24;key.shadow.camera.bottom=-24;
    key.shadow.camera.left=-23;key.shadow.camera.right=23;
    key.shadow.camera.updateProjectionMatrix();
    key.shadow.bias=-.00011;key.shadow.normalBias=.018;
    fill.color.copy(lit?colors(0xcce0ff,0xa3cbf9):linear(0xf6f6f6));
    fill.groundColor.copy(lit?colors(0xc19a80,0x907a78):linear(0xd9d9d9));
    fill.intensity=lit?(night?.99:1.24):1.1;
    // Fixed, finite-radius lights only at the brightest fixtures.
    const pools=[];
    if(lit)for(const [x,y,z,range,power] of [[-5.04,2.14,19.10,4.88,1.83],[-7.32,2.31,-.39,5.32,2.77],
      [1,3.12,-7.25,4.19,night?2.53:.28],[1,5.25,-20.89,6.03,3.56]]){
      const bulb=new T.PointLight(linear(0xffa054),power,range,2);
      bulb.name='LGT_Practical_'+pools.length;bulb.position.set(x,y,z);
      scene.add(bulb);pools.push(bulb);
    }
    // Contact occlusion and boot marks are bounded instance pools, no screen quad or depth pass.
    const texels=new Uint8Array(32*32*4);
    for(let j=0;j<32;j++)for(let i=0;i<32;i++){
      const off=(j*32+i)*4,d=((i-15.5)**2+(j-15.5)**2)/239;
      texels[off]=texels[off+1]=texels[off+2]=255;texels[off+3]=Math.round(255*Math.max(0,1-d)**2);
    }
    const smudge=new T.DataTexture(texels,32,32,T.RGBAFormat);
    smudge.magFilter=smudge.minFilter=T.LinearFilter;smudge.needsUpdate=true;
    const patch=new T.PlaneGeometry(1,1);
    patch.rotateX(-pi/2);
    const stampper=new T.Object3D();
    function pool(geo,size,opacity,map){
      const m=new T.MeshBasicMaterial({color:linear(0x0c151b),transparent:true,opacity,map,depthWrite:false,
        polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
      const obj=new T.InstancedMesh(geo,m,size);
      obj.count=0;obj.frustumCulled=false;obj.renderOrder=2;
      obj.instanceMatrix.setUsage(T.DynamicDrawUsage);extras.add(obj);
      return obj;
    }
    function place(obj,x,y,z,angle,sx,sz,grade=0){
      stampper.position.set(x,y+.009,z);stampper.rotation.set(-Math.atan(grade),angle,0,'XYZ');
      stampper.scale.set(sx,1,sz);stampper.updateMatrix();
      obj.setMatrixAt(obj.count++,stampper.matrix);
      obj.instanceMatrix.needsUpdate=true;
    }
    const occlusion=pool(patch,32,.66,smudge),feet=pool(patch,24,.70,smudge);
    for(const [x,z,y] of sites)place(occlusion,x,y,z,0,1.27,1.22);
    for(const [x,y,z,sx,sz] of [[-6.67,1.5,.71,4.39,1.95],[-4.4,2.1,-9,2.21,4.38],
      [1,2.1,-7.25,1.91,1.82],[-1.52,2.1,-13,1.91,1.91],[3.52,2.1,-13,1.91,1.91],
      [-7.09,1.5,-.87,1.27,1.02]])place(occlusion,x,y,z,0,sx,sz);
    const outline=[[-.046,.12],[-.065,.059],[-.058,-.038],[-.043,-.069],[-.05,-.134],[-.031,-.168],
      [.041,-.168],[.049,-.11],[.032,-.058],[.067,.013],[.064,.093],[.037,.148],[-.012,.152]];
    const boot=new T.ShapeGeometry(new T.Shape(outline.map(p=>new T.Vector2(...p))));
    boot.rotateX(-pi/2);
    const prints=pool(boot,36,.42,null),traffic=pool(boot,24,.23,null);
    const shoeMarks=[];
    if(tier>1)for(const [x,z,dir,n] of [[-7.49,15.22,.04,7],[-3.86,2.11,-1.47,7],[2.05,-4.15,.07,7]]){
      for(let i=0;i<n;i++){
        const a=x-i*.508*Math.sin(dir)+(i%2?.117:-.122)*Math.cos(dir),b=z-i*.508*Math.cos(dir)-(i%2?.117:-.122)*Math.sin(dir);
        place(traffic,a,z>10?.45:z>0?1.5:2.1,b,dir+.16*(rand()-.5),.92,.96);
      }
    }
    function step(pos,yaw,side,time){
      if(tier===1)return;
      const support=w.space.support(pos.x,pos.z);
      if(!support||Math.abs(support.y-pos.y)>.17)return;
      const {surface:s,y}=support;
      if(!s||pos.z<s.z0+.151||pos.z>s.z1-.151)return;
      if(shoeMarks.length>=36)shoeMarks.shift();
      shoeMarks.push({x:pos.x,z:pos.z,y,yaw:yaw+(side==='L'?.069:-.069),grade:s.grade,time});
    }
    let on=true,litLamp=false;
    function actors(p,foes,time,enabled,done){
      on=enabled;litLamp=done;
      feet.count=0;prints.count=0;
      for(const actor of [p,...foes]){
        if(actor.hp<=0&&actor!==p)continue;
        const a=actor.pos,s=w.space.support(a.x,a.z);
        if(!s)continue;
        const k=clamp(1-(a.y-s.y)*.85,.26,1),h=actor.yaw||0;
        place(feet,a.x,s.y,a.z,h,1.44*k,1.01*k,s.surface?.grade);
        if(actor===p&&actor.model.motion){
          for(const f of actor.model.motion.feet){
            f.bone.updateWorldMatrix(true,false);
            const sole=f.bone.localToWorld(v(0,-actor.model.motion.sole,0));
            const floor=w.space.support(sole.x,sole.z);
            if(floor&&Math.abs(sole.y-floor.y)<.115)
              place(feet,sole.x,floor.y,sole.z,h,.39,.63,floor.surface.grade);
          }
        }
      }
      for(const m of shoeMarks){
        const age=time-m.time,k=clamp((6.6-age)/2.2,0,1);
        if(k>0)place(prints,m.x,m.y,m.z,m.yaw,k,k,m.grade);
      }
    }
    // A single unlit silhouette per hull is enough at this target size. Reuse the
    // exact hull transform, sheer and sail dimensions. Exclude lantern ribs and rigging.
    const reflected=new T.Scene();
    const hullProxy=new T.MeshBasicMaterial({color:linear(0x4c312a),side:T.DoubleSide});
    const sailProxy=new T.MeshBasicMaterial({color:linear(0x926741),side:T.DoubleSide});
    const proxyHulls=skiffs.map(o=>{
      const g=group(reflected,0,0,0);
      o.traverse(child=>{
        if(!child.isMesh||child.material!==hullMat&&!child.material.userData.woven)return;
        const proxy=new T.Mesh(child.geometry,child.material===hullMat?hullProxy:sailProxy);
        proxy.layers.set(2);g.add(proxy);
      });
      return g;
    });
    // Reflect just the moving flotilla. Shoreline glints and the sky are analytical.
    const water=level.water,rt=new T.WebGLRenderTarget(320,180,{minFilter:T.LinearFilter,magFilter:T.LinearFilter});
    const mirror=w.reflectCamera,reflection={value:0};
    const params={drift:wind,sea:{value:colors(0x143f49,0x10283a)},glint:{value:colors(0x78919f,0x5d7998)},
      projection:{value:w.reflectMatrix},ships:{value:rt.texture},amount:reflection};
    if(tier>1){
      tide.material.dispose();
      tide.material=new T.ShaderMaterial({
        uniforms:params,
        vertexShader:'uniform mat4 projection;varying vec4 ref; varying vec3 wp; void main(){vec4 world=modelMatrix*vec4(position,1.);wp=world.xyz;ref=projection*world;gl_Position=projectionMatrix*viewMatrix*world;}',
        fragmentShader:[
          'uniform float drift,amount; uniform sampler2D ships; uniform vec3 sea,glint; varying vec4 ref; varying vec3 wp;',
          'void main(){ vec2 p=wp.xz;vec3 view=normalize(cameraPosition-wp); float t=drift;',
          'float wave=sin(p.x*2.1+p.y*.83-t*1.6)+.48*sin(p.y*4.3+t*2.1+p.x*.9);',
          'float chop=sin(3.7*p.x+1.48*sin(p.y*2.3+t*.51))+.89*cos(2.8*p.y+wave*1.2);',
          'float ripple=sin(16.*p.y+wave*2.+t*2.+chop*1.9)*.31+.29*sin(5.1*p.x+9.7*p.y+chop*2.4-t);',
          'float f=pow(1.-abs(view.y),2.6); vec3 sky=mix(sea,glint,.68*f);',
          'vec3 c=sky*(.72+.055*wave+.16*ripple)+.15*glint*smoothstep(.47,.62,ripple);',
          'vec2 uv=ref.xy/max(.001,ref.w)+vec2(.004*ripple,.009*wave+.006*ripple);',
          'vec4 boat=texture2D(ships,clamp(uv,.002,.998));',
          'c=mix(c,boat.rgb*.66+sea*.18,boat.a*amount*(.60+.13*sin(33.*p.y+chop*2.8+wave*7.)+.21*ripple));',
          'c+=vec3(.79,.38,.12)*pow(max(0.,dot(view.xz,normalize(vec2(.49,.84)))),13.)*pow(clamp(.31+.16*wave+.59*ripple+.045*chop,0.,1.),7.);',
          'gl_FragColor=vec4(c,1.);',
          '#include <tonemapping_fragment>','#include <encodings_fragment>','}'
        ].join('\n')
      });
    }
    // Night brings mist off the channel: soft banks standing on the water well
    // outside the court, so nobody ever fights inside it. One draw.
    const mist={strength:{value:0},time:{value:0},tone:{value:new T.Color(.45,.55,.67)}};
    if(air){
      const at=[],rise=[],index=[],[x0,x1,z0,z1]=level.surfaces.reduce((b,s)=>
        [Math.min(b[0],s.x0),Math.max(b[1],s.x1),Math.min(b[2],s.z0),Math.max(b[3],s.z1)],[99,-99,99,-99]);
      const cx=(x0+x1)/2,cz=(z0+z1)/2,SEG=48;
      [[5,3.4],[17,6.5],[36,11]].forEach(([gap,high],k)=>{
        const n=at.length/3;
        for(let i=0;i<=SEG;i++){
          const a=i/SEG*tau,x=cx+Math.sin(a)*((x1-x0)*.62+gap),z=cz+Math.cos(a)*((z1-z0)*.62+gap);
          at.push(x,water-.05,z,x,water+high,z);rise.push(0,k,1,k);
          if(i<SEG){const j=n+i*2;index.push(j,j+1,j+3,j,j+3,j+2);}
        }
      });
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(at,3));
      g.setAttribute('rise',new T.Float32BufferAttribute(rise,2));g.setIndex(index);
      const haze=new T.Mesh(g,new T.ShaderMaterial({uniforms:mist,transparent:true,depthWrite:false,side:T.DoubleSide,toneMapped:false,
        vertexShader:'attribute vec2 rise;varying vec2 h;varying vec3 q;void main(){q=position;h=rise;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}',
        fragmentShader:`uniform float strength,time;uniform vec3 tone;varying vec3 q;varying vec2 h;
        float hash(vec2 p){return fract(sin(dot(p,vec2(41.7,271.9)))*43758.64);}
        float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
          return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);}
        void main(){
          vec2 p=vec2((q.x-q.z)*.11+time*.045+h.y*7.,q.y*.34-time*.02);
          float n=noise(p)*.6+noise(p*2.3-time*.03)*.28+noise(p*5.1)*.12,d=distance(cameraPosition,q);
          float top=1.-smoothstep(.10,.62+.6*(n-.35),h.x);
          float a=top*(.35+.85*smoothstep(.2,.7,n))*smoothstep(4.,11.,d);
          gl_FragColor=vec4(tone,min(.62,a*(.48+.10*h.y))*strength);
        }`}));
      haze.name='Harbour mist';haze.renderOrder=3;haze.frustumCulled=false;haze.visible=false;
      scene.add(haze);mist.mesh=haze;
    }
    const frustum=new T.Frustum(),vp=new T.Matrix4(),bound=new T.Sphere(v(),3.71);
    const frustumMask=new T.Matrix4().set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1);
    const prevColor=new T.Color(),reflectedLook=v();
    let frame=0,refreshed=0,visible=false;
    function reflect(){
      const cam=w.camera,renderer=w.renderer;
      reflection.value=0;
      if(!on||!air||w.reflections==='off')return;
      cam.updateMatrixWorld();
      frustum.setFromProjectionMatrix(vp.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse));
      // The distant channel behind the shrine needs no offscreen pass in the court.
      let nearest=Infinity;
      for(const o of skiffs){
        bound.center.copy(o.position);bound.center.y+=.98;
        if(frustum.intersectsSphere(bound))nearest=Math.min(nearest,cam.position.distanceTo(bound.center));
      }
      if(nearest>=22){visible=false;return;}
      reflection.value=clamp((22-nearest)/4,0,1);
      if(visible&&frame%3!==0)return;
      visible=true;
      const eye=cam.position,dir=cam.getWorldDirection(reflectedLook);
      mirror.layers.set(2);
      mirror.position.set(eye.x,2*water-eye.y,eye.z);mirror.up.set(0,-1,0);
      dir.y=-dir.y;
      mirror.lookAt(dir.add(mirror.position));
      mirror.projectionMatrix.copy(cam.projectionMatrix);mirror.updateMatrixWorld(true);
      w.reflectMatrix.copy(frustumMask).multiply(mirror.projectionMatrix).multiply(mirror.matrixWorldInverse);
      const last=renderer.getRenderTarget(),shadows=renderer.shadowMap.autoUpdate,alpha=renderer.getClearAlpha();
      renderer.getClearColor(prevColor);
      try{
        renderer.shadowMap.autoUpdate=false;renderer.setClearColor(0,0);
        for(let i=0;i<skiffs.length;i++){
          const from=skiffs[i],to=proxyHulls[i];
          to.position.copy(from.position);to.quaternion.copy(from.quaternion);to.scale.copy(from.scale);
        }
        renderer.setRenderTarget(rt);
        renderer.render(w.reflections==='mirror'||A.shore.review?.fullMirror?scene:reflected,mirror);refreshed++;
      }finally{
        renderer.setRenderTarget(last);renderer.setClearColor(prevColor,alpha);renderer.shadowMap.autoUpdate=shadows;
      }
    }
    for(const o of [key,fill,...pools])o.layers.enable(2);
    function draw(){
      const t=wind.value;
      for(const move of moving)move(t);
      if(pools.length){
        pools[2].intensity=(night||litLamp?2.53:.28)*(1+.052*Math.sin(t*9.5));
        pools[0].intensity=1.84+.077*Math.sin(t*7.3);
      }
      if(mist.mesh){
        mist.strength.value=hour[1];mist.mesh.visible=hour[1]>.02&&w.quality!=='performance';
        mist.time.value=w.reduced?0:t;
      }
      reflect();frame++;
    }
    function reset(){shoeMarks.length=0;prints.count=feet.count=0;visible=false;frame=0;}
    function dispose(){mist.mesh?.geometry.dispose();mist.mesh?.material.dispose();mirror.layers.set(0);rt.dispose();smudge.dispose();hullProxy.dispose();sailProxy.dispose();}
    // The festival's passage of time lives in one scene. Cache the endpoints,
    // including the sky and water uniforms, to make checkpoint restores exact.
    const sunrise=linear(0xffe4ba),noonSky=linear(0x669ac2);
    const duskKey=key.color.clone(),duskSky=sky.material.uniforms.topColor.value.clone();
    const grades=[
      [key.color,duskKey,linear(0xc4ddff)],
      [fill.color,fill.color.clone(),linear(0xa3cbf9)],
      [fill.groundColor,fill.groundColor.clone(),linear(0x907a78)],
      [sky.material.uniforms.topColor.value,duskSky,linear(0x13233d)],
      [sky.material.uniforms.horizon.value,linear(0xf8b177),linear(0x748fa6)],
      [sky.material.uniforms.sunlight.value,linear(0xffdaa4),linear(0xb9e2ff)],
      [params.sea.value,linear(0x143f49),linear(0x10283a)],
      [params.glint.value,linear(0x78919f),linear(0x5d7998)]
    ];
    if(scene.fog)grades.push([scene.fog.color,linear(0xd0aaa0),linear(0x627c97)]);
    const hour=[1,night?1:0],puddleDay=new T.Color(.145,.19,.215),puddleNight=new T.Color(.022,.040,.068);
    if(night)wetSky.value.copy(puddleNight);
    function festival(dusk,stroke){
      hour[0]=dusk;hour[1]=stroke;
      wetSky.value.copy(puddleDay).lerp(puddleNight,stroke);
      if(w.skies)w.lightSky(stroke);
      for(const [target,start,end] of grades)target.copy(start).lerp(end,stroke);
      const u=sky.material.uniforms;
      u.topColor.value.lerp(noonSky,1-dusk);
      u.horizon.value.lerp(sunrise,1-dusk);
      u.night.value=.05+.6*stroke;
      u.vistaNight.value=stroke;
      u.sunDir.value.set(-.49,.54-.26*dusk+.11*stroke,-.843).normalize();
      key.color.lerp(sunrise,1-dusk);
      key.intensity=2.73-.81*stroke;
      key.position.set(-14,25-7*dusk,-12);
      fill.intensity=1.24-.25*stroke;
      wax.emissiveIntensity=.62+.86*stroke;
      paper.emissiveIntensity=1.01+.85*stroke;
      bell.rotation.x=.115*Math.sin(stroke*11)*Math.sin(stroke*pi);
    }
    return {actors,step,draw,reset,dispose,festival,hour,skiffs,prints,feet,hollows,catalog,materials:mCache,
      invalidate(){visible=false;},
      dropContext(){rt.dispose();hullProxy.dispose();sailProxy.dispose();visible=false;},
      tier,reflection,get passes(){return refreshed;},get stamps(){return shoeMarks.length;}};
  };
  A.shore={build};
})();
