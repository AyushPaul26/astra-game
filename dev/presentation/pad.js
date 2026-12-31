// Test-only standard Gamepad API double. The app still polls and owns the input edges.
(() => {
  const pad={index:0,id:'Test standard',connected:true,mapping:'standard',axes:[0,0,0,0],buttons:[]};
  const test=window.padTest={pad,events:[],trace:[],ticks:0};
  Object.defineProperty(navigator,'getGamepads',{value:()=>pad.connected?[pad]:[]});
  const raf=window.requestAnimationFrame.bind(window);
  let frame,now;
  window.requestAnimationFrame=cb=>cb.name==='loop'?(frame=cb,0):raf(cb);
  test.frame=(buttons=[],move=[0,0],look=[0,0])=>{
    pad.buttons=Array.from({length:16},(_,i)=>({pressed:buttons.includes(i),value:Number(buttons.includes(i))}));
    pad.axes=[...move,...look];
    now=(now??performance.now())+1000/60;
    frame(now);
  };
  test.tap=i=>{test.frame([i]);test.frame();};
  test.fight=()=>{
    const a=window.unit,p=a.player,z=a.port;
    const delta=pos=>{
      const angle=Math.atan2(p.pos.x-pos.x,p.pos.z-pos.z)-a.yaw;
      return Math.atan2(Math.sin(angle),Math.cos(angle));
    };
    const stick=turn=>Math.abs(turn)<.014?0:-Math.sign(turn)*(.18+.82*Math.pow(Math.min(1,Math.abs(turn)/.047),2/3));
    let age=0,cool=0,call=0;
    while(a.active&&!a.paused&&!a.dead&&test.ticks<5400){
      const threats=a.foes.filter(e=>e.hp>0).sort((e,f)=>p.pos.distanceTo(e.pos)-p.pos.distanceTo(f.pos));
      const target=threats[0];
      let walking=false,turn=0,buttons=[];
      const idle=p.action.kind==='idle';
      if(!z.safe&&z.signalAt==null&&idle&&!z.landing.length&&a.foes.some(e=>e.hp<e.max)&&call<=0){
        buttons.push(0);call=12;
      }
      if(z.id==='twoKnocks'){
        const goal=z.scraped?Astra3D.v(1,2.1,-15.55):z.target;
        turn=delta(goal);
        const d=Math.hypot(p.pos.x-goal.x,p.pos.z-goal.z);
        if(z.scraped&&z.after<8.69)turn=0;
        else if(z.looked||!z.scraped&&d<1.87&&z.knocks===2||z.scraped&&d<.9&&!z.guiding){
          if(idle&&call<=0){buttons.push(0);call=24;}
        }else if(!z.guiding)walking=d>(z.scraped?.85:1.68)&&Math.abs(turn)<.31;
      }else if(z.spared){
        const goal=Astra3D.v(2.22,2.1,-9.16);
        turn=delta(goal);
        if(p.pos.distanceTo(goal)>.68)walking=Math.abs(turn)<.3;
        else if(z.opening&&idle&&call<=0){buttons.push(0);call=24;}
      }else if(target){
        const d=p.pos.distanceTo(target.pos);
        const goal=a.world.space.steer(p.pos,target.pos);
        turn=delta(d>2.1?goal:target.pos);
        walking=d>1.85&&Math.abs(turn)<.44;
        if(!walking&&d<=2.26&&idle&&cool<=0){
          buttons.push(target.mode==='wind'&&target.type==='shade'&&target.timer>.5?3:2);cool=10;
        }
      }
      if(z.id==='twoKnocks'&&z.guiding)turn=0;
      const x=stick(turn);
      if(test.ticks%60===0)test.trace.push([test.ticks,z.id,z.wave,p.pos.toArray(),p.hp,a.stats.kills,!!z.spared,!!z.scraped,!!z.looked]);
      if(buttons.length||walking||x)test.events.push([test.ticks,buttons,walking,x]);
      test.frame(buttons,[0,walking?-1:0],[x,0]);
      test.ticks++;age++;cool--;call--;
      if(test.ticks===238||test.ticks===320||test.ticks===720)return;
    }
  };
  document.addEventListener('DOMContentLoaded',()=>{
    const proto=AstraArena.prototype,{tick,enter,input}=proto;
    proto.enter=function(...args){
      const value=enter.apply(this,args);
      window.unit=this;now=null;test.edges=[];
      return value;
    };
    proto.input=function(code,down,cancel){
      test.edges.push([test.ticks,code,down]);
      return input.call(this,code,down,cancel);
    };
    proto.tick=function(dt,skip,clock){tick.call(this,Math.min(1/60,dt),true,clock);};
  });
})();
