// Shared by the fixed-tick regression and offline WebGL capture. Edges precede the indicated tick.
(()=>{
  'use strict';
  const key=(c,t,end=t+1)=>[[t,c,true],[end,c,false]];
  const play=(stage,greybox,ticks,...keys)=>({stage,greybox,ticks,edges:keys.flat().sort((a,b)=>a[0]-b[0])});
  const court=(ticks,...keys)=>play('gateFight',false,ticks,...keys);
  const dock=(ticks,...keys)=>play('lamp',true,ticks,...keys);
  const tapes={
    flat:dock(234,key('KeyZ',0,200),key('KeyW',0,116),key('KeyD',116,133),key('KeyA',133,169),key('KeyS',169,198)),
    steps:dock(530,key('KeyZ',0,90),key('KeyW',0,213),key('KeyD',238,313),key('KeyZ',335,505),
      key('KeyW',335,475),key('KeyD',475,500)),
    wall:dock(106,key('KeyA',0,82),key('KeyK',45)),
    air:dock(144,key('KeyW',0,128),key('Space',22),key('ShiftLeft',93)),
    strafe:court(130,key('KeyW',0,82),key('KeyF',45),key('KeyD',46,82),key('KeyS',82,113)),
    combo:court(232,key('KeyW',0,40),key('KeyF',45),key('KeyJ',130),key('KeyJ',146),key('KeyJ',172)),
    heavy:court(200,key('KeyW',0,40),key('KeyF',45),key('KeyK',122)),
    counter:court(248,key('KeyK',209)),
    rear:court(254,key('KeyZ',198,209),key('KeyS',198,209)),
    left:court(112,key('KeyF',45),key('KeyA',47,93),key('KeyW',47,93)),
    turn:dock(140,key('KeyZ',0,110),key('KeyW',0,58),key('KeyA',58,75),key('KeyD',75,109)),
    aim:court(116,key('KeyL',6,68),key('KeyA',1,76),key('KeyW',1,76)),
    bow:court(106,key('KeyL',10,34)),
    interrupt:court(258,key('KeyL',206,228)),
    parry:court(238,key('KeyQ',216,235)),
    defeat:court(2100)
  };
  function attach(a,tape){
    const {consume}=a;
    let tick=0,idx=0;
    a.consume=function(at){
      while(tape.edges[idx]?.[0]===tick){
        const [,code,down]=tape.edges[idx++];this.input(code,down);
      }
      tick++;consume.call(this,at);
    };
    return ()=>tick;
  }
  globalThis.MotionQA={tapes,attach};
})();
