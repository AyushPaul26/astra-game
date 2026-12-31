'use strict';
// Rig samples and one real guard input. No renderer, save data or story credits.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../..');
const scripts=[...fs.readFileSync(path.join(root,'index.html'),'utf8').matchAll(/<script defer src="([^"]+)"/g)].map(m=>m[1]);
const {start,v}=require('../combat/harness.cjs')(root,scripts,assert);
function cast(stage='bell'){
  const world={stage,dynamic:new THREE.Group()};
  return (name='oni',kit='oni')=>Astra3D.fighter(world,name,kit);
}
const miss=m=>Math.max(m.palm(1).distanceTo(m.clubPoint(0)),m.palm(0).distanceTo(m.clubPoint(.59/2.76)));
const round=x=>+x.toFixed(4);
const coords=p=>p.toArray().map(round);
const close=(x,y,epsilon=.001)=>assert.ok(Math.abs(x-y)<epsilon,x+' differs from '+y);

test('Kurogane has his own fitted geometry, independent club, skeleton and retired poses',t=>{
  const make=cast('river'),k=make(),other=make(),rig=k.stageRig,g=rig.actor.geometry;
  assert.equal(g,other.stageRig.actor.geometry);
  assert.notEqual(rig.actor.skeleton,other.stageRig.actor.skeleton);
  assert.notEqual(rig.tools.oni,other.stageRig.tools.oni);
  k.perform('idle',1,0);
  const fixed=k.clubHead();
  other.perform('lift',1,0);
  assert.deepEqual(coords(k.clubHead()),coords(fixed));
  assert.ok(fixed.y<.15&&other.clubHead().y>5.5);
  k.perform('drop',1,1);
  close(k.clubHead().y,.244);
  close(k.clubPoint(0).y,k.clubHead().y);
  k.perform('sit',1,2);
  assert.equal(rig.tools.oni.visible,false);
  k.pose({time:3});
  assert.equal(rig.tools.oni.visible,true);
  assert.ok(miss(k)<.001);
  t.diagnostic(JSON.stringify({vertices:g.attributes.position.count,triangles:g.index.count/3,
    materials:g.groups.length,fittedBufferBytes:g.index.array.byteLength+
      Object.values(g.attributes).reduce((s,a)=>s+a.array.byteLength,0)}));
});

test('Lift, contact and recovery keep both grips and both boots planted under translation and yaw',t=>{
  const m=cast()();
  m.root.position.set(-2,1.2,3);m.root.rotation.y=-1.27;
  let handError=0,soleError=0,apex=0;
  const feet=[];
  const samples=[];
  for(const phase of ['wind','strike'])for(let i=0;i<=60;i++){
    m.pose({phase,drive:i/60,time:(phase==='strike'?1:0)+i/60});
    handError=Math.max(handError,miss(m));
    for(const [j,f] of m.stageRig.foot.entries()){
      f.updateWorldMatrix(true,false);
      const p=f.localToWorld(v(0,-.064,-.045));
      if(!feet[j])feet[j]=p.clone();
      soleError=Math.max(soleError,p.distanceTo(feet[j]),Math.abs(p.y-m.root.position.y));
    }
    const tip=m.root.worldToLocal(m.clubHead());
    apex=Math.max(apex,tip.y);
    if(i%30===0)samples.push([phase,i,coords(tip)]);
    if((phase==='strike'&&i===0)||(phase==='wind'&&i===60)){
      const origin=m.root.worldToLocal(m.slamPoint());
      close(origin.x,tip.x);close(origin.z,tip.z,.005);
      close(origin.y,0);
      // The cap centre sits above the contact patch by its projected radius.
      close(tip.y,.234*Math.cos(.726),.007);
    }
  }
  t.diagnostic(JSON.stringify({samples,apex:round(apex),maxGripError:round(handError),maxSoleError:round(soleError)}));
  assert.ok(handError<.001&&soleError<.001&&apex>5.5);
});

test('The first active wave originates at the club on the contact tick in both profiles',t=>{
  for(const difficulty of ['standard','story']){
    const run=start('oniFight',difficulty),e=run.a.foes.find(f=>f.type==='oni'),m=e.model;
    let apex=0;
    while(run.slams===0&&run.ticks<220){
      run.step();
      apex=Math.max(apex,m.clubHead().y);
    }
    assert.equal(run.slams,1);
    const effect=run.a.effects.find(x=>x.type==='shock'&&x.source===e&&x.damage);
    assert.ok(effect&&apex>5.5);
    const hit=m.clubHead(),wave=effect.mesh.position;
    assert.ok(Math.hypot(hit.x-wave.x,hit.z-wave.z)<.005);
    close(hit.y-e.pos.y,.17,.005);
    t.diagnostic(JSON.stringify({difficulty,tick:run.ticks,contact:coords(hit),wave:coords(wave)}));
  }
});

test('Silence uses one rigid club. All four hands stay on it through the joint blow',t=>{
  const make=cast(),k=make(),a=make('Arun','sword');
  a.root.position.set(.42,.39,-.84);a.root.rotation.y=1.75;
  let error=0;
  for(let i=0;i<=90;i++){
    k.perform('smash',i/90,i/60);a.perform('smash',i/90,i/60);
    const p0=k.clubPoint(-.133),p1=k.clubPoint(-.053);
    a.grip(p0,p1);
    error=Math.max(error,miss(k),a.palm(0).distanceTo(p0),a.palm(1).distanceTo(p1));
  }
  t.diagnostic(JSON.stringify({samples:91,maxGripError:round(error),contact:coords(k.clubHead())}));
  assert.ok(error<.001);
  close(k.clubHead().y,1.79,.01);close(k.clubHead().z,-3.61,.01);
});

test('Story gestures open the striker, draw and lower the bow, then return control with equipped weapons',()=>{
  for(const stage of ['river','bell']){
    const make=cast(stage),a=make('Arun','naginata'),n=make('Nao','sword');
    n.perform('open',0,0);
    const initial=n.palm(1).distanceTo(n.palm(0));
    n.perform('open',1,1);
    assert.ok(n.palm(1).distanceTo(n.palm(0))>initial+.3);
    for(const [name,kit] of [['tomoe','naginata'],['child','sword'],['deckhand','sword'],['Mira','ring']]){
      const m=make(name,kit);
      for(const action of ['hold','talk','answer','nod','walk','knock']){
        m.perform(action,1,1);
        assert.equal(m.stageRig.tools[kit].visible,false);
        assert.ok(m.palm().toArray().every(Number.isFinite));
      }
    }
    const bow=a.stageRig.tools.bow;
    a.perform('draw',1,0);
    assert.equal(a.staff.visible,false);
    assert.equal(bow.visible,true);
    const raised=a.palm();
    a.perform('lowerBow',1,1);
    assert.ok(raised.y-a.palm().y>.25);
    a.pose({time:2});
    assert.equal(a.staff.visible,true);
    assert.equal(bow.visible,false);
  }
});

test('Emi’s aunt wears cloth, cups the shell and reaches out as she answers',()=>{
  const make=cast(),aunt=make('aunt','sword'),rig=aunt.stageRig;
  assert.notEqual(rig.actor.geometry,make('deckhand','sword').stageRig.actor.geometry);
  assert.ok(!rig.actor.geometry.groups.some(g=>g.materialIndex===1));
  for(const action of ['talk','answer']){
    aunt.perform(action,1,2);
    assert.equal(rig.tools.sword.visible,false);
    rig.chest.updateWorldMatrix(true,false);
    const shell=rig.chest.localToWorld(v(0,.059,-.302));
    assert.ok(aunt.palm(0).distanceTo(shell)<.05);
    assert.ok(aunt.palm(1).z<shell.z-.045);
  }
});

test('The real flame encounter keeps the bowl in Mira’s left hand and shelters it on guard',t=>{
  const run=start('flame'),m=run.p.model;
  const check=()=>{
    assert.equal(m.stageRig.tools.ring.visible,false);
    assert.ok(m.palm(0).distanceTo(run.a.summit.bowl.position)<.001);
    return m.palm(0).sub(run.p.pos);
  };
  run.step(38);
  const carry=check();
  run.down('KeyQ');run.step(38);
  const shelter=check(),shield=m.palm(1).sub(m.palm(0));
  assert.equal(run.p.action.kind,'guard');
  assert.ok(carry.x<-.5&&shelter.x-carry.x>.2);
  assert.ok(shield.y>.15&&shield.z<-.08&&Math.abs(shield.x)<.12);
  run.up('KeyQ');run.step(38);
  assert.ok(check().distanceTo(carry)<.03);
  t.diagnostic(JSON.stringify({carry:coords(carry),shelter:coords(shelter),shieldOffset:coords(shield)}));
});
