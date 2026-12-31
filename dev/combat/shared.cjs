'use strict';
// The shared combat controller and control presets. Node only, no rendering. Fixtures are
// labelled where they place an opponent or hand a blow straight to takeDamage.
const assert=require('node:assert/strict'),{test}=require('node:test'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../..');
const scripts=[...fs.readFileSync(path.join(root,'index.html'),'utf8').matchAll(/<script defer src="([^"]+)"/g)].map(m=>m[1]);
const {start,v}=require('./harness.cjs')(root,scripts,assert);
const {moves,arsenal,PARRY,ASSIST}=Astra3D.combat;
const log=s=>{const rows=[];s.a.hooks.combat=r=>rows.push(r);return rows;};
// Fixture: one opponent in front of the player, everyone else removed.
function face(s,type,range){
  const a=s.a,p=s.p,fwd=v(-Math.sin(p.yaw),0,-Math.cos(p.yaw));
  for(const e of a.foes)e.hp=0;
  a.foes.length=0;a.nextWave=0;
  const e=a.spawn(type,p.pos.x+fwd.x*range,p.pos.z+fwd.z*range,true);
  e.ready=0;return e;
}
const RUNS=Object.entries(AstraStory.nodes).filter(([,n])=>n.type==='run');
test('Every playable part uses the one controller',()=>{
  assert.equal(RUNS.length,15);
  for(const [id] of RUNS){
    const s=start(id);assert(s.a.combat instanceof Astra3D.combat.Controller,id);
    assert.equal(s.a.combat.bufferTicks,9,'150 ms at 60 Hz');
    assert(arsenal[s.a.kit],id+' '+s.a.kit);s.a.clear();
  }
});
test('Each attack runs windup, active, recovery and an open cancel window in order',()=>{
  for(const kit of Object.values(arsenal))for(const id of [...kit.light,kit.heavy,kit.riposte]){
    const m=moves[id],[open,close]=m.active;
    assert(open>0&&close>open&&m.end>close,id);
    for(const [k,at] of Object.entries(m.cancel))assert(at>=open&&at<m.end,id+' '+k);
    assert(m.sounds.length&&m.damage>0,id);
  }
  for(const id of ['burningPier','stairs','tokens']){
    const s=start(id);s.press('KeyJ');
    const seen=[];
    for(let i=0;i<60&&s.p.action.kind==='melee';i++){const x=s.a.combat.stage();if(seen.at(-1)!==x)seen.push(x);s.step();}
    assert.deepEqual(seen.filter(x=>x!=='recovery'),['windup','active','cancel'],id+' '+seen);s.a.clear();
  }
});
for(const difficulty of ['standard','story'])for(const timingAssist of [false,true])
  test('Parry then counter against live swings · '+difficulty+(timingAssist?' · longer window':''),()=>{
    for(const [id,type] of [['gateFight','shade'],['burningPier','runner'],['paperGuard','paper'],['escort','ward'],['stairs','ward']]){
      const s=start(id,difficulty,{timingAssist}),rows=log(s);
      const e=face(s,type,id==='paperGuard'?1.5:1.7),name=id+'/'+type;
      s.until(()=>e.mode==='wind');s.aim(e.pos);
      assert(Math.abs(s.a.combat.parryTime-(PARRY[difficulty]+(timingAssist?ASSIST:0)))<1e-9);
      s.until(()=>e.mode==='strike',200);
      s.down('KeyQ');s.until(()=>s.a.stats.parries===1||s.p.hp<100,60);s.up('KeyQ');
      assert.equal(s.a.stats.parries,1,name+' parry');assert.equal(s.p.hp,100,name);
      assert(rows.some(r=>r.kind==='glint'&&r.answer==='deflect'),name+' warning');
      const hp=e.hp;
      s.press('KeyJ');s.step(1);
      s.until(()=>rows.some(r=>r.kind==='start'),30);
      assert.equal(rows.find(r=>r.kind==='start').move,arsenal[s.a.kit].riposte,name);
      s.step(50);assert(e.hp<hp,name+' counter lands, hp '+e.hp+' at '+e.pos.distanceTo(s.p.pos).toFixed(2));
      s.a.clear();
    }
  });
test('Longer deflect setting widens the window by exactly 120 ms in every chapter',()=>{
  for(const id of ['duel','rescueCrews','tokens','oniFight'])for(const timingAssist of [false,true]){
    const s=start(id,'standard',{timingAssist});
    s.down('KeyQ');s.step(17); // .283 s: past .235, inside .355
    // Fixture: the blow is handed to the damage rule directly.
    s.a.takeDamage(10,{pos:s.p.pos.clone().add(v(-Math.sin(s.p.yaw)*2,0,-Math.cos(s.p.yaw)*2)),impulse:v()},'melee');
    assert.equal(s.a.stats.parries,Number(timingAssist),id);s.a.clear();
  }
});
test('Tomoe: a deflect opens the cord and the counter cuts it',()=>{
  const s=start('duel'),h=s.a.hall,rows=log(s);
  s.until(()=>h.phase==='wind',400);s.until(()=>h.phase==='strike',200);
  s.down('KeyQ');s.until(()=>h.phase==='open',60);s.up('KeyQ');
  assert(s.a.halo.material.opacity>=0);s.step(1);
  assert(s.a.halo.material.opacity>.5,'open cord is highlighted');
  s.aim(h.captain.pos);
  if(s.p.pos.distanceTo(h.captain.pos)>2.4){s.down('KeyW');s.until(()=>s.p.pos.distanceTo(h.captain.pos)<2.3,40);s.up('KeyW');}
  s.press('KeyJ');s.step(40);
  assert.equal(rows.find(r=>r.kind==='start').move,'riposte');
  assert.equal(h.cords,2);
});
test('Kurogane: a held guard fails, a timed guard turns the surge and holds the clasp open',()=>{
  for(const timed of [true,false]){
    const s=start('oniFight'),a=s.a;
    s.until(()=>s.slams===1,400);
    const wave=a.effects.find(e=>e.damage),until=a.opening.until;
    if(!timed)s.down('KeyQ');
    const speed=wave.radius/wave.time;
    s.aim(a.foes[0].pos);
    s.until(()=>{const r=wave.radius*(1-wave.ttl/wave.time);return s.p.pos.distanceTo(wave.mesh.position)-r<speed*.12;},200);
    if(timed)s.down('KeyQ');
    s.step(20);s.up('KeyQ');
    assert.equal(a.stats.parries,Number(timed));assert.equal(s.p.hp===100,timed);
    if(timed)assert(a.opening.until>until+.7);
    assert.equal(a.foes[0].hp,a.foes[0].max);
  }
});
test('Hit stop stays short on lights and 45 to 65 ms on every heavy, deflect, cord and clasp',()=>{
  const s=start('gateFight'),stops=[];
  const e=face(s,'ward',1.6);e.hp=e.max=900;
  for(const move of ['light1','light3','heavy','riposte','pole3','poleHeavy','poleRiposte']){
    s.a.hitStop=0;e.mode='seek';
    s.a.damageEnemy(e,10,true,null,{move:moves[move],struck:new Set()});stops.push([move,s.a.hitStop]);
  }
  for(const dmg of [54,82]){s.a.hitStop=0;s.a.damageEnemy(e,dmg,true,null,'ring');stops.push(['ring'+dmg,s.a.hitStop]);}
  for(const [move,t] of stops)assert(move==='light1'?t<.03:t>=.045&&t<=.065,move+' '+t);
  const o=start('rescueTower');o.a.finishMarker(o.a.markers[0]);assert(o.a.hitStop>=.045&&o.a.hitStop<=.065);
  // The world all but stops, then continues.
  const before=o.a.time;o.step(3);assert(o.a.time-before<.01);o.step(6);assert(o.a.time-before>.05);
});
test('Reduced Motion keeps every warning but never moves the camera',()=>{
  const s=start('gateFight','standard',{motion:true}),w=s.a.world;
  assert(w.reduced);w.impact(1,0,2);assert.equal(w.kickVelocity.length(),0);
  const e=face(s,'shade',1.6);s.until(()=>e.glinted,200);
  assert(s.a.effects.some(f=>f.type==='flare'));
});
test('Warnings can be turned off, the cue sound stays',()=>{
  const s=start('gateFight','standard',{threatRings:false}),e=face(s,'shade',1.6);
  s.until(()=>e.glinted,200);assert(!s.a.effects.some(f=>f.type==='flare'));
  assert(s.report().events.some(r=>r[2]==='glint'));
});
test('Arrows and the slam warn with the shape that means move',()=>{
  const s=start('oniFight'),rows=log(s);s.until(()=>s.slams===1,400);
  assert.equal(rows.find(r=>r.kind==='glint').answer,'evade');
  const g=start('gateFight'),r2=log(g),e=face(g,'archer',6);g.aim(e.pos);
  g.until(()=>e.glinted,300);assert.equal(r2.find(r=>r.kind==='glint').answer,'evade');
});
test('Weapons differ: the naginata reaches further, sweeps wider and thrusts longer',()=>{
  assert(arsenal.naginata.reach>arsenal.sword.reach);
  assert(moves.poleHeavy.wide>0&&!moves.heavy.wide);
  assert(moves.pole3.travel>2*moves.light3.travel);
  assert(moves.light1.end<moves.pole1.end&&moves.heavy.end<moves.poleHeavy.end);
  // Fixture: two guards either side. One heavy sweep catches both.
  const s=start('stairs'),a=s.a,e=face(s,'ward',2),p=s.p.pos;
  const f=a.spawn('ward',p.x+1.75,p.z-1.1,true);
  for(const x of [e,f]){x.ready=9;x.stagger=9;}
  s.press('KeyK');s.step(60);
  assert(e.hp<e.max&&f.hp<f.max,[e.hp,f.hp]+'');
});
// Market hooks, as in the ring checks.
function market(id='tokens'){
  const sounds=[],rows=[],a=new AstraArena(null,{sound:k=>sounds.push(k),combat:r=>rows.push(r)});a.draw=()=>{};
  a.enter(AstraStory.nodes[id],{quality:'performance',difficulty:'standard'},null,false,false,null,{id,objective(){},boundary(){},panel(){}});
  return {a,rows,sounds,tick(n=1){for(let i=0;i<n;i++)a.tick(1/60,true);},tap(k){a.input(k,true);a.input(k,false);}};
}
test('An exact catch throws straight back out, an early press does not',()=>{
  for(const exact of [true,false]){
    const s=market(),m=s.a.market;s.tap('KeyJ');
    while(!m.ring)s.tick();
    if(!exact){s.tick(2);s.tap('KeyJ');}
    for(let i=0;m.ring&&i<240;i++){
      const r=m.ring;
      if(exact&&r.returning&&m.reachAt==null&&r.pos.distanceTo(m.hand())<19*.1)s.tap('KeyJ');
      if(r!==m.ring)break;
      s.tick();
      if(s.rows.some(x=>x.kind==='catch'))break;
    }
    s.tick(30);
    const caught=s.rows.filter(x=>x.kind==='start'&&x.move==='ringCaught').length;
    assert.equal(caught,Number(exact));assert.equal(s.rows.some(x=>x.kind==='catch'),exact);s.a.clear();
  }
});
test('A press within 150 ms of the cancel is kept, an earlier one is dropped, in every weapon',()=>{
  for(const id of ['burningPier','stairs'])for(const early of [8,12]){
    const s=start(id),rows=log(s);s.press('KeyJ');
    const at=Math.round(s.p.action.move.cancel.melee*60);
    s.step(at-early);s.press('KeyJ');s.step(14);
    assert.equal(rows.filter(r=>r.kind==='start').length,early===8?2:1,id+' '+early);
  }
});
test('Mouse look: small movements keep the lock, a flick moves it to the next opponent',()=>{
  const s=start('gateFight','standard',{scheme:'action'});s.step(60);
  s.press('KeyX');assert(s.a.lock);
  const first=s.a.lockedEnemy;
  for(let i=0;i<20;i++){s.turn(i%2?4:-4,1);s.step();}
  assert(s.a.lock&&s.a.lockedEnemy===first);
  s.step(14);for(let i=0;i<4;i++){s.turn(45);s.step();}
  const right=s.a.lockedEnemy;
  if(right===first){s.step(14);for(let i=0;i<4;i++){s.turn(-45);s.step();}}
  assert(s.a.lock&&s.a.lockedEnemy!==first);
  const old=start('gateFight');old.step(60);old.press('KeyF');old.turn(4);assert(!old.a.lock,'Classic keeps its rule');
});
// Physical controls and the saved choice.
global.window.addEventListener??=()=>{};
const map=(prefs={})=>new AstraActions(prefs,{changed(){}});
test('Classic is the exact original layout and stays the default for old profiles',()=>{
  const m=map().map;
  assert.deepEqual(m.keys,{forward:'KeyW',left:'KeyA',back:'KeyS',right:'KeyD',walk:'KeyZ',strike:'KeyJ',heavy:'KeyK',guard:'KeyQ',
    bow:'KeyL',dodge:'ShiftLeft',jump:'Space',use:'KeyE',lock:'KeyF',cycle:'KeyX',shoulder:'KeyC',astra:'KeyR',skip:'KeyN',capture:'KeyM',
    lookLeft:'BracketLeft',lookRight:'BracketRight',lookUp:'Equal',lookDown:'Minus'});
  assert.deepEqual([m.mouse.strike,m.mouse.lock,m.mouse.bow],[0,1,null]);
  assert.match(map().bind('mouse','bow',2),/reserved/);
});
test('Action layout, its prompts and switching back',()=>{
  const prefs={scheme:'action'},c=map(prefs),{keys,mouse}=c.map;
  assert.deepEqual([keys.heavy,keys.use,keys.guard,keys.dodge,keys.jump,keys.cycle,keys.astra],['KeyE','KeyF','KeyQ','ShiftLeft','Space','Tab','KeyR']);
  assert.deepEqual([mouse.strike,mouse.bow,mouse.lock],[0,2,1]);
  assert.equal(new Set(Object.values(keys)).size,Object.keys(keys).length);
  assert.equal(c.prompt('J  Combo · K  Heavy · E  Use'),'LMB  Combo · E  Heavy · F  Use');
  assert.equal(c.prompt('Hold L  ·  Drag to aim at the gold ring'),'Hold RMB  ·  Move the mouse to aim at the gold ring');
  assert.equal(c.bind('keys','heavy','KeyH'),'');
  c.use('classic');assert.equal(prefs.scheme,'classic');assert.equal(c.map.keys.heavy,'KeyK');assert.equal(c.label('strike'),'J');
});
test('The layout survives saving. Old profiles stay valid, keep custom keys and gain no layout',()=>{
  const open=raw=>{const s=new Map(raw);return AstraSave.open({storage:{getItem:k=>s.get(k)??null,setItem:(k,x)=>s.set(k,x),removeItem:k=>s.delete(k)}});};
  const fresh=open(),doc=fresh.load();assert.equal(fresh.stored,false);assert.equal(doc.settings.scheme,undefined);
  doc.settings.scheme='action';map(doc.settings).bind('mouse','heavy',3);
  assert(fresh.commit(doc),fresh.warning);
  const back=fresh.parseImport(fresh.exportText(doc));
  assert.equal(back.settings.scheme,'action');assert.equal(back.settings.bindings.mouse.bow,2);assert.equal(back.settings.bindings.mouse.heavy,3);
  const old=open(),o=old.load();const c=map(o.settings);c.bind('keys','guard','KeyH');assert(old.commit(o),old.warning);
  const text=old.exportText(o),again=old.parseImport(text);
  assert.equal(again.settings.scheme,undefined);assert.equal(map(again.settings).map.keys.guard,'KeyH');assert.equal(map(again.settings).map.keys.heavy,'KeyK');
});
test('Fire burns without freezing the player or cancelling a stroke',()=>{
  const s=start('rescueCrews'),{a,p}=s;for(const e of a.foes)e.hp=0;
  s.step(5);s.press('KeyJ');s.step(4);assert.equal(p.action.kind,'melee');
  const hp=p.hp;a.takeDamage(7,null,'hazard');
  assert.equal(p.hp,hp-7);assert.equal(p.action.kind,'melee');
  p.inv=0;a.takeDamage(9,{pos:p.pos.clone().add(v(0,0,-1)),type:'shade'},'melee');assert.equal(p.action.kind,'stun');
});
