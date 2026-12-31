(() => {
  'use strict';
  const {T,mesh,mat,v,clamp,rng}=Astra3D;
  const TAU=Math.PI*2;
  const wood=mat(0x553a30,.12,.78),black=mat(0x373537,.20,.61),bronze=mat(0xb08c58,.58,.41);
  const carved=mat(0x858576,.07,.82),plaster=mat(0xc9b395,.02,.88),line=mat(0xb89970,.03,.93);
  const mapped={},breeze={value:0},shade={value:0};
  function windShader(mat,banner,clock=breeze){
    mat.onBeforeCompile=shader=>{
      shader.uniforms.breeze=clock;
      shader.vertexShader='uniform float breeze;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\n'+(banner?
          'transformed.z+=pow(1.-uv.y,1.7)*(.072*sin(breeze*2.3+position.x*3.)+.036*sin(breeze*4.1+uv.y*8.));':
          'transformed.x+=.048*sin(breeze*1.6+position.y*2.+position.x*.84);transformed.z+=.039*sin(breeze*2.+position.z*.94);'));
    };
    mat.customProgramCacheKey=()=>banner?'wind-weave':'wind-leaves';
    return mat;
  }
  // The same bend drives the shadow map, so shade moves with its leaf or cloth.
  const depth=[false,true].map(banner=>windShader(new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide}),banner,shade));
  function material(key,color=0xffffff,rough=.75,metal=.04){
    const id=key+color;
    if(!mapped[id])mapped[id]=new T.MeshStandardMaterial({color:new T.Color(color),
      ...(AstraMaterials[key]||{}),roughness:rough,metalness:metal,normalScale:new T.Vector2(.5,.5),side:T.DoubleSide});
    if(key==='banner')windShader(mapped[id],true);
    return mapped[id];
  }
  function group(parent,x,y,z){
    const g=new T.Group();g.position.set(x,y,z);parent.add(g);return g;
  }
  function tube(parent,points,r,m,n=5){
    const curve=new T.CatmullRomCurve3(points);
    return mesh(parent,new T.TubeGeometry(curve,Math.max(6,points.length*2),r,n,false),m,0,0,0,1,1,1);
  }
  function strut(p,a,b,r,m=wood){
    const mid=a.clone().lerp(b,.5),d=b.clone().sub(a);
    const o=mesh(p,'cylinder',m,mid.x,mid.y,mid.z,r,d.length(),r);
    o.quaternion.setFromUnitVectors(v(0,1,0),d.normalize());return o;
  }
  // Curved tile courses rise into turned-up eaves. Both long roof faces are UV mapped.
  const roofGeometry=(()=>{
    const p=[],uv=[],ix=[];
    for(let side=0;side<2;side++)for(let j=0;j<=6;j++)for(let i=0;i<=12;i++){
      const u=i/12,w=j/6,x=u-.5;
      p.push(x,1-w**.64+.27*Math.pow(Math.abs(x)*2,5)*w*w,(side?1:-1)*w*.5);
      uv.push(u*2,w*1.4);
      const d=p.length/3-1;
      if(i&&j)ix.push(d-14,d-13,d,d-14,d,d-1);
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.setIndex(ix);g.computeVertexNormals();return g;
  })();
  function roof(p,x,y,z,w,d){
    const h=.6+w*.073;
    mesh(p,roofGeometry,material('tile',0xe8efef,.52,.15),x,y,z,w,h,d);
    strut(p,v(x-w*.51,y+h+.024,z),v(x+w*.51,y+h+.024,z),.14,black);
    for(const s of [-1,1])for(const f of [-1,1])
      strut(p,v(x+s*w*.38,y+.04,z+f*d*.49),v(x+s*w*.5,y+h*.26,z+f*d*.5),.123,black);
  }
  const trunkMat=mat(0x534338,.03,.91);
  function tree(p,x,y,z,style,r,scale){
    const g=group(p,x,y,z);g.scale.setScalar(scale);
    const pt=[],rgb=[],ix=[],tints=(style==='red'?[0xb2522d,0xa43a2c,0xd78539,0x9c3928,0xd49d4b]:
      [0x2c5249,0x689269,0x426959,0x536e55,0x84946b]).map(n=>new T.Color(n));
    function leaves(center,num){
      for(let k=0;k<num;k++){
        const angle=r()*TAU,rr=Math.sqrt(r())*1.27,px=center.x+Math.cos(angle)*rr,pz=center.z+Math.sin(angle)*rr;
        const py=center.y+r()*.40-.18*rr,q=r()*TAU,ty=(r()-.38)*.14,h=.07+r()*.115,w=.48*h;
        const dx=Math.cos(q)*h,dz=Math.sin(q)*h,wx=-Math.sin(q)*w,wz=Math.cos(q)*w;
        const base=pt.length/3;
        pt.push(px-dx,py-ty,pz-dz,px+wx,py+.035,pz+wz,px+dx,py+ty,pz+dz,px-wx,py-.018,pz-wz);
        const c=tints[Math.floor(r()*tints.length)];
        for(const t of [.63,1,1.12,.86])rgb.push(c.r*t,c.g*t,c.b*t);
        ix.push(base,base+1,base+2,base,base+2,base+3);
      }
    }
    for(let i=0;i<3;i++){
      const a=i*2+r()*.6,mid=v(.36*Math.cos(a),1.4,.38*Math.sin(a)),end=v(1.4*Math.cos(a),3.85+r()*.64,Math.sin(a));
      tube(g,[v(0,-.14,0),mid,v(mid.x*1.65,2.59,mid.z*.68),end],.15-i*.022,trunkMat,8);
      for(let j=0;j<6;j++){
        const t=.35+j*.12,base=mid.clone().lerp(end,t),q=a+j*2.39,l=1.15+r()*1.35;
        const fork=v(base.x+Math.sin(q)*l,base.y+.59+r()*.65,base.z+Math.cos(q)*l);
        tube(g,[base,base.clone().lerp(fork,.56).add(v(0,-.19,0)),fork],.068-j*.005,trunkMat);
        for(let k=0;k<3;k++){
          const twig=fork.clone().add(v(Math.cos(q+k*1.8)*.74,.22+r()*.48,Math.sin(q+k*1.8)*.74));
          strut(g,fork,twig,.039,trunkMat);leaves(twig,68);
        }
      }
    }
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pt,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));geo.setIndex(ix);geo.computeVertexNormals();
    const crown=new T.Mesh(geo,windShader(new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,emissive:0x16100a}),false));
    crown.material.userData.canopy=true;
    // The first half of the index buffer covers every branch at half leaf density.
    const all=geo.index.array,copy=all.slice();
    for(let i=0,n=0;i<2;i++)for(let j=i*6;j<all.length;j+=12,n+=6)all.set(copy.subarray(j,j+6),n);
    crown.customDepthMaterial=depth[0];
    crown.castShadow=true;crown.receiveShadow=true;g.add(crown);
  }
  function lantern(p,x,y,z,size,theme){
    const g=group(p,x,y,z);g.scale.setScalar(size);
    const paper=mat(theme.lamp,.04,.72,1.6);
    mesh(g,'sphere',paper,0,0,0,.46,.64,.45);
    for(let i=-2;i<=2;i++){
      const t=i*.112,w=.445*Math.sqrt(1-(t/.324)**2);
      mesh(g,'ring',black,0,t,0,w,w,.19,Math.PI/2);
    }
    mesh(g,'cylinder',bronze,0,-.305,0,.21,.05,.21);
    strut(g,v(0,-.3,0),v(.018,-.48,0),.021,line);
  }
  function frontage(p,x,z,rotation,theme,kind,bays,scale=1){
    const g=group(p,x,0,z);g.rotation.y=rotation;g.scale.setScalar(scale);
    const width=bays*2.5, stone=kind==='niche';
    mesh(g,'box',stone?carved:wood,0,1.64,-1.34,width,3.28,2.6);
    for(const side of [-1,1]){
      mesh(g,'plane',material(kind),side*(width*.5+.006),1.65,-1.30,2.59,3.26,1,0,side*Math.PI/2);
      mesh(g,'box',stone?carved:wood,side*width*.5,1.65,-2.56,.19,3.37,.19);
    }
    for(let i=0;i<bays;i++){
      const col=(i+.5)*2.5-width*.5;
      mesh(g,'plane',material(kind),col,1.72,.015,2.49,3.03,1);
      mesh(g,'box',stone?carved:wood,col-1.22,1.64,.10,.16,3.30,.26);
      if(stone){
        for(const s of [-1,1]){
          const xx=col+s*.98;
          mesh(g,'taper',carved,xx,1.30,.19,.27,2.48,.27);
          mesh(g,'box',plaster,xx,.15,.19,.42,.29,.4);
          mesh(g,'box',carved,xx,2.55,.19,.42,.19,.42);
        }
        for(let j=0;j<9;j++){
          const a=(j/8)*Math.PI;
          mesh(g,'box',plaster,col+Math.cos(a)*.91,1.87+Math.sin(a)*.77,.16,.33,.18,.21,0,0,a-Math.PI/2);
        }
      }else{
        mesh(g,'box',wood,col,2.8,.37,2.48,.12,.55);
        if(i%2===0){strut(g,v(col+.8,2.86,.44),v(col+.8,2.54,.44),.02,line);lantern(g,col+.8,2.34,.44,.79,theme);}
      }
    }
    for(let n=0;n<2;n++)mesh(g,'box',stone?carved:wood,0,.075+n*.12,.18-n*.26,width+.25,.15,1.25);
    roof(g,0,3.23,-1.17,width+.86,4.19);
  }
  function cloth(p,x,y,z,w,h,rotation,key='banner'){
    const geo=new T.PlaneGeometry(w,h,12,10),pos=geo.attributes.position;
    for(let i=0;i<pos.count;i++){
      const u=pos.getX(i)/w,t=.5-pos.getY(i)/h;
      pos.setZ(i,(.065+.19*t)*Math.sin(u*16+1.6*t)+.28*t*t);
      pos.setY(i,pos.getY(i)-.05*t*Math.cos(u*15));
    }
    geo.computeVertexNormals();
    mesh(p,geo,material(key),x,y,z,1,1,1,0,rotation);
  }
  function crane(p,x,z,dir,lean=0){
    const g=group(p,x,0,z);g.rotation.set(0,dir*.47+lean*2.2,lean);
    for(const s of [-1,1]){
      strut(g,v(s*.63,0,.22),v(s*.23,3.95,0),.26);
      mesh(g,'cylinder',black,s*.56,.56,.19,.30,.15,.30);
      strut(g,v(s*.62,.03,1.24),v(s*.26,3.42,0),.16);
    }
    strut(g,v(-1.13,3.26,0),v(2.35,4.88,0),.24);
    strut(g,v(0,2.10,0),v(1.35,4.37,0),.16);
    const pulley=mesh(g,'ring',bronze,2.16,4.65,.02,.51,.51,.95);
    tube(g,[v(-.32,1.4,.21),v(.47,3.26,.14),v(2.18,4.91,.08),v(2.4,4.66,.08),v(2.4,1.26,.08)],.036,line);
    mesh(g,'ring',black,2.4,1.16,.08,.21,.24,.48);
    return pulley;
  }
  function cask(p,x,y,z,sc=1){
    const g=group(p,x,y,z);g.scale.setScalar(sc);
    const profile=[[.275,0],[.30,.04],[.362,.27],[.366,.52],[.32,.77],[.30,.80]];
    mesh(g,new T.LatheGeometry(profile.map(([a,b])=>new T.Vector2(a,b)),18),wood,0,0,0,1,1,1);
    mesh(g,'cylinder',wood,0,.79,0,.59,.022,.59);
    for(const [yy,ww] of [[.07,.62],[.24,.712],[.57,.718],[.74,.65]])
      mesh(g,'cylinder',black,0,yy,0,ww,.038,ww);
    return g;
  }
  // Metres. +Y up, north is -Z. h0 and h1 are the north and south rims.
  function box(id,x,z,width,depth,base,height,yaw=0,extra={}){
    return {id,x,z,hx:width/2,hz:depth/2,base,height,yaw,c:Math.cos(yaw),s:Math.sin(yaw),...extra};
  }
  function furniture(stage){
    if(stage==='hall')return [box('desk',0,-13.35,4.5,1.55,0,.975)];
    const result=[];
    if(stage==='market')for(const side of [-1,1])for(let i=0;i<5;i++){
      result.push(box('counter'+side+'_'+i,side*9.52,4.9*i-13.5,2.55,1.63,0,.845,side*Math.PI/2));
    }
    return result;
  }
  function patch(id,x0,x1,z0,z1,h0,h1=h0){
    const grade=(h1-h0)/(z1-z0);
    return {id,x0,x1,z0,z1,h0,h1,grade,normal:v(0,1,-grade).normalize()};
  }
  // The customs hall opens at its north-east corner. Keep the aisle behind
  // the writing desk clear so both flanks lead all the way to the stairs.
  function hall(){
    const surfaces=[patch('boards',-7,7,-17,3,0)];
    for(let i=1;i<=8;i++)surfaces.push(patch('riser-'+i,2.5,5.5,-17-i*.5,-16.5-i*.5,.18*i));
    surfaces.push(patch('landing',2.5,5.5,-23,-21,1.44));
    const colliders=[...furniture('hall'),
      box('west',-7.2,-7,.4,20,0,6.6),box('east',7.2,-7,.4,20,0,6.6),
      box('doors',0,3.2,14,.4,0,6.6),
      box('windows',-2.25,-17.2,9.5,.4,0,6.6),box('jamb',6.25,-17.2,1.5,.4,0,6.6),
      box('stairs-west',2.3,-20,.4,6,0,6.6),box('stairs-east',5.7,-20,.4,6,0,6.6),
      box('landing-screen',4,-23.2,3,.4,0,6.6),
      box('lintel',4,-17,3,.4,4.45,2.15),
      box('brazier',-1.62,-13.3,.62,.62,.975,.34)
    ];
    const navigation={
      points:[[0,-4.5],[-4,-8],[4,-8],[0,-11.45],[-3.15,-11.6],[3.15,-11.6],
        [-3.15,-15.35],[0,-15.35],[3.15,-15.35],[4,-16.4],[4,-18],[4,-21.9],
        [5.95,-15.5],[2.98,-16.4],[5.02,-16.4]],
      links:[[0,1],[0,2],[0,3],[1,3],[2,3],[1,4],[2,5],[3,4],[3,5],
        [4,6],[5,8],[6,7],[7,8],[7,13],[8,9],[5,9],[9,10],[10,11],[12,9],
        [13,8],[13,9],[14,9],[14,12],[13,10],[14,10]]
    };
    return {id:'customs-hall',surfaces,colliders,navigation,interactions:[],
      escort:{player:[3.49,-14.35],witness:[4.84,-12.48],landing:-21.88,
        guards:[[3.07,-18.08],[4.61,-19.47],[3.99,-21.94]]},
      spawns:{hall:[0,-4.5],waves:[[[0,-10.7],[-3,-8],[3,-8]]]}};
  }
  function dressHall(world,p,lights,batch){
    world.obstacles=[];world.loose=[];world.tethers=[];world.moored=null;
    const half=Math.PI/2,r=rng(4031),linear=c=>new T.Color(c);
    const timber=mat(0x73372c,.11,.54),ink=mat(0x27222d,.08,.69),wine=mat(0x4b2326,.1,.38),
      ivory=mat(0xeac992,.025,.89),lacquer=mat(0x43252a,.25,.28),gold=mat(0xecac52,.65,.33),
      tile=mat(0x4a4c5a,.05,.75),trim=mat(0x8d623d,.38,.55),cloth=mat(0x9e2820,.03,.92),
      paper=mat(0xffc574,.02,.7,1.28),wax=mat(0xc12f21,.07,.43),iron=mat(0x382f37,.34,.58);
    const plank=material('wood',0xdccfc8,.99,.045),wall=material('stone',0xc8b4a1,1.12,.015);
    const cube=(g,m,...a)=>mesh(g,'box',m,...a),round=(g,m,...a)=>mesh(g,'cylinder',m,...a);
    // Texture repeats are calibrated for a 25 x 37 m deck. Scale UVs, not the
    // shared material, to maintain the same grain density over small panels.
    function veneer(g,m,x,y,z,w,d,pitch=0,yaw=0){
      const plane=new T.PlaneGeometry(w,d),uv=plane.attributes.uv;
      const u=r()*.19,b=r()*.11;
      for(let i=0;i<4;i++)uv.setXY(i,u+uv.getX(i)*w/25,b+uv.getY(i)*d/37);
      return mesh(g,plane,m,x,y,z,1,1,1,pitch,yaw);
    }
    function pool(x,y,z,c,intensity,radius){
      const point=new T.PointLight(linear(c),AstraLight.bulb(intensity,radius),radius,2);
      point.position.set(x,y,z);world.scene.add(point);return point;
    }
    // Lantern posts are on the wall line. Nothing hangs at weapon height.
    function pendant(x,y,z){
      const lamp=group(p,x,y,z);
      round(lamp,iron,0,(5.6-y)/2,0,.037,5.6-y,.037);
      round(lamp,paper,0,0,0,.44,.72,.44).castShadow=false;
      for(const h of [-.37,.37]){
        round(lamp,ink,0,h,0,.51,.096,.51);
        round(lamp,gold,0,h*.91,0,.52,.027,.52);
      }
      for(let i=0;i<6;i++){
        const a=TAU*i/6;
        cube(lamp,timber,.22*Math.cos(a),0,.22*Math.sin(a),.024,.72,.024);
      }
      round(lamp,cloth,0,-.57,0,.068,.3,.068);
      round(lamp,trim,0,-.47,0,.096,.058,.096);
    }
    function crest(g,x,y,z,sz){
      const stamp=group(g,x,y,z);stamp.scale.setScalar(sz);
      for(let j=0;j<8;j++){
        const a=j*TAU/8;
        mesh(stamp,'ico',ivory,.242*Math.sin(a),.242*Math.cos(a),0,.21,.46,.058,0,0,-a);
      }
      round(stamp,trim,0,0,.045,.16,.056,.16,half);
    }
    function standard(g,x,z){
      const strip=group(g,x,3.76,z);
      cube(strip,cloth,0,0,0,1.02,2.73,.038);
      for(const s of [-1,1])cube(strip,trim,s*.446,0,.023,.016,2.7,.023);
      for(const y of [1.38,-1.38])strut(strip,v(-.59,y,0),v(.59,y,0),.077,bronze);
      crest(strip,0,.26,.03,.72);
      for(let i=-4;i<=4;i++)round(strip,trim,i*.11,-1.5,0,.019,.18,.019);
    }

    // North windows look out over the strait. A low continuous sill keeps the
    // skyline clear of the attack silhouette. Apertures use one collision wall.
    const night=mat(0x243758,.01,.84,.26),mist=mat(0x4c7096,.03,.85,.43),
      moon=mat(0xd3ebfc,.01,.84,1.4),distant=mat(0xef9f4e,.03,.87,.77);
    cube(p,night,-2,3.6,-38,80,23,.4).castShadow=false;
    const moonDisc=mesh(p,new T.CircleGeometry(1.1,48),moon,-.5,4.97,-33,1,1,1);
    moon.fog=false;moonDisc.castShadow=false;
    const halo=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      vertexShader:'varying vec2 d;void main(){d=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:'varying vec2 d;void main(){float a=1.-smoothstep(.01,1.,length(d));gl_FragColor=vec4(.16,.30,.60,.42*a*a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}'});
    mesh(p,'plane',halo,-.5,4.97,-33.01,15,15,1).castShadow=false;
    cube(p,night,0,-.86,-24,50,1.59,13).castShadow=false;
    for(let i=0;i<48;i++)
      cube(p,i%4?mist:distant,r()*14-7,-.055,-18-r()*4,.08+r()*.64,.007,.029+r()*.082);
    for(let i=0;i<19;i++){
      const x=i*2.8-27,y=1.1+r()*2.44;
      mesh(p,'ico',i%2?night:mist,x,-1,-29-r()*3,5+r()*4,2*y+1.8,5.3).castShadow=false;
      const quay=group(p,x*.75,-.11,-23-r()*4);
      const h=.99+r()*1.23;
      cube(quay,ink,0,h/2,0,2.02,h,1.8);
      mesh(quay,roofGeometry,tile,0,h,0,2.48,.59,2.2);
      for(let j=-2;j<=2;j++)if(r()>.38)cube(quay,distant,j*.36,h-.45,.92,.16,.31,.01);
    }
    for(const x of [-2,1.56]){
      const mast=group(p,x,-.06,-21.65);
      round(mast,iron,0,2.1,0,.071,4.2,.071);
      for(const s of [-1,1]){
        strut(mast,v(s*.94,.12,0),v(0,3.96,0),.026,iron);
        strut(mast,v(s*.81,2.97,0),v(0,3.12,0),.054,iron);
      }
      round(mast,distant,0,2.46,0,.16,.28,.16);
    }
    // Tall shutters alternate with glazed bays and timber pilasters.
    function bay(g,x,w,kind){
      const panel=group(g,x,0,0);
      cube(panel,wine,0,.47,-.14,w,.94,.22);
      cube(panel,trim,0,.91,-.038,w,.033,.064);
      if(kind==='plaster'){
        veneer(panel,wall,0,3.19,-.22,w,4.6);
        for(let j=-1;j<=1;j++)cube(panel,timber,j*w*.26,3.08,-.19,.07,4.29,.05);
      }else{
        if(kind!=='open')cube(panel,kind==='glass'?mist:mat(0xbe8058,.02,.87,.31),0,3.06,-.24,w,4.4,.07).castShadow=false;
        for(let j=-3;j<=3;j++){
          if(kind==='open'&&Math.abs(j)<2)continue;
          cube(panel,ink,j*w*.118,3.02,-.09,.052,4.26,.063);
        }
        for(const h of [1.05,1.22,2.35,4.42,4.61,5.06])
          cube(panel,timber,0,h,-.09,w,.059,.092);
      }
      for(const s of [-1,1]){
        const a=panel.position.x+s*w/2;
        cube(g,timber,a,2.9,-.15,.23,5.8,.3);
        cube(g,iron,a,.32,-.165,.29,.64,.35);
        cube(g,bronze,a,.64,-.162,.298,.052,.368);
        cube(g,wine,a,5.09,-.16,.53,.25,.33);
        cube(g,trim,a,5.19,-.16,.68,.064,.33);
      }
      cube(panel,ink,0,5.94,-.18,w,1.65,.34);
      cube(panel,trim,0,5.18,-.014,w,.042,.028);
    }
    const north=group(p,0,0,-17);
    bay(north,-5.75,2.5,'paper');
    bay(north,-3.25,2.5,'plaster');
    bay(north,0,4,'open');
    bay(north,2.25,.5,'plaster');
    bay(north,6.25,1.5,'paper');
    standard(north,-3.25,.02);
    for(const side of [-1,1]){
      const g=group(p,side*7,0,-7);g.rotation.y=-side*half;
      for(let j=-2;j<=2;j++)bay(g,4*j,4,j===0?'paper':Math.abs(j)===1?'glass':'plaster');
      standard(g,side*8,.025);
      for(const z of [-13,-1])pendant(side*6.54,3.54,z);
      pool(side*6,3.14,-7,0xe99663,1.65,6);
    }
    const doors=group(p,0,0,3);doors.rotation.y=Math.PI;
    for(const s of [-1,1]){
      bay(doors,s*5,4,'glass');
      cube(doors,wine,s*1.5,3.3,-.2,2.998,6.6,.33);
      for(let i=0;i<11;i++)cube(doors,timber,s*(.23+i*.248),2.51,-.026,.011,4.9,.017);
      for(const h of [.22,1.22,3.85,4.96]){
        cube(doors,iron,s*1.5,h,-.02,3,.167,.04);
        for(let j=0;j<8;j++)round(doors,trim,s*(.21+j*.368),h,.01,.066,.03,.066,half);
      }
      mesh(doors,'ring',gold,s*.26,1.85,.04,.29,.29,.2);
      crest(doors,s*1.53,2.54,.01,1.42);
      pendant(s*3.1,3.43,2.49);
    }
    pool(0,3.1,2,0xff995b,1.48,7);
    // High panels do not cast a solid box of shade over the fighting space.
    cube(p,ink,0,6.62,-10,14.8,.18,27).castShadow=false;
    for(let i=0;i<6;i++){
      const z=3-i*4;
      cube(p,timber,0,5.49,z,14.4,.38,.29).castShadow=false;
      for(const side of [-1,1]){
        const x=6.84*side;
        cube(p,wine,x,5.02,z,.52,.61,.43).castShadow=false;
        strut(p,v(x,4.43,z),v(x-1.41*side,5.46,z),.15,timber).castShadow=false;
      }
    }
    for(let i=-5;i<=5;i++)cube(p,wood,1.3*i,6.28,-7,.18,.25,21).castShadow=false;

    for(const s of world.level.surfaces){
      const w=s.x1-s.x0,d=s.z1-s.z0,x=(s.x0+s.x1)/2,z=(s.z0+s.z1)/2;
      if(s.id==='boards'){
        veneer(p,plank,x,0,z,w,d,-half);
        for(const sign of [-1,1]){
          for(const offset of [4.92,5.03])cube(p,trim,sign*offset,.002,-7,.026,.004,20);
          for(let i=0;i<10;i++)cube(p,ink,sign*5.9,.003,-16+i*2,1.61,.005,.021);
        }
      }else{
        const h=s.h0+.1;
        cube(p,tile,x,s.h0-h/2,z,w,h,d);
        veneer(p,wall,x,s.h0+.001,z,w,d,-half);
        cube(p,trim,x,s.h0-.05,s.z1-.009,w,.04,.02);
        cube(p,plaster,x,s.h0+.004,s.z1-.031,w,.007,.058);
      }
    }
    for(const s of [-1,1]){
      cube(p,ink,4+s*1.69,3.3,-20,.38,6.6,6);
      for(let i=0;i<4;i++)cube(p,wine,4+s*1.61,2.4,-17.12-i*1.85,.229,4.8,.19);
      strut(p,v(4+s*1.48,1,-17),v(4+s*1.48,2.44,-21),.09,bronze);
      pendant(4+s*1.22,3.34,-17.23);
    }
    cube(p,wine,4,5.52,-17.08,3,2.14,.32);
    cube(p,gold,4,4.55,-16.91,3,.046,.03);
    const landing=group(p,4,1.44,-23);bay(landing,0,3,'glass');
    standard(landing,0,0);
    pool(4,3.33,-18.85,0xffb775,2.1,6.5);
    pendant(-2.04,3.51,-16.45);pendant(1.98,3.51,-16.45);
    // Individually wrapped papers share the captain's flower seal. The open
    // binding, grease mark and retained key are independent of the buildings.
    const desk=group(p,0,0,-13.35);
    cube(desk,lacquer,0,.86,0,4.5,.23,1.55);
    for(const side of [-1,1]){
      cube(desk,wine,1.76*side,.42,0,.78,.84,1.34);
      cube(desk,ink,1.76*side,.086,0,.86,.17,1.41);
      cube(desk,bronze,1.76*side,.183,0,.86,.031,1.43);
      cube(desk,bronze,0,.81,side*.775,4.5,.025,.016);
      for(const y of [.27,.51,.69]){
        cube(desk,trim,side*1.76,y,0,.61,.023,1.35);
        round(desk,gold,side*1.76,y+.055,.687,.065,.051,.065,half);
      }
      for(let i=-7;i<=7;i++)cube(desk,trim,i*.284,.888,side*.775,.052,.052,.016,0,0,.785);
    }
    cube(desk,timber,0,.55,0,2.75,.32,.18);
    cube(desk,bronze,0,.42,0,2.75,.033,.192);
    for(let i=0;i<4;i++){
      const q=group(desk,1.32+i*.057,.979+i*.043,-.16+.034*i);
      q.rotation.y=.26-Math.sin(i*3.7)*.32;
      cube(q,ivory,0,.015,0,.53,.034,.67);
      for(const side of [-1,1])cube(q,trim,side*.148,.02,0,.017,.057,.69);
      cube(q,trim,0,.02,.077,.55,.057,.022);
      if(i===3){
        round(q,wax,0,.051,.079,.149,.032,.147);
        round(q,cloth,0,.07,.079,.106,.012,.103);
        for(let j=0;j<6;j++)round(q,wax,.03*Math.cos(j*TAU/6),.079,.077+.03*Math.sin(j*TAU/6),.024,.007,.02);
      }
    }
    const bowl=group(desk,-1.62,.975,.05);
    const profile=[[.17,0],[.21,.057],[.14,.096],[.235,.168],[.29,.279],[.31,.316],[.282,.31],[.27,.25],[0,.125]];
    mesh(bowl,new T.LatheGeometry(profile.map(a=>new T.Vector2(...a)),24),iron,0,0,0,1,1,1);
    round(bowl,bronze,0,.28,0,.601,.022,.601);
    const embers=mat(0xff752f,.045,.81,1.6);
    round(bowl,embers,0,.299,0,.522,.023,.522);
    for(let i=0;i<3;i++)cube(bowl,ivory,(i-1)*.123,.383,0,.158,.27,.013,.58,i*.3,-.53+i*.72);
    const fire=group(world.dressing,-1.62,1.276,-13.3);
    const flameBundle=new T.Group();
    const tip=mat(0xffc844,.015,.77,2.35);
    for(let i=0;i<14;i++){
      const a=TAU*i/14,scale=.096+r()*.253;
      const c=mesh(flameBundle,'shard',i%2?tip:embers,.17*Math.cos(a),scale*.36,.17*Math.sin(a),.086,scale,.092,.14,0,-.26*Math.cos(a));
      c.castShadow=false;
    }
    fire.add(batch(flameBundle));
    lights.push(v(-1.62,1.62,-13.3));
    const reg=new T.Group(),binding=group(reg,-.27,.979,.064);binding.rotation.y=-.185;
    const wet=mat(0x2a3a44,.11,.19),stain=mat(0x8a572a,.035,.32);
    cube(binding,wet,0,.019,0,.762,.033,.94);
    cube(binding,ivory,0,.077,0,.728,.089,.908);
    cube(binding,wet,0,.141,0,.762,.039,.94);
    cube(binding,timber,-.359,.081,0,.057,.166,.941);
    cube(binding,ivory,.219,.162,-.177,.109,.008,.468);
    for(const sign of [-1,1])cube(binding,trim,0,.085,.328*sign,.78,.172,.042);
    for(let i=0;i<7;i++)cube(binding,ink,.219,.169,-.363+i*.053,.052-r()*.023,.007,.012);
    // An irregular partial bowl print on the cover, with oil in the grain.
    const stainRing=new T.TorusGeometry(.133,.017,5,23,5.48);
    mesh(binding,stainRing,stain,-.079,.161,.048,1,.86,.31,half,0,1.32);
    for(let i=0;i<18;i++){
      const a=r()*4.82;
      round(binding,stain,-.079+.13*Math.cos(a),.164,.048+.112*Math.sin(a),.021+r()*.052,.006,.041);
    }
    for(let i=0;i<23;i++){
      const a=r()*TAU;
      round(reg,wet,-.27+(.32+r()*.13)*Math.cos(a),.978,.064+(.45+r()*.12)*Math.sin(a),.034+r()*.164,.004,.061);
    }
    const ledger=batch(reg);
    ledger.position.z=-13.35;ledger.name='Wet kitchen ledger';world.dressing.add(ledger);
    const loose=new T.Group();
    mesh(loose,'ring',gold,0,.02,0,.14,.14,.15,half);
    round(loose,gold,.16,.02,0,.033,.23,.033,0,0,half);
    for(const x of [.197,.259])cube(loose,gold,x,.02,.029,.029,.036,.068);
    const key=batch(loose);
    key.position.set(.46,.977,-13.05);key.rotation.y=.66;key.visible=false;
    key.name='Customs gate key';world.dressing.add(key);
    return {
      ledger,sealKey:key,
      key(shown){key.visible=shown;},
      carry(taken){ledger.visible=!taken;if(taken)key.visible=false;},
      update(t){fire.scale.y=.94+.14*Math.sin(t*7.8)+.13*Math.sin(t*11.5);fire.rotation.y=.14*Math.sin(t*3.2);}
    };
  }
  function strait(resident=false){
    const surfaces=[
      patch('Hurry',-8.25,-4.95,16,19.8,.45),
      patch('jetty',-9,-4.2,10,16,.45),
      patch('gangway',-9,-4.2,5,10,1.5,.45),
      patch('turn',-9,10,0,5,1.5),
      patch('step1',-2,4,-1,0,1.7),patch('step2',-2,4,-2,-1,1.9),patch('step3',-2,4,-3,-2,2.1),
      patch('apron',-6,4,-5,-3,2.1),
      patch('lower',6,10,-2,0,1.5),patch('sideRamp',6,10,-5,-2,2.1,1.5),
      patch('court',-6,10,-16,-5,2.1)
    ];
    const colliders=[
      box('post',-4.20,6.90,2.06,1.25,-.30,6.18),
      box('ropeRack',-6.67,.71,3.25,.72,1.50,1.56,.13),
      box('lowCover',-4.4,-9,.86,3.1,2.10,.77,-.17),
      box('lamp',1,-7.25,.86,.86,2.10,.93),
      box('gateWest',-1.52,-13,.68,.68,2.10,4.45),
      box('gateEast',3.52,-13,.68,.68,2.10,4.45),
      box('gateLintel',1,-13,7.5,.62,6.06,.46),
      box('gateBeam',1,-13,6.12,.39,5.4,.24)
    ];
    // Derive exposed shore segments. Shared seams stay open, even at a riser.
    const inside=(s,x,z)=>x>=s.x0&&x<=s.x1&&z>=s.z0&&z<=s.z1;
    for(const f of surfaces)for(const alongX of [true,false])for(const sign of [-1,1]){
      const lo=alongX?'x0':'z0',hi=alongX?'x1':'z1';
      const axis=alongX?'z':'x',edge=f[axis+(sign<0?0:1)];
      const cuts=[...new Set(surfaces.flatMap(s=>[s[lo],s[hi]]))]
        .filter(n=>n>=f[lo]&&n<=f[hi]).sort((a,b)=>a-b);
      for(let i=1;i<cuts.length;i++){
        const mid=(cuts[i-1]+cuts[i])/2,length=cuts[i]-cuts[i-1];
        const x=alongX?mid:edge,z=alongX?edge:mid;
        if(surfaces.some(s=>inside(s,x+(alongX?0:sign*.01),z+(alongX?sign*.01:0))))continue;
        const low=['Hurry','jetty'].includes(f.id);
        const height=low?.32:1.13;
        colliders.push(box('edge-'+f.id+'-'+colliders.length,x,z,alongX?length:.15,alongX?.15:length,
          f.h0+f.grade*(z-f.z0),height,0,{edge:true,grade:alongX?0:f.grade}));
      }
    }
    const navigation={
      points:[[-6.6,17.55],[-6.6,12],[-6.6,6],[-6.6,2.05],[-2.3,2.05],
        [1,2.05],[1,-1.5],[1,-5.6],[-1.4,-7.8],[3.6,-7.8],[1,-10.4],
        [8,2.05],[8,-1],[8,-5.9],[7,-10],[7,-14.6],[1,-14.6],[-4.5,-14.6],
        [-2.9,-11.3],[-5.45,-11.5],[-5.45,-6.5],[-4.2,-4.12],[2.7,-4.12]],
      links:[[0,1],[1,2],[2,3],[3,4],[4,5],[5,6],[6,7],[7,8],[7,9],[8,10],[9,10],
        [5,11],[11,12],[12,13],[13,9],[13,14],[14,9],[14,15],[15,16],[16,17],[16,10],
        [17,19],[19,18],[18,10],[18,8],[19,20],[20,21],[21,7],[21,8],[22,7],[22,6],[22,9]]
    };
    if(resident){
      colliders.push(box('rollWall',-2.62,-6.38,.25,5.64,2.10,2.86));
      // The register divides the west aisle. Route around its north end.
      navigation.links=navigation.links.filter(([from])=>from!==21);
    }
    return {id:'hurry-court',surfaces,colliders,navigation,water:-.30,
      spawns:{gate:[-6.6,17.55],gateNight:[1,-5.65],
        waves:[[[-2.9,-10.9],[.55,-11.8],[5.5,-10.8]],[[5.7,-11],[-2.9,-11.4],[1,-14.6]]]},
      interactions:[{id:'lamp',x:1,z:-7.25,reach:2.18}],gate:[1,6.28,-13]};
  }
  // One plain study mesh per walkable patch. The same grade also drives its curb.
  function slab(p,material,x,y,z,w,h,d,grade=0){
    if(!grade)return mesh(p,'box',material,x,y,z,w,h,d);
    const geo=new T.BoxGeometry(w,h,d);
    const pos=geo.attributes.position;
    for(let i=0;i<pos.count;i++)pos.setY(i,pos.getY(i)+grade*pos.getZ(i));
    geo.computeVertexNormals();
    return mesh(p,geo,material,x,y,z,1,1,1);
  }
  // Fade only the short stretch of railing between the eye and the hero.
  // This leaves the rail's shadow, collision and the far shore intact.
  function foregroundRail(source,focus){
    const m=source.clone();
    m.transparent=true;
    m.onBeforeCompile=shader=>{
      shader.uniforms.focusFeet=focus;
      shader.fragmentShader='uniform vec3 focusFeet;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec3 railPoint=cameraPosition-vViewPosition*mat3(viewMatrix);
        vec2 towardEye=cameraPosition.xz-focusFeet.xz;
        float span=max(.001,length(towardEye));
        towardEye/=span;
        vec2 rel=railPoint.xz-focusFeet.xz;
        float along=dot(rel,towardEye);
        float width=length(rel-along*towardEye);
        float front=smoothstep(.04,.30,along)*(1.-smoothstep(span,span+.28,along));
        float fade=front*(1.-smoothstep(.75,1.65,width))*smoothstep(-.65,.03,railPoint.y-focusFeet.y);
        diffuseColor.a*=1.-.95*fade;`);
    };
    m.customProgramCacheKey=()=>'foreground-rail';
    return m;
  }
  const lanternSites=[[-8.73,15.55,.45],[-4.47,15.55,.45],[-8.73,10.1,.45],
    [-4.47,10.1,.45],[-1.82,.22,1.5],[3.82,.22,1.5],[6.2,-1.8,1.5],[9.8,-1.8,1.5]];
  function posts(level){
    for(const [x,z,y] of lanternSites)level.colliders.push(box('lantern'+level.colliders.length,x,z,.24,.24,y,1.74));
    return lanternSites;
  }
  function greybox(world,p,level,lights){
    world.obstacles=[];world.loose=[];world.tethers=[];world.moored=null;
    const deck=mat(0x937358),chalk=mat(0xe6d8ad),wall=mat(0x637676),rail=mat(0x414e51);
    const red=mat(0xb83321,.09,.68),sand=mat(0xb5a692),paving=mat(0x929994);
    for(const f of level.surfaces){
      const w=f.x1-f.x0,d=f.z1-f.z0,x=(f.x0+f.x1)/2,z=(f.z0+f.z1)/2,h=(f.h0+f.h1)/2;
      const isDock=['jetty','Hurry','gangway'].includes(f.id);
      const step=f.id.startsWith('step');
      const color=isDock?deck:step||f.id==='sideRamp'?sand:paving;
      slab(p,color,x,h-.10,z,w,.20,d,f.grade);
      slab(p,wall,x,h-1.89,z,w,3.38,d,f.grade);
      if(step)mesh(p,'box',chalk,x,h+.006,f.z1-.068,w-.03,.012,.114);
      if(isDock||f.grade)for(const side of [-1,1]){
        slab(p,chalk,x+side*(w*.5-.31),h+.009,z,.07,.016,d,f.grade);
      }
      if(isDock)for(let i=1;i<d/.68;i++){
        const dz=i*.68-d/2;
        mesh(p,'box',wood,x,h+f.grade*dz+.004,z+dz,w-.46,.008,.019);
      }
    }
    const edgeRail=foregroundRail(rail,world.focusFeet),cap=foregroundRail(chalk,world.focusFeet);
    for(const b of level.colliders){
      const w=b.hx*2,d=b.hz*2,h=b.height;
      if(b.edge){
        slab(p,edgeRail,b.x,b.base+h*.5,b.z,w,h,d,b.grade);
        slab(p,cap,b.x,b.base+h,b.z,w+.038,.045,d+.038,b.grade);
        continue;
      }
      if(b.id==='lamp'){
        if(world.stage==='gateNight'){
          mesh(p,'taper',wall,b.x,b.base+.35,b.z,.8,.7,.8);
          mesh(p,'sphere',mat(0xffb85e,0,.8,2.7),b.x,b.base+.82,b.z,.19,.34,.19);
        }
        continue;
      }
      const q=group(p,b.x,b.base,b.z);q.rotation.y=b.yaw;
      const gate=b.id.startsWith('gate'),rack=b.id==='ropeRack';
      if(!rack)mesh(q,'box',gate?red:rail,0,h/2,0,w,h,d);
      if(rack){
        for(const k of [-1,1])mesh(q,'box',wood,k*1.51,.775,0,.22,1.55,.42);
        mesh(q,'box',wood,0,1.34,0,3.25,.20,.25);
        for(const x of [-.92,0,.92])for(let i=0;i<3;i++)
          mesh(q,'ring',line,x,.95,.20+i*.05,.67-i*.08,1.04-i*.09,.93);
      }else if(b.id==='gateLintel'){
        mesh(q,'box',black,0,h+.10,0,w+.52,.21,d+.3);
        mesh(q,'box',bronze,0,-.2,.24,.62,1,.2);
      }else if(h>1){
        mesh(q,'box',black,0,.28,0,w+.025,.56,d+.025);
        mesh(q,'box',bronze,0,.60,0,w+.034,.06,d+.034);
        if(!gate){
          mesh(q,'box',wood,0,h-.3,0,w+.015,.6,d+.015);
          mesh(q,'box',red,0,3.48,0,w+.02,.43,d+.02);
        }
      }else if(!gate)mesh(q,'box',chalk,0,h+.008,0,w,.016,d);
    }
    // Tied skiff, fairlead, and the two rhythm marks along the route.
    mesh(p,'taper',wood,-6.6,.06,17.9,3.43,.72,3.94);
    for(const x of [-8,-5.2])mesh(p,'box',red,x,.78,18,.22,.18,3.02);
    for(const z of [16.45,18.92])mesh(p,'box',black,-6.6,.46,z,2.73,.02,.25);
    mesh(p,'box',red,-6.6,.5,19.35,2.54,.1,.3);
    for(const [x,z,y] of posts(level)){
      mesh(p,'cylinder',rail,x,y+.62,z,.18,1.24,.18);
      mesh(p,'box',mat(0xffc375,.04,.55,1.1),x,y+1.4,z,.33,.52,.33);
      mesh(p,'box',black,x,y+1.7,z,.4,.09,.4);
      lights.push(v(x,y+1.42,z));
    }
    for(const side of [-1,1]){
      for(let i=0;i<4;i++){
        const x=side*(19+i*5),z=-23+i*11;
        mesh(p,'box',mat(0x506267),x,-.6,z,8,3+i*.9,6,0,i*.8);
      }
    }
  }
  function overlay(world){
    const root=new T.Group(),level=world.level;
    const surfaceLines=[],solidLines=[],paths=[],spawnLines=[];
    const connect=(lines,a,b)=>lines.push(...a.toArray(),...b.toArray());
    function draw(parent,lines,color){
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(lines,3));
      const m=new T.LineBasicMaterial({color:new T.Color(color),depthTest:false,depthWrite:false,
        transparent:true,opacity:.89,toneMapped:false});
      const o=new T.LineSegments(g,m);parent.add(o);o.renderOrder=20;
    }
    function outline(lines,points){
      points.forEach((p,i)=>connect(lines,p,points[(i+1)%points.length]));
    }
    for(const s of level.surfaces){
      const y=s.h0+.025,h=s.h1+.025;
      outline(surfaceLines,[v(s.x0,y,s.z0),v(s.x1,y,s.z0),v(s.x1,h,s.z1),v(s.x0,h,s.z1)]);
      const c=v((s.x0+s.x1)/2,(y+h)/2,(s.z0+s.z1)/2);
      connect(surfaceLines,c,c.clone().addScaledVector(s.normal,.46));
    }
    for(const b of world.space.solids){
      const corners=extra=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>{
        const dx=i*b.hx*b.c+j*b.hz*b.s,dz=j*b.hz*b.c-i*b.hx*b.s;
        return v(b.x+dx,b.base+extra+(b.grade||0)*dz,b.z+dz);
      });
      const low=corners(0),high=corners(b.height);
      outline(solidLines,low);outline(solidLines,high);
      low.forEach((p,i)=>connect(solidLines,p,high[i]));
    }
    const circle=(lines,p,r)=>outline(lines,Array.from({length:24},(_,i)=>
      v(p.x+r*Math.cos(i*TAU/24),p.y,p.z+r*Math.sin(i*TAU/24))));
    const points=world.space.points;
    for(const [i,j] of level.navigation.links){
      const a=points[i],b=points[j],n=Math.ceil(a.distanceTo(b)/.20);
      let last;
      for(let k=0;k<=n;k++){
        const p=a.clone().lerp(b,k/n);p.y=world.space.support(p.x,p.z).y+.072;
        if(last)connect(paths,last,p);last=p;
      }
    }
    for(const p of points)circle(paths,p,.12);
    const {waves,...starts}=level.spawns,{escort}=level;
    const sites=escort?[starts.hall,waves[0][0],escort.player,escort.witness,...escort.guards]:
      [...Object.values(starts),...waves.flat()];
    for(const [x,z] of sites)
      circle(spawnLines,v(x,world.space.support(x,z).y+.075,z),.34);
    for(const {x,z,reach} of level.interactions)
      circle(spawnLines,v(x,world.space.support(x,z).y+.07,z),reach);
    // Use narrow horizontal strips for paths, independent of WebGL line-width limits.
    function strip(lines,width,color,order){
      const verts=[];
      for(let i=0;i<lines.length;i+=6){
        const a=v().fromArray(lines,i),b=v().fromArray(lines,i+3);
        const n=v(b.z-a.z,0,a.x-b.x).normalize().multiplyScalar(width/2);
        for(const [p,side] of [[a,1],[a,-1],[b,-1],[b,-1],[b,1],[a,1]])
          verts.push(p.x+n.x*side,p.y,p.z+n.z*side);
      }
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(verts,3));
      const m=new T.MeshBasicMaterial({color:new T.Color(color),transparent:true,
        depthWrite:false,depthTest:false,side:T.DoubleSide,toneMapped:false});
      const o=new T.Mesh(g,m);o.renderOrder=order;root.add(o);
    }
    draw(root,solidLines,0xf33f28);draw(root,surfaceLines,0x00e7f7);
    strip(paths,.115,0x20362c,21);strip(paths,.068,0xbaff33,22);
    strip(spawnLines,.092,0x50351f,21);strip(spawnLines,.052,0xffb534,22);
    const capsule=[],r=.34,h=1.90;
    circle(capsule,v(0,r,0),r);circle(capsule,v(0,h-r,0),r);
    for(let i=0;i<4;i++){
      const dir=v(Math.sin(i*1.571),0,Math.cos(i*1.571));
      connect(capsule,dir.clone().multiplyScalar(r).setY(r),dir.clone().multiplyScalar(r).setY(h-r));
      for(const s of [-1,1]){
        const arc=t=>dir.clone().multiplyScalar(r*Math.cos(t)).setY((s<0?r:h-r)+s*r*Math.sin(t));
        for(let j=0;j<8;j++)connect(capsule,arc(j*Math.PI/16),arc((j+1)*Math.PI/16));
      }
    }
    const body=new T.Group();draw(body,capsule,0xffffff);
    root.bodies=[];
    root.updateBodies=actors=>{
      for(let i=0;i<actors.length;i++){
        if(!root.bodies[i]){
          const o=body.clone();root.add(o);root.bodies.push(o);
        }
        root.bodies[i].position.copy(actors[i].pos);
      }
      root.bodies.forEach((o,i)=>o.visible=!!actors[i]&&actors[i].hp>0);
    };
    return root;
  }
  function detail(world,p,stage,theme,r,lights){
    const dock=stage==='storm'||stage==='fire',gate=stage.startsWith('gate'),water=stage==='river';
    // The burning harbor clears old shop rows and rope lines for its wreckage.
    const burnt=stage==='fire'&&!!Astra3D.blaze;
    world.obstacles=[];world.loose=[];world.tethers=[];world.moored=null;
    const block=(x,z,radius,height=1.46)=>world.obstacles.push({x,z,radius,height});
    function bannerLine(ax,az,bx,bz,y){
      const points=[];
      for(let i=0;i<=12;i++){
        const t=i/12,sag=Math.sin(Math.PI*t);
        points.push(v(ax+(bx-ax)*t,y-.76*sag,az+(bz-az)*t));
      }
      tube(p,points,.025,line);
      for(let i=1;i<12;i+=2){
        const q=points[i];
        if(i%4===1)lantern(p,q.x,q.y-.25,q.z,.88,theme);
        else cloth(p,q.x,q.y-.39,q.z,.35,.76,(r()-.5)*.75);
      }
    }
    // The orbiting combat camera sees both approaches to the terrace.
    if(theme.indoor){
      for(const side of [-1,1])frontage(p,side*6.35,16.8,Math.PI,theme,'shutters',3,1.04);
      mesh(p,'box',black,0,4.3,17.6,24.4,.6,1.65);
    }else{
      const paving=material(dock?'wood':'stone',dock?0xbbac95:0xb4b1a3);
      mesh(p,'box',paving,0,-1.06,23.21,32,2.12,13.5);
      for(const [x,z,bays,scale,angle] of [[-10.7,19.5,3,1.06,-.33],[7.6,21.75,3,1.21,.24],[-1.3,29.7,3,1.39,.08]]){
        frontage(p,x,z,Math.PI+angle,theme,dock||x<0?'shutters':'niche',bays,scale);
      }
      for(const side of [-1,1]){
        for(let k=0;k<5;k++){
          const x=side*(12.8+k*1.81),z=23.6+k*5.12;
          mesh(p,'ico',carved,x,-1.45,z,6+k,3.4+k*.86,8.6+k,.085,.31*k,.042);
        }
        tree(p,side*14.8,0,17.9,gate?'red':'teal',r,.95);
      }
      if(!dock)bannerLine(-10.8,16.9,10.3,19.35,5.03);
      else crane(p,-4.8,19.6,-1);
    }
    if(dock||gate||water){
      for(const s of [-1,1])for(let n=0;n<3;n++){
        const x=s*(dock?12.4:14.3),z=9.6-12*n+(s<0?1.4:0);
        if(water&&n===0||burnt&&(n===1||s>0&&n===2))continue;
        frontage(p,x,z,-s*Math.PI*.5,theme,(s<0||dock)?'shutters':'niche',n%2===0?3:2,dock?1.01:.96);
      }
      for(let i=0;i<4;i++)frontage(p,-22+i*13.7,-29-(i%2)*3.7,.11*Math.sin(i),theme,i%2?'shutters':'niche',3,1.04+i*.08);
      // A continuous waterfront supports the distant row, with stairs and retaining walls.
      mesh(p,'box',material('stone',0xa4a195),0,-1.55,-32,64,3.10,11.6);
      for(let j=0;j<8;j++){
        const y=-.21*j;
        mesh(p,'box',carved,4.4,y-.11,-26.1+j*.43,4.6,.23,.51);
      }
      for(const s of [-1,1]){
        mesh(p,'box',material('stone',0x8d918b),s*14.53,-1.12,-3,6.25,2.24,38);
        for(let j=0;j<5;j++){
          const x=s*(16.6+(j%2)*3.4),z=-38-j*2;
          frontage(p,x,z,.08*s,theme,j%2?'shutters':'niche',2+(j%2),1.08+j*.072);
        }
      }
      if(gate||water){
        mesh(p,'box',material('stone',0xabae9c),0,-.47,-23.3,7.2,.94,7.2);
        for(const s of [-1,1])for(let k=0;k<6;k++){
          const z=-20.1-k*1.31;
          mesh(p,'taper',carved,s*3.38,.43,z,.23,.86,.23);
          if(k<5)strut(p,v(s*3.38,.79,z),v(s*3.38,.79,z-1.32),.10,carved);
        }
      }
      if(!burnt){
        bannerLine(-10.9,5.7,11.9,-.8,5.65);
        bannerLine(-11.9,-9.8,12.5,-12.6,5.17);
      }
    }
    if(dock){
      for(const x of [-6.13,-2.10]){
        mesh(p,'box',wood,x,-.69,-3.83,.13,1.38,10.45);
        mesh(p,'box',bronze,x,.018,-3.83,.14,.045,10.45);
        for(let k=0;k<5;k++)mesh(p,'cylinder',black,x,-.56,-8.3+k*2.15,.23,1.19,.23);
      }
      for(const z of [-9.05,1.39])mesh(p,'box',wood,-4.115,-.68,z,4.03,1.36,.13);
      for(const [x,z,angle] of [[-7.9,2.1,.38],[6.7,-5.4,-.28]]){
        const stand=group(p,x,0,z);stand.rotation.y=angle;
        strut(stand,v(0,0,0),v(0,2.63,0),.18);
        strut(stand,v(-.12,2.34,0),v(.81,2.58,0),.095);
        lantern(stand,.61,2.12,0,1.23,theme);block(x,z,.20);lights.unshift(v(x+.52,2.13,z));
      }
      crane(p,-6.4,-4.4,1,burnt?-.24:0);block(-6.4,-4.4,.89);
      crane(p,8.24,-12.32,-1,burnt?.30:0);block(8.24,-12.32,.82);
      for(const s of [-1,1])for(let i=0;i<6;i++){
        const x=s*(8.25+.55*Math.sin(i)),z=9.4-i*4.15;
        if(burnt&&(s<0?i<5:i!==0))continue;
        cask(p,x,0,z,.92+r()*.3);block(x,z,.48);
        if(i%2===0){cask(p,x+s*.74,0,z-.43);cask(p,x+s*.37,.76,z-.21,.81);}
      }
      // A ferry lies inside the pier opening, tied to the playable mooring.
      const boat=group(world.dressing,-4.15,-.59,-3.95);boat.rotation.y=burnt?-.10:.18;
      if(burnt){world.blaze=Astra3D.blaze.dress(world,p,block,Astra3D.rng(60413));}
      const hull=[],uv=[],ix=[];
      for(let j=0;j<5;j++)for(let k=0;k<=32;k++){
        const a=k/32*TAU,h=j/4;
        hull.push(Math.sin(a)*(1.09+h*.48)*(.69+.31*Math.sin(a)**2),-.21+h*.99+.32*Math.cos(a)**6,h===0?Math.cos(a)*3.74:Math.cos(a)*4.22);
        uv.push(k/32,j/4);
        if(j&&k){const d=j*33+k;ix.push(d-34,d-33,d,d-34,d,d-1);}
      }
      const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(hull,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(ix);geo.computeVertexNormals();
      mesh(boat,geo,material('wood',0xb18766),0,0,0,1,1,1);
      for(let i=-3;i<=3;i++)mesh(boat,'box',wood,0,.65,i*1.06,2.26-Math.abs(i)*.39,.09,.38);
      for(const s of [-1,1])strut(boat,v(s*.92,.7,-1.92),v(s*.84,2.18,-1.75),.078);
      cloth(boat,0,1.74,-1.78,1.76,.78,.02);
      world.moored=boat;world.tethers.push(tube(world.dressing,[v(0,.87,-3.45),v(-.90,.59,-3.50),v(-2.72,.35,-3.86)],.042,line));
      // These keep feet out of the slip. Above the gunwale, the actual ferry
      // mesh (including mast and cloth) determines projectile cover.
      block(-4.15,-4,1.45,.4);block(-4.48,-6.3,1.0,.4);block(-3.79,-1.76,.90,.4);
    }else if(gate||water){
      for(const s of [-1,1]){
        for(let j=0;j<5;j++){
          const z=8-j*4.8;
          const x=s*(8.95+(j%2)*.64);
          mesh(p,'box',carved,x,.14,z,.85,.28,1.16);
          mesh(p,'taper',carved,x,.72,z,.56,1.05,.57);
          mesh(p,'cylinder',bronze,x,1.29,z,.67,.11,.67);
          lantern(p,x,1.55,z,1.08,theme);block(x,z,.44);
          if(j===1||j===3){tree(p,s*10.65,0,z+.9,gate?'red':'teal',r,.85);block(s*10.65,z+.9,.35);}
        }
      }
      if(gate){
        for(const s of [-1,1]){
          frontage(p,s*6.86,-14.52,-s*.21,theme,'niche',2,.88);
          for(let j=-1;j<2;j++)block(s*6.86+j*1.4,-15.15,1.25);
          cloth(p,s*4.45,2.04,-13.94,.65,1.78,-s*.11);
        }
      }
    }else if(stage==='market'||stage==='bell'){
      for(const s of [-1,1]){
        frontage(p,s*10.88,-6.5,-s*1.57,theme,stage==='market'?'shutters':'niche',3,.99);
        cloth(p,s*8.33,2.97,-11.8,1.06,2.5,-s*.28);
      }
    }
    // Wicker transport baskets can be knocked aside and settle against the ground.
    for(const [x,z] of (dock?[[-2.18,3.34],[4.4,-5.7]]:gate?[[3.4,3.8],[-6.2,-8.9]]:[[5.7,1.9]])){
      const base=group(world.dressing,x,.004,z),profile=[[.18,0],[.24,.035],[.32,.36],[.305,.48],[.285,.486],[.297,.35],[.225,.042]];
      const g=new T.LatheGeometry(profile.map(([a,b])=>new T.Vector2(a,b)),20);
      mesh(base,g,mat(0x927252,.14,.85),0,0,0,1,1,1);
      for(let i=0;i<9;i++){const y=.06+i*.05,w=.48+.14*Math.sin(i*.24);mesh(base,'ring',line,0,y,0,w,w,.28,Math.PI/2);}
      world.loose.push({mesh:base,vx:0,vz:0,vy:0,tilt:0,angular:0});
    }
    // Small sake kegs and rope-bound pails share the same knock-about motion.
    for(const [x,z,keg] of (dock?[[2.7,4.9,1],[6.9,1.5,0],[-8.4,-6.6,1],[7.9,-8.9,1]]:gate?[[-4.9,4.7,1],[6.6,-3.1,0]]:[[-6.3,3.4,1]])){
      const base=group(world.dressing,x,.004,z);
      const profile=keg?[[0,0],[.17,0],[.212,.12],[.22,.21],[.205,.33],[.17,.42],[.0,.42]]:[[0,.02],[.15,.02],[.15,0],[.17,0],[.205,.32],[.19,.32],[.158,.05],[0,.05]];
      mesh(base,new T.LatheGeometry(profile.map(([a,b])=>new T.Vector2(a,b)),18),mat(keg?0x7a4a2c:0x8a6a48,.1,.8),0,0,0,1,1,1);
      for(const y of keg?[.07,.35]:[.08,.25]){
        const w=keg?.415:.34+y*.23;mesh(base,'ring',line,0,y,0,w,w,.34,Math.PI/2);
      }
      world.loose.push({mesh:base,vx:0,vz:0,vy:0,tilt:0,angular:0});
    }
  }
  const source=typeof document!=='undefined'&&document.currentScript?.src;
  let loading;
  function preloadShore(){
    if(Astra3D.shore)return Promise.resolve(true);
    if(loading)return loading;
    loading=new Promise(resolve=>{
      const script=document.createElement('script');
      const timeout=setTimeout(()=>finish(false),6000);
      function finish(ok){
        clearTimeout(timeout);script.onload=script.onerror=null;
        if(!ok){script.remove();loading=null;}
        resolve(ok);
      }
      script.onload=()=>finish(!!Astra3D.shore);
      script.onerror=()=>finish(false);
      script.src=new URL('shore.js',source).href;
      document.head.appendChild(script);
    });
    return loading;
  }
  Astra3D.places={detail,tree,roof,breeze,shade,strait,hall,dressHall,furniture,greybox,overlay,preloadShore,
    kit:{group,tube,slab,foregroundRail,posts,roofGeometry}};
})();
