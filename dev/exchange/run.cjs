'use strict';
// Generate tactics through ordinary edges, then throw away the driver and replay
// only the seed, settings and tape in a fresh arena. Times are 60 Hz ticks.
const {gate,base,dump,assert,fs,path}=require('./harness.cjs');
const out=fs.mkdtempSync(path.join(base,'tapes-'));console.log(out);
const count=(rows,kind)=>rows.filter(r=>r.kind===kind).length;
function follow(s,x,z,stop){
  const goal=Astra3D.v(x,2.1,z);
  for(let i=0;i<140&&s.p.pos.distanceTo(goal)>stop;i++){
    s.aim(s.a.world.space.steer(s.p.pos,goal));s.down('KeyW');s.step(4);
  }
  s.up('KeyW');s.step(18);
}
function run(style,options){
  const s=gate(options),{a,p}=s,z=a.port,c=a.combat;
  const defensive=style==='defense',mixed=style==='mixed';
  let n=0,next=0,drawAt=null,guardAt=null,firstArcher=true,lastTarget;
  const key=(code,active)=>{
    if(active!==a.keys.has(code)){if(active)s.down(code);else s.up(code);}
  };
  const face=pos=>{
    const target=Math.atan2(p.pos.x-pos.x,p.pos.z-pos.z);
    if(Math.abs(Math.sin((target-a.yaw)*.5))>.009||Math.abs(a.pitch-.24)>.006)s.aim(pos);
  };
  const approach=(enemy,walk)=>{
    const dest=walk?a.world.space.steer(p.pos,enemy.pos):enemy.pos;
    face(dest);key('KeyW',walk);
  };
  const trace=[];
  while(s.ticks<4000&&a.active&&!z.spared){
    const targets=a.foes.filter(e=>e.hp>0);
    const dist=e=>p.pos.distanceTo(e.pos);
    const nearest=targets.sort((x,y)=>dist(x)-dist(y))[0];
    const danger=targets.find(e=>e.mode==='wind'||e.mode==='strike');
    const archer=targets.find(e=>e.ranged);
    const action=p.action;
    if(!z.safe&&z.signalAt==null&&!z.landing.length&&targets.length<3+Number(a.stats.parries>0||targets.some(e=>e.hp<e.max))&&
        a.foes.length&&action.kind==='idle'&&s.ticks>186)s.press('KeyE');
    if(s.ticks%12===0)trace.push([s.ticks,p.hp,p.pos.toArray(),action.move?.id||action.kind,z.wave,danger?.type,
      danger?.mode,danger?.timer]);
    if(drawAt!==null&&action.kind!=='draw'){drawAt=null;key('KeyL',false);}
    if(guardAt!==null&&(action.kind!=='guard'||!danger||s.ticks>guardAt+32)){
      key('KeyQ',false);guardAt=null;
    }
    if(!nearest){key('KeyW',false);}
    else if(drawAt!==null){
      const goal=lastTarget.hp>0?lastTarget:nearest;
      face(goal.pos);
      if(s.ticks-drawAt>=24){key('KeyL',false);drawAt=null;}
    }else if(defensive&&danger&&!danger.ranged){
      approach(danger,false);
      if((danger.mode==='strike'&&danger.elapsed>=danger.move.active[0]+(danger.type==='runner'?.075:0)||
          danger.type==='shade'&&danger.timer<=.046)&&guardAt===null&&action.kind==='idle'){
        key('KeyQ',true);guardAt=s.ticks;
      }
    }else if(defensive&&c.riposte){
      const foe=c.riposte.e;
      approach(foe,dist(foe)>2.18);
      if(dist(foe)<=2.18&&action.kind==='idle')s.press('KeyJ');
    }else if(mixed&&archer&&firstArcher&&s.ticks<2200){
      // Keep the archer in the camera until it sets its feet.
      approach(archer,false);
      if(archer.mode==='wind'&&action.kind==='idle'){
        lastTarget=archer;key('KeyL',true);drawAt=s.ticks;firstArcher=false;
      }
    }else if(mixed&&z.wave===1&&dist(nearest)>3.6&&s.shots<2&&action.kind==='idle'){
      approach(nearest,false);lastTarget=nearest;key('KeyL',true);drawAt=s.ticks;
    }else if(defensive&&z.wave===1&&s.ticks<1060){
      // Stand on the court, turn toward the lead and wait to parry.
      approach(a.lead?.hp>0?a.lead:nearest,false);
    }else{
      const foe=defensive&&archer?archer:nearest;
      const walk=dist(foe)>1.87||a.coverBetween(p.pos,foe.pos);
      approach(foe,walk);
      if(!walk&&s.ticks>=next&&(action.kind==='idle'||action.kind==='melee'&&action.t>=action.end-.12)){
        const heavy=foe.mode==='wind'&&foe.type==='shade'&&foe.timer>.51;
        s.press(heavy?'KeyK':'KeyJ');n++;next=s.ticks+12;
      }
    }
    s.step(3);
  }
  for(const code of [...a.keys])s.up(code);
  const endFight=s.ticks;
  if(z.spared){
    follow(s,2.45,-8.97,.33);
    s.until(()=>z.opening&&p.action.kind==='idle',580);
    if(options.difficulty==='story')s.press('KeyE');
    else{
      s.aim(z.target);s.step(20);
      const d=Math.hypot(p.pos.x-z.target.x,p.pos.z-z.target.z);
      s.turn(0,-Math.atan2(z.target.y-p.pos.y-1.15,d)/1.35/.0047);
      s.down('KeyL');s.step(32);s.up('KeyL');
    }
    s.step(96);
    if(z.id==='twoKnocks'){
      follow(s,1.91,-11.47,.27);s.press('KeyE');s.step(550);
      follow(s,1,-15.22,.19);s.press('KeyE');s.step(108);
      if(z.looked)s.press('KeyE');
    }
  }
  const result={...s.report(),style,options,trace,endFight,exit:a.end,area:z.id,records:a.records,
    snapshots:a.snaps,safe:z.safe,knocks:z.knocks,scraped:z.scraped};
  dump(out,style+'-'+options.difficulty,result);
  console.log(style,options.difficulty,'beat',z.id,a.end,'tick',endFight,s.ticks,p.hp,'HP',a.stats.kills,'kills',s.shots,
    'shots',a.stats.parries,'parries',count(a.records,'interrupt'),'interrupts',count(a.records,'breakBrace'),'breaks',
    a.records.filter(x=>x.kind==='contact'&&x.move==='riposte').length,'ripostes');
  return result;
}
function replay(row){
  const s=gate(row.options);
  for(const [t,key,value,dy] of row.inputs){
    s.step(t-s.ticks);assert.equal(s.ticks,t);
    if(key==='pointer')s.turn(value,dy);
    else if(value)s.down(key);else s.up(key);
  }
  s.step(row.ticks-s.ticks);
  assert.equal(s.a.end,'debt');assert.equal(s.p.hp,row.hp);
  assert.equal(s.a.stats.kills,5);assert.equal(s.shots,row.shots);
  assert.deepEqual(JSON.parse(JSON.stringify(s.a.records)),row.records);
  if(row.style==='defense')assert(row.records.some(r=>r.kind==='contact'&&r.move==='riposte'));
  if(row.style==='mixed')assert(row.records.some(r=>r.kind==='interrupt'));
  if(row.style==='aggressive')assert(row.records.some(r=>r.kind==='start'&&r.move==='light3'));
  assert.equal(count(row.records,'pin'),1);
  console.log('PASS exact replay',row.style,row.options.difficulty);
}
if(process.argv[2]==='--replay')replay(JSON.parse(fs.readFileSync(process.argv[3],'utf8')));
else{
  const seed=+(process.argv[2]||90741);
  for(const difficulty of ['standard','story'])for(const style of ['defense','aggressive','mixed']){
    if(process.argv[3]&&style!==process.argv[3])continue;
    const r=run(style,{seed,difficulty});
    if(r.exit!=='debt'||style==='defense'&&!r.parries||style==='mixed'&&!count(r.records,'interrupt')){
      process.exitCode=1;continue;
    }
    replay(JSON.parse(JSON.stringify(r)));
  }
}
