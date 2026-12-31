// Times are 60ths of a second from gateFight entry, including the pause.
(() => {
  const edges=[];
  const hold=(key,t,end)=>edges.push([t,key,true],[end,key,false]);
  const tap=(key,t)=>hold(key,t,t);
  const look=(t,radians,dy=0)=>edges.push([t,'look',radians/.006,dy]);
  hold('KeyS',0,42);
  look(42,Math.PI/2);
  hold('KeyW',42,50);hold('KeyD',50,94);
  look(94,-Math.PI/2);hold('KeyA',94,154);
  tap('KeyC',170);
  for(let i=0;i<36;i++)look(186+i*2,Math.PI/18);
  tap('KeyC',262);
  tap('KeyF',270);tap('KeyX',286);
  hold('KeyD',296,312);tap('ShiftLeft',296);
  tap('Space',328);
  edges.push([340,'pause',true],[376,'pause',false]);
  tap('KeyJ',396);tap('KeyK',414);tap('KeyJ',444);
  tap('KeyF',468);hold('KeyL',474,498);look(482,.16,-9);
  hold('KeyW',510,532);hold('KeyS',532,550);
  globalThis.motionTape={duration:576,edges:edges.sort((a,b)=>a[0]-b[0])};
})();
