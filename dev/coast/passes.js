// Diagnostic only. Count the shadow subpass explicitly, without charging it twice.
(()=>{
  'use strict';
  const a=gameArena,w=a.world,r=w.renderer,gl=r.getContext(),info=r.info;
  const {render}=r,shadow=r.shadowMap.render;
  const stats=()=>[info.render.calls,info.render.triangles,info.render.points];
  const minus=(u,v)=>u.map((n,i)=>n-v[i]);
  const read=(name,work,ms,size)=>({name,calls:work[0],triangles:work[1],points:work[2],cpuMs:+ms.toFixed(4),size});
  const data=[],pixel=new Uint8Array(4);
  let frame,sub,subTime;
  const t=()=>performance.now(),sync=()=>gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
  info.autoReset=false;
  r.shadowMap.render=function(...args){
    const before=stats(),start=t(),v=shadow.apply(this,args);
    subTime=t()-start;sub=minus(stats(),before);
    if(sub[0])frame.passes.push(read('shadow',sub,subTime,w.keyLight.shadow.mapSize.toArray()));
    return v;
  };
  r.render=function(scene,camera,...rest){
    const rt=r.getRenderTarget(),size=rt?[rt.width,rt.height]:[gl.drawingBufferWidth,gl.drawingBufferHeight];
    const pass=camera===w.reflectCamera?'water':'main';
    const before=stats();sub=[0,0,0];subTime=0;
    const start=t(),v=render.call(this,scene,camera,...rest),spent=t()-start;
    frame.passes.push(read(pass,minus(minus(stats(),before),sub),spent-subTime,size));
    return v;
  };
  function summarize(nums){
    if(!nums.length)return null;
    const list=nums.sort((a,b)=>a-b),q=n=>list[Math.ceil(n*list.length)-1];
    return {min:list[0],p50:q(.50),p95:q(.95),max:q(1)};
  }
  trip.profile=(variant,n=24)=>{
    if(w.shore){
      a.settings.waterReflection=variant!=='off';
      Astra3D.shore.review.fullMirror=variant==='full';
    }
    const frames=[];
    for(let i=-6;i<n;i++){
      info.reset();frame={passes:[]};
      const start=t();a.draw(1/30);
      frame.submitMs=+(t()-start).toFixed(4);sync();
      frame.synchronizedMs=+(t()-start).toFixed(4);
      if(i>=0)frames.push(frame);
    }
    const summary={variant,frames:frames.length,synchronizedMs:summarize(frames.map(x=>x.synchronizedMs)),
      totalSubmitMs:summarize(frames.map(x=>x.submitMs)),passes:{}};
    for(const name of ['main','shadow','water']){
      const passes=frames.flatMap(f=>f.passes).filter(p=>p.name===name);
      summary.passes[name]={count:passes.length,size:passes[0]?.size,
        calls:summarize(passes.map(p=>p.calls)),triangles:summarize(passes.map(p=>p.triangles)),
        cpuMs:summarize(passes.map(p=>p.cpuMs))};
    }
    data.push({summary,frames});
    return summary;
  };
  trip.endProfile=()=>{
    r.render=render;r.shadowMap.render=shadow;info.autoReset=true;info.reset();
    if(w.shore)Astra3D.shore.review.fullMirror=false;
    trip.measurements=data;
  };
})();
