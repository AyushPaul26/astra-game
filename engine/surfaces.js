(() => {
  const T=window.THREE;
  if(!T)return;
  const loader=new T.TextureLoader();
  const library={};
  for(const [key,assets] of Object.entries(window.AstraSurfaceData||{})){
    function load(url,srgb){
      const tex=loader.load(url,t=>window.AstraDisplay?.loaded(t));
      tex.colorSpace=srgb?T.SRGBColorSpace:T.NoColorSpace;
      tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.anisotropy=4;
      return tex;
    }
    library[key]={map:load(assets.base,true),normalMap:load(assets.normal,false),roughnessMap:load(assets.rough,false)};
    const repeats=key==='stone'?[7,10]:key==='wood'?[5,9]:[1,1];
    Object.values(library[key]).forEach(t=>t.repeat.set(...repeats));
  }
  window.AstraMaterials=library;
  delete window.AstraSurfaceData;
})();
