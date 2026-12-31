'use strict';
// Only refresh the shipped audio and the drop-in index, never accept unrelated asset changes.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'../..'), file=path.join(root,'dev/beta/runtime.json');
const list=JSON.parse(fs.readFileSync(file));
const hash=name=>crypto.createHash('sha256').update(fs.readFileSync(path.join(root,name))).digest('hex');
globalThis.window=globalThis;
require(path.join(root,'assets/drop-in.js'));
for(const name of Object.keys(list)){
  if(/^assets\/audio\/(music|voice)\//.test(name))delete list[name];
  else if(name==='assets/drop-in.js'||/^engine\/(audio|drop-in|music|app|save|port|market|summit|tide)\.js$/.test(name))
    list[name]=hash(name);
}
for(const kind of ['music','voice']){
  for(const src of new Set(Object.values(AstraDropIn[kind]||{}))){
    for(const suffix of ['','.js']){
      const name='assets/'+src+suffix;
      list[name]=hash(name);
    }
  }
}
fs.writeFileSync(file,JSON.stringify(Object.fromEntries(Object.keys(list).sort().map(k=>[k,list[k]])),null,2).replaceAll('\n','\r\n')+'\r\n');
