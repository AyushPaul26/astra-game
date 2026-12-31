'use strict';
// Pure logic double. Chromium's own trusted events are covered in devices.py.
const assert=require('node:assert/strict');
const path=require('node:path');
const test=require('node:test');
const root=process.argv[2]?path.resolve(process.argv[2]):path.resolve(__dirname,'../..');
let observe;
global.window={addEventListener(name,fn,options){
  assert.equal(name,'keydown');
  assert(options.capture&&options.passive);
  observe=fn;
}};
require(path.join(root,'engine/controls.js'));
function mock(){
  const prefs={};
  const map=new window.AstraActions(prefs,{changed(){}});
  const press=(code,key,opts={})=>observe({code,key,isTrusted:true,...opts});
  return {map,press,prefs};
}
test('layout display is transient and keeps the same movement code',()=>{
  const {map,press,prefs}=mock();
  press('KeyW','z');
  press('KeyZ','w');
  assert.equal(map.key('KeyW'),'forward');
  assert.equal(map.prompt('W · Z'),'Z · W');
  assert.equal(map.label('forward','pad'),'Left stick');
  assert.equal(map.label('forward','touch'),'↑');
  assert.equal(map.bind('keys','forward','KeyZ').includes('already'),true);
  assert.deepEqual(prefs,{});
  press('KeyW','w');
  assert.equal(map.label('forward'),'W');
});
test('punctuation and user remaps remain physical, locale labels never enter the profile',()=>{
  const {map,press,prefs}=mock();
  assert.equal(map.bind('keys','guard','KeyH'),'');
  const saved=JSON.stringify(prefs);
  press('KeyH','р'); // Cyrillic small er
  press('BracketLeft','ü');
  assert.equal(map.prompt('Q'),'Р');
  assert.equal(map.key('KeyH'),'guard');
  assert.equal(map.label('guard','pad'),'LB');
  assert.equal(map.label('lookLeft'),'[');
  assert.equal(JSON.stringify(prefs),saved);
  assert.equal(new window.AstraActions(JSON.parse(saved),{}).label('guard'),'H');
});
test('composing, form, shortcut and untrusted events never relabel keys',()=>{
  const {map,press}=mock();
  for(const opts of [{target:{tagName:'INPUT'}},{target:{isContentEditable:true}},{ctrlKey:true},
      {metaKey:true},{altKey:true},{isComposing:true},{repeat:true},{isTrusted:false}])
    press('KeyW','z',opts);
  assert.equal(map.label('forward'),'W');
});
test('touch bow and shield hints use each button once, including toggle bow',()=>{
  const {map,prefs}=mock();
  const hint='L  Draw and release · R  Bell Resonance  ·  Shield';
  map.useDevice('touch');
  assert.equal(map.prompt(hint),'Bow · Draw and release · Resonate  ·  Shield');
  prefs.bowToggle=true;
  assert.equal(map.prompt(hint),'Bow · Tap again at Ready · Resonate  ·  Shield');
  assert.equal(map.prompt('R'),'Bell Resonance');
  map.useDevice('pad');
  assert.equal(map.prompt('L · R'),'LT · D-up');
  map.useDevice('keys');
  assert.equal(map.prompt('L · R'),'L · R');
});
