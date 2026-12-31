'use strict';
const fs=require('node:fs'),path=require('node:path');
const {validate}=require('../../engine/rig-check.js');
function encode(doc,bin){
  const json=Buffer.from(JSON.stringify(doc)),out=[];
  function word(n){const w=Buffer.alloc(4);w.writeUInt32LE(n);return w;}
  for(const [b,id,fill] of [[json,0x4e4f534a,32],[bin,0x004e4942,0]]){
    const pad=(4-b.length%4)%4;out.push(word(b.length+pad),word(id),b,Buffer.alloc(pad,fill));
  }
  const data=Buffer.concat(out);
  return Buffer.concat([word(0x46546c67),word(2),word(12+data.length),data]);
}
function local(file){
  if(fs.statSync(file).size>32*1024**2)throw Error('Asset too large');
  return fs.readFileSync(file);
}
function readAsset(file){
  if(!file.endsWith('.gltf'))return local(file);
  const doc=JSON.parse(local(file)),dir=fs.realpathSync(path.dirname(file));
  function read(uri){
    if(/^data:(application\/(octet-stream|gltf-buffer)|image\/png);base64,/.test(uri))
      return Buffer.from(uri.split(',')[1],'base64');
    const filename=decodeURIComponent(uri);
    if(path.isAbsolute(filename)||/^[a-z]+:/i.test(filename))throw Error('Use a relative local resource');
    const asset=fs.realpathSync(path.resolve(dir,filename));
    if(!asset.startsWith(dir+path.sep))throw Error('Resource outside asset folder');
    return local(asset);
  }
  if(doc.buffers?.length!==1||!doc.buffers[0].uri)throw Error('Missing buffer');
  const b=doc.buffers[0];let data=read(b.uri);delete b.uri;
  if(data.length!==b.byteLength)throw Error('Truncated buffer');
  for(const image of doc.images||[]){
    if(!image.uri)continue;
    const png=read(image.uri);delete image.uri;
    const off=data.length+((4-data.length%4)%4);
    if(off+png.length>32*1024**2)throw Error('Asset too large');
    image.bufferView=doc.bufferViews.push({buffer:0,byteOffset:off,byteLength:png.length})-1;
    image.mimeType='image/png';
    data=Buffer.concat([data,Buffer.alloc(off-data.length),png]);
  }
  b.byteLength=data.length;return encode(doc,data);
}
function bundle(meta,bytes){
  return '// Generated local GLB. Rebuild with node dev/rig/pack.cjs.\nwindow.AstraRigBundle='+JSON.stringify({meta,base64:bytes.toString('base64')})+';\n';
}
function writeAsset(meta,bytes,dir){
  const stats=validate(meta,bytes);
  if(!/^[a-z0-9_-]+\.glb$/i.test(meta.file))throw Error('Use a local GLB filename');
  fs.mkdirSync(dir,{recursive:true});
  fs.writeFileSync(path.join(dir,meta.file),bytes);
  fs.writeFileSync(path.join(dir,'manifest.json'),JSON.stringify(meta,null,2)+'\n');
  fs.writeFileSync(path.join(dir,'actor.bundle.js'),bundle(meta,bytes));
  console.log('Validated and bundled',meta.file,stats);
}
if(require.main===module){
  const file=path.resolve(process.argv[2]||path.join(__dirname,'../../assets/models/manifest.json'));
  const meta=JSON.parse(local(file)),dir=path.dirname(file);
  const bytes=readAsset(process.argv[3]||path.join(dir,meta.file));
  writeAsset(meta,bytes,dir);
}
module.exports={encode,readAsset,bundle,writeAsset};
