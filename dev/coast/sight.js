// Static and moving environment only. Rails use the game's separate cutaway shader.
(()=>{
  const T=THREE,a=gameArena,w=a.world,ray=new T.Raycaster(),objects=[];
  w.scene.children.filter(g=>g.isGroup&&g!==w.dynamic&&g!==w.dressing&&g!==w.overlay).forEach(g=>{
    g.traverseVisible(o=>{if(o.isMesh&&!o.material.transparent)objects.push(o);});
  });
  if(objects.length<40)throw Error('missing location batch');
  const hits=[];
  trip.sight={meshes:objects.length,rays:0,hits};
  trip.probe=()=>{
    const c=w.camera;
    for(const y of [1.16,1.68]){
      const to=a.player.pos.clone();to.y+=y;to.sub(c.position);
      ray.near=c.near;ray.far=to.length()-.25;
      ray.set(c.position,to.normalize());
      const h=ray.intersectObjects(objects,false)[0];
      if(h)hits.push([trip.tick,y,h.object.material.name,h.point.toArray().map(v=>+v.toFixed(3))]);
      trip.sight.rays++;
    }
  };
})();
