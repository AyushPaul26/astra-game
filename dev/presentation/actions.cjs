'use strict';
const assert=require('node:assert/strict');
global.window=global;
require('../../engine/controls.js');
const events=[],prefs={padDeadZone:.18},look=[];
const map=new AstraActions(prefs,{playing:()=>true,changed(){},edge:(...v)=>events.push(v),
  capture(){},look:(...v)=>look.push(v),menuButton:()=>false,lost(){map.clear();}});
function test(name,fn){events.length=0;map.clear();fn();console.log('PASS',name);}
const edges=()=>events.map(([id,down,cancel])=>[id,down,cancel]);
test('three devices share one attack',()=>{
  map.press('k','strike','keys',0);map.press('m','strike','keys',1);
  map.press('pad2','strike','pad',2);map.press('touch','strike','touch',3);
  for(const id of ['k','touch','pad2','m','m'])map.release(id,5);
  assert.deepEqual(edges(),[['KeyJ',true,false],['KeyJ',false,false]]);
});
test('cancelled touch cannot release an arrow',()=>{
  map.press('p','bow','touch',0);map.release('p',20,true);map.release('p',21);
  assert.deepEqual(edges()[1],['KeyL',false,true]);
});
test('toggle bow accepts a second distinct press, ignores repeats',()=>{
  prefs.bowToggle=true;
  for(let i=0;i<2;i++){map.press('k','bow','keys',0);map.press('k','bow','keys',2);map.release('k',10);}
  assert.deepEqual(edges(),[['KeyL',true,false],['KeyL',false,false]]);
});
test('stun ends a toggle without a shot',()=>{
  map.press('b','bow','keys',0);map.release('b',10);
  map.sync({keys:new Set(['KeyL']),pending:[],player:{action:{kind:'stun'}}});
  assert.deepEqual(edges()[1],['KeyL',false,true]);assert.equal(map.latched.size,0);
});
test('bindings reject conflicts and restore the saved map',()=>{
  assert.match(map.bind('keys','guard','KeyJ'),/Strike/);
  assert.match(map.bind('mouse','strike',2),/reserved/);
  assert.match(map.bind('pad','heavy',9),/reserved/);
  assert.equal(map.bind('keys','guard','KeyH'),'');
  assert.equal(map.bind('pad','strike',15),'');
  assert.equal(map.bind('mouse','strike',3),'');
  const loaded=new AstraActions(JSON.parse(JSON.stringify(prefs)),{});
  assert.equal(loaded.key('KeyH'),'guard');assert.equal(loaded.key('KeyQ'),null);
  assert.equal(loaded.owner('pad',15),'strike');assert.equal(loaded.owner('mouse',3),'strike');
  map.restore();
});
test('reconnect waits for neutral, dead zone, independent invert',()=>{
  const pad={connected:true,index:0,mapping:'standard',axes:[0,0,.12,0],buttons:[]};
  const poll=()=>map.poll(0,1/60,[pad]);
  pad.buttons[2]={pressed:true};poll();poll();assert.equal(events.length,0);
  pad.buttons=[];poll();assert.equal(look.length,0);
  pad.buttons[2]={pressed:true};poll();poll();assert.equal(events.length,1);
  map.poll(0,1/60,[]);poll();poll();assert.equal(events.length,1);
  pad.buttons=[];poll();prefs.invertY=true;pad.axes=[0,0,.3,.75];poll();
  assert(look[0][0]>0&&look[0][1]<0);
});
test('each prompt belongs to the active device',()=>{
  map.useDevice('pad');assert.equal(map.prompt('K to break or tap Q'),'Y to break or tap LB');
  map.useDevice('touch');assert.equal(map.prompt('R'),'Bell Resonance');
  map.useDevice('keys');assert.equal(map.prompt('Shift · W'),'Shift · W');
});
test('a cleared mouse slot can move to another action and survive reload',()=>{
  map.bind('mouse','strike',null);map.bind('mouse','guard',0);
  const loaded=new AstraActions(JSON.parse(JSON.stringify(prefs)),{});
  assert.equal(loaded.owner('mouse',0),'guard');assert.equal(loaded.map.mouse.strike,null);
});
test('keyboard look stops on release',()=>{
  look.length=0;map.press('k','lookRight','keys',1);map.keyboardLook(2,1/60);
  map.release('k',3);map.keyboardLook(4,1/60);
  assert.equal(look.length,1);assert(look[0][0]>0);assert.equal(events.length,0);
});
