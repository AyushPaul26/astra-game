// The real game owns inputs, tick, world, models, combat, camera and HUD. Only the display schedule is controlled.
({stage,detail,greybox,attack})=>{
  localStorage.setItem('astra-story-01',JSON.stringify({cursor:stage}));
  localStorage.setItem('astra-settings-01',JSON.stringify({characterStudy:detail,quality:'high',
    difficulty:'standard',sound:false,touch:false,motion:false,greybox}));
  const b=window.take={frame:0,events:[],hits:[],samples:[],gripError:0,shots:0};
  document.addEventListener('DOMContentLoaded',()=>{
    const proto=AstraArena.prototype,{enter,tick,takeDamage,launch}=proto;
    let a;
    proto.enter=function(...args){
      const result=enter.apply(this,args);a=this;
      b.start=a.player.pos.toArray();
      const gl=a.world.renderer.getContext(),info=gl.getExtension('WEBGL_debug_renderer_info');
      b.device=gl.getParameter(info?info.UNMASKED_RENDERER_WEBGL:gl.RENDERER);
      b.internal=[gl.drawingBufferWidth,gl.drawingBufferHeight];
      return result;
    };
    proto.tick=()=>{};
    proto.launch=function(...args){
      const r=launch.apply(this,args);b.shots++;return r;
    };
    proto.takeDamage=function(amount,from,...args){
      const hp=this.player.hp,r=takeDamage.call(this,amount,from,...args);
      if(hp!==this.player.hp)b.hits.push([b.frame,from?.type,hp,this.player.hp]);
      return r;
    };
    function budget(m){
      const mats=new Set(),tex=new Set(),geos=new Set(),palette=new Set();
      let meshes=0,triangles=0,calls=0,visible=true,shadow=true,bytes=0;
      m.root.traverse(o=>{
        if(!o.isSkinnedMesh)return;
        const g=o.geometry;meshes++;shadow&&=o.castShadow;visible&&=o.visible;
        palette.add(o.skeleton);calls+=Math.max(1,g.groups.length);
        triangles+=(g.index?.count||g.attributes.position.count)/3;
        if(!geos.has(g)){
          geos.add(g);
          for(const att of Object.values(g.attributes))bytes+=att.array.byteLength;
          bytes+=g.index?.array.byteLength||0;
        }
        for(const mat of [].concat(o.material)){
          mats.add(mat);
          for(const value of Object.values(mat))if(value?.isTexture)tex.add(value);
        }
      });
      const sizes=[...tex].map(t=>[t.image?.width||0,t.image?.height||0,t.encoding]);
      return {meshes,triangles,calls,geometryBytes:bytes,skeletons:palette.size,materials:mats.size,slots:[...mats].map(m=>m.name),
        sizes,textureBytes:sizes.reduce((n,[w,h])=>n+Math.ceil(w*h*4*4/3),0),visible,shadow};
    }
    function measure(){
      const renderer=a.world.renderer;
      const f=a.foes.filter(e=>e.type==='shade');
      return {arun:budget(a.player.model),shell:f[0]&&budget(f[0].model),
        meshes:a.foes.map(e=>[e.type,!!e.model.rig]),independent:f.length===2&&!!f[0].model.rig&&
          f[0].model.rig.mixer!==f[1].model.rig.mixer&&f[0].model.rig.grip!==f[1].model.rig.grip,
        pools:Astra3D.rigs?.stats(),memory:{...renderer.info.memory,programs:renderer.info.programs.length}};
    }
    function clearance(){
      // Free panel only. Measure the nearest signed distance outside conservative chest and pelvis envelopes.
      const m=a.player.model,r=m.rig;
      if(!r)return;
      const points=[],v=new THREE.Vector3(),local=new THREE.Vector3();
      m.root.updateMatrixWorld(true);
      const chest=r.body.getObjectByName('Chest'),hips=r.body.getObjectByName('Hips');
      const torso=chest.matrixWorld.clone().invert(),pelvis=hips.matrixWorld.clone().invert();
      r.props.Cloak.traverse(o=>{
        if(!o.isSkinnedMesh)return;
        const pos=o.geometry.attributes.position;
        for(let i=0;i<pos.count;i++){
          if(pos.getZ(i)<.24||pos.getY(i)>1.57||pos.getY(i)<.82)continue;
          o.getVertexPosition(i,v).applyMatrix4(o.matrixWorld);
          local.copy(v).applyMatrix4(torso);
          if(local.y>=-.12&&local.y<=.27&&Math.abs(local.x)<.265)
            points.push(local.z-.21*Math.sqrt(1-(local.x/.265)**2));
          local.copy(v).applyMatrix4(pelvis);
          if(local.y>=-.22&&local.y<=.14&&Math.abs(local.x)<.254)
            points.push(local.z-.202*Math.sqrt(1-(local.x/.254)**2));
        }
      });
      return {n:points.length,min:points.length?Math.min(...points):null,inside:points.filter(p=>p<0).length};
    }
    // Rasterize a flat profile at the gameplay projection, without moving the camera or fighters.
    // This measures projected bounds only, independent of terrain occlusion and scene lighting.
    b.silhouette=()=>{
      const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
      canvas.width=1280;canvas.height=720;ctx.fillStyle='#eeebe0';ctx.fillRect(0,0,1280,720);
      ctx.fillStyle='#192633';
      const v=new THREE.Vector3(),camera=a.world.camera,rows=[];
      for(const f of [a.player,...a.foes]){
        const m=f.model,extent=[Infinity,Infinity,-Infinity,-Infinity];
        m.root.updateMatrixWorld(true);
        m.root.traverseVisible(o=>{
          if(!o.isMesh||o===m.ring)return;
          const g=o.geometry,pos=g.attributes.position,p=[];
          for(let i=0;i<pos.count;i++){
            if(o.isSkinnedMesh)o.getVertexPosition(i,v);else v.fromBufferAttribute(pos,i);
            v.applyMatrix4(o.matrixWorld).project(camera);
            const x=(1+v.x)*640,y=(1-v.y)*360;
            if(o.isSkinnedMesh){
              extent[0]=Math.min(extent[0],x);extent[1]=Math.min(extent[1],y);
              extent[2]=Math.max(extent[2],x);extent[3]=Math.max(extent[3],y);
            }
            p.push([x,y]);
          }
          const ix=g.index?.array;
          ctx.beginPath();
          for(let i=0;i<(ix?.length||p.length);i+=3){
            const [x,y]=p[ix?ix[i]:i],[u,w]=p[ix?ix[i+1]:i+1],[j,k]=p[ix?ix[i+2]:i+2];
            ctx.moveTo(x,y);
            if((u-x)*(k-y)-(j-x)*(w-y)>0){ctx.lineTo(u,w);ctx.lineTo(j,k);}
            else{ctx.lineTo(j,k);ctx.lineTo(u,w);}
            ctx.closePath();
          }
          ctx.fill();
        });
        rows.push({actor:f.type||'Arun',bounds:extent.map(Math.round),height:Math.round(extent[3]-extent[1])});
      }
      (b.projection??={})[b.frame]=rows;
      return canvas.toDataURL().split(',')[1];
    };
    const tape=new Map(attack?[[10,'+KeyL'],[34,'-KeyL'],[36,'+KeyW'],[61,'-KeyW']]:
      stage==='lamp'?[[1,'+KeyW'],[61,'-KeyW']]:
      [[1,'+KeyW'],[39,'-KeyW'],[45,'+KeyF'],[47,'-KeyF'],[104,'+KeyJ'],[110,'-KeyJ'],
       [140,'+KeyK'],[145,'-KeyK'],[195,'+KeyL'],[220,'-KeyL']]);
    b.step=(n=2)=>{
      for(let i=0;i<n;i++){
        const s=tape.get(++b.frame);
        if(s){a.input(s.slice(1),s[0]==='+');b.events.push([b.frame,s]);}
        tick.call(a,1/60,i<n-1);
        for(const fighter of [a.player,...a.foes]){
          const m=fighter.model,r=m.rig;
          if(!r)continue;
          const p=m.sample(1.24),relative=r.blade.parent.worldToLocal(p);
          b.gripError=Math.max(b.gripError,relative.distanceTo(new THREE.Vector3(0,1.165,.015)),
            r.grip.getWorldPosition(new THREE.Vector3()).distanceTo(r.grip.parent.getWorldPosition(new THREE.Vector3())));
        }
        if(b.frame%4===0)b.samples.push({tick:b.frame,phase:a.player.model.rig?.state,weapon:a.player.weapon,
          shells:a.foes.filter(e=>e.model.rig).map(e=>[e.mode,e.model.rig.state,e.model.rig.time]),
          cloak:clearance(),hp:a.player.hp,pos:a.player.pos.toArray()});
        if(b.frame===56)b.geometry=measure();
      }
    };
    b.finish=()=>{
      const result={...b,hp:a.player.hp,stats:{...a.stats},pos:a.player.pos.toArray(),actors:a.foes.map(f=>[f.type,f.hp]),
        mission:document.querySelector('#mission-text').textContent};
      a.clear();a.world.draw(0);
      result.unloaded=Astra3D.rigs?.stats();
      return JSON.parse(JSON.stringify(result));
    };
  });
}
