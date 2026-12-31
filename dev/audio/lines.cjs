'use strict';
// Always derive spoken text from the shipped captions. Preserve indices across cue-only lines.
const fs=require("node:fs"),vm=require("node:vm"), assert=require("node:assert/strict");
const path=require("node:path");
const read=n=>fs.readFileSync(path.join(__dirname,"../../engine",n+".js"),"utf8");
const scope={window:{}};vm.runInNewContext(read("story"),scope);
const nodes=scope.window.AstraStory.nodes,scenes=Object.entries(nodes).filter(([id,n])=>n.type==="scene");
const story=[],port=[],market=[],summit=[];
function add(list,group,i,speaker,source){
 const text=source.replace(/\[[^\]]*\]/g,"").trim().replace(/\s+/g," ");
 if(!text)return;
 list.push({id:group+"-"+String(i).padStart(2,"0"),speaker,text,count:[...text].length});
}
for(const [id,node] of scenes)node.lines.forEach(([who,t],i)=>add(story,id,i,who,t));
for(const [,who,t] of read("port").matchAll(/this\.line\('([^']+)','([^']+)'/g)){
 if(!port.some(r=>r.speaker===who&&r.text===t))add(port,"port",port.length,who,t);
}
const source=read("market");
const array=(src,name)=>vm.runInNewContext(src.match(new RegExp("const "+name+"=(\\[[\\s\\S]*?\\]);"))[1],{});
array(source,"people").forEach(({title,words},i)=>add(market,"market-witness",i,title,words));
array(source,"deals").forEach((t,i)=>add(market,"market-offer",i,"Fishmonger",t));
for(const [,t] of source.matchAll(/'Mira \u00b7 ([^']+)'/g))add(market,"market-mira",market.filter(l=>l.id.startsWith("market-mira-")).length,"Mira",t);
vm.runInNewContext(source.match(/beat\.line=(\[.*\])\[n\]/)[1],{}).forEach((t,i)=>add(market,"market-seal",i,"Mira",t));
array(read("summit"),"voices").forEach(([who,t],i)=>add(summit,"summit",i,who,t));
const tide=[];
array(read("tide"),"sequences").forEach(([who,t],i)=>add(tide,"tide",i,who,t));
const all=[...story,...port,...market,...tide,...summit];

const files=new Map();
for (const row of all) {
  const key=JSON.stringify([row.speaker,row.text]);
  if(!files.has(key))files.set(key,row.id);
  row.clip=files.get(key);
  row.textHash=require('node:crypto').createHash('sha256').update(row.text).digest('hex');
}
assert.equal(new Set(all.map(row=>row.id)).size,all.length);
module.exports=all;
if(require.main===module)process.stdout.write(JSON.stringify(all,null,2)+'\n');
