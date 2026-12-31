'use strict';
const path=require('node:path');
module.exports=function harness(root,scripts,check){
global.window=globalThis;
global.THREE=require(path.join(root,scripts[0]));
THREE.WebGLRenderer=class {
  shadowMap={};
  getContext(){return {getExtension:()=>null};}
  render(){throw Error('Unexpected WebGL call');}
};
THREE.TextureLoader.prototype.load=()=>new THREE.Texture();
for(const file of scripts.slice(1))if(file!=='engine/app.js')require(path.join(root,file));
const {v}=Astra3D;
const round=n=>+n.toFixed(4);
function start(id='rescueTower',difficulty='standard',opts={}){
  const inputs=[],events=[];
  let ticks=0,shots=0,slams=0,exposures=0,previous=0;
  const arena=new AstraArena(null,{sound:id=>{
    if(id==='bow')shots++;
    if(id==='slam')slams++;
    if(!id.startsWith('step'))events.push([ticks,round(arena.time),id]);
  },toast:s=>events.push([ticks,round(arena.time),s])});
  arena.draw=()=>{};
  arena.enter(AstraStory.nodes[id],{difficulty,quality:'high',motion:false,cameraWide:false,...opts});
  const p=arena.player;
  function key(code,down){
    inputs.push([ticks,code,down]);arena.input(code,down);
  }
  const press=code=>{key(code,true);key(code,false);};
  function step(n=1){
    for(let i=0;i<n&&arena.active;i++){
      arena.tick(1/60,true);
      if(arena.claspsOpen>previous)exposures++;
      previous=arena.claspsOpen;
      ticks++;
    }
  }
  function aim(pos){
    const yaw=Math.atan2(p.pos.x-pos.x,p.pos.z-pos.z);
    const dx=Math.atan2(Math.sin(arena.yaw-yaw),Math.cos(arena.yaw-yaw))/.006;
    turn(dx,(.24-arena.pitch)/.0047);
  }
  function turn(dx,dy=0){inputs.push([ticks,'pointer',dx,dy]);arena.pointer(dx,dy);}
  function until(fn,limit=600){
    for(let i=0;i<limit&&!fn()&&arena.active;i++)step();
    check(fn(),'wait condition missed at tick '+ticks);
  }
  function report(){
    return {id,difficulty,result:arena.finished?'complete':arena.dead?'death':'running',ticks,seconds:round(ticks/60),
      arenaSeconds:round(arena.time),hp:round(p.hp),kills:arena.stats.kills,shots,slams,exposures,
      markers:arena.markers.filter(m=>m.done).length,parries:arena.stats.parries,
      inputFormat:'Elapsed ticks before input, key code, down boolean OR pointer, dx, dy',inputs,events};
  }
  return {a:arena,p,step,until,turn,aim,press,down:k=>key(k,true),up:k=>key(k,false),report,
    get ticks(){return ticks;},get shots(){return shots;},get slams(){return slams;}};
}
return {start,v};
};
