'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),root=path.resolve(__dirname,'../..');
const scripts=[...fs.readFileSync(path.join(root,'index.html'),'utf8').matchAll(/<script defer src="([^"]+)"/g)].map(m=>m[1]);
require('../combat/harness.cjs')(root,scripts,assert);
function runtime(id){
  const sounds=[];
  const a=new AstraArena(null,{sound:k=>sounds.push(k)});
  a.draw=()=>{};
  a.enter(AstraStory.nodes[id],{quality:'performance',difficulty:'standard'},null,false,false,null,
    {id,objective(){},boundary(){},panel(){}});
  function tick(n=1){for(let i=0;i<n;i++)a.tick(1/60,true);}
  function aim(x,z){
    const p=a.player.pos;
    const angle=a.yaw-Math.atan2(p.x-x,p.z-z);
    a.pointer(Math.atan2(Math.sin(angle),Math.cos(angle))/.006,0);
  }
  function tap(k){a.input(k,true);a.input(k,false);}
  return {a,tick,aim,tap,sounds};
}
function shot(s,walk=()=>{}){
  const {a,tick,tap}=s,m=a.market;
  tap('KeyJ');
  let blocked=0,frames=0,first=false,max=0;
  for(let t=0;t<160;t++){
    walk(t);
    const ring=m.ring,last=ring?.pos.clone();
    tick();
    if(ring){
      const travel=last.distanceTo(ring.pos);
      assert(travel<.35,'no jump across cover '+travel);
      assert(m.block(last,ring.pos)>1,'intersects cover at '+t+' '+last.toArray()+' → '+ring.pos.toArray());
      if(ring.returning&&m.block(last,m.hand())<=1)blocked++;
      frames++;
      max=Math.max(max,ring.pos.distanceTo(m.hand()));
      if(!m.ring){
        assert(ring.pos.distanceTo(m.hand())<.05);
        assert.equal(a.arrows.length,0);
        assert(a.player.model.stageRig.tools.ring.visible);
        return {frames,blocked,max};
      }
    }
    if(m.ring&&!first){
      first=true;
      assert(!a.player.model.stageRig.tools.ring.visible);
      assert(m.ring.pos.distanceTo(m.hand())<.3,'launch at socket');
    }
  }
  throw new Error('ring did not return');
}
test('A thrown ring strikes the closed shutter and returns to the brass grip',t=>{
  const s=runtime('paperGuard');
  const result=shot(s);
  t.diagnostic(JSON.stringify(result));
  assert(s.sounds.includes('wood'));
  assert(!s.a.smokeOpen);
  s.a.clear();
});
test('The safe stops the throw before it crosses the metal door',t=>{
  const s=runtime('tokens');
  s.aim(-4.7,-10.8);s.tick(8);
  const r=shot(s);
  t.diagnostic(JSON.stringify(r));assert(s.sounds.includes('wood')&&r.max<5);
  s.a.clear();
});
test('Mira moves behind the jamb while the ring is outside and receives it around cover',t=>{
  const s=runtime('tokens');
  s.aim(0,5);s.a.input('KeyW',true);s.tick(74);s.a.input('KeyW',false);s.tick(18);
  const r=shot(s,i=>{
    if(i===10)s.a.input('KeyD',true);
    if(i===61)s.a.input('KeyD',false);
  });
  t.diagnostic(JSON.stringify(r));
  assert(r.blocked>0,'direct catch path must be obstructed');
  s.a.clear();
});
