// Chapter III. Lengths in metres. The public street looks north (-Z) into the kitchen.
(()=>{
  'use strict';
  const {T,v,mesh,mat,rng}=Astra3D,pi=Math.PI;
  const colour=c=>new T.Color(c);
  function timber(map,tint,roughness){
    return new T.MeshStandardMaterial({color:colour(tint),...(window.AstraMaterials?.[map]||{}),
      normalScale:new T.Vector2(.34,.34),roughness,metalness:.035});
  }
  const group=(p,x=0,y=0,z=0,face=0)=>{
    const g=new T.Group();
    if(p)p.add(g);
    g.position.set(x,y,z);g.rotation.y=face;
    return g;
  };
  const box=(p,m,...args)=>mesh(p,'box',m,...args);
  const bead=new T.SphereGeometry(.5,10,7),wire=new T.TorusGeometry(.5,.043,4,14);
  const oval=(p,m,...args)=>mesh(p,bead,m,...args);
  const jug=(p,m,...args)=>mesh(p,'cylinder',m,...args);
  const hoop=(p,m,...args)=>mesh(p,wire,m,...args);
  function beam(p,m,a,b,d,depth=d,shape='box'){
    const v1=v(...a),v2=v(...b),delta=v2.sub(v1);
    v1.addScaledVector(delta,.5);
    const obj=mesh(p,shape,m,v1.x,v1.y,v1.z,d,delta.length(),depth);
    obj.quaternion.setFromUnitVectors(v(0,1,0),delta.normalize());
    return obj;
  }
  const TAU=2*pi;
  // Shared turned profiles keep the cups, water jars and lamp shades instanced.
  const profile=(rows,n=14)=>new T.LatheGeometry(rows.map(([r,y])=>new T.Vector2(r,y)),n);
  const vessel=profile([[.23,0],[.35,.04],[.46,.26],[.5,.65],[.464,.79],[.368,.88],[.3,.94],[.35,.95],[.35,1],[.26,1],[.26,.86]]);
  const bowl=profile([[.27,0],[.28,.15],[.44,.53],[.5,1],[.45,1],[.37,.61],[0,.3]],12);
  const shade=profile([[.32,0],[.43,.08],[.5,.27],[.5,.73],[.43,.92],[.32,1]],16);
  function panel(w,d,sag,flutter){
    const g=new T.PlaneGeometry(w,d,18,4),p=g.attributes.position;
    for(let i=0;i<p.count;i++){
      const u=p.getX(i)/w+.5,t=.5-p.getY(i)/d;
      p.setXYZ(i,p.getX(i),p.getY(i)-sag*Math.sin(pi*u)*(.3+t*.7),
        (Math.cos(u*TAU*4)+.55*Math.sin(u*TAU*3))*(t+.2)*flutter);
    }
    g.computeVertexNormals();
    return g;
  }

  function kitchen(world,staticGroup,batch){
    const random=rng(43007),colliders=[];
    const clock={value:0};
    world.scene.fog.density=.026;
    world.obstacles=[];world.loose=[];world.tethers=[];world.moored=null;
    const moving=group(world.scene);moving.name='Submerged kitchen · moving pieces';
    const points={
      carp:{x:-5.1,z:8.8,face:pi/2},cricket:{x:-5.1,z:4.7,face:pi/2},
      pickle:{x:5.1,z:6.3,face:-pi/2},shell:{x:4.7,z:-5.9,face:-pi/2},
      safe:{x:-4.7,z:-10.8,face:0},book:{x:0,z:-12.5,face:0},exit:{x:4.8,z:-12.2,face:0}
    };
    const wood=timber('wood',0xf5c08d,.68),plaster=timber('stone',0xadccc6,.96);
    const floorBoards=timber('wood',0xc7d7c7,.76);
    const char=mat(0x372522,.04,.86),post=mat(0x75412e,.07,.65),brick=mat(0x82492f,.04,.88);
    const jade=mat(0x16474b,.1,.56),damp=mat(0x163536,.07,.51),deep=mat(0x112326,.06,.83);
    const woodLip=mat(0xbf8650,.13,.59),salt=mat(0x83a493,.12,.56),stain=mat(0x375a53,.08,.68);
    const brass=mat(0xda9b49,.54,.36),copper=mat(0xa96539,.52,.42),ink=mat(0x291f21,.12,.77);
    const cream=mat(0xf4dfac,.03,.89),leaf=mat(0x528354,.02,.77),mango=mat(0xffae30,.07,.52,.11);
    const glow=mat(0xffad59,.05,.63,1.02),ruby=mat(0x873629,.06,.74),blue=mat(0x335575,.05,.63);
    const orange=mat(0xd07136,.04,.7),teal=mat(0x297979,.07,.65),glass=mat(0x7fefe1,.12,.19,.65);
    const throwShade=new T.MeshBasicMaterial({color:0x081518,transparent:true,opacity:.33,depthWrite:false});
    const flag=panel(1.06,.62,.07,.035);
    const figures=[],fish=[];
    const shadeStrength={value:1};
    const padMaterial=new T.ShaderMaterial({
      transparent:true,depthWrite:false,uniforms:{strength:shadeStrength},
      vertexShader:'varying vec2 st; void main(){st=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:'varying vec2 st; uniform float strength; void main(){float w=1.-smoothstep(.04,1.,dot(st,st));gl_FragColor=vec4(.001,.003,.004,w*w*strength);}'
    });
    const contact=mesh(moving,'plane',padMaterial,0,.028,0,1.11,.87,1,-pi/2);
    contact.castShadow=contact.receiveShadow=false;contact.renderOrder=2;
    // The same boxes serve the movement sweep, the camera boom and projectile tests.
    function solid(id,x,z,width,depth,height,yaw=0,base=0){
      const b={id,x,z,hx:width/2,hz:depth/2,base,height,yaw,c:Math.cos(yaw),s:Math.sin(yaw)};
      colliders.push(b);
      return b;
    }
    function shadow(p,x,z,w,d){
      const o=mesh(p,'cylinder',throwShade,x,.022,z,w,.003,d);
      o.castShadow=o.receiveShadow=false;
    }
    function pool(x,y,z,intensity=1.9,range=5,color=0xffb260){
      const point=new T.PointLight(colour(color),AstraLight.bulb(intensity,range),range,2);
      point.position.set(x,y,z);world.scene.add(point);
    }
    function lamp(p,x,y,z,size=.58){
      const g=group(p,x,y,z);g.scale.setScalar(size);
      jug(g,ink,0,.61,0,.045,.75,.045);
      mesh(g,shade,glow,0,-.5,0,.72,1,.72);
      for(const sign of [-1,1]){
        jug(g,char,0,sign*.5,0,.52,.078,.52);
        jug(g,brass,0,sign*.444,0,.606,.028,.606);
      }
      for(let k=-2;k<=2;k++)hoop(g,copper,0,k*.134,0,.72,.72,.19,pi/2);
      jug(g,ruby,0,-.66,0,.077,.26,.077);
      jug(g,brass,0,-.59,0,.094,.06,.094);
    }
    function jar(p,x,y,z,s,m){
      mesh(p,vessel,m,x,y,z,.79*s,s,.79*s);
      for(const h of [.69,.77])hoop(p,cream,x,y+h*s,z,(h>.7?.74:.78)*s,(h>.7?.74:.78)*s,.37*s,pi/2);
      jug(p,char,x,y+.982*s,z,.5*s,.059*s,.5*s);
    }
    function dish(p,x,y,z,s=.35){
      mesh(p,bowl,cream,x,y,z,s,s*.44,s);
      hoop(p,blue,x,y+s*.39,z,s,s,s*.24,pi/2);
    }
    function pole(p,x,z,height=4.24,width=.24){
      box(p,post,x,height*.5,z,width,height,width);
      box(p,damp,x,.36,z,width+.025,.72,width+.025);
      for(const y of [.11,.71,height-.49,height-.16])box(p,y===.71?salt:brass,x,y,z,width+.05,.064,width+.05);
    }
    // Water stained walls with a salt rim, algae trails, damp skirting and mortised framing.
    function wall(id,x,z,w,h,yaw=0,material=plaster){
      const p=group(staticGroup,x,0,z,yaw);
      solid(id,x,z,w,.32,h,yaw);
      box(p,material,0,h/2,0,w,h,.28);
      box(p,damp,0,.35,0,w,.70,.32);
      box(p,char,0,.11,0,w,.22,.38);
      box(p,post,0,h-.2,0,w,.34,.39);
      box(p,stain,0,.695,0,w,.19,.331);
      box(p,salt,0,.772,0,w,.036,.335);
      for(let k=0;k<w*2;k++){
        const sx=(random()-.5)*w,dy=.047+.19*random(),wid=.031+.27*random();
        box(p,k%4?stain:salt,sx,.76-dy/2,0,wid,dy,.337+random()*.007);
      }
      const bays=Math.ceil(w/2.8);
      for(let i=0;i<=bays;i++)pole(p,-w/2+i*w/bays,0,h,.326);
      for(const y of [1.02,3.17])box(p,char,0,y,0,w,.102,.337);
      return p;
    }
    // The alley connects at both ends of the pantry wall. The kitchen floor is raised
    // by one centimetre. The wet street and the service alley retain the stone deck.
    const planks=mesh(staticGroup,'plane',floorBoards,0,.009,-7.05,12.56,17.1,1,-pi/2);
    planks.castShadow=false;
    wall('front-left',-5.98,1.5,8.36,4.57);
    wall('front-right',5.98,1.5,8.36,4.57);
    wall('rear',0,-15.6,20.28,4.6);
    wall('alley-outside',-10,-7,17.2,4.48,pi/2,jade);
    wall('outside-seat',9.96,-7,17.2,4.48,-pi/2);
    wall('alley-divider',-6.25,-7.53,10.64,4.45,pi/2);
    wall('pantry-wall',6.32,-10.94,9.18,4.44,-pi/2);
    wall('pantry-north',6.32,-1.52,5.92,4.44,-pi/2);
    // The broad kitchen window opens onto the sunken canal, with the sill as an actual barrier.
    const windowBay=group(staticGroup,6.32,0,-5.37,-pi/2);
    solid('window-sill',6.32,-5.37,1.94,.58,4.44,-pi/2);
    box(windowBay,damp,0,.49,0,1.95,.98,.42);
    box(windowBay,wood,0,1.02,0,2.15,.14,.70);
    box(windowBay,char,0,3.83,0,2,1.19,.31);
    for(let i=-2;i<=2;i++)box(windowBay,post,i*.365,2.22,0,.042,2.2,.056);
    for(const y of [1.38,2.82,3.05])box(windowBay,post,0,y,.04,1.92,.068,.058);
    for(let i=0;i<7;i++){
      const a=-1.3+i*.4;
      pole(windowBay,a,-2.6+random()*.35,3.58,.15);
      if(i%2===0)lamp(windowBay,a,2.03,-2.01,.57);
    }
    // A pitched tiled roof, open centre ridge for the last strip of light from the sea.
    for(const side of [-1,1]){
      box(staticGroup,jade,side*4.4,4.94,-6.7,7.23,.22,19.66,0,0,-side*.17);
      for(let i=0;i<10;i++){
        const x=side*(.90+i*.79);
        box(staticGroup,char,x,5.43-i*.134,-6.7,.078,.11,19.46);
      }
      box(staticGroup,wood,side*1.09,5.45,-6.65,.16,.23,19.42);
    }
    for(const z of [1.5,-2.27,-6.37,-10.51,-15.46]){
      box(staticGroup,char,0,4.14,z,13,.28,.32);
      for(const side of [-1,1]){
        box(staticGroup,wood,side*3.67,4.8,z,5.65,.19,.24,0,0,-side*.17);
        beam(staticGroup,post,[side*6.2,3.06,z],[side*4.92,4.09,z],.155);
        box(staticGroup,brass,side*5.18,3.99,z,.33,.054,.36);
      }
    }
    // Visible retaining wall at the edge of the market square.
    for(const side of [-1,1]){
      wall('stall-side'+side,side*7.69,7.5,11.89,3.11,-side*pi/2,jade);
      for(let i=0;i<3;i++){
        const z=3.38+i*3.56;
        box(staticGroup,jade,side*7.84,4.47,z,2.15,3.05,3.47);
        box(staticGroup,char,side*7.51,6.03,z,3.24,.21,3.97);
        for(let j=-3;j<=3;j++)box(staticGroup,j%3?wood:glow,side*6.726,4.72,z+j*.35,.12,1.27,.16);
        box(staticGroup,post,side*6.54,3.90,z,.68,.14,3.61);
      }
      box(staticGroup,post,side*3.8,.78,12.74,7.66,.16,.23);
      box(staticGroup,damp,side*3.8,.27,12.74,7.66,.54,.34);
      for(let i=0;i<6;i++)pole(staticGroup,side*(.28+i*1.395),12.74,1.13,.17);
    }
    solid('canal-rail',0,12.74,15.4,.35,1.2);
    // Gilded lintel above the spectral gate. The slats are driven by the smoke crossing.
    const entrance=group(staticGroup,0,0,1.5);
    box(entrance,post,0,3.61,0,5.22,.45,.59);
    box(entrance,char,0,3.91,0,6.45,.19,1.16);
    box(entrance,brass,0,3.46,.314,4.87,.064,.092);
    box(entrance,jade,0,3.08,0,3.8,.52,.327);
    for(const s of [-1,1]){
      pole(entrance,s*1.998,0,3.77,.36);
      box(entrance,brass,s*2.01,2.81,.207,.47,.32,.046);
      lamp(entrance,s*2.43,2.42,.59,.85);
      box(entrance,wood,s*2.41,3.31,.5,.16,.145,1.32);
      box(entrance,post,s*3.9,1.56,.21,1.73,1.33,.15);
      for(let j=-1;j<=1;j++){
        box(entrance,cream,3.9*s+j*.44,1.65,.3,.37,.83,.022,0,0,j*.08);
        for(let i=0;i<5;i++)box(entrance,ink,3.9*s+j*.44,1.86-i*.089,.323,.13+random()*.16,.025,.009);
        box(entrance,ruby,s*3.9+j*.44+.08,1.35,.32,.083,.081,.016);
      }
    }
    solid('lintel',0,1.5,3.6,.42,1.46,0,2.85);
    const slatSource=group();
    for(let i=0;i<13;i++){
      const y=.126+i*.221;
      box(slatSource,i<=2?damp:jade,0,y,0,3.615,.184,.139,-.16);
      box(slatSource,i===3?salt:stain,0,y-.079,.074,3.589,.032,.032);
      for(const sign of [-1,1])jug(slatSource,brass,sign*1.56,y,.091,.048,.035,.048,pi/2);
    }
    for(const s of [-1,1]){
      box(slatSource,char,s*1.562,1.42,-.11,.116,2.83,.097);
      box(slatSource,brass,s*1.38,1.36,.15,.213,.287,.046);
      hoop(slatSource,brass,s*1.38,1.25,.217,.228,.252,.67);
    }
    for(const m of [glass,brass])hoop(slatSource,m,0,1.543,.138,m===glass?.92:1.08,m===glass?.92:1.08,.54);
    // A curling wisp above a lamp is the same motif as the crossing, with a
    // readable shape even without colour, sound or player guidance.
    mesh(slatSource,bowl,brass,0,1.292,.162,.381,.101,.175);
    for(const side of [-1,1]){
      const curve=new T.CatmullRomCurve3([v(0,1.38,.168),v(.113*side,1.51,.168),
        v(-.052*side,1.67,.168),v(.064*side,1.812,.168)]);
      mesh(slatSource,new T.TubeGeometry(curve,18,.013,5,false),glass,side*.023,0,.012,1,1,1);
    }
    const shutter=batch(slatSource);moving.add(shutter);shutter.position.z=1.5;
    pool(0,2.72,3.48,2.72,5.9);

    let safeLeaf;
    for(const [name,q] of Object.entries(points)){
      const counter=name==='book',safe=name==='safe';
      if(name==='exit')continue;
      solid(name,q.x,q.z,counter?3.2:safe?1.55:2.35,counter?1.4:safe?1.24:1.43,
        counter?.89:safe?1.53:1.66,q.face);
    }

    const rack=(id,x,z,yaw,w=2.48)=>{
      const p=group(staticGroup,x,0,z,yaw);
      solid(id,x,z,w,.73,2.71,yaw);
      shadow(p,0,0,w+.37,1.15);
      box(p,damp,0,1.32,-.24,w,2.63,.19);
      for(const s of [-1,1])pole(p,s*(w/2-.091),.20,2.75,.19);
      for(let i=0;i<4;i++){
        const height=.22+.718*i;
        box(p,i===0?damp:wood,0,height,0,w,.098,.72);
        box(p,woodLip,0,height+.044,.36,w,.036,.024);
        for(let k=-1;k<=1;k++){
          const xx=k*w*.266;
          if((i+k)%3===1){
            for(let n=0;n<4;n++)dish(p,xx,height+.048+n*.084,.048,.38);
          }else jar(p,xx,height+.05,.044,.34+.21*random(),[post,blue,teal,brick][i]);
        }
      }
    };
    rack('pickles',-5.714,-5.85,pi/2,2.75);
    rack('pots',5.73,-8.87,-pi/2,2.53);
    rack('back-pantry',-2.5,-14.98,0,2.52);
    rack('alley-rack',-9.43,-7.65,pi/2,3.02);
    // Amber and cool highlights at the three places needed to leave the market.
    const ledger=group(staticGroup,0,0,-12.5);
    shadow(ledger,0,0,3.8,2);
    box(ledger,wood,0,.817,0,3.2,.146,1.4);
    box(ledger,brass,0,.772,.701,3.157,.032,.023);
    for(const s of [-1,1]){
      for(const f of [-1,1])box(ledger,damp,1.31*s,.378,.481*f,.19,.756,.19);
      box(ledger,post,1.31*s,.22,0,.18,.16,1.18);
    }
    box(ledger,char,0,.25,0,2.6,.11,.18);
    const book=group(ledger,-.57,.902,-.08,-.071);
    box(book,ruby,0,0,0,1.136,.041,.794);
    for(const side of [-1,1]){
      box(book,cream,side*.27,.052,0,.53,.084,.747,0,0,side*.077);
      for(let i=0;i<9;i++){
        const x=side*(.102+.039*i);
        box(book,i===6?ruby:ink,x,.097+.003*i,.046,.012,.004,.53-.13*random());
      }
      box(book,ruby,side*.29,.109,.304,.36,.007,.021);
    }
    box(book,ruby,.38,.119,-.27,.105,.006,.105);
    jug(ledger,damp,-1.34,.992,-.44,.21,.20,.21);
    for(let i=-1;i<=1;i++)beam(ledger,brass,[-1.35,1,-.44],[-1.35+i*.11,1.53+random()*.11,-.393],.026);
    lamp(ledger,0,2.54,-.18,.74);
    jug(ledger,ink,0,3.58,-.18,.032,1.63,.032);
    pool(0,2.1,-11.6,3.88,5.9);
    // Iron-bound safe. The moving door opens outwards, revealing rows of copper.
    const chest=group(staticGroup,-4.7,0,-10.8);
    shadow(chest,0,0,2.05,1.76);
    box(chest,damp,0,.72,-.24,1.56,1.46,.76);
    for(const side of [-1,1]){
      box(chest,jade,side*.691,.775,.243,.166,1.39,.72);
      box(chest,brass,side*.617,.762,.61,.086,1.19,.044);
      box(chest,wood,0,.777+side*.61,.22,1.53,.174,.78);
      box(chest,copper,0,.765+side*.545,.622,1.28,.099,.044);
    }
    box(chest,deep,0,.751,.151,1.24,.95,.11);
    for(let i=0;i<5;i++)for(let j=0;j<6-(i%3);j++)jug(chest,i%2?copper:brass,(i-2)*.189,.289+j*.041,.349,.165,.036,.165);
    const door=group();
    box(door,jade,.594,0,0,1.176,.991,.138);
    for(let j=-1;j<=1;j++)box(door,post,.598,.294*j,.085,1.17,.091,.048);
    for(const side of [-1,1]){
      box(door,brass,.59+side*.467,0,.114,.068,.93,.038);
      for(let j=-2;j<=2;j++)jug(door,copper,.59+side*.463,j*.207,.142,.043,.021,.043,pi/2);
    }
    hoop(door,brass,.6,0,.131,.592,.592,.42);
    hoop(door,copper,.6,0,.138,.421,.421,.52);
    for(let j=0;j<6;j++)box(door,brass,.6,0,.169,.371,.03,.046,0,0,j*pi/6);
    jug(door,ink,.6,0,.192,.19,.182,.19,pi/2);
    safeLeaf=batch(door);safeLeaf.position.set(-5.29,.765,-10.219);moving.add(safeLeaf);
    lamp(chest,0,2.53,-.37,.64);
    jug(chest,char,0,3.47,-.37,.042,1.46,.042);
    pool(-4.28,2.21,-9.61,3.85,5.71);
    // A second hatch overlooks the market channel. Its wooden threshold stays free.
    const exit=group(staticGroup,4.8,0,-13.98);
    solid('stairs-to-landing',4.8,-13.96,2.54,.56,3.58);
    box(exit,deep,0,1.66,0,2.52,3.21,.22);
    for(let i=0;i<15;i++)box(exit,i%3===1?glass:stain,-1.08+i*.155,1.62,.145,.093,2.92,.054);
    for(const side of [-1,1]){
      pole(exit,side*1.14,.125,3.66,.197);
      lamp(exit,side*1.05,2.29,.51,.48);
    }
    box(exit,post,0,3.21,.24,2.98,.29,.63);
    box(exit,brass,0,3.054,.47,2.73,.054,.087);
    for(let i=-1;i<=1;i++)mesh(exit,flag,ruby,i*.937,2.76,.541,.9,1,1);
    pool(4.8,2.63,-12.57,2.43,5.02);
    pool(-8.33,2.4,-7.2,2.18,7.45,0xa3eee6);
    // Behind the kitchen, spare oars and steam baskets mark the loop back to the door.
    for(let i=0;i<5;i++){
      const z=-2.26-i*2.36;
      lamp(staticGroup,-7.43,2.63,z,.55);
      beam(staticGroup,char,[-6.23,3.12,z],[-7.73,3.12,z],.085);
      if(i===2)continue;
      for(let j=0;j<2;j++){
        box(staticGroup,woodLip,-9.51,1.34,z+j*.24,.065,2.87,.081,0,0,.102);
        box(staticGroup,copper,-9.625,2.41,z+j*.24,.105,.54,.186,0,0,.102);
      }
    }
    const steaming=group(staticGroup,-9.04,0,-12.73);
    solid('steamer',-9.04,-12.73,1.45,1.16,1.28);
    box(steaming,damp,0,.378,0,1.39,.747,1.06);
    for(const side of [-1,1])for(let i=0;i<3;i++){
      jug(steaming,woodLip,.31*side,.843+i*.17,.03,.57,.16,.57);
      jug(steaming,char,.31*side,.78+i*.17,.03,.581,.04,.581);
    }

    // Street vendors. Select a specific silhouette from the approach, before reading a label.
    function counter(p,cloth,isChild){
      const height=isChild?.79:.932;
      box(p,damp,0,.32,.22,2.33,.64,.77);
      for(let i=0;i<11;i++)box(p,i%3?char:post,-1.05+i*.21,.412,.603,.185,.678,.044);
      box(p,wood,0,height-.072,.22,2.37,.144,.962);
      box(p,woodLip,0,height-.035,.704,2.37,.061,.025);
      box(p,brass,0,.181,.657,2.34,.035,.045);
      shadow(p,0,0,2.8,1.79);
      for(const s of [-1,1]){
        pole(p,s*1.129,-.59,2.98,.109);
        beam(p,woodLip,[s*1.129,2.53,-.59],[s*1.129,2.76,.85],.071);
      }
      box(p,cloth,0,2.918,-.084,2.73,.077,2.47,.179);
      box(p,char,0,2.724,1.11,2.75,.078,.081);
      for(let i=-1;i<=1;i++){
        mesh(p,flag,cloth,i*.876,2.477,1.11,.817,.721,1);
        const sign=group(p,i*.876,2.45,1.18);
        hoop(sign,cream,0,0,0,.251,.251,.41);
        box(sign,cream,0,0,0,.107,.107,.018,0,0,pi/4);
      }
      lamp(p,-.936,2.019,.834,.49);
      return height;
    }
    const stalls={};
    for(const name of ['carp','cricket','pickle','shell']){
      const {x,z,face}=points[name];
      const g=stalls[name]=group(staticGroup,x,0,z,face);
      const h=counter(g,({carp:blue,cricket:ruby,pickle:teal,shell:jade})[name],name==='cricket'||name==='shell');
      if(name==='pickle'){
        for(let i=-1;i<=1;i++)jar(g,i*.728,h,.45,i===1?.629:.48,i===1?blue:post);
        hoop(g,brass,.723,h+.324,.453,.53,.53,.15,pi/2);
      }
      if(name==='cricket'){
        mesh(g,bowl,woodLip,.49,h,.308,.84,.251,.53);
        for(let i=0;i<9;i++){
          const a=TAU*i/9;
          oval(g,i%3?mango:orange,.48+.253*Math.cos(a),h+.25+.04*(i%3),.3+.142*Math.sin(a),.192,.212,.16,.3,a,.6);
        }
        oval(g,mango,.448,h+.45,.319,.232,.28,.174,0,0,.32);
        oval(g,leaf,.52,h+.578,.31,.18,.044,.088,0,0,-.35);
        dish(g,-.613,h,.371,.421);
      }
      if(name==='shell'){
        dish(g,.543,h,.386,.53);
        for(let i=-2;i<=2;i++)oval(g,cream,.552+i*.052,h+.271,.43,.11,.20,.099,0,0,-i*.26);
        dish(g,-.572,h,.29,.29);
      }
      if(name==='carp'){
        mesh(g,bowl,woodLip,0,h,.332,1.64,.193,.68);
        for(let i=0;i<8;i++)mesh(g,'ico',salt,(random()-.5)*1.2,h+.178,.36,.286,.084,.226);
      }
    }
    pool(-3.71,2.32,6.62,2.66,6.2);
    pool(3.4,2.48,6.32,2.78,6.1);
    pool(3.68,2.28,-5,2.42,6.07);
    // Garland cords, lantern drops and drying cloth above head height.
    for(let i=0;i<3;i++){
      const z=3.41+i*3.7,y=4.1+i*.248;
      for(let j=-6;j<=6;j++){
        const lift=x=>y+x*x*.032;
        beam(staticGroup,char,[j-.5,lift(j-.5),z],[j+.5,lift(j+.5),z],.026);
        if((i+j)%3===0)lamp(staticGroup,j,lift(j)-.364,z,.53);
        else if(i!==1)mesh(staticGroup,flag,j%2?cream:ruby,j,lift(j)-.206,z,.49,.56,.48,0,0,j*.047);
      }
    }

    // Merge articulated parts by their vertex colours. The four heads and fish do not
    // require one draw per eye, braid strand or fin.
    const portraitMat=new T.MeshStandardMaterial({vertexColors:true,roughness:.73,metalness:.04});
    function painted(source){
      source.traverse(o=>{
        if(!o.isMesh)return;
        const geometry=o.geometry.clone(),count=geometry.attributes.position.count;
        const colors=new Float32Array(count*3);
        for(let i=0;i<count;i++)o.material.color.toArray(colors,i*3);
        geometry.setAttribute('color',new T.BufferAttribute(colors,3));
        o.geometry=geometry;o.material=portraitMat;
      });
      const combined=batch(source);
      source.traverse(o=>{if(o.isMesh)o.geometry.dispose();});
      return combined;
    }
    const cut=profile([[.24,0],[.267,.08],[.197,.34],[.233,.45],[.235,.55],[.176,.59],[.091,.627]],18);
    function person(id,height,robe,trim,skin,elder=false){
      const origin=stalls[id],s=height/1.73;
      const torso=group(origin,0,0,-.279);torso.scale.setScalar(s);
      mesh(torso,cut,robe,0,.717,0,1,.955,.815);
      mesh(torso,'taper',robe,0,.40,0,.732,.85,.554);
      for(const side of [-1,1]){
        const shoulder=[side*.202,1.25,.003],elbow=[side*.312,1.074,.158];
        const tip=[side*.24,id==='carp'?1.38:1.04,.411];
        beam(torso,robe,shoulder,elbow,.204,.203,'cylinder');
        oval(torso,robe,...shoulder,.193,.196,.184);
        oval(torso,robe,...elbow,.191,.172,.152);
        beam(torso,skin,elbow,tip,.105,.09,'cylinder');
        oval(torso,skin,...tip,.106,.119,.167,.2,0,side*.16);
        beam(torso,trim,[side*.113,1.30,.111],[-side*.133,1.013,.148],.053,.046);
      }
      jug(torso,trim,0,1.01,0,.475,.113,.36);
      jug(torso,skin,0,1.34,0,.164,.237,.138);
      const h=group(),hair=elder?mat(0x766e60,.06,.8):ink;
      oval(h,skin,0,.144,0,.334,.394,.323);
      oval(h,hair,0,.236,-.049,.385,.311,.343);
      oval(h,skin,0,.063,.022,.262,.234,.251);
      for(const side of [-1,1]){
        oval(h,skin,side*.162,.112,.0,.072,.109,.07);
        oval(h,hair,side*.064,.179,.151,.078,.015,.015,0,0,side*.12);
        oval(h,ink,side*.062,.134,.155,.051,.024,.019);
        oval(h,cream,side*.061,.14,.164,.009,.01,.011);
        if(id==='shell')hoop(h,brass,.172*side,.057,.028,.047,.062,.21);
      }
      oval(h,skin,0,.093,.163,.047,.071,.048);
      oval(h,mat(0x854239),0,.031,.139,.074,.012,.016);
      if(id==='cricket'){
        oval(h,hair,0,.362,-.092,.188,.203,.196);
        jug(h,ruby,0,.375,-.092,.184,.036,.185);
        for(let i=0;i<3;i++)oval(h,hair,-.097+i*.092,.258,.103,.113,.161,.09,0,0,-.418);
      }else if(id==='shell'){
        for(const side of [-1,1]){
          oval(h,hair,.157*side,.223,-.064,.192,.234,.22);
          oval(h,hair,.151*side,.068,-.123,.156,.328,.164);
        }
        for(let i=-2;i<=2;i++)oval(h,cream,.137+i*.022,.249,.141,.041,.096,.049,0,0,-.26*i);
      }else if(id==='pickle'){
        oval(h,hair,0,.296,-.208,.284,.242,.26);
        hoop(h,trim,0,.251,-.016,.374,.366,.652,pi/2);
        for(const side of [-1,1]){
          hoop(h,brass,.067*side,.135,.174,.112,.092,.173);
          hoop(h,brass,.173*side,.052,.017,.058,.072,.188);
        }
      }else{
        oval(h,trim,0,.29,0,.398,.121,.38);
        jug(h,cream,0,.244,0,.395,.035,.375);
        for(const side of [-1,1])oval(h,hair,side*.057,.059,.161,.134,.052,.055,0,0,side*.175);
        oval(h,hair,0,-.033,.065,.222,.167,.179);
      }
      const q=points[id],rig=group(moving,q.x,0,q.z,q.face),pivot=painted(h);
      rig.add(pivot);pivot.position.set(0,1.33*s,-.279);
      pivot.scale.setScalar(s*(s<.9?1.106:1));figures.push({pivot,phase:figures.length*1.9});
    }
    person('carp',1.805,blue,cream,mat(0xbc7652),true);
    person('cricket',1.314,orange,cream,mat(0xb76a4b));
    person('pickle',1.688,ruby,mango,mat(0xaf7056),true);
    person('shell',1.333,teal,cream,mat(0xcc875c));
    // A deliberately enormous catch, with a school crossing the lanterns above the stalls.
    function koi(x,y,z,size,speed,tint){
      const source=group(),fin=group(),phase=random()*TAU;
      oval(source,tint,.02,0,0,1.17,.412,.273);
      oval(source,cream,.073,-.086,0,.912,.267,.219);
      oval(source,tint,.46,.012,0,.43,.358,.294);
      oval(source,orange,-.091,.183,0,.53,.21,.072,0,0,.212);
      for(const side of [-1,1]){
        oval(source,brass,.526,.073,side*.116,.103,.102,.071);
        oval(source,ink,.537,.078,side*.144,.062,.066,.041);
        oval(source,orange,.187,-.04,side*.162,.258,.146,.052,.312,-.42*side,.264);
        for(let i=0;i<8;i++)oval(source,i%2?orange:cream,.26-i*.086,.072+(i%3)*.027,
          side*(.11-i*.005),.091,.096,.036);
        oval(fin,orange,-.155,side*.118,0,.431,.147,.06,0,0,-side*.684);
      }
      const root=group(moving,x,y,z,speed===0?pi/2:0);
      root.scale.setScalar(size);root.add(painted(source));
      const tail=painted(fin);tail.position.x=-.439;root.add(tail);
      fish.push({root,tail,x,y,z,speed,phase});
    }
    koi(-4.802,1.41,8.91,1.035,0,mat(0x849f96));
    for(let i=0;i<3;i++)koi(-.2+i*.21,3.51+i*.24,5.63+i*.68,.478-i*.055,.232+i*.057,i%2?orange:cream);

    // Low water catches the lanterns around the drain. The central stepping stones
    // stay flat so feet and the smoke landing agree with the arena support plane.
    for(const s of [-1,1]){
      for(let i=0;i<22;i++){
        const z=-14.7+i*1.21;
        box(staticGroup,i%3?stain:damp,3.37*s,.007,z,.26,.012,1.184);
        for(let j=0;j<4;j++)box(staticGroup,deep,3.37*s,.014,z-.48+j*.29,.176,.011,.071);
        box(staticGroup,woodLip,3.193*s,.006,z,.03,.017,1.16);
      }
    }
    for(const z of [1.27,1.73])box(staticGroup,brass,0,.013,z,3.66,.019,.054);
    for(let i=-1;i<=1;i++){
      lamp(staticGroup,3.78*i,3.24,-3.38,.637);
      jug(staticGroup,char,3.78*i,3.96,-3.38,.034,1.11,.034);
    }
    pool(0,3.42,-3.74,2.82,7.43,0x94e9d6);

    // Sun shafts refracted through the flooded surface. The projected pattern uses
    // world metres, so the reflection camera and the player's camera see the same light.
    function caustics(material){
      material.customProgramCacheKey=()=> 'kitchen-flood-light-v2';
      material.onBeforeCompile=shader=>{
        shader.uniforms.floodTime=clock;
        shader.vertexShader='varying vec3 floodPosition;\n'+shader.vertexShader.replace('#include <begin_vertex>',[
          '#include <begin_vertex>', 'vec4 fp=vec4(position,1.);',
          '#ifdef USE_INSTANCING', 'fp=instanceMatrix*fp;', '#endif',
          'floodPosition=(modelMatrix*fp).xyz;'
        ].join('\n'));
        shader.fragmentShader='varying vec3 floodPosition;\nuniform float floodTime;\n'+AstraWater.caustic+'\n'+shader.fragmentShader.replace(
          '#include <emissivemap_fragment>',[
            '#include <emissivemap_fragment>',
            // Flood light bends through moving water into a net of bright cells.
            // It lights the surface's own colour and thins out above the tide line.
            'float wet=1.-smoothstep(.54,1.9,floodPosition.y);',
            'vec2 q=floodPosition.xz+vec2(.62,.41)*floodPosition.y;',
            'float drift=.55+.45*sin(q.x*.37+.21*floodTime)*cos(q.y*.31-.17*floodTime);',
            'float net=lightNet(q*.82,floodTime*.62)*drift*(.10+.90*wet);',
            'totalEmissiveRadiance+=(diffuseColor.rgb*vec3(2.0,6.2,5.4)+vec3(.006,.044,.040))*net;',
            'diffuseColor.rgb*=mix(vec3(1.),vec3(.64,.89,.92),wet*.73);'
          ].join('\n'));
      };
    }
    caustics(plaster);
    caustics(floorBoards);
    let floorLit=false;

    // Receding quay on the far side of the rear rail. These low-detail, closed
    // buildings are visible when turning back to revisit a witness.
    for(let i=-3;i<=3;i++){
      const p=group(staticGroup,i*5.93,-.36,19.7+Math.abs(i)*1.15,pi+Math.sin(i)*.12);
      const h=2.36+random()*3.8;
      box(p,damp,0,h/2,0,5.38,h,4.56);
      box(p,deep,0,h,0,6.15,.21,4.82);
      for(let j=-2;j<=2;j++){
        box(p,j===0?char:post,j*1.26,h/2,2.31,.18,h,.25);
        if((j+i)%3)box(p,glow,j*1.26+.35,h-.96,2.32,.21,.75,.09);
      }
      box(p,char,0,h-1.55,2.45,5.99,.16,1.29);
      for(const s of [-1,1])box(p,jade,0,h+.69,1.25*s,6.38,.19,2.98,.39*s);
      lamp(p,0,h-2.08,2.74,.57);
    }
    // Gaps beside the pantry and safe permit a complete return route through the alley.
    function open(clear){shutter.visible=!clear;}
    // A separate curtain blocks the boom and throws while the slats are shut.
    // The movement capsule must still be able to cross its plane in smoke form.
    function viewHit(a,b,r,hit){
      if(!shutter.visible)return hit;
      const z=1.5+(a.z>=1.5?1:-1)*(.09+r),dz=b.z-a.z;
      if((a.z>=1.5&&dz>=0)||(a.z<1.5&&dz<=0))return hit;
      const t=Math.max(0,(z-a.z)/dz);
      if(t>1||hit&&hit.t<=t)return hit;
      const y=a.y+(b.y-a.y)*t,x=a.x+(b.x-a.x)*t;
      if(y< -r||y>2.91+r||Math.abs(x)>1.8+r)return hit;
      return {id:'shutter',t};
    }
    function unlock(clear){
      const t=Math.max(0,Math.min(1,Number(clear)||0));
      safeLeaf.rotation.y=-1.34*t*t*(3-2*t);
    }
    function update(t){
      if(world.reduced)t=0;
      clock.value=t;
      const feet=world.focusFeet.value;
      contact.position.set(feet.x,.028,feet.z);
      shadeStrength.value=.65*Math.max(0,1-feet.y*1.2);
      if(!floorLit&&world.floor){
        caustics(world.floor.material);
        world.floor.material.needsUpdate=true;floorLit=true;
      }
      for(const {pivot,phase} of figures){
        pivot.rotation.z=.023*Math.sin(1.4*t+phase);
        pivot.rotation.y=.114*Math.sin(t*.68+phase);
        pivot.rotation.x=.045*Math.sin(t*1.65+phase);
      }
      for(const {root,tail,x,y,z,speed,phase} of fish){
        if(speed){
          root.position.x=x+3.62*Math.sin(t*speed+phase);
          root.position.z=z+1.2*Math.cos(t*speed+phase);
          root.rotation.y=Math.atan2(1.2*Math.sin(t*speed+phase),3.62*Math.cos(t*speed+phase));
        }
        root.position.y=y+.083*Math.sin(t*1.63+phase);
        tail.rotation.y=.24*Math.sin(4*t+phase);
      }
    }
    return {colliders,points,open,unlock,update,viewHit};
  }
  Astra3D.kitchen=kitchen;
})();
