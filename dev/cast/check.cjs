'use strict';
// Phase 3 checks: figures, finishing pass, loose cloth and the optional .glb loader. No WebGL.
const assert=require('node:assert/strict'),{test}=require('node:test');
const {start,v}=require('../combat/harness.cjs')(
  require('node:path').resolve(__dirname,'../..'),require('../baseline/expected.json').scripts,assert);
const A=Astra3D,names=['Arun','Mira','Nao','tomoe','oni','aunt','child','deckhand','shade','archer','ward','runner','paper'];
const kits={tomoe:'naginata',oni:'oni',archer:'bow',Mira:'ring'};

test('Every figure is finite, fully labelled and weighted, in every area',t=>{
  const sizes={};
  for(const part of ['moor','tokens','duel','astra','flame']){
    const run=start(part);
    for(const name of names){
      const m=A.fighter(run.a.world,name,kits[name]||'sword'),g=m.stageRig.actor.geometry,n=g.attributes.position.count;
      for(const key of ['position','normal','color','finish','skinWeight']){
        assert.equal(g.attributes[key].count,n);
        for(const x of g.attributes[key].array)assert.ok(Number.isFinite(x),name+' '+key);
      }
      for(const x of g.attributes.finish.array)assert.ok(Number.isInteger(x)&&x>=0&&x<=5);
      sizes[name]=Math.max(sizes[name]||0,g.index.count/3);
      assert.ok(g.index.count/3<60000,name+' is too heavy');
    }
    run.a.clear();
  }
  t.diagnostic(JSON.stringify(sizes));
});

test('The finishing pass changes only what is drawn: poses, blade and position return exactly',()=>{
  const {a,p}=start('rescueTower'),w=a.world;
  const foe={model:A.fighter(w,'shade','sword'),kit:'sword'},actors=[p.model,foe.model];
  foe.model.root.position.copy(p.pos).add(v(2,0,-2));
  let moved=0;
  for(let i=0;i<120;i++){
    p.pos.x+=.03;
    for(const [k,m] of actors.entries())m.pose({time:i/60,phase:i%60<30?'idle':i%60<45?'wind':'strike',drive:(i%15)/15,speed:i<80?4:0,weapon:k?foe.kit:a.kit,life:1,threat:k?'shade':undefined});
    const before=actors.map(m=>[m.sample(1).toArray(),m.stageRig.head.quaternion.toArray(),m.stageRig.hips.position.y]);
    w.time+=1/60;A.cast.tick(w);
    if(p.model.stageRig.head.quaternion.toArray().some((x,k)=>Math.abs(x-before[0][1][k])>.02))moved++;
    A.cast.rest(w);
    actors.forEach((m,k)=>{
      m.root.updateMatrixWorld(true);
      assert.deepEqual([m.sample(1).toArray(),m.stageRig.head.quaternion.toArray(),m.stageRig.hips.position.y],before[k]);
    });
  }
  assert.ok(moved>20,'the layer should be visible');
  a.clear();
});

test('Loose silk hangs, trails, stays whole and never passes the floor, even after a jump across the map',()=>{
  const {a,p}=start('moor'),w=a.world,person=p.model.person,strip=person.cloth[0];
  assert.equal(person.cloth.length,2);
  let trail=0;
  for(let i=0;i<360;i++){
    if(i>60&&i<200)p.pos.z-=.09;
    if(i===250)p.pos.x+=9;
    p.model.pose({time:i/60,speed:i>60&&i<200?5.4:0,life:1,weapon:a.kit});
    p.model.root.updateMatrixWorld(true);w.time+=i%40===0?.09:1/60;A.cast.tick(w);
    const chain=strip.points[0];
    for(let j=0;j<chain.length;j++){
      const o=chain[j].p;assert.ok(Number.isFinite(o.x+o.y+o.z));
      assert.ok(o.y>=p.pos.y-.001,'below the floor');
      if(j)assert.ok(o.distanceTo(chain[j-1].p)<.98/9*1.7,'torn at '+i+' '+j);
    }
    if(i===190)trail=chain.at(-1).p.z-chain[0].p.z;
    A.cast.rest(w);
  }
  assert.ok(trail>.25,'it should stream behind a run: '+trail);
  a.clear();
});

test('Only Mira carries the spirit look, and it answers a reaching hand',()=>{
  const {a}=start('gateFight'),w=a.world;
  const mira=A.fighter(w,'Mira','ring'),arun=A.fighter(w,'Arun','sword');
  assert.ok(mira.person.spirit&&mira.person.motes&&!arun.person.spirit);
  const settle=()=>{for(let i=0;i<60;i++){w.time+=1/60;for(const m of [mira,arun]){m.pose({time:w.time,speed:0,life:1});m.root.updateMatrixWorld(true);}A.cast.tick(w);A.cast.rest(w);}return mira.person.spirit.reach.value;};
  mira.root.position.set(40,0,40);arun.root.position.set(46,0,40);
  assert.ok(settle()<.01);
  arun.root.position.set(40.3,0,40);
  assert.ok(settle()>.4);
  a.clear();
});

test('Clip weights cross-fade over 0.12 s without a jump',()=>{
  const bone=new THREE.Bone();bone.name='b';
  const clip=id=>new THREE.AnimationClip(id,1,[new THREE.QuaternionKeyframeTrack('b.quaternion',[0,1],[0,0,0,1,0,0,0,1])]);
  const m=new A.animate.ClipMixer(bone,new Map([['idle',clip('idle')],['run',clip('run')]]));
  for(let i=0;i<30;i++)m.update(1/60,'idle');
  let last=m.actions.get('run').weight,ticks=0;
  while(m.actions.get('run').weight<1){m.update(1/60,'run');const now=m.actions.get('run').weight;assert.ok(now-last<.15);last=now;assert.ok(++ticks<10);}
  assert.ok(ticks>=7);assert.equal(m.actions.get('idle').weight,0);
});

test('Without files the loader does nothing, and unusable files are refused by name',async()=>{
  assert.equal(await A.characters.preload(),false);
  const {a}=start('moor');
  assert.equal(A.characters.dress(a.world,'Arun',a.player.model.person),null);
  a.clear();
  const loader=new A.CharacterAssetLoader();
  await assert.rejects(loader.parse(new TextEncoder().encode('this is only a line of text').buffer),/not a \.glb/);
  const scene=new THREE.Group();scene.add(new THREE.Mesh(new THREE.BoxGeometry()));
  assert.throws(()=>loader.study({scene,animations:[]}),/no skinned mesh/);
});
