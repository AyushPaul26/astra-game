'use strict';
// Reuse the established inputs for both difficulties. The unchanged harness has
// no optional asset loader, so supply the same enter flag as the real app.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..');
const {start}=require('../combat/harness.cjs')(root,require('../baseline/expected.json').scripts,assert);
require('../../assets/animations/arun-study.js');
require('../../engine/motion.js');
require('../../engine/shore.js');
const out=path.join(root,'tmp/coast-runs');
fs.mkdirSync(out,{recursive:true});
const dest=fs.mkdtempSync(path.join(out,'test-'));
console.log(dest);
const enter=AstraArena.prototype.enter;
let coast=false;
AstraArena.prototype.enter=function(node,settings,...rest){
  if(!coast||!settings.greybox)return enter.call(this,node,settings,...rest);
  assert.equal(node.chapter,1);
  const result=enter.call(this,node,{...settings,greybox:false,coastalRoute:true},null,true,true);
  assert.equal(this.world.shore.tier,4);
  return result;
};
const play=()=>require('../action/chapter.cjs')({start,assert});
const before=play();
coast=true;
const after=play();
assert.deepEqual(after,before,'Input or outcomes changed');
const controls=start('lamp','standard',{greybox:true});
const a=controls.a,w=a.world;
assert(!a.markers[0].core.visible&&!a.markers[0].stand.visible);
assert.equal(w.shore.skiffs.length,6);
assert.equal(w.level.colliders.length,66);
const settings={...a.settings};
function load(id,dressed=true,greybox=false){
  enter.call(a,AstraStory.nodes[id],{...settings,greybox},null,true,dressed);
  assert.equal(!!w.shore,dressed&&!greybox&&AstraStory.nodes[id].chapter===1);
  assert.equal(w.scene.children.filter(o=>o.isPointLight&&o.name.startsWith('LGT_')).length,w.shore?4:0);
}
for(let i=0;i<3;i++){
  load('gateFight');load('lamp');load('lamp',true,true);
  load('lamp',false);assert(!w.level&&a.markers[0].core.visible);
  load('moor');load('lamp');
}
fs.writeFileSync(path.join(dest,'chapter.json'),JSON.stringify({before,after,switches:18},null,2));
console.log('PASS matched inputs, sound cues, ticks, kills, HP and results. 18 layout and chapter transitions.');
