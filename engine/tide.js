// Chapter V. The water marks the depth. All footing comes from real treads.
// The book, lamps, broken striker and its one arrow stay in the loaded room.
(()=>{
  'use strict';
  const A=window.Astra3D;
  if(!A)return;
  const {T,mat,v,mesh,rng,clamp}=A;
  const PI=Math.PI,half=PI/2;
  const {group}=A.places.kit;
  const color=n=>new T.Color(n).convertSRGBToLinear();
  const mix=(a,b,t)=>a+(b-a)*t;
  const ease=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
  const yaw=(a,b)=>Math.atan2(a.x-b.x,a.z-b.z);
  const top=3.06,mid=1.62,low=-.24,high=1.46;
  const lamp=[-1,.5],book=[1,-6.7],split=[-2.8,-8.7];
  const deck=[-4.9,4.9,-10.8,11.6];
  const wood=mat(0x633b2c,.08,.72),dark=mat(0x2a1d22,.07,.68),iron=mat(0x293441,.32,.45),
    brass=mat(0xc4843e,.63,.27),wax=mat(0x9e3126,.06,.63),hemp=mat(0xb78b5b,.05,.92),
    linen=mat(0xe0b475,.04,.72),lampSilk=mat(0xffb451,.08,.6,2.15),
    flame=mat(0xffdf92,.04,.5,3.1),bronze=mat(0xffad46,.47,.31,.88),
    deep=mat(0x2a3c4e,.1,.84),jade=mat(0x285056,.18,.53),blue=mat(0x436478,.04,.96),
    white=mat(0xadc4d0,.05,.71),ink=mat(0x352631,.02,.65);
  function bar(p,a,b,size,m,type='cylinder',depth=size){
    const d=b.clone().sub(a),c=a.clone().lerp(b,.5);
    const piece=mesh(p,type,m,c.x,c.y,c.z,size,d.length(),depth);
    piece.quaternion.setFromUnitVectors(v(0,1,0),d.normalize());return piece;
  }
  const block=(p,m,...args)=>mesh(p,'box',m,...args);
  const disk=(p,m,...args)=>mesh(p,'cylinder',m,...args);
  function capsuleLamp(p,x,y,z,s=1){
    const g=group(p,x,y,z);g.scale.setScalar(s);
    disk(g,lampSilk,0,0,0,.33,.44,.33);
    for(const k of [-1,1]){
      disk(g,dark,0,k*.244,0,.356,.052,.356);
      disk(g,brass,0,k*.202,0,.343,.019,.343);
    }
    for(let i=-1;i<=1;i++)disk(g,hemp,0,i*.086,0,.335,.009,.335);
    disk(g,wax,0,-.354,0,.037,.154,.037);
    return g;
  }
  function level(){
    const surfaces=[],colliders=[];
    function tread(id,z0,z1,h0){
      z0=+z0.toFixed(6);z1=+z1.toFixed(6);
      surfaces.push({id,x0:deck[0],x1:deck[1],z0,z1,h0,h1:h0,grade:0,normal:v(0,1,0)});
    }
    function stop(id,x,z,w,d,base,h){
      colliders.push({id,x,z,hx:w/2,hz:d/2,base,height:h,c:1,s:0,yaw:0});
    }
    tread('tide-flat',deck[2],-5.24,0);
    for(let i=0;i<9;i++)tread('lower-'+i,-5.24+i*.52,-5.24+(i+1)*.52,(i+1)*.18);
    tread('lamp-turn',-.56,1.8,mid);
    for(let i=0;i<8;i++)tread('upper-'+i,1.8+i*.56,1.8+(i+1)*.56,mid+(i+1)*.18);
    tread('moon-landing',6.28,deck[3],top);
    for(const s of [-1,1]){
      stop('tide-side'+s,4.87*s,.4,.23,22.4,-.5,4.76);
      stop('portal'+s,3.62*s,7.4,.54,.54,top,4.15);
    }
    stop('ferry-edge',0,-10.79,9.8,.19,-.5,1.35);
    stop('temple-sill',0,11.63,9.8,.23,top,1.06);
    stop('letter',...book,1.43,.72,0,1.06);
    stop('striker',...split,1.78,.77,0,1.12);
    stop('bowl',...lamp,.57,.59,mid,.49);
    stop('ferryman',3.48,-8.42,1.17,1.04,0,3.2);
    stop('club-foot',1.38,-8.29,.86,.47,0,1.01);
    stop('club-shaft',2.22,-8.53,1.04,.42,0,2.08);
    stop('mira',1.65,-7.57,.63,.59,0,1.81);
    stop('nao',-2.78,-9.56,.62,.52,0,1.62);
    const points=[[0,9.3],[0,5],[0,.5],[0,-4.32],[0,-5.5],[-1.3,-7.12],[-2.8,-7.4],[3,-5.2],[2.91,-7.15]];
    const links=[[0,1],[1,2],[2,3],[3,4],[4,5],[5,6],[4,7],[7,8]];
    return {id:'tidal-crossing',water:low,surfaces,colliders,navigation:{points,links},
      interactions:[lamp,book,split].map(([x,z])=>({x,z,reach:2.05})),
      spawns:{river:points[0],gate:points[0],waves:[]}};
  }
  function stone(g,world,r){
    const tones=[0xabb9c6,0x8a9aa7,0xc7ced6].map((c,i)=>new T.MeshStandardMaterial({
      ...(window.AstraMaterials?.stone||{}),color:color(c),roughness:.48+i*.1,metalness:.045,
      normalScale:new T.Vector2(.54,.54)}));
    // World grain is scaled to the existing deck map. Joints move from row to row.
    function slab(x,z,y,w,d,m){
      const geo=new T.PlaneGeometry(w,d);
      const uv=geo.attributes.uv;
      for(let i=0;i<uv.count;i++)uv.setXY(i,(x-w*.5+uv.getX(i)*w)/25+.5,
        (.5*37-z-d*.5+uv.getY(i)*d)/37);
      mesh(g,geo,m,x,y+.002,z,1,1,1,-half).castShadow=false;
    }
    for(const s of world.level.surfaces){
      const d=s.z1-s.z0,z=(s.z0+s.z1)/2,y=s.h0,n=Math.max(1,Math.round(d/1.22));
      block(g,deep,0,y-.29,z,9.8,.58,d);
      for(let l=0;l<n;l++){
        let x=-4.88;
        while(x<4.87){
          const end=Math.min(4.88,x+1.12+r()*1.5);
          const x1=4.88-end<.38?4.88:end;
          slab((x+x1)/2,s.z0+(l+.5)*d/n,y,x1-x-.021,d/n-.021,tones[Math.floor(r()*3)]);
          x=x1;
        }
      }
      if(d<.7){
        block(g,blue,0,y-.057,s.z0+.005,9.75,.09,.037);
        for(const x of [-3.8,3.8])block(g,brass,x,y+.004,s.z0+.041,.36,.008,.043);
      }
    }
    for(const s of [-1,1]){
      let prev;
      for(const [z,y] of [[10.9,top],[7.4,top],[6.3,top],[4.06,2.52],[1.87,1.8],[-.52,mid],
        [-2.61,1.08],[-5.18,.18],[-7.24,0],[-10.47,0]]){
        const x=s*4.87;
        disk(g,wood,x,y+.045,z,.28,2.17,.28);
        disk(g,brass,x,y+1.08,z,.31,.082,.31);
        for(let i=0;i<4;i++)disk(g,hemp,x,y+.73+i*.05,z,.306,.037,.306);
        if(prev)for(const q of [.84,.42]){
          const start=prev.clone().add(v(0,q,0)),end=v(x,y+q,z);
          const center=start.clone().lerp(end,.5).sub(v(0,.118,0));
          bar(g,start,center,.043,hemp);bar(g,center,end,.043,hemp);
        }
        prev=v(x,y,z);
      }
      const x=s*3.62;
      disk(g,wax,x,top+1.84,7.4,.432,3.72,.432);
      disk(g,iron,x,top+.27,7.4,.54,.54,.54);
      disk(g,brass,x,top+.553,7.4,.488,.04,.488);
      block(g,wax,x,top+3.72,7.4,.79,.38,.76);
    }
    block(g,wax,0,top+3.18,7.4,8.75,.254,.28);
    block(g,dark,0,top+3.95,7.4,9.75,.22,.72);
    block(g,brass,0,top+3.79,7.4,9.42,.08,.37);
    for(let i=-1;i<=1;i+=2)capsuleLamp(g,i*2.92,top+2.59,7.4,1.43);
  }
  function village(g,r){
    // Distant tidal islands, the lantern street and Mira's single upper window.
    for(let i=0;i<44;i++){
      const a=i*2*PI/44,x=Math.cos(a),z=Math.sin(a),d=68+r()*29;
      const h=9+r()*24;
      mesh(g,'ico',i%3===0?blue:deep,x*d,-2,z*d,26+r()*29,h,32,.07,r(),r()*.54);
    }
    for(let i=0;i<25;i++){
      const a=i*PI*2/25,d=26+r()*20;
      const x=-Math.sin(a)*d,z=-Math.cos(a)*d;
      const p=group(g,x,-.3,z);
      p.rotation.y=a;
      const w=4.2+r()*4,h=2.3+r()*2.1;
      block(p,deep,0,-.87,0,w+3.28,2.72,7.25);
      block(p,wood,0,h*.5,-.2,w,h,2.8);
      block(p,dark,0,.534,1.76,w+.57,.185,1.72);
      for(let j=-2;j<=2;j++){
        mesh(p,'ico',j%2?deep:blue,j*(w+1.85)*.214,.015,3.53+.29*Math.cos(j+i),
          2.64,1.67,2.87,.02,j*.77,i*.26);
      }
      const floors=i===22?4:i===5||i===19?3:i%4===1?2:1;
      for(let j=0;j<floors;j++){
        const y=h+j*1.91,w1=w-j*.91;
        block(p,j?jade:dark,0,y-.94,.16,w1,1.76,3.1);
        A.places.roof(p,0,y,.24,w1+.95,4.48);
        block(p,wood,0,y-1.52,1.74,w1+.24,.118,.45);
        block(p,iron,0,y-.273,1.87,w1+.54,.154,.735);
        for(const sign of [-1,1])block(p,wood,w1*.468*sign,y-.933,1.76,.125,1.79,.184);
        const hot=i===2&&j===0;
        for(let k=-1;k<=1;k++){
          const xx=k*w1*.277;
          block(p,hot?flame:r()>.26?lampSilk:jade,xx,y-.92,1.731,w1*.215,.93,.08);
          for(let rail=-1;rail<=1;rail++)
            block(p,dark,xx+rail*w1*.054,y-.92,1.78,.056,1.04,.07);
          block(p,dark,xx,y-.84,1.78,w1*.221,.048,.056);
        }
      }
      for(const s of [-1,1]){
        disk(p,dark,s*w*.44,.55,2.85,.22,3.15,.22);
        if(i%3===0)capsuleLamp(p,s*w*.44,2.24,2.85,1.02);
      }
    }
  }
  function boat(){
    const g=new T.Group();
    // Planks taper and rise at the ends. The open bay faces the steps.
    const rim=i=>{
      const u=i/9,t=u*2-1;
      return [t*5.31,1.14*(1-.92*t**4),.72+.61*t**4];
    };
    for(let i=0;i<9;i++){
      const [x,w,h]=rim(i),[xx,ww,hh]=rim(i+1);
      for(const s of [-1,1]){
        for(let j=0;j<=4;j++){
          const a=j/4;
          bar(g,v(x,.09+h*a,s*w*(.63+.37*a)),v(xx,.09+hh*a,s*ww*(.63+.37*a)),
            j===4?.097:.221,j===4?brass:j%2?wood:dark,'box',.091);
        }
        bar(g,v(x,.14,s*w*.61),v(x,h+.12,s*w),.077,iron);
      }
      block(g,wood,(x+xx)*.5,.58+(h+hh-1.44)*.17,0,1.19,.131,w+ww,0,0,(hh-h)*.14);
    }
    for(const s of [-1,1]){
      for(let k=0;k<4;k++){
        const x=-2.32+1.54*k;
        disk(g,dark,x,1.7,.87*s,.108,2.39,.108);
        disk(g,brass,x,2.47,.87*s,.119,.175,.119);
      }
      block(g,wax,0,2.76,.87*s,5.68,.214,.18);
      block(g,iron,0,2.11,.88*s,5,.08,.076);
    }
    for(const x of [-1.53,0,1.54])block(g,linen,x,1.48,-.905,1.44,1.71,.045);
    A.places.roof(g,0,2.81,0,6.46,2.87);
    for(const x of [-1.56,0,1.56])capsuleLamp(g,x,2.37,1.08,.93);
    const pole=v(-2.8,4.8,.02);
    bar(g,v(3.8,.44,.27),pole,.087,wood);
    const blade=block(g,dark,-2.986,4.94,.02,1.24,.226,.106,0,0,-.58);
    blade.castShadow=false;
    for(let i=0;i<3;i++)block(g,wax,-3.11+i*.54,2.34,1.17,.131,.69+i*.23,.037,0,0,.1);
    return g;
  }
  function water(world){
    const time={value:0};
    const material=new T.ShaderMaterial({
      uniforms:{clock:time},
      vertexShader:'varying vec3 at; void main(){vec4 here=modelMatrix*vec4(position,1.); at=here.xyz;gl_Position=projectionMatrix*viewMatrix*here;}',
      fragmentShader:[
        'uniform float clock; varying vec3 at;',
        'void main(){vec2 p=at.xz; float t=clock;',
        'vec3 v=normalize(cameraPosition-at);',
        'float a=sin(6.*p.y+.86*sin(p.x*2.)+t*1.12);',
        'float b=sin(18.*p.y+3.1*sin(p.x*.84-t)+cos(p.x*3.7)-t*1.23);',
        'float c=sin(32.*p.y+p.x*1.9+1.3*sin(p.x*3.1+t*.8)+t*1.7);',
        'float q=.38*a+.33*b+.17*c;float longwave=sin(1.7*p.y+sin(p.x*1.4)+t*.7);',
        'float glint=smoothstep(.14,.68,q+.23*longwave);',
        'vec3 col=mix(vec3(.003,.019,.029),vec3(.045,.102,.169),pow(1.-max(0.,v.y),3.));',
        'col*=.77+q*.48+.09*longwave; vec2 shore=normalize(p-cameraPosition.xz);',
        'float moon=max(0.,dot(shore,normalize(vec2(-.48,-.92))));',
        'col+=vec3(.29,.46,.72)*glint*pow(moon,98.);',
        'float lanterns=pow(max(0.,sin(shore.x*24.+q*.72)),7.);',
        'col+=vec3(.62,.23,.047)*glint*lanterns*smoothstep(7.,24.,length(p));',
        'float edge=abs(abs(p.x)-4.89)+.084*q;',
        'col+=vec3(.25,.42,.49)*(1.-smoothstep(0.,.13,edge))*glint*(1.-smoothstep(10.,11.,abs(p.y)));',
        'col=mix(col,vec3(.038,.086,.14),smoothstep(34.,88.,length(p)));',
        'gl_FragColor=vec4(col,1.);',
        '#include <tonemapping_fragment>',
        '#include <encodings_fragment>',
        '}'].join('\n')
    });
    const surface=mesh(world.dressing,'plane',material,0,low,0,225,213,1,-half);
    surface.castShadow=surface.receiveShadow=false;
    return {surface,time};
  }
  function paperProp(g){
    const page=group(g,book[0],1.015,book[1]),paper=mat(0xf0d297,.027,.88);
    block(page,paper,0,.013,0,1.22,.027,.66);
    for(const s of [-1,1]){
      disk(page,dark,s*.602,.049,0,.093,.752,.093,half);
      for(const z of [-.387,.387])disk(page,brass,s*.602,.049,z,.107,.064,.107,half);
    }
    for(let i=0;i<42;i++){
      const x=-.426+.266*Math.floor(i/11),z=-.267+(i%11)*.055;
      block(page,ink,x,.031,z,.129+.036*Math.cos(i),.006,.009);
      block(page,ink,x-.054,.032,z,.009,.007,.023);
    }
    const stamp=block(page,wax,-.531,.034,.239,.086,.006,.086);
    block(page,wax,.386,.034,.213,.201,.005,.005);
    // Small, legible strokes on the final ruled line, drawn after Mira nods.
    const glyphs={A:[[0,1,.5,0,1,1],[.26,.55,.74,.55]],R:[[0,1,0,0,.87,0,.87,.45,0,.45,1,1]],
      U:[[0,0,0,1,1,1,1,0]],N:[[0,1,0,0,1,1,1,0]],M:[[0,1,0,0,.5,.5,1,0,1,1]],I:[[.5,0,.5,1]]};
    function signature(s){
      const line=group(page,.284,.037,.141);
      for(const [i,l] of [...s].entries())for(const path of glyphs[l])for(let j=2;j<path.length;j+=2){
        const point=n=>v(.052*i+.036*path[n],0,.055*path[n+1]);
        bar(line,point(j-2),point(j),.006,ink,'box');
      }
      return line;
    }
    return {stamp,offer:signature('ARUN'),name:signature('MIRA')};
  }
  function striker(g){
    const root=group(g,split[0],.867,split[1]);
    const lid=group(root,0,.122,-.212);
    block(root,dark,0,0,0,1.58,.226,.448);
    block(root,linen,0,.117,0,1.51,.033,.424);
    block(root,wax,0,.136,0,1.32,.021,.323);
    block(lid,wood,0,.122,.219,1.586,.255,.439);
    block(lid,hemp,0,-.003,.216,1.505,.018,.388);
    for(const sign of [-1,1]){
      for(const x of [.55,.61]){
        block(lid,brass,sign*x,.126,.22,.036,.277,.459);
        block(root,brass,sign*x,-.005,0,.036,.243,.463);
      }
      block(lid,brass,sign*.57,.132,.472,.112,.069,.056);
      for(const y of [-.041,.012,.065])block(root,hemp,sign*.713,y,0,.036,.042,.474);
      for(let i=0;i<4;i++)
        block(lid,wax,sign*(.386+i*.034),.122,.219,.03,.28,.46,0,0,sign*(i-2)*.055);
    }
    for(let i=0;i<10;i++){
      const x=.122*Math.sin(i*1.63)-.047;
      for(const sign of [-1,1]){
        const len=.781-sign*x;
        block(lid,i%3?wood:dark,x+sign*(len*.5+.018),.248,.021+i*.044,len,.033,.044);
      }
    }
    // Through handle on the broken upper half, level with Nao's palms.
    const handle=disk(lid,brass,.02,.096,.509,.042,.641,.042,0,0,half);
    for(const s of [-1,1]){
      block(lid,brass,.02+s*.321,.096,.456,.039,.054,.109);
      disk(lid,wax,.02+s*.236,.096,.509,.046,.132,.046,0,0,half);
    }
    const arrow=group(g,split[0],1.035,split[1]);
    arrow.name='Oath arrow';
    disk(arrow,bronze,.022,0,0,.025,1.041,.025,0,0,half);
    mesh(arrow,new T.ConeGeometry(.073,.166,4),brass,-.576,0,0,1,.97,1,0,0,half);
    for(const s of [-1,1])block(arrow,bronze,.436,.027*s,0,.193,.067,.009,0,0,s*.247);
    for(let i=0;i<7;i++)disk(arrow,brass,-.456+.044*i,0,0,.036,.015,.036,0,0,half);
    return {arrow,lid,handle};
  }
  function dress(world,g,lights,batch){
    world.obstacles=[];world.loose=[];world.tethers=[];world.moored=null;
    world.scene.fog.color.copy(color(0x324c62));
    world.scene.fog.density=.021;
    for(const o of world.scene.children){
      if(o.isHemisphereLight){o.color.copy(color(0xb4d7ed));o.intensity=.81;}
      if(o.isDirectionalLight)o.intensity*=.82;
      const sky=o.material?.uniforms;
      if(sky?.sunDir){
        sky.topColor.value.copy(color(0x132242));
        sky.horizon.value.copy(color(0x608094));
      }
    }
    const r=rng(57640),moving=world.dressing;
    stone(g,world,r);village(g,r);
    const {surface,time}=water(world);
    const ferry=batch(boat());moving.add(ferry);
    ferry.rotation.y=-.184;
    const shore=group(moving,0,0,0);
    const links=[];
    for(const s of [-1,1]){
      const a=v(s*4.87,.84,-10.47);
      links.push({end:v(3.9*s,.892,.62),start:a,line:disk(shore,hemp,0,0,0,.048,1,.048)});
      for(let j=0;j<6;j++){
        const x=s*(6.75+r()*1.43),z=6.4-j*4.285;
        disk(g,dark,x,-.427,z,.365,2.61,.365);
        for(let k=0;k<3;k++)disk(g,hemp,x,.542+k*.073,z,.394,.062,.394);
        if(j%2===0)capsuleLamp(g,x,1.205,z,.84);
      }
      for(const [z,y] of [[5.06,2.77],[.5,mid],[-3.13,.89],[-9.68,0]]){
        const x=4.735*s;
        disk(g,dark,x,y+.84,z,.156,1.91,.156);
        block(g,brass,x-.24*s,y+1.78,z,.731,.071,.079);
        capsuleLamp(g,x-.476*s,y+1.416,z);
        lights.push(v(x-.476*s,y+1.416,z));
      }
    }
    for(const [x,z,height,width] of [[...book,1.015,1.432],[...split,.741,1.727]]){
      block(g,wood,x,height-.064,z,width,.126,.75);
      for(const s of [-1,1]){
        block(g,wax,x,height-.029,z+.37*s,width,.048,.03);
        for(const k of [-1,1]){
          const dx=s*width*.398,dz=k*.277;
          block(g,dark,x+dx,height/2-.057,z+dz,.102,height-.125,.114);
          block(g,brass,x+dx,.097,z+dz,.126,.136,.125);
        }
      }
    }
    const [x,z]=lamp;
    disk(g,iron,x,mid+.102,z,.57,.207,.57);
    mesh(g,'taper',brass,x,mid+.29,z,.516,.236,.516,PI);
    disk(g,brass,x,mid+.398,z,.553,.042,.553);
    disk(g,dark,x,mid+.419,z,.502,.025,.502);
    for(let i=0;i<9;i++){
      const a=i*2*PI/9;
      mesh(g,'sphere',brass,x+.205*Math.cos(a),mid+.406,z+.205*Math.sin(a),
        .189,.074,.11,-.165,-a,0);
    }
    const glow=group(moving,x,mid+.422,z);
    disk(glow,wax,0,.051,0,.159,.102,.159);
    mesh(glow,'sphere',lampSilk,0,.167,0,.109,.154,.109);
    mesh(glow,new T.ConeGeometry(.044,.148,12),flame,-.014,.252,0,1,1,1,0,0,.163);
    const oil=new T.PointLight(color(0xffb246),2.9,3.8,2);glow.add(oil);oil.position.y=.312;
    // Silhouettes on the unquiet flats. They stand behind the rail at tide height.
    for(let i=0;i<21;i++){
      const side=i%2?1:-1;
      const ghost=group(g,side*(6.23+r()*4.34),-.135,-12.97+r()*9.1);
      const scale=.58+r()*.49;
      ghost.scale.setScalar(scale);ghost.rotation.y=-side*(.43+r()*.72);
      const robe=i%3===1?jade:blue,hood=i%4===0?jade:deep;
      mesh(ghost,'taper',robe,0,.647,0,.635,1.65,.531);
      mesh(ghost,'sphere',hood,0,1.532,-.035,.433,.637,.449,-.234);
      mesh(ghost,'sphere',iron,0,1.581,.073,.292,.353,.314);
      mesh(ghost,'sphere',hood,0,1.741,0,.377,.237,.463,-.35);
      mesh(ghost,'sphere',robe,0,1.246,0,.582,.439,.428);
      mesh(ghost,'taper',hood,0,1.359,-.052,.693,.309,.533,.12);
      disk(ghost,hood,0,.937,0,.469,.153,.353);
      disk(ghost,white,0,.959,0,.474,.019,.367);
      if(i%3===0)mesh(ghost,'sphere',hood,0,1.815,-.174,.155,.142,.17);
      for(const s of [-1,1]){
        bar(ghost,v(s*.191,1.345,0),v(s*.285,.995,.171),.173,robe);
        mesh(ghost,'taper',robe,s*.262,.965,.119,.274,.723,.379,-.202,0,.071*s);
        bar(ghost,v(s*.154,1.351,.122),v(-s*.121,1.041,.188),.035,white);
        bar(ghost,v(s*.285,.995,.171),v(s*.059,1.052,.306),.106,white);
        mesh(ghost,'sphere',white,s*.058,1.593,.218,.026,.015,.018);
      }
      if(i%3!==1)capsuleLamp(ghost,-.17,1.02,.359,.577);
    }
    const scroll=paperProp(moving),artifact=striker(moving);
    const shadow=block(moving,mat(0x202638,.033,.97),-2.664,.018,-10.174,.346,.019,1.13,0,-.123);
    const handLight=new T.PointLight(color(0xffb862),1.56,4.96,2);
    handLight.position.set(-.75,2.2,-5.69);moving.add(handLight);
    function levelAt(y,clock){
      const t=world.reduced?0:clock;
      time.value=t;surface.position.y=y;
      ferry.position.set(-.83,y+.038*Math.sin(t*1.42),-13.02-.095*Math.sin(t*.82));
      ferry.rotation.z=.011*Math.sin(t*.93);
      for(const {line,start,end} of links){
        const pt=end.clone().applyQuaternion(ferry.quaternion).add(ferry.position);
        line.position.lerpVectors(start,pt,.5);
        line.scale.y=start.distanceTo(pt);
        line.quaternion.setFromUnitVectors(v(0,1,0),pt.sub(start).normalize());
      }
      glow.scale.y=1+.085*Math.sin(t*12.55);
    }
    function set({lit=false,stamped=false,offered=false,written=false,open=0,taken=false,stretch=0}){
      glow.visible=lit;scroll.stamp.visible=stamped;scroll.offer.visible=offered;scroll.name.visible=written;
      artifact.lid.rotation.x=-open*1.96;artifact.arrow.visible=!taken&&open>.045;
      artifact.arrow.position.set(split[0],1.035+open*.041,split[1]);
      artifact.arrow.rotation.set(0,0,0);
      shadow.visible=stretch>0;
      shadow.scale.x=.32-.241*stretch;shadow.scale.z=1.056+stretch*1.63;
      shadow.position.z=-10.05-stretch*.802;
    }
    set({});levelAt(low,0);
    return {levelAt,set,surface,glow,scroll,...artifact};
  }
  function cast(w,includePlayer){
    const place=(name,kit,x,z,turn)=>{
      const m=A.fighter(w,name,kit);
      m.root.position.set(x,w.space.support(x,z).y,z);
      m.root.rotation.y=turn;
      m.ring.material.opacity=0;
      return m;
    };
    const mira=place('Mira','ring',1.65,-7.57,2.63);
    const nao=place('Nao','sword',-2.78,-9.56,PI);
    const keeper=place('oni','oni',3.48,-8.42,1.428);
    const arun=includePlayer?place('Arun','naginata',0,9.3,0):null;
    return {mira,nao,keeper,arun};
  }
  function pose(m,action,t,clock){
    if(m.perform)m.perform(action,clamp(t,0,1),clock);
    else m.pose({time:clock,speed:action==='walk'?1.4:0});
  }
  function tools(w){
    const brush=group(w.dynamic,0,0,0);
    disk(brush,wood,0,.016,0,.023,.36,.023);
    disk(brush,brass,0,-.136,0,.026,.037,.026);
    mesh(brush,'taper',ink,0,-.181,0,.034,.051,.034,PI);
    const coin=disk(w.dynamic,brass,0,0,0,.115,.026,.115);
    const taper=group(w.dynamic,0,0,0);
    disk(taper,hemp,0,-.273,0,.029,.715,.029);
    mesh(taper,'sphere',flame,0,-.643,0,.043,.079,.049);
    coin.visible=brush.visible=taper.visible=false;
    return {coin,brush,taper};
  }
  function lightWick(taper,m,t){
    if(!m.palm)return;
    const palm=m.palm(1);
    const end=v(lamp[0],mid+.511,lamp[1]);
    const delta=palm.clone().sub(end);
    const dip=ease(t/.52)*ease((1-t)/.41);
    taper.position.copy(palm);
    taper.visible=delta.length()<1.16;
    taper.scale.y=delta.length()/.643;
    delta.normalize().lerp(v(.37,.19,.81),1-dip).normalize();
    taper.quaternion.setFromUnitVectors(v(0,1,0),delta);
  }
  function writing(brush,m,t){
    if(!m.palm)return;
    const point=m.palm(1);
    brush.visible=true;
    brush.position.copy(point);
    const target=v(1.285+.186*t,1.047,-6.533);
    const delta=point.clone().sub(target);
    if(delta.length()>.46){brush.visible=false;return;}
    brush.scale.y=delta.length()/.205;
    brush.quaternion.setFromUnitVectors(v(0,1,0),delta.normalize());
  }
  function inHand(m,arrow,t=1){
    if(!m.palm)return;
    const target=m.palm(0).lerp(m.palm(1),.5);
    arrow.position.lerp(target,t);
    arrow.rotation.x=-.21*t;
    arrow.rotation.y=m.root.rotation.y*t;
    arrow.rotation.z=.088*t;
    arrow.visible=true;
  }
  function speakWithClub(m,t,clock){
    pose(m,'guardClub',t,clock);
    const head=m.stageRig?.head;
    if(head){
      head.rotation.y+=.145;
      head.rotation.x-=.157*Math.sin(t*PI)+.027*Math.sin(clock*5);
    }
  }
  function openStriker(nao,t,clock){
    // Nao draws his shoulders back as the long half rocks up on its hinge.
    const lift=ease((t-.08)/.59);
    nao.root.position.z=-9.56+.29*ease(t/.12)*(1-lift);
    pose(nao,'open',t,clock);
    if(nao.stageRig){
      const turn=new T.Quaternion().setFromAxisAngle(v(1,0,0),.515*lift);
      for(const arm of nao.stageRig.arm)arm.quaternion.premultiply(turn);
    }
  }
  function scene(a,id){
    const w=a.world,set=w.tide,camera=w.camera;
    const {arun,mira,nao,keeper}=cast(w,true);
    const {brush,coin}=tools(w);
    const first=id==='lowTide',exchange=id==='exchange';
    let ix=0,age=0,clock=0,knocks=0;
    function view(ex,ey,ez,tx,ty,tz){
      camera.position.set(ex,ey,ez);
      camera.lookAt(tx,ty,tz);
      camera.updateMatrixWorld();
    }
    function place(m,x,z,turn){
      m.root.position.set(x,w.space.support(x,z).y,z);m.root.rotation.y=turn;
    }
    function tick(dt){
      age+=dt;clock+=dt;
      const t=ease(age/1.47),settle=w.reduced?0:ease(age/3.8);
      const fade=first&&ix===0?ease(clock/2.74):1;
      set.levelAt(mix(high,low,fade),clock);
      set.set({lit:!first,stamped:!first,offered:exchange&&(ix===0&&age>.48||ix===1&&age<.67),
        written:!first&&!exchange,open:!first&&!exchange?1:0,taken:false,stretch:id==='oneMinute'&&ix>=2?ease(age/.86):0});
      coin.visible=brush.visible=false;
      nao.root.visible=!first&&!exchange;
      if(first){
        place(arun,-.48,9.3,-.052);
        place(mira,1.52,5.08,-.03);
        pose(arun,ix===2?'talk':'idle',t,clock);pose(mira,'idle',0,clock);
        if(ix===1)speakWithClub(keeper,t,clock);
        else pose(keeper,'idle',t,clock);
        if(ix===0)view(-3.27,4.42,4.61-settle*.63,-.13,.53,-4.42);
        if(ix===1)view(-.14,1.71,-7.1,3.34,2.082,-8.32);
        if(ix===2)view(1.26,4.58,6.67,-.5,4.41,9.27);
      }else if(exchange){
        place(arun,ix===5?1.187:1.084,ix===5?-6.096:-6.017,.044);
        place(mira,ix===1?1.64-t*.179:1.55,ix===1||ix===5?-7.093:-7.416,PI);
        pose(arun,ix===0?'write':ix===3||ix===6?'talk':ix===5?'offer':'idle',t,clock);
        pose(mira,ix===1?'wipe':ix===5?'offer':ix===7?'nod':ix===2||ix===4?'talk':'idle',t,clock);
        pose(keeper,'idle',t,clock);
        if(ix===0){
          writing(brush,arun,t);
          view(2.24,2.08,-5.82-settle*.24,1.215,1.059,-6.52);
        }else if(ix===1&&age<1.1){
          view(2.17,1.72,-5.96,1.32,1.032,-6.69);
        }else if(ix===3||ix===6){
          view(-.24,1.61,-7.72,1.08,1.529,-6.026);
        }else if(ix===4){
          view(-3.14,.836,-6.96,-1.44,1.196,-3.17);
        }else if(ix===5){
          if(mira.palm&&arun.palm){
            coin.visible=true;
            coin.position.copy(mira.palm(1)).lerp(arun.palm(1),t).add(v(0,.042,0));
          }
          if(age>=.14&&knocks===0){a.sound('knock');knocks++;}
          if(age>=.51&&knocks===1){a.sound('knock');knocks++;}
          view(2.54,1.93,-6.33,1.41,1.123,-6.65);
        }else view(2.32,1.551,-5.43-settle*.155,1.56,1.435,-7.31);
      }else{
        place(arun,-2.56,-7.94,.06);
        place(mira,-.84,-8.25,1.73);
        nao.root.rotation.y=ix===0?PI:-1.56;
        pose(arun,'hold',1,clock);
        pose(mira,ix===1||ix===5?'talk':'idle',t,clock);
        if(ix===0)openStriker(nao,1,clock);
        else pose(nao,ix===3?'talk':'idle',t,clock);
        if(ix===2||ix===4)speakWithClub(keeper,t,clock);
        else pose(keeper,'idle',t,clock);
        inHand(arun,set.arrow);
        if(ix===0)view(-3.86,2.311,-7.539,-2.742,1.141,-8.84);
        if(ix===1||ix===5)view(-2.19,1.49,-6.42,-.93,1.42,-8.21);
        if(ix===2||ix===4)view(-1.12,1.64,-6.8,3.25,1.734,-8.22);
        if(ix===3)view(-.39,1.39,-10.04,-2.77,1.18,-9.54);
      }
    }
    return {
      line(i){ix=i;age=0;},
      tick,
      finish(){set.levelAt(low,clock);if(first)set.hasDrained=ix>0||clock>=2.74;}
    };
  }
  const sequences=[
    ['Kavi’s lamp','A flame for Cricket.',1.24],
    ['Arun','Tomoe’s seal. The last line is empty.',1.16],
    ['Arun','Mira. Forty-three names.',1.55],
    ['Nao','The split striker held one bronze arrow.',1.72]
  ];
  class Tide{
    constructor(a){
      const p=a.player,w=a.world;
      this.a=a;this.room=w.tide;this.cast=cast(w,false);this.tools=tools(w);
      this.last=a.node===AstraStory.nodes.astra;
      this.beat=null;
      const pairs=this.last?[book,split]:[lamp,book];
      for(let i=0;i<2;i++){
        const marker=a.addMarker(a.node.markers[i],...pairs[i]);
        marker.root.visible=false;marker.reach=2.05;
      }
      if(this.last)p.pos.copy(w.space.spawn(0,-5.4));
      this.tideFrom=this.last?low:this.room.hasDrained?low:high;
      this.tideLength=2.13;
      this.room.hasDrained=false;
      this.update(0);
    }
    next(){return this.a.markers.find(m=>!m.done);}
    wrongSide(m){
      if(!m||!this.last&&m===this.a.markers[0])return false;
      const p=this.a.player.pos,goal=m.root.position;
      // Align with the near writing edge, never reach through the tabletop
      // or lift the arrow through the hinge on Nao's side.
      return distance(p,goal)<m.reach&&p.z-goal.z<.699;
    }
    near(m){
      const p=this.a.player;
      return m&&p.grounded&&!this.wrongSide(m)&&distance(m.root.position,p.pos)<m.reach&&Math.abs(p.pos.y-m.root.position.y)<.53;
    }
    objective(){
      const m=this.next();
      if(this.beat||!m)return;
      if(this.wrongSide(m))return {point:m.root.position.clone().add(v(0,.48,1.132)),key:null,label:'Move to the stair side'};
      return {point:m.root.position.clone().add(v(0,.94,0)),key:this.near(m)?'use':null,label:m.label};
    }
    use(skip=false){
      const a=this.a,p=a.player;
      if(this.beat){if(skip)this.beat.elapsed=this.beat.duration;return;}
      const m=this.next();
      if(!this.near(m)||skip||a.dead||a.finished)return;
      if(!['idle','guard'].includes(p.action.kind)){a.say('Lower your weapon first');return;}
      const index=(this.last?2:0)+a.markers.indexOf(m);
      const [speaker,line,duration]=sequences[index];
      a.setAction('idle');p.velocity.set(0,0,0);p.impulse.set(0,0,0);
      this.beat={speaker,line,duration,elapsed:0,index,m};
      if(index===0){
        const pos=m.root.position;
        const direction=p.pos.clone().sub(pos);direction.y=0;
        this.beat.stop=pos.clone().addScaledVector(direction.normalize(),.779);
      }
      else this.beat.stop=index===3?v(-2.76,0,-7.948):v(1.088,0,-5.983);
      a.sound(index===0?'collect':index===3?'wood':'cloth',m.root.position);
    }
    focus(){
      const b=this.beat,w=this.a.world;
      if(!b||w.reduced)return;
      const t=b.elapsed/b.duration,ledger=b.index===1||b.index===2;
      const lamp=b.index===0;
      const amount=ease(t/.42)*ease((1-t)/.17);
      if(!amount)return;
      const pos=b.m.root.position;
      const eye=pos.clone().add(lamp?v(1.11,1.52,.933):ledger?v(1.39,2,1.05):v(-1.116,2.37,1.14));
      const target=pos.clone().add(lamp?v(0,.5,0):ledger?v(.22,1.075,.142):v(0,1.145,0));
      const c=w.camera;
      c.position.lerp(eye,amount);
      w.clipView(this.a.player.pos);
      c.lookAt(w.camTarget.clone().lerp(target,amount));
      c.updateMatrixWorld();
    }
    update(dt){
      const a=this.a,w=a.world,set=this.room,{mira,nao,keeper}=this.cast;
      const b=this.beat,id=b?.index,t=b?clamp(b.elapsed/b.duration,0,1):0;
      const p=a.player,done=a.markers[0].done;
      set.levelAt(mix(this.tideFrom,low,ease(a.time/this.tideLength)),a.time);
      set.set({lit:this.last||done||id===0&&t>.52,stamped:this.last||id===1&&t>.42,
        written:this.last&&(done||id===2&&t>.73),open:id===3?ease((t-.08)/.59):0});
      nao.root.visible=this.last;
      const z=this.last?-7.57:Math.max(-7.57,Math.min(5.18-a.time*1.78,p.pos.z-2.22));
      mira.root.position.set(1.65,w.space.support(1.65,z).y,z);
      mira.root.rotation.y=z> -7.56?0:yaw(mira.root.position,p.pos);
      pose(mira,z> -7.56?'walk':id===2?'nod':'idle',t,a.time);
      pose(keeper,'idle',t,a.time);
      if(id===3)openStriker(nao,t,a.time);
      else if(this.last)pose(nao,'idle',0,a.time);
      this.tools.brush.visible=this.tools.taper.visible=false;
      if(!b)return;
      const goal=b.m.root.position;
      if(b.stop&&t<.47){
        const dx=b.stop.x-p.pos.x,dz=b.stop.z-p.pos.z;
        const step=Math.min(1,dt*3.41/Math.max(.001,Math.hypot(dx,dz)));
        a.move(p.pos,dx*step,dz*step);
      }
      const delta=(b.stop&&id!==0?0:yaw(p.pos,goal))-p.yaw;
      p.yaw+=Math.atan2(Math.sin(delta),Math.cos(delta))*Math.min(1,dt*12);
      p.model.root.rotation.y=p.yaw;
      pose(p.model,id===2?'write':id===3?'offer':'hold',ease(t*1.33),a.time);
      if(id===0)lightWick(this.tools.taper,p.model,t);
      if(id===2)writing(this.tools.brush,p.model,ease((t-.29)/.46));
      if(id===3){
        if(t>.47&&!b.open){a.sound('wood',goal);b.open=true;}
        if(t>.62)inHand(p.model,set.arrow,ease((t-.62)/.35));
      }
      if(t>=1){
        b.m.done=true;this.beat=null;
        this.tools.brush.visible=this.tools.taper.visible=false;
        if(id===1||id===3){
          a.active=false;a.finished=true;a.resetKeys();
          a.hooks.complete?.(a.stats);
        }
      }
    }
    tick(dt){
      if(this.beat)this.beat.elapsed+=dt;
      this.update(dt);
      const a=this.a,p=a.player,cue=this.objective();
      a.hint=cue?(cue.key?'E  ':'')+cue.label:'';
      return {hp:p.hp,focus:p.focus,hint:a.hint,extra:''};
    }
  }
  Object.assign(Tide,{level,dress,scene});
  A.Tide=Tide;
})();
