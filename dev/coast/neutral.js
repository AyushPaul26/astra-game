// Paired coupons reuse the actual stage shaders. Same UVs, lights, scale and projection.
(()=>{
  const {T,v}=Astra3D,w=gameArena.world,r=w.renderer,gl=r.getContext(),m=w.shore.materials;
  const geo=new T.PlaneGeometry(.78,.78,1,1),sphere=new T.SphereGeometry(.39,40,28);
  const scene=new T.Scene(),cam=new T.OrthographicCamera(-1.52,1.52,.855,-.855,.1,20);
  const sky=new T.HemisphereLight(0xffffff,0xffffff,.67);
  const key=new T.DirectionalLight(0xffffff,1.65);
  key.position.set(-1.1,4,-1.2);
  scene.add(sky,key);
  scene.background=new T.Color(0x313131);
  trip.calibration={materials:w.shore.catalog,samples:{}};
  trip.coupons=name=>{
    const wood=name==='wood',stone=name==='stone';
    const [x,z]=wood?[-7.85,13.28]:[2.7,-4.05];
    const mat=wood?m['Salted planks']:m['Grey sandstone'];
    const tex=mat.map;
    const middle=x+.763;
    const objects=[];
    for(const side of [-1,1]){
      const swatch=new T.Mesh(wood||stone?geo:sphere,wood||stone?mat:side<0?m['Vermilion lacquer']:m['Rubbed bronze']);
      swatch.position.set(middle+side*.763,0,z);
      if(wood||stone){
        swatch.rotation.x=-Math.PI/2;
        const uv=geo.attributes.uv;
        for(let k=0;k<uv.count;k++)uv.setXY(k,((k%2)*.78+.6)/((wood?3.35:2.65)*tex.repeat.x),
          ((k<2?.78:0)+.7)/((wood?1.78:2.65)*tex.repeat.y));
        uv.needsUpdate=true;
      }
      scene.add(swatch);objects.push(swatch);
    }
    cam.position.set(middle,3.8,z+2.1);cam.lookAt(middle,0,z);
    r.render(scene,cam);
    function sample(u){
      const pixels=new Uint8Array(64*64*4);
      gl.readPixels(Math.floor(u*gl.drawingBufferWidth)-32,Math.floor(gl.drawingBufferHeight*.5)-32,64,64,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      let sum=0;
      for(let i=0;i<pixels.length;i+=4)sum+=.2126*pixels[i]+.7152*pixels[i+1]+.0722*pixels[i+2];
      return +(sum/4096).toFixed(3);
    }
    trip.calibration.samples[name]={left:sample(.25),right:sample(.75)};
    objects.forEach(o=>scene.remove(o));
  };
})();
