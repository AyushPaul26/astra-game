'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../..');
const {start,v}=require('../combat/harness.cjs')(root,require('../baseline/expected.json').scripts,assert);
require('../../assets/animations/arun-study.js');
require('../../engine/motion.js');require('../../engine/shore.js');require('../../engine/port.js');
const base=path.join(root,'tmp/exchange-runs');fs.mkdirSync(base,{recursive:true});
const enter=AstraArena.prototype.enter;
let options;
AstraArena.prototype.enter=function(node,settings){
  if(!options)return enter.call(this,node,settings);
  const {id,authored,save}=options;
  this.snaps=[];this.records=[];
  this.hooks.combat=record=>this.records.push(record);
  return enter.call(this,AstraStory.nodes.lamp,settings,null,authored,true,{
    id,save,objective(){},caption(){},boundary:s=>this.snaps.push({...s,t:this.time}),
    finish:()=>{this.end='debt';this.active=false;}
  });
};
function gate({id='gateFight',difficulty='standard',seed=90741,authored=true,save=null,bufferMs,assist=true}={}){
  options={id,authored,save};
  try{return start(id,difficulty,{motion:true,aimAssist:assist,combatSeed:seed,combatBufferMs:bufferMs});}
  finally{options=null;}
}
const dump=(out,name,doc)=>fs.writeFileSync(path.join(out,name+'.json'),JSON.stringify(doc,null,2)+'\n');
module.exports={gate,start,v,base,dump,assert,fs,path};
