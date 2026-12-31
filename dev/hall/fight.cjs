'use strict';
// CPU encounter harness. No rewrites of position, damage, speed or health.
const assert=require('node:assert/strict'),{test}=require('node:test'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../..');
const scripts=[...fs.readFileSync(path.join(root,'index.html'),'utf8').matchAll(/<script defer src="([^"]+)"/g)].map(m=>m[1]);
const {start}=require('../combat/harness.cjs')(root,scripts,assert);
test('A fresh duel presents three cords and no body damage on held, released bow shots',()=>{
  const s=start('duel');s.step(10);
  const e=s.a.foes[0];
  assert.equal(s.a.hall?.cords,3);
  for(let i=0;i<45&&s.a.active;i++){
    s.aim(e.pos);s.down('KeyL');s.step(22);s.up('KeyL');s.step(27);
  }
  assert(s.shots>1);assert.equal(e.hp,e.max);
  assert(!s.a.finished);assert.equal(s.a.hall.cords,3);
  assert(s.report().events.some(([, ,m])=>m.includes('deflected')));
});
test('Escort has one living unarmed witness and one hostile wave. Abandoning the stair fails',()=>{
  const s=start('escort');s.step(6);
  const a=s.a;
  assert(a.hall?.witness&&!a.foes.includes(a.hall.witness));
  assert.deepEqual(a.foes.map(e=>e.type),['ward','ward','archer']);
  s.down('KeyS');s.step(300);s.up('KeyS');
  assert(!a.finished&&a.hall.witness.pos.z>-21);
  assert.equal(a.wave,1);
});
for(const response of ['parry','backstep','repeat'])test('Close check against a repeated slash · '+response,()=>{
  const s=start('duel'),h=s.a.hall,e=h.captain;
  s.down('KeyW');s.step(49);s.up('KeyW');
  s.until(()=>h.phase==='open');s.press('KeyJ');
  s.until(()=>s.p.action.kind==='idle');s.press('KeyJ');
  s.until(()=>h.move==='check'&&h.phase==='wind');
  assert.equal(h.cords,2);
  const yaw=e.yaw;
  assert.match(h.advice(),/Butt strike/);
  for(let i=0;i<70;i++){
    if(response==='parry'&&h.phase==='wind'&&h.t>.91&&s.p.action.kind==='idle')s.down('KeyQ');
    if(response==='backstep'&&h.phase==='wind'&&h.t>.42)s.down('KeyS');
    if(s.p.pos.distanceTo(e.pos)>2.16)s.up('KeyS');
    if(response==='repeat'&&i%5===0)s.press('KeyJ');
    s.step();
    if(h.phase==='strike')assert.equal(e.yaw,yaw);
  }
  assert.equal(h.cords,2);
  assert.equal(s.p.hp,response==='repeat'?85:100);
  assert.equal(s.a.stats.parries,Number(response==='parry'));
  assert.equal(h.phase,response==='repeat'?'recover':'open');
});
test('Deflect, interrupt the drawn thrust, and lose a draw before release with explicit reasons',()=>{
  const s=start('duel'),h=s.a.hall;
  s.down('KeyL');s.until(()=>s.p.action.kind==='stun');s.up('KeyL');
  assert.equal(s.shots,0);
  s.until(()=>h.move==='thrust'&&h.phase==='wind');
  s.aim(h.captain.pos);s.down('KeyL');s.step(24);s.up('KeyL');s.step(12);
  assert.equal(h.phase,'recover');assert.equal(h.cords,3);
  assert.equal(s.shots,1);assert.equal(h.captain.hp,h.captain.max);
  const messages=s.report().events.map(row=>row[2]).join(' ');
  assert.match(messages,/before release/);assert.match(messages,/Thrust interrupted/);
});
test('An unused opening closes. Pausing cannot spend it or restart a held guard',()=>{
  const s=start('duel'),h=s.a.hall;
  s.until(()=>h.phase==='strike');s.down('KeyQ');s.until(()=>h.phase==='open');
  const t=h.elapsed;
  s.a.paused=true;s.step(60);s.up('KeyQ');s.a.paused=false;
  assert.equal(t,h.elapsed);assert.equal(s.p.action.kind,'idle');
  s.until(()=>h.phase==='recover');
  assert.equal(h.cords,3);assert.equal(s.p.hp,100);
});
test('The solid desk interrupts a waist-high blade line in both directions',()=>{
  const s=start('duel'),a=s.a;
  const l=Astra3D.v(0,0,-12),r=Astra3D.v(0,0,-14.74);
  assert(a.coverBetween(l,r)&&a.coverBetween(r,l));
  l.x=r.x=3.8;
  assert(!a.coverBetween(l,r));
});
for(const id of ['duel','escort'])test(id+' stationary five-of-thirty L and fresh Retry',()=>{
  const s=start(id),a=s.a;
  for(let i=0;a.active&&i<3000;i++){
    if(i%30===0)s.down('KeyL');
    if(i%30===5)s.up('KeyL');
    s.step();
  }
  assert(a.dead&&!a.finished&&!s.shots);
  const deadRun=a.hall;
  a.enter(AstraStory.nodes[id],a.settings);
  assert.notEqual(a.hall,deadRun);
  assert.equal(a.player.hp,100);assert.equal(a.stats.kills,0);
  assert.equal(a.foes.length,id==='escort'?3:1);
  if(id==='escort')assert.equal(a.hall.witness.pos.z,-12.48);
  else assert.equal(a.hall.cords,3);
});
for(const side of ['KeyA','KeyD'])test('Reach the back of the desk from '+side+' and draw Tomoe around it',()=>{
  const s=start('duel'),a=s.a,p=s.p.pos,e=a.hall.captain;
  function walk(k,n){
    s.down(k);
    for(let i=0;i<n;i++){
      s.step();
      assert(!a.world.space.overlaps(p)&&!a.world.space.overlaps(e.pos));
    }
    s.up(k);s.step(12);
  }
  walk(side,42);walk('KeyW',107);
  assert(Math.abs(p.x)>4&&p.z< -15);
  walk(side==='KeyA'?'KeyD':'KeyA',40);
  assert(a.coverBetween(p,e.pos));
  walk('KeyS',38);
  assert(p.z< -14.45&&p.z> -14.52&&Math.abs(p.x)<.3);
  assert.equal(s.p.hp,100);
  s.until(()=>s.p.hp<100,230);
  assert(e.pos.z< -14&&!a.coverBetween(e.pos,p));
});
