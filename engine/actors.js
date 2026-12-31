(() => {
  'use strict';
  const {T,v,clamp,damp}=Astra3D;
  const TAU=Math.PI*2;
  const smooth=t=>t*t*(3-2*t);
  const colors={
    Arun:['#23384b','#ba333b','#d6a76a','#a86c4d','#201d23'],
    Mira:['#15484e','#318e7e','#ebc87f','#a56949','#241e23'],
    Nao:['#ebd2a3','#9e552a','#d5ac56','#bd7851','#292024'],
    deckhand:['#315569','#754641','#b9914a','#925236','#282333'],
    child:['#666485','#db9481','#dec074','#bd7a51','#251a23'],
    aunt:['#653349','#d28166','#ffcd88','#ba7653','#453641'],
    shade:['#303d53','#574360','#b29b81','#596878','#242431'],
    archer:['#273d4b','#33675f','#bea46f','#70767f','#27212a'],
    ward:['#384252','#70573e','#c6a976','#697078','#262731'],
    runner:['#4c3949','#863c4d','#bc8165','#756277','#201d24'],
    paper:['#938b77','#88745b','#d6ba82','#c3b99a','#423a3e'],
    tomoe:['#2e495c','#c6b49b','#caa971','#ae7f63','#59545d'],
    oni:['#483944','#893b3b','#ca975d','#63788a','#cac5b4']
  };
  const Cast=Astra3D.cast;
  const materials=[];
  // Painted parts (skin, hair, leather, plain cloth), lacquered plates, silk, metal.
  function surfaces(spirit=null){
    if(!spirit&&materials.length)return materials;
    const maps=window.AstraMaterials,set=[];
    for(const [kind,texture] of [['painted',null],['plate','lamellar'],['silk','silk'],['metal',null]]){
      const m=new T.MeshStandardMaterial({map:maps[texture]?.map||null,normalMap:maps[texture]?.normalMap||null,normalScale:new T.Vector2(.35,.35),
        vertexColors:true,metalness:kind==='metal'?.95:kind==='plate'?.42:0,roughness:kind==='metal'?.24:.8,side:T.DoubleSide,envMapIntensity:.66});
      m.userData.fitted=true;
      set.push(Astra3D.glint(Cast.finish(m,{kind,spirit})));
    }
    if(!spirit)materials.push(...set);
    return set;
  }

  // Build all fitted surfaces in the bind pose. Garments can blend across adjoining bones.
  function fighter(world,name,kit,preparing=false){
    const tide=world.stage==='river'||world.stage==='bell';
    const aunt=name==='aunt',villager=aunt||name==='deckhand'||name==='child',ferry=name==='oni'&&tide;
    const counting=name==='Mira'&&(world.stage==='market'||tide||world.stage.startsWith('gate'));
    const hall=world.stage==='hall'&&!!Astra3D.Hall;
    const teacher=name==='tomoe'&&(hall||tide);
    const [coat,sash,trim,skin,hair]=counting?['#214268','#217d90','#edbb65','#bf7b51','#211a29']:
      teacher?['#212944','#f3e4c8','#e1a956','#bc7955','#393441']:colors[name];
    const thread='#ead6a3',leather='#392d2a';
    const spirit=!villager&&!['Arun','Mira','tomoe','oni','Nao'].includes(name),slim=name==='Mira'||name==='runner'||name==='Nao'||teacher||villager;
    const root=new T.Group();
    if(!preparing)world.dynamic.add(root);
    const body=new T.Group();root.add(body);
    const scale=name==='oni'?1.70:name==='Mira'?.95:name==='Nao'?.84:name==='paper'?.91:name==='child'?.625:aunt?.91:1;
    body.scale.setScalar(scale);
    const bones=[],origins=[],pieces=[[],[],[],[]],local=new T.Matrix4();
    function bone(parent,x,y,z){
      const b=new T.Bone();b.position.set(x,y,z);(parent||body).add(b);b.slot=bones.length;
      bones.push(b);origins.push((parent?origins[parent.slot].clone():v()).add(b.position));return b;
    }
    const hips=bone(null,0,1.04,0),chest=bone(hips,0,.26,0),head=bone(chest,0,ferry?.538:.50,ferry?-.057:0);
    const side=[-1,1],arm=[],elbow=[],hand=[],thigh=[],shin=[],foot=[];
    for(const s of side){
      const a=bone(chest,s*(ferry?.36:slim?.234:.267),.345,0),e=bone(a,0,ferry?-.421:-.322,0);
      arm.push(a);elbow.push(e);hand.push(bone(e,0,ferry?-.438:-.301,0));
      const l=bone(hips,s*.139,-.016,.015),k=bone(l,0,-.495,0);
      thigh.push(l);shin.push(k);foot.push(bone(k,0,-.445,ferry?0:-.018));
    }
    const scarf1=counting?bone(chest,-.15,.349,.115):bone(chest,ferry?0:-.17,.324,.144);
    const scarf2=counting?bone(scarf1,0,-.38,.062):bone(scarf1,-.038,-.328,.043);
    const scarf3=counting?bone(scarf2,0,-.38,.062):null;
    const pony=counting?bone(head,.037,.107,.15):bone(head,0,.19,.125);
    // A guard's hat rides its own bone, so a blow can knock it off.
    const crown=spirit?bone(head,0,.107,0):null;
    const braid=counting?[pony]:null;
    const laces=teacher?[-1,1,0].map((s,i)=>{
      const b=bone(chest,.122*s,i===2?.01:.198,i===2?-.19:-.174);
      b.name='Lamellar tie '+(i+1);return b;
    }):null;
    if(counting){
      for(let i=1;i<5;i++)braid.push(bone(braid[i-1],0,-.163,i===1?.045:.009));
      braid.forEach((link,i)=>link.name='Jasmine braid '+(i+1));
      [scarf1,scarf2,scarf3].forEach((link,i)=>link.name='Blue drape '+(i+1));
    }
    // Only the fitted vertex/index data is identical across instances.
    // Every skeleton, weapon, ring and spring remains actor-owned.
    const cache=world.fitted||(world.fitted=new Map());
    const cacheKey=teacher?'tomoe-hall':tide?name+'-tide':name;
    if(!cache.has(cacheKey))cache.set(cacheKey,fit());
    if(preparing)return;
    const geometry=cache.get(cacheKey);
    function fit(){
      // A paint function colours each vertex by where it lies.
      const giantSkin=['#576184','#444d70'],mane=['#ecdac5','#b8a9ac','#e3d6d1'];
      const made=colour=>material=>material?0:ferry&&giantSkin.includes(colour)?Cast.SKIN:ferry&&mane.includes(colour)?Cast.HAIR:
        ferry&&colour==='#17172d'?Cast.LEATHER:ferry&&colour==='#fff1a4'?Cast.EMBER:colour===hair||colour==='#342638'||colour==='#493545'?Cast.HAIR:
        colour===skin?Cast.SKIN:colour===leather?Cast.LEATHER:0;
      function put(b,g,colour,material=0,transform=null,blend=null,kind=made(colour)(material)){
        if(transform)g.applyMatrix4(transform);
        const paint=typeof colour==='function'?colour:null;
        const pos=g.attributes.position, sk=[],wt=[],tint=[],finish=new Array(pos.count).fill(kind),c=new T.Color(paint?undefined:colour);
        for(let i=0;i<pos.count;i++){
          const w=blend?clamp(blend.amount(pos.getY(i)),0,1):0;
          sk.push(b.slot,blend?.other.slot??b.slot,0,0);wt.push(1-w,w,0,0);
          if(paint)c.copy(paint(pos.getX(i),pos.getY(i),pos.getZ(i)));
          tint.push(c.r,c.g,c.b);
        }
        g.translate(...origins[b.slot].toArray());
        pieces[material].push({g,sk,wt,tint,finish});
      }
      // Horizontal sections define both the silhouette and continuous tailoring folds.
      function loft(b,rows,col,mat=0,{segments=24,fold=0,flutes=9,blend=null,start=0,end=TAU}={}){
        const pts=[],uv=[],ix=[];
        for(let j=0;j<rows.length;j++){
          const [y,rx,rz,cx=0,cz=0]=rows[j];
          for(let i=0;i<=segments;i++){
            const u=i/segments,a=start+u*(end-start);
            const k=1+fold*Math.cos(flutes*a+j*.18);
            pts.push(cx+rx*Math.sin(a)*k,y,cz+rz*Math.cos(a)*k);uv.push(u, j/(rows.length-1));
            if(j&&i){const d=j*(segments+1)+i,c=d-1,a=c-segments-1;ix.push(a,a+1,c,a+1,d,c);}
          }
        }
        const g=new T.BufferGeometry();
        g.setAttribute('position',new T.Float32BufferAttribute(pts,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
        g.setIndex(ix);g.computeVertexNormals();
        if(end-start>6.28){
          const n=g.attributes.normal;
          for(let j=0;j<rows.length;j++){
            const i=j*(segments+1),k=i+segments;
            const avg=v().fromBufferAttribute(n,i).add(v().fromBufferAttribute(n,k)).normalize();
            n.setXYZ(i,avg.x,avg.y,avg.z);n.setXYZ(k,avg.x,avg.y,avg.z);
          }
        }
        put(b,g,col,mat,null,blend);
      }
      function oval(b,x,y,z,w,h,d,col,mat=0,rz=0,rx=0,kind){
        local.compose(v(x,y,z),new T.Quaternion().setFromEuler(new T.Euler(rx,0,rz)),v(w,h,d));
        put(b,new T.SphereGeometry(1,15,11),col,mat,local,null,kind);
      }
      function cord(b,coords,r,col,mat=0){
        const pts=coords.map(p=>v(...p)),curve=new T.CatmullRomCurve3(pts);
        put(b,new T.TubeGeometry(curve,Math.max(4,coords.length*2),r,5,false),col,mat);
      }
      function band(b,y,rx,rz,h,col,mat=0){
        loft(b,[[y-h*.5,rx*.99,rz*.99],[y-h*.32,rx,rz],[y+h*.32,rx,rz],[y+h*.5,rx*.99,rz*.99]],col,mat);
      }
      if(ferry){
        fitFerryman({hips,chest,head,pony,side,arm,elbow,hand,thigh,shin,foot,scarf1,scarf2,put,loft,oval,cord,band});
        return assemble();
      }
      const torsoW=slim?.229:.255;
      loft(hips,[[-.16,counting?.152:.204,counting?.077:.16],[.00,.203,.14],[.16,.195,.138],[.31,teacher?.189:torsoW,teacher?.14:.163],[.54,teacher?.191:torsoW*1.13,teacher?.136:.173],[.61,.155,.125],[.64,.10,.095]],coat,counting?2:0,
        {fold:.033,blend:{other:chest,amount:y=>(y-.08)/.3}});
      loft(chest,[[.30,.12,.107],[.42,.092,.092],[.57,.099,.096]],skin);
      // One modelled head: sockets, brow, nose, cheeks, lips and chin.
      const woman=counting||teacher||aunt||name==='Mira',young=name==='Nao'||name==='child';
      const face=[[-.112,.040,.056,0,-.036],[-.094,.066,.079,0,-.030],[-.066,woman?.084:.092,.100,0,-.020],[-.026,woman?.104:.110,.118,0,-.004],
        [.036,.121,.129],[.095,.129,.133],[.150,.130,.130],[.207,.117,.115],[.248,.083,.09],[.266,.012,.018]];
      const skull=Cast.head(face,{plain:spirit,age:teacher?.8:aunt?1:0,broad:woman||young?.3:1});
      put(head,skull,spirit?skin:Cast.complexion(skin,{lip:woman?'#8f3a34':'#8a4b3c',blush:young?1.25:woman?1.1:.85}),0,null,null,Cast.SKIN);
      if(!spirit)Cast.features({head,side,put,oval,cord,skull,hair:teacher?'#5b5058':hair,woman,young,brow:teacher||aunt?'#6c6068':hair,skin});
      for(const s of side){
        oval(head,s*.126,.047,.006,.014,.038,.025,skin,0,-s*.16,.12);
        oval(head,s*.133,.049,.000,.009,.024,.014,spirit?skin:'#7c4531',0,-s*.16,.12,Cast.SKIN);
        if(spirit)oval(head,s*.056,.086,-.129,.030,.009,.010,'#fbd299',0,-s*.12,0,Cast.EMBER);
      }
      put(head,Cast.scalp(face,woman?{thick:.016,front:.160,side:.100,nape:-.060}:young?{thick:.015,front:.150,side:.090}:{thick:.012}),hair);
      // Loose strands at the temples and nape break the outline.
      for(const s of side)for(let j=0;j<(teacher?1:3);j++)
        cord(head,[[s*(.112+.006*j),.128-.010*j,-.072+.018*j],[s*(.129+.003*j),.075-.008*j,-.056+.020*j],[s*(.128+.004*j),.012-.020*j,-.040+.022*j]],.0030-.0004*j,hair);
      for(let j=-2;j<=2;j++)cord(head,[[.026*j,-.030,.112],[.030*j,-.066,.104],[.031*j+.004,-.096-.006*(j&1),.098]],.0036,hair);
      if(spirit){
        loft(crown,[[0,.252,.227],[.019,.255,.23],[.051,.21,.19],[.09,.161,.146],[.15,.112,.105],[.179,.029,.031]],coat,1);
        band(crown,.010,.257,.233,.012,trim,3);
        loft(head,[[-.08,.075,.095],[-.04,.111,.129],[.027,.125,.144],[.06,.127,.138]],coat,3,{start:1.50,end:4.78});
      }else if(teacher){
        fitCaptain({head,pony,chest,hips,side,laces,scarf1,scarf2,coat,sash,hair,trim,put,loft,oval,cord,band});
      }else if(counting){
        fitJasmine({head,braid,side,hair,trim,put,oval,cord});
      }else if(!villager){
        oval(pony,0,.07,.03,.097,.096,.091,hair);
        band(pony,.026,.083,.077,.022,trim,3);
        if(name==='Mira'||name==='oni')
          for(let i=0;i<6;i++)oval(pony,Math.sin(i*2)*.03,-i*.069,.064+i*.018,.072-i*.006,.079,.059,hair);
        if(name==='oni')for(const s of side)loft(head,[[.19,.069,.06,s*.11,0],[.242,.059,.053,s*.168,.012],[.294,.037,.034,s*.211,.025],[.379,.003,.005,s*.225,.037]],thread,3);
      }
      if(aunt){
        // Emi's aunt wears her keepsake over a folded shawl. The white
        // shell remains visible while the near hand cups the lower edge.
        oval(head,0,.068,.176,.127,.114,.089,hair);
        for(const s of side){
          for(let j=0;j<3;j++)cord(head,[[.024*s,.198-j*.016,-.132],[.099*s,.161-j*.011,-.111],
            [.14*s,.107-j*.014,-.041],[.121*s,.078-j*.012,.108],[.059*s,.098,.216]],.007,j===1?'#aca09b':hair);
          oval(head,.145*s,.006,-.017,.016,.024,.016,'#ffdda1',3);
          cord(head,[[.081*s,.073,-.112],[.098*s,.061,-.098],[.102*s,.031,-.093]],.003,'#924a3b');
          oval(head,.053*s,.094,-.134,.004,.004,.003,thread);
          const edge=[[s*.092,.41,.046],[s*.209,.384,.066],[s*.247,.337,-.09],
            [s*.187,.244,-.177],[s*.084,.165,-.224],[-s*.052,.116,-.224]];
          cord(chest,edge,.059,sash,2);
          cord(chest,edge.map(([x,y,z])=>[x,y+.021,z-.054]),.007,trim,2);
          cord(chest,[[s*.137,.373,-.166],[s*.097,.267,-.208],[0,.136,-.283]],.006,'#67393a');
        }
        band(chest,.347,.231,.171,.072,sash,2);
        oval(chest,0,.106,-.285,.066,.055,.019,'#ffe2b6');
        for(let j=-3;j<=3;j++){
          const a=.284*j;
          cord(chest,[[.005*j,.065,-.301],[.013*j,.106,-.31],[.084*Math.sin(a),.085+.077*Math.cos(a),-.295]],.007,'#fff0ce');
        }
        oval(chest,0,.059,-.302,.033,.013,.012,trim,3);
      }
      if(name==='Nao')band(head,tide?.174:.082,.153,.159,.062,'#f2b841',0);
      if(tide&&name==='Nao'){
        // The deck line winds twice over the sash and ends at a tied hip knot.
        for(let i=0;i<2;i++)cord(hips,Array.from({length:19},(_,j)=>{
          const t=j*TAU/18;return [.218*Math.cos(t),.113+.038*i+.017*Math.cos(t),.164*Math.sin(t)];
        }),.018,'#b72e28',2);
        for(let i=0;i<2;i++)cord(hips,[[.174,.14,-.119],[.193,.09,-.159],
          [.192+.043*i,-.073,-.178],[.202+.061*i,-.21+.069*i,-.164]],.016,'#d64832');
        oval(hips,.171,.126,-.114,.05,.049,.044,'#d64832');
        cord(pony,[[.066,-.058,.017],[.138,-.098,.124],[.151,-.266,.13]],.019,'#f2b841');
      }
      if(!villager&&name!=='Mira'&&name!=='Nao'){
        for(let j=0;j<5;j++){
          const y=-.058+j*.074,w=torsoW*(.86+j*.045),d=.152+j*.0045;
          loft(chest,[[y,w,d],[y+.015,w*1.03,d*1.035],[y+.073,w*.994,d*.995]],teacher?'#59658a':'#dedde0',1);
          band(chest,y+.01,w*1.03,d*1.04,.008,trim,3);
        }
      }
      if(counting)fitSilk({chest,hips,scarf1,scarf2,scarf3,side,trim,sash,put,cord,loft});
      // Crossed textile facings wrap around the shoulders onto the back.
      if(!counting&&!teacher)for(const sideZ of side){
        const z=sideZ*.18;
        cord(chest,[[-.17,.394,z*.52],[-.135,.33,z],[-.045,.20,z*1.07],[.094,.052,z],[.166,-.067,z*.83]],.035,sash,2);
        cord(chest,[[-.193,.39,z*.52],[-.159,.329,z],[-.069,.197,z*1.07],[.07,.052,z],[.144,-.067,z*.83]],.006,trim,3);
      }
      loft(hips,[[.057,.213,.15],[.076,.222,.16],[.153,.21,.154],[.178,.202,.147]],teacher?'#943329':sash,2);
      for(const s of side)cord(hips,[[s*.001,.122,.16],[s*.084,.112,.151],[s*.166,.114,.102]],.009,trim);
      for(const [i,s] of side.entries()){
        const l=thigh[i],k=shin[i],a=arm[i],e=elbow[i],h=hand[i],f=foot[i];
        loft(l,[[-.539,.083,.087],[-.476,.107,.101],[-.41,.134,.119],[-.257,.151,.149],[-.15,.145,.15],[-.04,.109,.13],[.05,.079,.099]],coat,0,{fold:.095,flutes:8,
          blend:{other:k,amount:y=>(-.397-y)/.151}});
        loft(k,[[-.435,.069,.081],[-.36,.079,.089],[-.23,.102,.111],[-.109,.102,.107],[.019,.082,.081]],counting||aunt?coat:leather,counting||aunt?2:0);
        if(counting)band(k,-.355,.084,.093,.016,trim,3);
        else for(let n=0;n<4;n++)band(k,-.09-n*.082,.096-n*.004,.112-n*.004,.018,n%2?coat:trim);
        loft(f,[[-.064,.074,.157,0,-.065],[-.045,.087,.169,0,-.069],[-.015,.092,.17,0,-.071],[.027,.087,.136,0,-.048],[.082,.074,.085]],leather);
        cord(f,[[s*.081,-.041,-.117],[s*.031,-.051,-.226],[-s*.051,-.048,-.217]],.008,trim);
        if(counting)fitSleeve({l,k,a,e,s,coat,trim,sash,skin,band,loft,cord});
        else{
          if(teacher){
            const arc={start:s===1?-1.22:1.92,end:s===1?3.46:6.55,fold:.017};
            for(let n=0;n<4;n++){
              const y=-.35+n*.092,r=.179-.004*n;
              loft(l,[[y,r,r],[y+.022,r+.003,r+.003],[y+.098,r-.003,r-.006]],'#434d70',1,arc);
              loft(l,[[y+.009,r+.003,r+.003],[y+.017,r+.005,r+.005]],trim,3,arc);
              for(let j=0;j<3;j++){
                const a=2.02+j*.391;
                cord(l,[[s*r*Math.sin(a),y+.03,r*Math.cos(a)],
                  [s*(r+.006)*Math.sin(a),y+.053,(r+.006)*Math.cos(a)]],.005,'#bd773e');
              }
            }
            band(k,-.113,.114,.12,.041,coat);
            band(k,-.134,.115,.121,.012,trim,3);
            band(k,-.33,.095,.1,.02,trim,3);
          }else if(aunt){
            loft(l,[[-.442,.154,.162],[-.28,.161,.164],[-.142,.154,.165],[.019,.131,.125]],coat,2,{fold:.085});
            band(l,-.419,.168,.168,.021,sash,2);
          }else loft(l,[[-.348,.164,.171],[-.252,.158,.167],[-.108,.147,.164],[-.034,.141,.143],[.01,.134,.123]],name==='Mira'?sash:'#d3ced0',name==='Mira'?2:1,
            {start:s===1?-1.22:1.92,end:s===1?2.98:6.55,fold:.048});
          loft(a,[[-.335,.085,.092],[-.264,.108,.103],[-.139,.118,.122],[-.045,.126,.126],[.035,.088,.082],[.065,.035,.043]],coat,0,{fold:.055});
          if(!villager&&name!=='Nao'&&(name!=='Mira'||i===0)){
            for(let n=0;n<3;n++){
              const y=-.20+n*.059,off=s*(.026-n*.004);
              loft(a,[[y,.13,.144,off],[y+.016,.135,.147,off],[y+.081,.113,.119,off]],teacher?'#59658a':'#d6d0c9',1);
              loft(a,[[y,.132,.145,off],[y+.009,.135,.147,off]],trim,3);
            }
          }
          loft(e,[[-.312,.052,.061],[-.246,.066,.073],[-.132,.081,.085],[-.061,.086,.089],[.022,.073,.072]],aunt?skin:leather);
          band(e,-.22,.074,.082,.033,trim,3);band(e,-.091,.087,.09,.03,coat,aunt?2:1);
        }
        if(teacher){
          band(e,-.273,.068,.076,.072,sash,2);
          band(e,-.305,.069,.077,.009,trim,3);
        }
        Cast.hand({h,s,put,oval,skin,closed:teacher||i===1,flat:teacher||counting});
      }
      // Arun's scarf tails hang loose and are simulated.
      if(!counting&&!teacher&&name!=='Arun')for(const [b,len,breadth] of [[scarf1,.338,.14],[scarf2,.36,.128]]){
        loft(b,[[-len,.055,.012,-.036,.042],[-len*.69,breadth*.76,.019,-.024,.031],[-len*.3,breadth*.82,.023,-.009,.017],[0,breadth*.77,.024]],sash,2,{fold:.10,segments:18});
        cord(b,[[-breadth*.69,0,.011],[-breadth*.75,-len*.33,.027],[-breadth*.84,-len*.7,.042],[-.079,-len,.05]],.005,trim);
      }
      if(!counting&&!teacher&&!spirit&&!villager&&name!=='oni'&&name!=='Nao'){
        // The mantle has an asymmetric hem, and blends from the collar into the two moving cloth bones.
        const pts=[],uv=[],ix=[];const seg=18,rows=11;
        for(let j=0;j<=rows;j++)for(let i=0;i<=seg;i++){
          const u=i/seg,t=j/rows,f=Math.sin(u*Math.PI);
          pts.push(-.30+u*.53-.072*t,.35-t*(.29+.46*f+.17*(1-u)),.12+.099*f+.044*t+.015*Math.sin(u*25+t*1.5));
          uv.push(u,1-t);
          if(j&&i){const k=j*(seg+1)+i;ix.push(k-seg-2,k-seg-1,k,k-seg-2,k,k-1);}
        }
        const cape=new T.BufferGeometry();cape.setAttribute('position',new T.Float32BufferAttribute(pts,3));
        cape.setAttribute('uv',new T.Float32BufferAttribute(uv,2));cape.setIndex(ix);cape.computeVertexNormals();
        put(chest,cape,sash,2,null,{other:scarf1,amount:y=>(.28-y)*1.38});
        for(const q of [0,1]){
          const points=[];
          for(let i=0;i<=10;i++){
            const u=i/10,f=Math.sin(u*Math.PI),t=q===0?.93:.98;
            points.push([-.30+u*.53-.072*t,.35-t*(.29+.46*f+.17*(1-u)),.127+.099*f+.044*t+.015*Math.sin(u*25+t*1.5)]);
          }
          const track=new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>v(...p))),22,.0048,5,false);
          put(chest,track,trim,3,null,{other:scarf1,amount:y=>(.28-y)*1.38});
        }
        if(name!=='Mira'){
          const scab=[[.04,.075,.178],[-.06,-.005,.205],[-.245,-.206,.209],[-.45,-.492,.192],[-.47,-.532,.179]];
          cord(hips,scab,.039,leather);
          for(const i of [0,2,4])oval(hips,...scab[i],.044,.046,.046,trim,3);
        }
      }
      if(name==='archer'){
        cord(chest,[[-.16,-.17,.15],[-.02,.085,.212],[.16,.37,.20]],.073,leather);
        for(let i=0;i<5;i++){
          const x=.094+i*.025,y=.51+.033*(i%3),z=.179+.03*(i%2);
          cord(chest,[[x-.15,.12,z],[x,y,z]],.008,trim);
          oval(chest,x-.009,y-.014,z,.016,.044,.009,thread,0,-.26);
        }
      }
      return assemble();
    }
    function assemble(){
      const indices=[],positions=[],normals=[],uvs=[],weights=[],slots=[],colours=[],finishes=[];
      const geometry=new T.BufferGeometry();
      for(let m=0;m<pieces.length;m++){
        const start=indices.length;
        for(const {g,sk,wt,tint,finish} of pieces[m]){
          const offset=positions.length/3;
          for(const k of g.index.array)indices.push(offset+k);
          positions.push(...g.attributes.position.array);normals.push(...g.attributes.normal.array);uvs.push(...g.attributes.uv.array);
          weights.push(...wt);slots.push(...sk);colours.push(...tint);finishes.push(...finish);g.dispose();
        }
        if(indices.length>start)geometry.addGroup(start,indices.length-start,m);
      }
      for(const [label,data,size] of [['position',positions,3],['normal',normals,3],['uv',uvs,2],['color',colours,3],['skinWeight',weights,4],['finish',finishes,1]])
        geometry.setAttribute(label,new T.Float32BufferAttribute(data,size));
      geometry.setAttribute('skinIndex',new T.Uint16BufferAttribute(slots,4));geometry.setIndex(indices);
      return geometry;
    }
    body.updateMatrixWorld(true);
    const actor=new T.SkinnedMesh(geometry,surfaces());
    body.add(actor);actor.bind(new T.Skeleton(bones));actor.frustumCulled=false;
    actor.castShadow=actor.receiveShadow=true;
    actor.name=counting?'Mira • silk, jasmine and brass':name+' • fitted armor and weighted garments';
    const held=new T.Group();hand[1].add(held);
    // The last token has a blank outward face until the later story reveal.
    // Keep it separate from the fitted garment so Mira can tuck it away.
    const pendant=counting?Astra3D.mesh(chest,new T.CylinderGeometry(.03,.03,.008,20),
      Astra3D.mat(0xc97738,.58,.34,.14),.014,.223,-.214,1,1,1,Math.PI/2):null;
    const palette={gold:parseInt(trim.slice(1),16),dark:0x32272b};
    const tools={};
    if(ferry)tools.oni=ferrymanClub(root);
    else for(const mode of teacher?['naginata']:new Set([kit,'bow']))tools[mode]=counting&&mode==='ring'?countingRing(held):Astra3D.weapon(held,mode,palette);
    const blade=tools[kit];
    const sample=distance=>{
      blade.updateWorldMatrix(true,false);
      return blade.localToWorld(v(0,distance,.015));
    };
    const ring=new T.Mesh(new T.RingGeometry(.46,.482,40),new T.MeshBasicMaterial({color:0xf2c387,opacity:0,transparent:true,depthWrite:false,side:T.DoubleSide}));
    ring.rotation.x=-Math.PI/2;ring.position.y=.036;root.add(ring);
    const joints={root,body,bones,kit,tools,held,hips,chest,head,side,
      arm,elbow,thigh,shin,foot,scarf1,scarf2,pony};
    const market=counting?miraPose({...joints,actor,hand,scarf3,braid,pendant}):null;
    const polearm=teacher&&hall||(hall||tide)&&name==='Arun'&&kit==='naginata'
      ?hallPolearm({...joints,hand,laces}):null;
    const basePose=polearm?.pose||market?.pose||humanoidPose(joints);
    const bowRig=name==='archer'?archerBow(root,tools.bow,held,arm,elbow,hand):null;
    const stage=tide&&!spirit?givePerformance({...joints,hand,name,staff:polearm?.staff},market?.pose||humanoidPose(joints)):null;
    const giant=ferry?ferryPose({...joints,hand,stage:world.stage},stage):null;
    const pose=stage?input=>{
      stage.restore();basePose(input);
      if(counting&&world.stage==='bell')stage.shelter(input);
    }:bowRig?input=>{basePose(input);bowRig.pose(input);}:basePose;
    const person=Cast.join(world,name,{root,body,actor,hips,chest,head,arm,elbow,hand,thigh,shin,foot,scale,pendant,
      spirit:market?.spirit,exact:!!(polearm||giant),follow:bowRig?.stringPose});
    const model={root,ring,scale,sample,nock:bowRig?.nock,stringPose:bowRig?.stringPose,
      transforms:[root,body,...bones,held,...(pendant?[pendant]:[]),...(polearm&&!teacher?[polearm.staff]:[]),...(ferry?[tools.oni]:[])],
      ...market,...polearm,pose,perform:stage?.perform,palm:stage?.palm,grip:stage?.grip,...giant,
      stageRig:{actor,crown,body,hips,chest,head,arm,elbow,hand,thigh,shin,foot,held,pony,tools,
        ...(teacher?{laces}:{}),
        ...(counting?{braid,drape:[scarf1,scarf2,scarf3],pendant}:{})},
      motionRig:name==='Arun'?{hips,chest,head,arm,elbow,hand,thigh,shin,foot,scarf1,scarf2,pony,held,tools}:null};
    // The finishing pass reads the same input as the pose, and leaves staged hands alone.
    const play=model.pose,act=model.perform;
    model.person=person;
    model.pose=input=>{person.input=input;person.exact=!!(polearm||giant);play(input);};
    if(act)model.perform=(action,t,time)=>{person.input={phase:'idle',speed:0};person.exact=true;act(action,t,time);};
    return model;
  }
  const down=v(0,-1,0),up=v(0,1,0);
  // Closed-form two-link solution in chest or hip space, with a pole vector
  // specifying the elbow/knee plane. The hand's orientation stays independent.
  function solve(a,b,c,target,bend,facing){
    const axis=target.clone().sub(a.position),length=axis.length();
    const u=b.position.length(),l=c.position.length();
    const d=clamp(length,Math.abs(u-l)+.00001,u+l-.00001);
    axis.normalize();
    bend.addScaledVector(axis,-axis.dot(bend)).normalize();
    const along=(u*u-l*l+d*d)/(2*d);
    const upper=axis.clone().multiplyScalar(along).addScaledVector(bend,Math.sqrt(Math.max(0,u*u-along*along)));
    const lower=axis.multiplyScalar(d).sub(upper);
    const q=new T.Quaternion().setFromUnitVectors(down,lower.normalize());
    a.quaternion.setFromUnitVectors(down,upper.normalize());
    b.quaternion.copy(a.quaternion).invert().multiply(q);
    c.quaternion.copy(q).invert().multiply(facing);
  }
  // Stage actions use the same wrists, cloth and shoulder joints as play.
  // Targets are in chest coordinates, so the prop sockets turn with the torso.
  function givePerformance(rig,travel){
    const {name,tools,held,hand,arm,elbow,thigh,shin,foot,head,chest,hips}=rig;
    const ease=t=>smooth(clamp(t,0,1));
    const lean=new T.Euler(),grip=v(0,-.052,-.021);
    const palm=(i=1)=>{hand[i].updateWorldMatrix(true,false);return hand[i].localToWorld(grip.clone());};
    function reach(i,x,y,z,rx=1.25,rz=0,bias=.58){
      const s=i?1:-1;
      const q=new T.Quaternion().setFromEuler(lean.set(rx,0,rz));
      const wrist=v(x,y,z).sub(grip.clone().applyQuaternion(q));
      solve(arm[i],elbow[i],hand[i],wrist,v(s*bias,-1,.16),q);
    }
    let performed=false,strings=null;
    const bow=tools.bow,origin=bow?.position.clone();
    function restore(){
      if(!performed)return;
      performed=false;
      if(bow&&strings){
        bow.position.copy(origin);bow.children[12].visible=true;
        for(const string of strings)string.visible=false;
      }
      for(const h of hand)h.quaternion.identity();
      held.visible=true;
    }
    function nock(){
      if(!strings){
        strings=[bow.children[12].clone(),bow.children[12].clone()];bow.add(...strings);
      }
      bow.children[12].visible=false;
      bow.updateWorldMatrix(true,false);
      const middle=bow.worldToLocal(palm(0));
      for(let i=0;i<2;i++){
        const s=strings[i],end=v(0,i?.87:-.62,.08),axis=end.clone().sub(middle);
        s.position.copy(end).lerp(middle,.5);
        s.scale.y=axis.length();s.quaternion.setFromUnitVectors(up,axis.normalize());s.visible=true;
      }
    }
    function perform(action='idle',t=0,time=0){
      t=clamp(t,0,1);
      const speak=action==='talk',walk=action==='walk',wave=Math.sin(time*3.2);
      const bowing=!!bow&&['draw','release','lowerBow'].includes(action);
      travel({time,phase:'idle',speed:walk?1.84:0});
      performed=true;
      if(rig.staff)rig.staff.visible=false;
      for(const item of Object.values(tools))item.visible=bowing&&item===bow;
      if(walk)return;
      const lift=ease(t/.61);
      const feeling=name==='Mira'?.085:name==='Nao'?-.073:.026;
      chest.rotation.set(-.037+.009*wave,.033*wave,.008*wave);
      head.rotation.set(speak?-.035+.061*Math.sin(time*6.3):.037,-.045*wave,feeling);
      if(action==='nod')head.rotation.x=-.34*Math.sin(t*Math.PI);
      if(action==='sit'){
        hips.position.y=.565;chest.rotation.x=-.12;
        for(let i=0;i<2;i++){
          thigh[i].rotation.set(1.54,i?-.15:.15,0);shin[i].rotation.x=-1.49;foot[i].rotation.x=-.05;
          reach(i,i?.19:-.19,-.19,-.39);
        }
      }else if(bowing){
        const lower=action==='lowerBow'?ease(t):0;
        const tension=action==='draw'?lift:action==='release'?1-ease(t/.14):1-lower;
        chest.rotation.x=-.03;
        reach(1,.115,.234-lower*.31,-.41-.167*tension,0);
        reach(0,.035,.25-lower*.30,-.20+.143*tension,1.45,-.54,1.21);
        held.rotation.set(0,0,0);
        bow.position.set(0,-.052,.211);
        nock();
      }else if(speak||action==='answer'){
        const beat=speak?.42+.115*Math.sin(time*4.7):.9*lift;
        reach(1,.214+.044*wave,-.24+.45*beat,-.27-.27*beat,1.56,-.67);
        if(name==='aunt')reach(0,-.043,.041,-.316,1.34,.71,.82);
      }else if(action==='offer'||action==='hold'||action==='open'){
        const open=action==='open',width=open?.08+.203*lift:.145;
        head.rotation.x=-.21+.049*wave;
        const z=action==='offer'?-.32-.218*lift:-.399;
        for(const i of [0,1])reach(i,i?width:-width,open?.035+.154*lift:-.026,z,1.45,i?-.91:.91);
      }else if(action==='wipe'||action==='write'){
        const stroke=action==='wipe'?lift:Math.floor(t*4)/4+.052*Math.sin(t*TAU*4);
        chest.rotation.x=-.157;head.rotation.x=-.32;
        reach(0,-.168,-.095,-.39);
        reach(1,.008+.238*stroke,-.039+.021*Math.sin(t*TAU*3),-.488,1.75,-.21);
      }else if(action==='knock'){
        const tap=Math.sin(t*Math.PI);
        reach(1,.176,.189,-.395-.213*tap,1.10,-.25);
      }else if(action==='smash'){
        const height=.56-.645*ease((t-.29)/.46);
        for(const i of [0,1])reach(i,i?.104:-.104,height,-.464,1.45,i?-.61:.61);
      }
    }
    let shade=0,previousTime;
    function shelter({time=0,phase}){
      tools.ring.visible=false;
      const dt=clamp(time-(previousTime??time-.02),0,.07);
      previousTime=time;
      shade=damp(shade,phase==='guard'?1:0,23,dt);
      // Carry the flame clear of the drape in the rear camera, then draw
      // it in under the opposite hand as the torso turns into the gust.
      reach(0,-.653+.339*shade,.104-.014*shade,-.293+.049*shade,1.68,.86);
      if(shade>.02){
        const q=arm[1].quaternion.clone(),b=elbow[1].quaternion.clone(),h=hand[1].quaternion.clone();
        reach(1,-.205,.292,-.356,1.59,.12,.94);
        arm[1].quaternion.slerp(q,1-shade);elbow[1].quaternion.slerp(b,1-shade);hand[1].quaternion.slerp(h,1-shade);
      }
    }
    // World-space, double-hand targets for the final shared lift and embrace.
    function gripAt(p0,p1){
      chest.updateWorldMatrix(true,false);
      for(const [i,point] of [p0,p1].entries()){
        if(!point)continue;
        const p=chest.worldToLocal(point.clone());
        reach(i,p.x,p.y,p.z,1.37,i?-.42:.42,.98);
      }
    }
    return {perform,palm,restore,shelter,grip:gripAt};
  }
  // Broad, aged ferryman from the blue portrait. The brows turn up toward
  // the middle. Gilt tear lines and rowing beads remain visible in close shots.
  function fitFerryman(r){
    const {hips,chest,head,pony,side,arm,elbow,hand,thigh,shin,foot,scarf1,scarf2,
      put,loft,oval,cord,band}=r;
    const indigo='#292943',blue='#484670',gold='#cb8a37',light='#ffd482',
      skin='#576184',shade='#444d70',ink='#17172d',ivory='#ecdac5',ash='#b8a9ac';
    function taper(b,points,widths,color,mat=0){
      const path=new T.CatmullRomCurve3(points.map(p=>v(...p)));
      const n=(points.length-1)*3,g=new T.TubeGeometry(path,n,1,8,false),p=g.attributes.position;
      for(let i=0;i<=n;i++){
        const base=path.getPointAt(i/n),k=Math.min(widths.length-2,Math.floor(i/3));
        const radius=widths[k]+(widths[k+1]-widths[k])*(i/3-k);
        for(let j=0;j<=8;j++){
          const index=i*9+j,pt=v().fromBufferAttribute(p,index).lerp(base,1-radius);
          p.setXYZ(index,pt.x,pt.y,pt.z);
        }
      }
      g.computeVertexNormals();put(b,g,color,mat);
    }
    loft(hips,[[-.14,.25,.19],[.1,.269,.189],[.24,.302,.204],[.42,.377,.237],[.59,.4,.187],[.65,.18,.154]],
      blue,2,{fold:.043,blend:{other:chest,amount:y=>(y-.08)/.3}});
    loft(chest,[[.18,.374,.192],[.33,.38,.21],[.42,.241,.186],[.52,.16,.133]],skin);
    // Damascened scales, shoulder arcs, prayer beads and breast lotus.
    for(let i=0;i<4;i++){
      const y=-.097+i*.085,w=.286+.035*i,d=.22+.009*i;
      loft(chest,[[y,w,d],[y+.018,w+.007,d+.009],[y+.111,w-.002,d]],indigo,1);
      band(chest,y+.01,w+.009,d+.01,.017,gold,3);
    }
    oval(chest,0,.145,-.24,.169,.158,.034,ink,1);
    for(let j=0;j<8;j++){
      const a=j*TAU/8;
      oval(chest,-.079*Math.sin(a),.145+.079*Math.cos(a),-.272,.022,.053,.012,gold,3,a);
    }
    oval(chest,0,.145,-.292,.041,.04,.012,light,3);
    for(let j=0;j<23;j++){
      const t=j/22;
      oval(chest,.4*Math.cos(t*Math.PI),.35-.47*Math.sin(t*Math.PI),-.299*Math.sin(t*Math.PI),.044,.047,.043,j%5?'#46282c':gold,j%5?0:3);
    }
    band(hips,.123,.31,.219,.122,'#a17452',2);
    for(let i=0;i<3;i++)band(hips,.078+i*.047,.318,.224,.026,i===1?gold:'#593a3c',2);
    // Angular cheeks and set mouth, flanked by two curved lower fangs.
    loft(head,[[-.112,.072,.091,0,-.056],[-.069,.141,.143,0,-.038],[.075,.168,.165,0,-.016],
      [.186,.153,.143],[.264,.121,.114],[.287,.012,.015]],skin,0,{segments:20});
    oval(head,0,.038,-.18,.044,.059,.041,shade);
    oval(head,0,.011,-.205,.045,.024,.029,skin);
    cord(head,[[-.083,-.06,-.151],[-.039,-.04,-.174],[0,-.033,-.184],[.039,-.04,-.174],[.083,-.06,-.151]],.009,ink);
    for(const s of side){
      oval(head,.147*s,.021,.001,.048,.059,.023,shade);
      oval(head,s*.069,.068,-.165,.051,.021,.012,ink,0,-s*.189);
      oval(head,s*.066,.067,-.179,.026,.009,.006,'#df6139',0,-s*.163);
      oval(head,s*.064,.068,-.187,.007,.008,.005,'#fff1a4');
      cord(head,[[s*.03,.13,-.169],[s*.062,.114,-.184],[s*.125,.101,-.126]],.022,ink);
      cord(head,[[s*.074,.058,-.181],[s*.089,.023,-.165],[s*.098,-.02,-.143]],.0044,light,3);
      taper(head,[[.083*s,-.083,-.151],[.112*s,-.036,-.18],[.104*s,.013,-.199]],[.033,.017,.001],ivory,3);
      taper(head,[[.084*s,.179,-.103],[.161*s,.235,-.13],[.207*s,.331,-.109],[.169*s,.433,-.065]],[.066,.061,.033,.002],gold,3);
      cord(head,[[.105*s,.19,-.145],[.166*s,.237,-.178],[.204*s,.32,-.142],[.17*s,.421,-.071]],.006,light,3);
      const ring=new T.TorusGeometry(.044,.009,6,16).translate(s*.163,-.043,-.036);
      put(head,ring,gold,3);
      oval(head,s*.163,-.112,-.035,.013,.019,.015,light,3);
      taper(head,[[.145*s,.141,-.034],[.195*s,.084,-.026],[.205*s,-.049,-.018],[.175*s,-.156,.032]],[.052,.049,.038,.003],ivory);
      taper(head,[[.006*s,-.018,-.179],[.051*s,-.032,-.178],[.114*s,-.083,-.153]],[.018,.012,.002],ash);
      // The white mane trails into one spring joint above the shoulders.
      for(let j=0;j<9;j++){
        const m=j/8,x=.09+.25*m,phase=j*1.81,h=.14+.12*Math.sin(phase);
        taper(pony,[[.006*s,.057,.016],[s*x*.55,h,.064+m*.081],[s*x,.022,.124+m*.063],
          [s*(x+.048),-.19+.055*Math.cos(phase),.14+m*.081],[s*(x+.098),-.4-.21*(1-m),.32+m*.06]],
          [.049,.071,.087,.061,.001],[ivory,ash,'#e3d6d1'][j%3]);
      }
      for(let j=0;j<4;j++){
        const u=j/4,dx=.109*u;
        taper(head,[[s*dx,-.068,-.155],[s*(dx+.027),-.12,-.186],[s*dx,-.191,-.218],
          [s*(dx+.049),-.307+.12*u,-.233]],[.038,.047,.036,.002],j%2?ash:ivory);
      }
    }
    for(let j=-2;j<=2;j++){
      taper(head,[[.038*j,.176,-.126],[.05*j,.248,-.128],[.054*j,.309,.017],[.065*j,.298,.194]],
        [.025,.045,.041,.001],j%2?ash:ivory);
    }
    for(const [i,s] of side.entries()){
      const a=arm[i],e=elbow[i],h=hand[i],l=thigh[i],k=shin[i],f=foot[i];
      oval(a,0,.033,0,.179,.142,.184,indigo,1);
      oval(e,0,0,0,.116,.107,.123,skin);
      loft(a,[[-.426,.109,.107],[-.314,.146,.151],[-.186,.155,.18],[.01,.156,.146],[.088,.073,.074]],skin);
      for(let j=0;j<3;j++){
        const y=-.21+j*.112,d=.187-j*.006,offset=s*(.058-j*.017);
        loft(a,[[y,d,d,offset],[y+.025,d+.019,d+.009,offset],[y+.136,d*.89,d*.92,offset]],indigo,1);
        loft(a,[[y+.008,d+.018,d+.013,offset],[y+.032,d+.021,d+.014,offset]],gold,3);
        cord(a,[[offset-.061,y+.071,-d*.965],[offset,y+.059,-d],[offset+.061,y+.071,-d*.965]],.009,light,3);
      }
      // Exposed massive forearms taper into stacked embossed cuffs.
      loft(e,[[-.442,.072,.088],[-.377,.095,.113],[-.213,.134,.142],[-.097,.153,.149],[.019,.107,.117]],skin);
      band(e,-.243,.155,.156,.197,indigo,1);
      for(const y of [-.324,-.231,-.166])band(e,y,.162,.159,.021,gold,3);
      for(let j=0;j<6;j++){
        const alpha=j*TAU/6;
        oval(e,.151*Math.cos(alpha),-.265,.153*Math.sin(alpha),.019,.022,.019,light,3);
      }
      oval(h,0,-.041,-.017,.105,.093,.069,skin);
      for(let j=0;j<4;j++)oval(h,-.066+j*.043,-.085,-.048,.026,.064,.033,skin,0,0,.79);
      oval(h,-s*.07,-.051,-.066,.035,.048,.037,shade);
      loft(l,[[-.505,.104,.101],[-.39,.155,.154],[-.245,.179,.173],[.005,.139,.15]],blue,2,{fold:.113});
      loft(l,[[-.341,.204,.191],[-.309,.208,.191],[.097,.161,.144]],indigo,1,{fold:.047});
      band(l,-.309,.21,.198,.028,gold,3);
      loft(k,[[-.435,.09,.092],[-.29,.112,.123],[-.134,.131,.138],[.017,.1,.106]],ink);
      for(const y of [-.32,-.16])band(k,y,.129,.132,.031,gold,3);
      loft(f,[[-.064,.1,.169,0,-.045],[-.044,.109,.205,0,-.079],[.027,.106,.173,0,-.068],[.077,.081,.102]],ink);
      cord(f,[[s*.091,.02,-.107],[0,.057,-.17],[-s*.085,.018,-.138]],.021,gold);
    }
    for(const b of [scarf1,scarf2]){
      loft(b,[[-.42,.27,.03,0,.165],[-.259,.286,.069,0,.102],[.015,.238,.036,0,.071]],indigo,2,{fold:.12});
    }
  }
  // Club dimensions in metres. The boat hook ferrule at -.46 m and chisel
  // cap at +2.76 m share one shaft for gameplay and the broken bell.
  function ferrymanClub(parent){
    const {mesh,mat}=Astra3D;
    const g=new T.Group();
    const iron=mat(0x4b4147,.66,.41),gold=mat(0xce944a,.63,.27),cord=mat(0x592d28,.19,.73);
    mesh(g,'cylinder',cord,0,.326,0,.124,1.57,.124);
    for(const y of [-.414,-.246,.298,.721,.932])mesh(g,'cylinder',gold,0,y,0,.157,.053,.157);
    const body=new T.CylinderGeometry(.214,.091,1.795,10);
    mesh(g,body,iron,0,1.843,0,1,1,1);
    for(let i=0;i<6;i++){
      const y=1.042+i*.318,r=.111+i*.022;
      mesh(g,'cylinder',gold,0,y,0,r*2,.047,r*2);
      for(let j=0;j<5;j++){
        const a=j*TAU/5+.36*i;
        const tooth=mesh(g,'taper',iron,r*Math.cos(a),y+.085,r*Math.sin(a),.117,.116,.121);
        tooth.quaternion.setFromUnitVectors(up,v(Math.cos(a),.26,Math.sin(a)).normalize());
      }
    }
    mesh(g,'cylinder',iron,0,2.69,0,.468,.14,.468);
    // Batch in local space so all teeth and bands use the same rigid shaft.
    const shaft=Astra3D.batch(g);body.dispose();
    shaft.name='Ferryman’s club';parent.add(shaft);return shaft;
  }
  Astra3D.ferrymanClub=ferrymanClub;

  function ferryPose(rig,gestures){
    const {root,body,held,tools,arm,elbow,hand,thigh,shin,foot,hips,chest,head,pony,scarf1,scarf2}=rig;
    const shaft=tools.oni,ratio=body.scale.y;
    const ease=x=>smooth(clamp(x,0,1)),palm=v(0,-.052,-.021);
    const point=t=>{shaft.updateWorldMatrix(true,false);return shaft.localToWorld(v(0,2.76*t,0));};
    const floor=()=>{root.updateWorldMatrix(true,false);return root.localToWorld(v(0,0,-2.94));};
    // Grip centre x/y/z, pitch and lateral angle, hip height and upper spine.
    const grounded=[.143,2.14,-1.04,-.944,-.514,.962,-.447];
    const lifted=[.174,3.244,-.891,1.442,-.629,.988,-.175];
    const impact=[0,1.807,-1.096,-.726,0,.873,-.692];
    const bronze=[0,2.134,-1.172,-.142,0,.903,-.557];
    const kneel=[.115,1.224,-1.19,-.425,-.37,.606,-.453];
    const mix=(a,b,t)=>a.map((value,i)=>value+(b[i]-value)*t);
    function setPose(key,time,walking=0,shared=false){
      const [x,y,z,angle,yaw,h,lean]=key;
      const side=v(Math.sin(yaw),0,-Math.cos(yaw));
      const axis=side.clone().multiplyScalar(Math.cos(angle));axis.y=Math.sin(angle);
      shaft.visible=true;held.visible=false;
      shaft.position.set(x,y,z).addScaledVector(axis,-.295);
      shaft.quaternion.setFromUnitVectors(up,axis);
      hips.position.set(0,h,0);hips.quaternion.identity();
      chest.rotation.set(lean,-.098*walking,0);
      head.rotation.set(-lean*.76-.041+.026*Math.cos(time*2.7),-yaw*.08,0);
      const sway=.043*Math.sin(time*3.02);
      pony.rotation.set(.071-.25*lean,sway,.068*Math.sin(time*2.46+.73));
      scarf1.rotation.set(-.48-.2*walking,.14,sway);
      scarf2.rotation.set(.107-.12*walking,-.15,sway*.81);
      const inverse=chest.quaternion.clone().invert();
      const yAxis=side.clone().multiplyScalar(Math.sin(angle));yAxis.y=-Math.cos(angle);
      const zAxis=axis.clone().cross(yAxis).normalize();
      const q=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(axis,yAxis,zAxis));
      const local=inverse.clone().multiply(q);
      for(let i=0;i<2;i++){
        const s=i?1:-1;
        const p=shaft.position.clone().addScaledVector(axis,i?0:.59).multiplyScalar(1/ratio);
        const wrist=p.sub(hips.position).sub(chest.position).applyQuaternion(inverse)
          .sub(palm.clone().applyQuaternion(local));
        const bend=shared&&i===1?v(-.34,-1.2,.17):v(s*1.24,-.47,.61);
        solve(arm[i],elbow[i],hand[i],wrist,bend,local);
        const gait=time*6.68+s*Math.PI*.5;
        const ankle=v(.248*s,.064+.092*walking*Math.max(0,Math.sin(gait)),.173*s+.211*walking*Math.cos(gait));
        solve(thigh[i],shin[i],foot[i],ankle.sub(hips.position),v(s*.29,.043,-1),
          new T.Quaternion().setFromAxisAngle(up,-s*.16));
      }
    }
    function pose({time=0,phase='idle',drive=0,speed=0}){
      let shape=grounded;
      if(phase==='wind'){
        const press=ease(drive/.16)*(1-ease((drive-.16)/.23));
        shape=mix(grounded,lifted,ease((drive-.045)/.627));
        shape[5]-=.062*press;shape[6]-=.084*press;
        shape=mix(shape,impact,ease((drive-.757)/.243));
      }else if(phase==='strike')shape=mix(impact,grounded,ease((drive-.311)/.689));
      setPose(shape,time,clamp(speed/2.4,0,1));
    }
    function perform(action='idle',t=0,time=0){
      const mixIn=ease(t/.688);
      if(action==='smash'){
        // For the joint blow the rear grip remains at Arun's shoulder height.
        const pitch=-.61+1.82*ease(t/.45)-1.352*ease((t-.5)/.25);
        const shape=[0,2.176+.295*Math.sin(pitch),-.88-.295*Math.cos(pitch),pitch,0,
          bronze[5]+.059*ease(t/.45)*(1-ease((t-.5)/.25)),bronze[6]];
        setPose(shape,time,0,true);
      }
      else if(action==='lift')setPose(mix(grounded,lifted,mixIn),time);
      else if(action==='slam')setPose(mix(lifted,impact,mixIn),time);
      else if(action==='drop'){
        setPose(mix(grounded,kneel,mixIn),time);
        const down=ease((t-.33)/.53);
        shaft.position.lerp(v(.979,.244,-.897),down);
        shaft.quaternion.slerp(new T.Quaternion().setFromUnitVectors(up,v(-1,0,0)),down);
      }else if(action==='guardClub'||action==='idle'&&rig.stage==='river')setPose(grounded,time);
      else{
        gestures.perform(action,t,time);
        shaft.visible=false;
        hips.position.x=hips.position.z=0;
        if(action==='talk')head.rotation.x-=.205;
      }
    }
    return {pose,perform,clubHead:()=>point(1),clubPoint:point,slamPoint:floor};
  }
  // A single rigid naginata drives two independent arm chains. Shaft coordinates
  // are in metres, relative to the midpoint between both hands before a slide.
  function hallPolearm(rig){
    const {body,hips,chest,head,scarf1,scarf2,arm,elbow,hand,thigh,shin,foot,tools,laces}=rig;
    const arun=laces?null:humanoidPose(rig);
    const held=arun?new T.Group():rig.held;
    const {mesh,mat}=Astra3D;
    body.add(held);
    const pole=tools.naginata;
    held.add(pole);
    const gold=mat(0xd3903e,.55,.27),dark=mat(0x352634,.42,.38);
    // Reuse the curved blade and extend the lacquered staff to both ferrules.
    pole.position.y=.82;
    const shaft=pole.children[0];
    shaft.position.y=-.42;shaft.scale.y=2.25;
    for(const at of [-.72,-.57,-.34,.36,.98,1.08,1.43])
      mesh(held,'cylinder',gold,0,at,0,.069,at===-.72?.064:.024,.069);
    mesh(held,'cylinder',dark,0,.72,0,.065,.42,.065);
    let key,scar,book;
    if(!arun){
      key=new T.Group();scar=new T.Group();book=new T.Group();
      hand[1].add(key,scar);chest.add(book);
      key.name='Customs key';scar.name='Impression';book.name='Kitchen ledger';
      const red=mat(0x9f3229,.02,.75);
      mesh(key,'ring',gold,0,.093,0,.076,.076,1);
      mesh(key,'cylinder',gold,0,-.008,0,.017,.135,.017);
      for(const y of [-.058,-.03])mesh(key,'box',gold,.011,y,0,.04,.014,.012);
      mesh(scar,'box',red,0,-.049,-.046,.008,.063,.005);
      mesh(scar,'ring',red,0,-.022,-.044,.029,.029,.67);
      mesh(scar,'box',red,.011,-.068,-.044,.026,.011,.006);
      mesh(book,'box',mat(0x382431,.15,.46),0,0,0,.383,.29,.076);
      mesh(book,'box',mat(0xb99c6c,.1,.69),-.007,0,0,.379,.26,.064);
      mesh(book,'box',gold,.059,0,0,.017,.3,.082);
      book.position.set(0,.116,-.251);
      key.position.set(-.054,-.09,-.07);
      key.rotation.z=-2.86;
    }
    const worldPoint=(y,x=0)=>held.localToWorld(v(x,y,0));
    function section(base,tip,x){
      held.updateWorldMatrix(true,false);
      return {base:worldPoint(base),tip:worldPoint(tip,x)};
    }
    const ease=t=>smooth(clamp(t,0,1));
    const mix=(a,b,t)=>a+(b-a)*t;
    // Shaft heading, chest-relative heading, blade rise, hand height/depth,
    // shaft slide, rear to front weight transfer, grip half-spacing.
    const ready=[.92,.56,.36,.107,.355,0,0,.212];
    const poses={
      sweep:[[.12,.27,.156,.187,.336,0,-.8,.244],[2.68,1.106,-.064,.133,.318,0,.46,.198]],
      thrust:[[1.38,.80,.005,.075,.256,-.186,-1,.255],[1.446,.695,.011,.14,.401,.268,1,.202]],
      check:[[.028,.19,.69,.184,.34,.02,-.63,.239],[-1.275,-.795,.161,.15,.351,-.324,.56,.209]]
    };
    const open=[.458,.288,-.35,.009,.292,0,.77,.211];
    const deflect=[1.34,.77,1.191,.205,.355,0,-.35,.199];
    const blend=(a,b,t)=>a.map((n,i)=>mix(n,b[i],t));
    let previousTime,gait=0,cordIndex=0,release,previousPhase,lastShape,startShape;
    // During the escort Arun retains his own movement and action timings. The
    // handed-over staff uses the same socket solver and contact surface.
    function wield({phase,drive,combo,heavy,action}){
      if((phase==='wind'||phase==='strike')&&action?.move?.thrust){
        const [load,reach]=poses.thrust,rest=[.693,.443,.356,.126,.356,0,0,.218];
        if(phase==='wind')return blend(rest,load,ease(drive*1.25));
        const back=(action.t-action.hitAt-action.active)/(action.end-action.hitAt-action.active);
        return drive<1?blend(load,reach,ease(drive*2.1)):blend(reach,rest,ease(back));
      }
      if(phase==='guard')return [.309,.355,.703,.156,.362,0,0,.23];
      if(phase==='dodge')return [.185,.33,.585,.243,.28,0,0,.195];
      const home=[.693,.443,.356,.126,.356,0,0,.218];
      if(phase!=='wind'&&phase!=='strike')return home;
      const reverse=combo%2===1&&!heavy;
      const [a,b]=poses.sweep;
      const from=reverse?b:a,to=reverse?a:b;
      const recovery=action?.kind==='melee'?(action.t-action.hitAt-action.active)/(action.end-action.hitAt-action.active):0;
      const shape=phase==='wind'?blend(home,from,ease(drive)):
        drive<1?blend(from,to,drive):blend(to,home,ease(recovery));
      if(phase==='strike'&&drive<1){
        const center=Math.sin(Math.PI*drive);
        shape[5]=center*(heavy?.235:-.229);
        shape[2]+=center*(heavy?-.14:.005);
      }
      return shape;
    }
    function pose(input){
      const {time=0,speed=0,teacher={}}=input;
      if(arun){
        arun(input);
        held.visible=tools.naginata.visible;
        if(!held.visible){hand.forEach(h=>h.rotation.set(0,0,0));return;}
      }
      const {move='sweep',phase='rest',cords=3}=teacher;
      const t=clamp(teacher.t||0,0,1),dt=clamp(time-(previousTime??time),0,.05);
      previousTime=time;
      const walking=clamp(speed,0,1);
      gait=(gait+dt*walking*8.8)%TAU;
      const [load,finish]=poses[move]||poses.sweep;
      const surrender=phase==='surrender',escort=phase==='escort';
      const fall=surrender?ease((t-.07)/.38):0;
      const present=surrender?ease((t-.37)/.4):0;
      const wind=phase==='wind',anticipate=wind?ease(t/.23):0;
      const releaseAt=move==='sweep'?t:ease(t/(move==='thrust'?.62:.51));
      // Capture interrupted poses on entry. Do not finish a parried cut, or
      // complete an interrupted thrust just to find its recovery keyframe.
      if(phase!==previousPhase){startShape=lastShape;previousPhase=phase;}
      let shape=ready;
      if(wind)shape=blend(blend(startShape||ready,ready,ease(t/.23)),load,ease((t-.24)/.66));
      if(phase==='strike')shape=blend(load,finish,releaseAt);
      if(phase==='recover')shape=blend(startShape||finish,ready,ease((t-.04)/.92));
      if(phase==='open')shape=blend(startShape||open,open,ease(t/.185));
      if(surrender)shape=blend(startShape||open,open,ease(t/.16));
      if(phase==='deflect')shape=blend(blend(startShape||ready,deflect,ease(t/.27)),ready,ease((t-.49)/.51));
      if(escort)shape=[.15,.15,.01,.06,.357,0,0,.163];
      if(arun)shape=wield(input);
      lastShape=shape;
      const [heading,alpha,rise,height,depth,slide,weight,gap]=shape;
      const hold=wind?anticipate*(1-ease((t-.24)/.46)):0;
      const poleLead=move==='thrust'?-.086:move==='sweep'?.09:.146;
      const yaw=alpha-heading;
      if(arun){
        chest.rotation.set(-.074+.31*(input.recoil||0),yaw-hips.rotation.y,0,'YXZ');
        head.rotation.set(.075,-.8*yaw,.016);
      }else{
        hips.position.set(-.032*weight,.958-.048*Math.abs(weight)-.029*walking-.019*Math.cos(gait*2)*walking-.21*present,-.126*weight);
        chest.rotation.y=yaw;
        head.rotation.set(.06-.26*present,-.83*yaw,.03*weight);
        scarf1.rotation.set(-.33-.32*walking,.055,.069*Math.sin(gait)*walking+.107*weight);
        scarf2.rotation.set(-.09-.25*walking,0,-.1*weight);
      }
      const axis=v(-Math.cos(alpha)*Math.cos(rise),Math.sin(rise),-Math.sin(alpha)*Math.cos(rise));
      const center=v(-.022,height,-depth);
      const poleX=v().crossVectors(axis,up).normalize();
      const poleZ=v().crossVectors(poleX,axis);
      const angle=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(poleX,axis,poleZ));
      const base=center.clone().addScaledVector(axis,slide);
      held.position.copy(base).applyQuaternion(chest.quaternion).add(chest.position).applyQuaternion(hips.quaternion).add(hips.position);
      held.quaternion.copy(hips.quaternion).multiply(chest.quaternion).multiply(angle);
      if(!arun){
        held.visible=!escort;key.visible=scar.visible=surrender&&present>.1;book.visible=escort;
      }
      if(surrender){
        if(!release)release={p:held.position.clone(),q:held.quaternion.clone()};
        // Let the flat of the curved steel lie parallel to the boards, resting
        // on the rim of the guard rather than balancing upright on the edge.
        const end=new T.Quaternion().setFromAxisAngle(v(0,0,1),Math.PI/2)
          .multiply(new T.Quaternion().setFromAxisAngle(up,Math.PI/2));
        held.position.copy(release.p).lerp(v(.47,.081,-.672),fall*fall);
        held.quaternion.copy(release.q).slerp(end,fall);
      }else release=null;
      // The rear hand slides while the tip stays put, then both hands turn the
      // staff together. Thumb lines follow its axis, not the forearm rotation.
      const across=axis.clone().negate();
      const back=v(0,0,1).addScaledVector(across,-across.z).normalize();
      const face=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(across,back,v().crossVectors(across,back)));
      for(let i=0;i<2;i++){
        const s=i?1:-1;
        const handQ=face.clone();
        const palm=center.clone().addScaledVector(axis,-s*gap+(i?hold*poleLead:0));
        if(surrender){
          palm.lerp(v(.242*s,-.111,-.272),fall);
          handQ.slerp(new T.Quaternion(),fall);
          if(i){
            palm.lerp(v(.286,.247,-.42),present);
            handQ.slerp(new T.Quaternion().setFromAxisAngle(v(0,0,1),2.915),present);
          }
        }
        if(escort){
          palm.set(.158*s,.087,-.304);
          handQ.setFromAxisAngle(v(0,0,1),-s*1.65);
        }
        const wrist=palm.sub(v(0,-.052,arun?-.02:-.032).applyQuaternion(handQ));
        const elbowOut=i&&wind?hold*(move==='thrust'?-.76:move==='sweep'?1:1.59):0;
        solve(arm[i],elbow[i],hand[i],wrist,v(s*(.75+elbowOut),-.83+elbowOut,.38),handQ);
        if(arun)continue;
        const step=Math.cos(gait)*s,raise=Math.max(0,-Math.sin(gait)*s)*walking;
        const ankle=v(s*(.213+.042*present),.064+.137*raise,.197*s*(1-walking)+.304*step*walking);
        solve(thigh[i],shin[i],foot[i],ankle.sub(hips.position),v(s*.27,.016,-1),
          new T.Quaternion().setFromAxisAngle(up,-s*.17));
      }
      if(arun)return;
      cordIndex=clamp(3-cords,0,2);
      for(let i=0;i<laces.length;i++){
        const exposed=phase==='open'&&i===cordIndex;
        const loose=exposed?ease(t/.12):0;
        laces[i].scale.setScalar(i<3-cords||escort||surrender?.0001:1+.52*loose);
        laces[i].position.z=(i===2?-.19:-.174)-.086*loose;
      }
    }
    function sample(distance){
      held.updateWorldMatrix(true,false);
      const fraction=clamp((distance-.43)/.93,0,1);
      return worldPoint(1.54+.66*fraction,.116*fraction);
    }
    return {pose,staff:held,sample,edge:()=>section(1.54,2.2,.116),haft:()=>section(0,-.752),
      cord:arun?undefined:()=>laces[cordIndex].getWorldPosition(v())};
  }
  // The captain's silver temples, hairpins, cream mantle, wave brocade and
  // dark scales follow her portrait and the ledger panel. The three removable
  // ties are fitted to their own joints, so a parry opens a specific knot.
  function fitCaptain({head,pony,chest,hips,side,laces,scarf1,coat,sash,hair,trim,put,loft,oval,cord,band}){
    const silver='#b5adac',braid='#e88639',border='#8a5e45';
    for(const s of side){
      for(let i=0;i<5;i++){
        const h=i*.017;
        cord(head,[[-.028,.19+h,-.122+h*.44],[s*.083,.17+h,-.116+h*.3],[s*.13,.116+h,-.076],
          [s*.144,.104+h,.016],[s*.114,.124+h,.111],[s*.053,.145+h,.159]],.011,i===0||i===2?silver:hair);
      }
      cord(head,[[s*.04,.166,-.132],[s*.106,.134,-.107],[s*.146,.069,-.093],
        [s*.122,.004,-.089],[s*.136,-.052,-.06]],.006,silver);
      oval(pony,s*.049,-.056,.062,.097,.132,.091,hair);
      cord(pony,[[s*.114,.02,.039],[s*.13,-.033,.082],[s*.108,-.088,.118],[s*.051,-.15,.088]],.008,'#776b75');
    }
    oval(pony,0,.032,.053,.125,.098,.11,hair);
    for(const h of [.017,.063])cord(pony,[[-.113,-.02,.077],[.01,.014,.079],[.247,h,.084]],.009,trim,3);
    for(let i=0;i<6;i++){
      const a=i*TAU/6;
      put(pony,new T.SphereGeometry(.015,7,5).translate(.137,-.01+.026*Math.sin(a),.069+.026*Math.cos(a)),trim,3);
    }
    band(chest,.371,.138,.128,.093,coat);
    band(chest,.415,.139,.13,.012,trim,3);
    band(chest,.319,.244,.182,.035,coat);
    band(chest,.311,.245,.185,.012,trim,3);
    const wrap={start:-2.55,end:2.55,fold:.044,flutes:13,segments:45};
    loft(chest,[[.223,.38,.212],[.26,.376,.203],[.347,.37,.197],[.40,.316,.162],[.424,.214,.136],[.422,.131,.113]],sash,2,wrap);
    loft(chest,[[.237,.382,.215],[.246,.381,.213]],border,2,wrap);
    loft(chest,[[.256,.384,.211],[.261,.383,.21]],trim,3,wrap);
    loft(hips,[[-.307,.13,.021,0,-.191],[-.274,.134,.02,0,-.19],[-.081,.119,.029,0,-.183],
      [.059,.156,.022,0,-.147]],coat,2,{fold:.096,flutes:6});
    for(const y of [-.264,-.224])cord(hips,[[-.121,y+.012,-.191],[0,y,-.22],[.121,y+.012,-.191]],.005,trim,3);
    for(const s of side){
      cord(chest,[[s*.122,.391,-.041],[s*.179,.359,-.133],[s*.192,.292,-.137],[s*.16,.193,-.158]],.029,sash,2);
      cord(chest,[[s*.112,.393,-.071],[s*.169,.359,-.155],[s*.182,.291,-.161],[s*.149,.193,-.178]],.007,trim,3);
      oval(chest,s*.16,.277,-.183,.027,.027,.016,trim,3);
      for(let j=0;j<5;j++){
        const a=j*TAU/5;
        put(chest,new T.SphereGeometry(.009,6,4).translate(.16*s+.013*Math.sin(a),.277+.013*Math.cos(a),-.201),coat);
      }
      for(let i=0;i<4;i++){
        const y=.026+i*.073;
        cord(chest,[[s*.05,y,-.179],[s*.058,y+.026,-.18]],.006,border);
        cord(chest,[[s*.174,y,-.128],[s*.187,y+.025,-.128]],.007,trim);
      }
    }
    const panel=(u,t)=>{
      const w=Math.sin(Math.PI*u);
      return [(u-.5)*(.63+.39*t),.383-.987*t-.084*(1-w),.048+.211*w+.105*t+.026*Math.sin(35*u)];
    };
    const pts=[],uv=[],ix=[],n=36;
    for(let j=0;j<=16;j++)for(let i=0;i<=n;i++){
      const u=i/n,t=j/16,k=j*(n+1)+i;
      pts.push(...panel(u,t));uv.push(u,t);
      if(i&&j)ix.push(k-n-2,k-1,k,k-n-2,k,k-n-1);
    }
    const cloth=new T.BufferGeometry();
    cloth.setAttribute('position',new T.Float32BufferAttribute(pts,3));
    cloth.setAttribute('uv',new T.Float32BufferAttribute(uv,2));cloth.setIndex(ix);cloth.computeVertexNormals();
    const blend={other:scarf1,amount:y=>clamp((.32-y)*1.18,0,1)};
    put(chest,cloth,sash,2,null,blend);
    function stitch(row,r,col){
      const curve=new T.CatmullRomCurve3(row.map(p=>v(...p)));
      put(chest,new T.TubeGeometry(curve,row.length*2,r,5,false),col,2,null,blend);
    }
    for(const u of [.012,.065,.935,.988])stitch(Array.from({length:9},(_,i)=>panel(u,i/8)),.009,border);
    for(const t of [.908,.985])stitch(Array.from({length:37},(_,i)=>panel(i/36,t)),.009,trim);
    for(const s of side)for(let j=0;j<4;j++)for(const r of [.082,.058,.036]){
      stitch(Array.from({length:11},(_,i)=>{
        const a=i*Math.PI/10;
        return panel(.5+s*(.335+.73*r*Math.cos(a)),.34+.144*j-r*Math.sin(a));
      }),.006,'#6a6c86');
    }
    for(const b of laces){
      for(const s of side)cord(b,[[0,0,0],[s*.042,.021,-.01],[s*.065,.002,0],
        [s*.038,-.018,-.009],[0,0,-.013],[s*.014,-.051,-.019],[s*.023,-.104,-.038]],.011,braid);
      oval(b,0,0,-.014,.027,.023,.018,trim,3);
      oval(b,0,-.066,-.036,.014,.036,.011,'#ffdc86');
    }
  }
  // The market rig uses the same fitted mesh, skeleton and gameplay interfaces.
  function fitJasmine({head,braid,side,hair,trim,put,oval,cord}){
    // Individual petals share the fitted mesh and turn with their own braid link.
    function bud(b,x,y,z,size,tilt=0){
      for(let i=0;i<5;i++){
        const a=tilt+TAU*i/5;
        const petal=new T.SphereGeometry(1,7,4).scale(size*.29,size*.55,size*.18)
          .translate(0,size*.46,0).rotateZ(a).translate(x,y,z);
        put(b,petal,i%2?'#fff5d8':'#f3d9ba');
      }
      put(b,new T.SphereGeometry(size*.21,7,4).translate(x,y,z+.004),trim,3);
    }
    for(const s of side){
      // A loose curl and a bell earring on either side.
      cord(head,[[s*.011,.196,-.131],[s*.088,.174,-.118],[s*.138,.103,-.072],
        [s*.125,.056,-.069],[s*.122,.018,-.054],[s*.154,-.029,-.08]],.009,hair);
      for(let i=0;i<4;i++){
        const h=i*.015;
        cord(head,[[.019,.164+h,-.13+h*.4],[s*.082,.149+h,-.12+h*.2],[s*.13,.11+h,-.074],
          [s*.145,.082+h,.016],[s*.099,.07+h,.105]],.0125,i===2?'#342638':hair);
      }
      oval(head,s*.144,.015,-.018,.015,.015,.011,trim,3);
      cord(head,[[s*.144,.017,-.018],[s*.154,-.013,-.022],[s*.16,-.034,-.023]],.004,trim,3);
      put(head,new T.CylinderGeometry(.009,.024,.026,12).translate(s*.16,-.044,-.023),trim,3);
      for(const j of [-1,0,1])put(head,new T.SphereGeometry(.006,7,4)
        .translate(s*.16+.015*j,-.063,-.025),trim,3);
    }
    oval(head,0,.123,-.133,.009,.011,.005,'#a12420');
    for(let i=0;i<4;i++)bud(head,.118-.025*i,.179-.023*i,.095+.019*i,.033-.004*(i%2),.4*i);
    for(const [i,b] of braid.entries()){
      const r=.061-i*.006;
      for(const s of side){
        // Two alternating lobes overlap the next joint to hide the seam in motion.
        const y=-.067-.042*s;
        oval(b,s*r*.39,y,.023,r*.81,.094,r,hair,0,s*.56);
        cord(b,[[-s*r*.3,y+.079,.026],[s*r*.77,y+.015,r*.81+.021],[s*r*.56,y-.021,r+.018],
          [-s*r*.32,y-.072,.045]],.006,'#493545');
      }
      bud(b,Math.sin(i*2.9+1)*r*.68,-.065,r+.022,.045-.003*i,i*.71);
      if(i<3)bud(b,-r*.60,-.111,r+.011,.028,.33*i);
    }
    oval(braid[4],0,-.17,.024,.036,.015,.036,trim,3);
    oval(braid[4],0,-.213,.022,.028,.049,.031,hair);
  }
  function fitSilk({chest,hips,scarf1,scarf2,scarf3,side,trim,sash,put,cord,loft}){
    // Sew ornament into the weighted mesh so it follows folds without extra draws.
    function panel(b,point,tint,blend=null){
      const rows=9,cols=14,p=[],uv=[],ix=[];
      for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
        const t=j/rows,u=i/cols,k=j*(cols+1)+i;
        p.push(...point(u,t));uv.push(u,t);
        if(i&&j)ix.push(k-cols-2,k-1,k,k-cols-2,k,k-cols-1);
      }
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(p,3));
      g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
      g.setIndex(ix);g.computeVertexNormals();put(b,g,tint,2,null,blend);
    }
    loft(hips,[[-.13,.215,.135],[-.065,.242,.163],[.018,.231,.169],[.092,.21,.148]],sash,2,{fold:.054,flutes:12});
    cord(chest,[[-.105,.405,-.025],[-.092,.346,-.166],[.014,.243,-.214],
      [.09,.34,-.161],[.097,.405,-.043]],.005,'#dc9e51',3);
    function cross(u,t,s){
      const x=-.146+.29*t+(u-.5)*.214;
      const y=.355-.49*t+.037*(u-.5);
      const z=.196-.88*x*x-.05*t*t+.01*Math.sin(u*18)-.09*Math.exp(-t*19);
      return [x,y,s*z];
    }
    const shoulder=(u,t)=>{
      const [x,y,z]=cross(u,0,1);
      return [x,y+.044*Math.sin(t*Math.PI),z*(2*t-1)];
    };
    panel(chest,shoulder,sash);
    for(const s of side)panel(chest,(u,t)=>cross(u,t,s),sash);
    for(const u of [.04,.12,.9]){
      const seam=[];
      for(let i=9;i>0;i--)seam.push(cross(u,i/9,-1));
      for(let i=0;i<=6;i++)seam.push(shoulder(u,i/6));
      for(let i=1;i<=9;i++)seam.push(cross(u,i/9,1));
      cord(chest,seam,u===.04?.007:.004,trim,3);
    }
    const drape=[scarf1,scarf2,scarf3];
    drape.forEach((b,j)=>{
      const next=drape[j+1],length=next ? .38 : .31;
      const blend=next?{other:next,amount:y=>smooth(clamp((-y/length-.48)/.52,0,1))}:null;
      const fold=(u,t)=>{
        const d=(j+t)/3,width=.216+.143*d;
        const fringe=next?0:.042*t*t*(.6-u+.18*Math.sin(u*19));
        const top=.052*(1-Math.exp(-d*24));
        return [(u-.5)*width-.033*d,-length*t+fringe,.062*t+top+.018*Math.cos(u*24+d*3.5)+.032*Math.sin(u*Math.PI)];
      };
      panel(b,fold,j===2?'#1b657c':sash,blend);
      function stripe(uv,r,color){
        const curve=new T.CatmullRomCurve3(uv.map(([u,t])=>v(...fold(u,t))));
        put(b,new T.TubeGeometry(curve,uv.length*2,r,5,false),color,3,null,blend);
      }
      for(const u of [.025,.09,.91,.975])
        stripe(Array.from({length:6},(_,i)=>[u,i/5]),u<.05||u>.95?.007:.0035,trim);
      if(!next){
        for(const t of [.84,.93,.99])stripe(Array.from({length:18},(_,i)=>[i/17,t]),.0055,trim);
        for(let j=0;j<3;j++)for(let n=0;n<2;n++){
          const arc=[];
          for(let i=0;i<=8;i++){
            const a=Math.PI*i/8;
            arc.push([.245+j*.255+(.126-.034*n)*Math.cos(a),.785-(.135-.046*n)*Math.sin(a)]);
          }
          stripe(arc,.004,'#f9deb1');
        }
      }
    });
  }
  function fitSleeve({l,k,a,e,s,coat,trim,sash,skin,band,loft,cord}){
    // The pleated wrap is split down the inside leg and flexes at the knee.
    const pleats={fold:.052,flutes:9,start:s>0?-1.38:1.92,end:s>0?4.18:7.64,
      blend:{other:k,amount:y=>smooth(clamp((-.34-y)/.27,0,1))}};
    loft(l,[[-.7,.146,.149],[-.606,.144,.141],[-.475,.143,.149],[-.254,.16,.166],
      [-.113,.154,.158],[-.03,.137,.145],[.073,.106,.13]],s>0?'#236e81':sash,2,pleats);
    for(const y of [-.687,-.654])loft(l,[[y,.15,.154],[y+.01,.15,.153]],trim,3,pleats);
    loft(a,[[-.327,.087,.091],[-.265,.105,.107],[-.092,.121,.12],[.012,.108,.095],[.067,.023,.021]],coat,2);
    for(const y of [-.284,-.26])band(a,y,.11,.112,.013,trim,3);
    // Two rows of cresting arcs on indigo, as on the market and gate sleeves.
    for(let row=0;row<2;row++)for(let tile=0;tile<5;tile++)for(let n=0;n<2;n++){
      const arc=[];
      for(let i=0;i<=7;i++){
        const theta=Math.PI*i/7;
        const angle=TAU*(tile+.5*row)/5+(.61-.205*n)*Math.cos(theta);
        const y=-.233+.079*row+(.068-.024*n)*Math.sin(theta);
        const r=.125+.087*(y+.092);
        arc.push([r*Math.sin(angle),y,r*Math.cos(angle)]);
      }
      cord(a,arc,n?.0028:.004,n?'#d4b574':'#d7ded5');
    }
    loft(e,[[-.31,.052,.055],[-.24,.058,.061],[-.112,.07,.075],[.02,.077,.082]],skin);
    for(const y of [-.259,-.232,-.203])band(e,y,.061+.08*(y+.26),.066+.08*(y+.26),.012,trim,3);
  }
  function countingRing(held){
    const hoop=new T.Group();
    hoop.name='Brass counting ring';
    hoop.position.set(.19,-.082,-.018);
    held.add(hoop);
    const brass=Astra3D.mat(0xe7aa43,.72,.32,.12);
    const rim=Astra3D.mat(0xffdb83,.58,.31,.28);
    Astra3D.mesh(hoop,new T.TorusGeometry(.19,.019,8,48),brass,0,0,0,1,1,1);
    Astra3D.mesh(hoop,new T.TorusGeometry(.162,.006,6,48),rim,0,0,0,1,1,1);
    // Twelve tally ties on the inner rim, batched into one local draw.
    const marks=new T.BufferGeometry(),points=[],triangles=[];
    for(let i=0;i<12;i++){
      const wrap=new T.BoxGeometry(i%3===0?.021:.01,.048,.022).translate(0,.181,0).rotateZ(TAU*i/12);
      const offset=points.length/3;
      points.push(...wrap.attributes.position.array);
      for(const index of wrap.index.array)triangles.push(index+offset);
      wrap.dispose();
    }
    marks.setAttribute('position',new T.Float32BufferAttribute(points,3));
    marks.setIndex(triangles);marks.computeVertexNormals();
    Astra3D.mesh(hoop,marks,rim,0,0,0,1,1,1);
    return hoop;
  }
  function miraPose(rig){
    const {actor,root,body,bones,hips,chest,head,arm,elbow,thigh,shin,foot,
      scarf1,scarf2,scarf3,braid,held,tools,hand,pendant}=rig;
    const hoop=tools.ring;
    if(tools.bow)tools.bow.visible=false;
    // Tint the actor's own material instances. The shared cloth and skin maps stay
    // resident. Keep an opaque silhouette and a bright edge in the shutter slats.
    const glow=Cast.spirit(),fitted=surfaces(glow);
    actor.material=fitted;
    root.addEventListener('removed',()=>fitted.forEach(m=>m.dispose()));
    const rates=new Float32Array(braid.length),sway=new Float32Array(braid.length);
    const prior=bones.map(()=>new T.Quaternion());
    const sole=v(),footChain=foot.map((f,i)=>[f,shin[i],thigh[i],hips]);
    function contact(chain,z,y){
      sole.set(0,y,z);
      for(const bone of chain)sole.applyQuaternion(bone.quaternion).add(bone.position);
      return sole.y;
    }
    let away=false,previousTime,previousYaw,gait=0,weight=0,turn=0,trail=0,fade=0,catchTime=-1;
    const ease=t=>smooth(clamp(t,0,1));
    function pose({time=0,dt,speed=0,travel,phase='idle',drive=0,heavy=false,grounded=true,
      lateral=0,forward=1,engaged=false,recoil=0,sideHit=0,life=1}){
      const step=clamp(dt??(previousTime===undefined?1/60:time-previousTime),0,.05);
      const angle=root.rotation.y-(previousYaw??root.rotation.y);
      const rate=Math.atan2(Math.sin(angle),Math.cos(angle))/Math.max(.001,step);
      previousYaw=root.rotation.y;
      const first=previousTime==null;
      previousTime=time;
      turn=damp(turn,clamp(rate,-6,6)*.16,13,step);
      const dodge=phase==='dodge',jump=phase==='jump';
      const smoke=dodge?Math.sin(Math.PI*clamp(drive,0,1)):0;
      const lateralSpeed=Math.abs(lateral);
      weight=damp(weight,dodge||jump?0:clamp(speed/5.1,0,1),21,step);
      // Travel, including short sideways steps, belongs to Arena. Only distance
      // advanced on the surface turns the leg cycle.
      if(!dodge&&!jump)gait=(gait+(travel??speed*step)*(2.32+.54*lateralSpeed))%TAU;
      const stride=Math.cos(gait)*weight,breath=Math.sin(time*2.73);
      bones.forEach((b,i)=>{prior[i].copy(b.quaternion);b.rotation.set(0,0,0);});
      hips.position.y=1.024+.004*breath-.051*weight*Math.abs(Math.sin(gait))-.21*smoke;
      hips.rotation.set(-.074*weight-.35*smoke,.15*stride,-.038*stride-.057*turn);
      chest.rotation.set(-.073*weight-.37*smoke,-.24*stride-.078,-.061*lateral*weight);
      head.rotation.set(.095*weight+.40*smoke,.115*stride+.07+.18*turn,.022*breath);
      for(let i=0;i<2;i++){
        const s=i?1:-1,footfall=s*stride;
        const lift=Math.max(0,-s*Math.sin(gait))*weight;
        const sideTravel=footfall*lateral;
        thigh[i].rotation.set(.113+.62*footfall*forward+.42*lift+s*.24*lateralSpeed*weight,
          -.27*lateral*weight,s*.069+sideTravel*(s*sideTravel<0?.23:.49));
        shin[i].rotation.x=-.199-lift*(1.03-.32*lateralSpeed);
        foot[i].rotation.x=.086+.34*lift;
        arm[i].rotation.set(.20-.38*footfall*forward+.013*breath,0,s*(.18+.083*weight));
        elbow[i].rotation.x=.38+.45*weight;
      }
      // The hand on the right remains free of the pallu on the left.
      arm[1].rotation.x+=.096;
      arm[1].rotation.z+=.084;
      elbow[1].rotation.x+=engaged?.59:.14;
      held.rotation.set(-.42-.18*weight,.052,-.30);
      if(dodge||jump){
        const tucked=dodge?smoke:.88;
        thigh[0].rotation.x+=.85*tucked;thigh[1].rotation.x-=.41*tucked;
        shin[0].rotation.x-=1.03*tucked;shin[1].rotation.x-=.61*tucked;
        arm[0].rotation.x-=.75*tucked;arm[1].rotation.x+=.46*tucked;
        elbow[1].rotation.x+=.27*tucked;
      }else if(phase==='wind'||phase==='strike'){
        const wind=phase==='wind',load=wind?ease(drive/.45):1;
        const letGo=wind?ease((drive-.43)/.57):1,follow=wind?0:ease(drive);
        const twist=load*(heavy?.72:.55)-letGo*(heavy?.99:.82)-follow*.13;
        chest.rotation.y=-twist;
        hips.rotation.y=-.39*twist;
        head.rotation.y=.78*twist;
        chest.rotation.x+=.09*load-.15*letGo;
        arm[1].rotation.order='YXZ';
        arm[1].rotation.set(.33+.48*load+.76*letGo-.51*follow,
          -.41*load+.82*letGo+.26*follow,.32+.32*load-.52*letGo);
        elbow[1].rotation.x=.58+.98*load-1.35*letGo+.19*follow;
        arm[0].rotation.set(.44+.47*load-.72*letGo,-.39,-.58);
        elbow[0].rotation.x=.65-.32*letGo;
        held.rotation.set(-.47+.12*letGo,-.03-.17*letGo,-.24+.3*letGo);
        hips.position.y-=.048*(load-.65*letGo);
        thigh[0].rotation.x+=.22*load;
        shin[0].rotation.x-=.27*load;
      }else if(phase==='guard'){
        arm[1].rotation.set(.86,.16,.19);elbow[1].rotation.x=1.21;
        arm[0].rotation.set(.83,-.14,-.28);elbow[0].rotation.x=1.39;
        chest.rotation.y=.29;held.rotation.set(-1.72,.28,.56);
      }else if(away||time-catchTime<.24){
        const receive=away?1:1-ease((time-catchTime)/.24);
        arm[1].rotation.x+=.42*receive;
        arm[1].rotation.z+=.12*receive;
        elbow[1].rotation.x+=.12*receive;
      }
      chest.rotation.x+=.34*recoil;chest.rotation.z+=sideHit*recoil*.23;
      head.rotation.x+=.18*recoil;
      // Each plait follows its neighbour with damped lag. Turn deltas use the
      // shortest arc so the braid stays calm when yaw crosses +/- pi.
      let lead=.036-.40*turn-.113*lateral*weight+.059*stride;
      for(let i=0;i<braid.length;i++){
        const strength=137-i*13;
        rates[i]+=((lead-sway[i])*strength-rates[i]*(17-i))*step;
        sway[i]=clamp(sway[i]+rates[i]*step,-.45,.45);
        braid[i].rotation.set(i===0?-.37-.19*weight-.2*smoke:.091+.034*stride,
          i===0?.04:0,sway[i]);
        lead=.58*sway[i];
      }
      trail=damp(trail,weight*.51+smoke*.65,9,step);
      scarf1.rotation.set(-.06-trail,.08,-.073+.047*stride-.12*turn);
      scarf2.rotation.set(-.049+.09*trail,.05,.047*Math.sin(time*3.2)-.09*turn);
      scarf3.rotation.set(-.08+.09*Math.sin(time*3.5),.09,.065*Math.sin(time*3.2-.6)-.046*turn);
      const retain=first?0:Math.exp(-step*(phase==='wind'?65:dodge?46:23));
      bones.forEach((b,i)=>b.quaternion.slerp(prior[i],retain));
      // Sample heel, instep and toe in body space, so settling the skirt, running
      // and reforming after the step leave at least one sole on the support.
      if(grounded&&!jump&&life>0){
        let low=Infinity;
        for(const chain of footChain)
          low=Math.min(low,contact(chain,.082,-.045),contact(chain,-.065,-.064),contact(chain,-.21,-.043));
        const flight=dodge?.078*smoke:.06*weight*stride*stride;
        hips.position.y+=clamp(low,0,flight)-low;
      }
      const tint=smoke*smoke;
      if(tint!==fade){
        for(const m of fitted){
          m.color.setRGB(1-.38*tint,1,1);
          m.emissive.setRGB(.063*tint,.49*tint,.62*tint);
        }
        glow.smoke=tint;
        fade=tint;
      }
      if(hoop)hoop.visible=!away;
      root.visible=life>0;
      body.rotation.x=(1-life)**1.25*1.42;body.rotation.z=sideHit*(1-life)*.45;
      body.position.y=-(1-life)*.26;
    }
    // Solve the free arm in the frame of her chest. The gesture still reaches
    // the pendant when the camera or the player's final heading changes.
    const down=v(0,-1,0),free=[arm[0],elbow[0],hand[0],head];
    let fromPose,concealed=false;
    function conceal(t){
      if(concealed&&t<1)return;
      concealed=t>=1;
      const lift=ease(t/.44),tuck=ease((t-.55)/.33);
      if(!fromPose)fromPose=free.map(b=>b.quaternion.clone());
      const facing=new T.Quaternion().setFromAxisAngle(v(0,0,1),2.22-.22*tuck);
      const palm=v(.014-.064*tuck,.223-.048*tuck,-.256+.031*tuck);
      const wrist=palm.sub(v(0,-.041,-.009).applyQuaternion(facing));
      const line=wrist.clone().sub(arm[0].position),d=line.length();
      const upper=elbow[0].position.length(),lower=hand[0].position.length();
      const along=(upper*upper-lower*lower+d*d)/(2*d);
      line.normalize();
      const bend=v(-.58,-1,-.63);
      bend.addScaledVector(line,-bend.dot(line)).normalize();
      const bicep=line.multiplyScalar(along).addScaledVector(bend,Math.sqrt(Math.max(0,upper*upper-along*along)));
      const forearm=wrist.sub(arm[0].position).sub(bicep);
      const q1=new T.Quaternion().setFromUnitVectors(down,bicep.normalize());
      const q2=new T.Quaternion().setFromUnitVectors(down,forearm.normalize());
      const target=[q1,q1.clone().invert().multiply(q2),q2.invert().multiply(facing),
        new T.Quaternion().setFromEuler(new T.Euler(-.35+.15*tuck,.068,-.048))];
      free.forEach((b,i)=>b.quaternion.copy(fromPose[i]).slerp(target[i],lift));
      pendant.position.set(.014-.041*tuck,.223-.041*tuck,-.214+.106*tuck);
      pendant.rotation.z=1.5*tuck;
      pendant.visible=tuck<1;
    }
    return {
      pose,conceal,spirit:glow,
      ringSocket:()=>(hoop||rig.hand[1]).getWorldPosition(v()),
      setRingAway(value){
        if(!value&&away)catchTime=previousTime??-1;
        away=!!value;if(hoop)hoop.visible=!away;
      }
    };
  }
  // The enemy draws against the same two-link arm solver as Arun. Only the
  // simulation samples the release. Interpolation just rejoins string endpoints.
  function archerBow(root,bow,held,arm,elbow,hand){
    let halves,arrow,drawn=false;
    const up=v(0,1,0),low=v(0,-.62,.08),high=v(0,.87,.08);
    function segment(m,a,b,width){
      const d=b.clone().sub(a);
      m.position.copy(a).lerp(b,.5);m.scale.set(width,d.length(),width);
      m.quaternion.setFromUnitVectors(up,d.normalize());
    }
    const nock=()=>drawn?hand[0].getWorldPosition(v()):null;
    function stringPose(){
      if(!halves)return;
      bow.updateWorldMatrix(true,false);
      const pt=drawn?bow.worldToLocal(nock()):low.clone().lerp(high,.5);
      segment(halves[0],low,pt,.012);segment(halves[1],pt,high,.012);
      arrow.visible=drawn;
      if(drawn)segment(arrow,pt,pt.clone().add(v(0,0,-.82)),.021);
    }
    function pose(input){
      const solve=Astra3D.arunMotion;
      if(!input.threat||!solve)return;
      if(!halves){
        const line=bow.children.at(-1);
        halves=[line.clone(),line.clone()];arrow=line.clone();line.visible=false;
        arrow.material=Astra3D.mat(0xe4a566,.21,.51,.38);
        bow.add(...halves,arrow);bow.position.set(0,-.125,.23);
      }
      drawn=input.phase==='bow'&&!input.released;
      if(input.phase==='bow'){
        const q=new T.Quaternion().setFromAxisAngle(up,root.rotation.y);
        const t=smooth(clamp(input.drive,0,1)),extension=input.released?.55-.18*t:.37+.18*t;
        for(let i=0;i<2;i++){
          const target=v(.124,1.48+(input.released?.04*t:.12*t),-extension+(i?0:.31+.26*t))
            .applyQuaternion(q).add(root.position);
          solve.reach(arm[i],elbow[i],hand[i],target,v(i?.82:-.86,-.42,.40).applyQuaternion(q));
          solve.absolute(hand[i],q);
        }
        held.rotation.set(0,0,0);
      }
      stringPose();
    }
    return {pose,stringPose,nock};
  }
  // Retarget the actual combat pivots, including guard, bow and dodge, onto Arun's imported rig.
  function humanoidPose({root,body,bones,kit,tools,held,hips,chest,head,side,
    arm,elbow,thigh,shin,foot,scarf1,scarf2,pony}){
    let prev=null,walk=0,stride=0,scarfAngle=0,scarfV=0,sideStep=0,advance=1;
    const rot=bones.map(()=>new T.Quaternion());
    function pose({time,speed=0,phase='idle',life=1,drive=0,weapon=kit,combo=0,heavy=false,recoil=0,sideHit=0,engaged=false,lateral=0,forward=1,threat,released}){
      const dt=prev==null?1/60:clamp(time-prev,0,.10);prev=time;
      bones.forEach((b,i)=>{rot[i].copy(b.quaternion);b.rotation.set(0,0,0);});
      stride=damp(stride,clamp(speed/5.8,0,1),14,dt);
      sideStep=damp(sideStep,lateral,19,dt);
      advance=damp(advance,forward,19,dt);
      walk+=dt*(4+speed*1.58);const cycle=Math.sin(walk);
      const duck=phase==='dodge'?Math.sin(Math.PI*clamp(drive,0,1)):0;
      hips.position.y=1.04+.009*Math.sin(time*2.5)-stride*.049*Math.abs(cycle)-duck*.31;
      hips.rotation.set(-stride*.095-duck*.42,.125*cycle*stride,-.033*cycle*stride);
      chest.rotation.set(-stride*.10-duck*.63,-cycle*.24*stride,0);
      head.rotation.set(stride*.11+duck*.32,cycle*.085*stride,0);
      for(const [i,s] of side.entries()){
        const step=cycle*s;
        thigh[i].rotation.set(step*.74*advance*stride+.085+duck*(i?.88:.36),
          -.15*sideStep*stride,s*.06+step*.41*sideStep*stride);
        shin[i].rotation.x=-.15-Math.max(0,-step)*(.99-.49*Math.abs(sideStep))*stride-duck*.8;
        foot[i].rotation.x=.065+.23*stride*Math.max(0,-step);
        arm[i].rotation.set(-step*.48*stride+.16,0,s*.09);
        elbow[i].rotation.set(.32+stride*.34,0,0);
      }
      held.rotation.set(-1.24,0,-.11);
      if(phase==='standDown'){
        // Point the katana down and outside the shoulder as Arun gives her room.
        arm[1].rotation.set(.32,-.12,.21);
        elbow[1].rotation.x=.45;
        held.rotation.set(-2.86,.19,-.21);
        head.rotation.x=.16;
      }
      if(engaged&&phase==='idle'){
        chest.rotation.y+=.29;chest.rotation.x-=.09;head.rotation.y-=.19;
        hips.position.y-=.055;thigh[1].rotation.x+=.25;shin[1].rotation.x-=.33;
        arm[1].rotation.x+=.38;elbow[1].rotation.x+=.45;held.rotation.z=-.40;
        arm[0].rotation.x+=.21;elbow[0].rotation.x+=.39;
      }
      if(phase==='wind'||phase==='strike'){
        const prep=phase==='wind',t=smooth(clamp(drive,0,1)),rev=combo%2===1?-1:1;
        const turn=heavy?1.15:rev*(prep?.84:-1.05);
        chest.rotation.y=prep?turn*(.55+.45*t):heavy?.9-1.87*t:rev*(.84-1.94*t);
        hips.rotation.y=chest.rotation.y*.34;
        chest.rotation.x=prep?.11:-.16*t;
        arm[1].rotation.order='YXZ';
        arm[1].rotation.set(prep?1.24+t*(heavy?1.13:.32):heavy?2.38-1.47*t:1.56-.42*t,
          prep?-rev*.12:rev*(-.12+.27*t),.18);
        elbow[1].rotation.x=prep?.98+.23*t:1.16-1.04*t;
        arm[0].rotation.set(.84,rev*.22,-.34);
        elbow[0].rotation.x=.77;
        held.rotation.set(prep?-1.12-arm[1].rotation.x-elbow[1].rotation.x:-1.38-arm[1].rotation.x-elbow[1].rotation.x-.28*t,0,rev*.13);
        thigh[1].rotation.x+=.21;shin[1].rotation.x-=.27;
      }else if(phase==='bow'){
        arm[1].rotation.set(1.40,0,.22);elbow[1].rotation.x=.17;
        arm[0].rotation.set(1.10,-.56,-.58);elbow[0].rotation.x=1.82;
        chest.rotation.y=.44;held.rotation.x=-1.55;
      }else if(phase==='guard'){
        chest.rotation.y=.32;arm[1].rotation.set(.89,.22,.23);elbow[1].rotation.x=1.48;
        arm[0].rotation.set(.79,-.34,-.26);elbow[0].rotation.x=1.25;held.rotation.z=-.54;
      }else if(phase==='jump'){
        thigh[0].rotation.x=.79;shin[0].rotation.x=-1.29;thigh[1].rotation.x=.23;shin[1].rotation.x=-.49;
      }
      if(threat==='shade'&&phase==='wind'){
        // Forearm across the empty neck, sword rising over the right shoulder.
        const brace=1-smooth(clamp((drive-.53)/.47,0,1));
        hips.position.y-=.091*brace;
        chest.rotation.y-=.42*brace;
        head.rotation.y=-.52;
        arm[0].rotation.set(1.02,-.49,-.51);
        elbow[0].rotation.x=1.47;
        arm[1].rotation.x+=.52*brace;
        held.rotation.z=-.55*brace;
        thigh[0].rotation.x+=.52*brace;shin[0].rotation.x-=.81*brace;
      }else if(threat==='runner'&&(phase==='wind'||phase==='strike')){
        // Compress over the leading knee, then drive the short blade
        // down the committed lane without swivelling after a sidestep.
        const prep=phase==='wind',u=prep?0:smooth(drive);
        const crouch=prep?.44+.56*smooth(drive):1-.43*u;
        hips.position.y-=.18*crouch;
        hips.rotation.set(-.26*crouch,-.21,0);
        chest.rotation.set(-.46*crouch,.18-.53*u,.19);
        head.rotation.x=.49*crouch;
        thigh[1].rotation.x=.91*crouch;shin[1].rotation.x=-1.15*crouch;
        thigh[0].rotation.x=.27;shin[0].rotation.x=-.83*crouch;
        arm[0].rotation.set(.94-.83*u,-.12,-.73);
        arm[1].rotation.set(.40+1.11*u,0,.29);elbow[1].rotation.x=1.22-1.08*u;
        held.rotation.set(-.97,0,.12);
      }else if(threat==='archer'&&phase==='bow'){
        const tension=released?1-smooth(drive):smooth(drive);
        chest.rotation.set(-.06,.20+.19*tension,0);
        head.rotation.y=-.36;
        arm[1].rotation.set(1.16+.3*tension,0,.13);
        elbow[1].rotation.x=.42-.31*tension;
        arm[0].rotation.set(1.04,-.49,-.62);
        elbow[0].rotation.x=.46+1.58*tension;
        held.rotation.set(-1.57,-.31,.06);
      }else if(phase==='recover'&&threat){
        const weight=1-smooth(drive);
        chest.rotation.y=weight*(threat==='runner'?-1.21:-.62);
        chest.rotation.x=weight*(threat==='runner'?-.67:-.27);
        arm[1].rotation.set(.32+weight*.38,0,.13+weight*.67);
        elbow[1].rotation.x=.36;arm[0].rotation.z=-.52*weight;
        head.rotation.y=.54*weight;
        hips.position.y-=.08*weight;
        thigh[1].rotation.x+=.45*weight;shin[1].rotation.x-=.74*weight;
      }
      chest.rotation.x+=.38*recoil;chest.rotation.z+=sideHit*recoil*.28;head.rotation.x+=.22*recoil;
      if(threat&&recoil)chest.rotation.y+=sideHit*recoil*.52;
      const target=-.22-stride*.72-duck*.51+.10*Math.sin(4*time);
      scarfV+=((target-scarfAngle)*84-scarfV*10)*dt;scarfAngle+=scarfV*dt;
      scarf1.rotation.set(scarfAngle,.14,Math.sin(time*4)*.10+.13);
      scarf2.rotation.set(scarfAngle*.36-.08*Math.cos(time*5),-.12,Math.sin(time*4-.58)*.18+.10);
      pony.rotation.x=-stride*.17*Math.cos(walk);
      const retain=Math.exp(-dt*(phase==='strike'?43:phase==='wind'?25:18));
      bones.forEach((b,i)=>b.quaternion.slerp(rot[i],retain));
      Object.entries(tools).forEach(([k,o])=>o.visible=k===weapon);
      root.visible=life>0;
      body.rotation.x=(1-life)**1.25*1.42;body.rotation.z=sideHit*(1-life)*.45;
      body.position.y=-(1-life)*.26;
    }
    return pose;
  }
  Astra3D.humanoidPose=humanoidPose;
  Astra3D.mountMotion=(model,world)=>{
    if(!Astra3D.arunMotion||!model.motionRig)return;
    const controller=Astra3D.arunMotion.create(model,world,model.motionRig);
    model.motion=controller;
    if(model.rig)Object.defineProperties(model.rig,{
      state:{get:()=>controller.state},time:{get:()=>controller.clock}
    });
    const person=model.person;
    if(person)person.authored=true;
    model.pose=person?input=>{person.input=input;controller.update(input);}:controller.update;
    model.sample=controller.sample;
  };
  // Keep the classic script chain and procedural actors usable on their own.
  const base=typeof document!=='undefined'&&document.currentScript?.src;
  const scripts=new Map();
  Astra3D.strait=Object.create(null);
  function script(file,ready){
    if(ready())return Promise.resolve();
    if(!scripts.has(file)){
      const pending=new Promise((resolve,reject)=>{
        const s=document.createElement('script');
        const fail=()=>{s.remove();reject(Error('Cannot load '+file));};
        s.src=new URL(file,base).href;
        s.onload=()=>ready()?resolve():fail();
        s.onerror=fail;
        document.head.append(s);
      }).catch(error=>{scripts.delete(file);throw error;});
      scripts.set(file,pending);
    }
    return scripts.get(file);
  }
  Astra3D.script=script;
  // The model reader alone, for optional files in assets/models/characters/.
  Astra3D.modelTools=()=>base?script('vendor/three-actors.min.js',()=>Astra3D.T.GLTFLoader&&Astra3D.T.SkeletonUtils):Promise.reject(Error('No page to load from'));
  async function loadTools(ids){
    if(!base||Astra3D.T.REVISION!=='188')throw Error('Expected local Three.js r188');
    for(const [file,ready] of [
      ['vendor/three-actors.min.js',()=>Astra3D.T.GLTFLoader&&Astra3D.T.SkeletonUtils],
      ['rig-check.js',()=>window.AstraRigCheck],
      ['rig.js',()=>Astra3D.rigs]
    ])await script(file,ready);
    if(!ids)return script('../assets/models/actor.bundle.js',()=>window.AstraRigBundle);
    await Promise.all(ids.map(id=>script('../assets/models/strait/'+id+'.js',()=>Astra3D.strait[id])));
  }
  Astra3D.preloadMotion=async()=>{
    let timeout;
    const bank=script('../assets/animations/arun-study.js',()=>window.ArunStudy)
      .then(()=>script('motion.js',()=>Astra3D.arunMotion));
    try{
      await Promise.race([bank,new Promise((_,reject)=>{
        timeout=setTimeout(()=>reject(Error('Motion preload timed out')),6000);
      })]);
    }finally{clearTimeout(timeout);}
  };
  Astra3D.preloadRig=async(signal,level=null,gate=true)=>{
    if(signal?.aborted)throw signal.reason;
    const ids=level===0||level===1?['arun-'+level,...gate?['drowned-'+level]:[]]:null;
    const leases=[];
    let abort;
    try{
      const jobs=[loadTools(ids)];
      if(signal)jobs.push(new Promise((_,reject)=>{
        abort=()=>reject(signal.reason);signal.addEventListener('abort',abort,{once:true});
      }));
      await Promise.race(jobs);
      if(!ids)return Astra3D.rigs.acquire(signal);
      for(const id of ids){
        const bundle=Astra3D.strait[id];
        if(bundle?.meta?.id!==id)throw Error('Mismatched actor bundle');
        leases.push(await Astra3D.rigs.acquire(signal,bundle));
      }
      const actors=new Map(leases.map(lease=>[lease.meta.targets[0],lease]));
      return {actors,release:()=>leases.forEach(lease=>lease.release())};
    }catch(e){leases.forEach(lease=>lease.release());throw e;}
    finally{if(abort)signal.removeEventListener('abort',abort);}
  };
  Astra3D.prepareArmor=(world,waves)=>{
    for(const name of new Set(waves.flat())){
      const key=name==='tomoe'&&world.stage==='hall'&&Astra3D.Hall?'tomoe-hall':name;
      if(!world.fitted?.has(key))fighter(world,name,null,true);
    }
  };
  Astra3D.fighter=(world,name,kit,rig,slot)=>{
    const actor=rig?.actors?rig.actors.get(name):rig;
    if(actor?.meta.targets.includes(name)){
      try{return actor.create(world,kit,slot);}
      catch(e){rig.onFailure?.(e);}
    }
    return fighter(world,name,kit);
  };
})();
