'use strict';
// Uses no installed packages. The default invocation checks the shipped bytes and tests the validator.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const assert=require('node:assert/strict'),crypto=require('node:crypto');
const {readAsset,encode,bundle}=require('./pack.cjs');
const {decode,validate}=require('../../engine/rig-check.js');
const root=path.resolve(__dirname,'../..');
const sha256=b=>crypto.createHash('sha256').update(b).digest('hex');
const pins={
  'three.min.js':'81bcab1119e9fe205a6afabf456198102d16eba16271cc967c4b378a97d7cfaa',
  'three-actors.min.js':'8c77c7950dbab0700f9ddf28c7191b4215060016dc547c07c135d53701e7b2fa',
  'draco-decoder.js':'b38903f9ee7c228ab580424f1afad46411c4e48fda89315c0d4ee7d0f32f1de0',
  'THREE-LICENSE.txt':'8b378ebe60e2fe500158cb0ac71cb5e8b7d92953c2abcc63a0eb90499653b5bc'
};
for(const [file,digest] of Object.entries(pins))
  assert.equal(sha256(fs.readFileSync(path.join(root,'engine/vendor',file))),digest,'Changed r188 dependency '+file);
const file=path.resolve(process.argv[2]||path.join(root,'assets/models/manifest.json'));
const meta=JSON.parse(fs.readFileSync(file)),dir=path.dirname(file);
const bytes=readAsset(process.argv[3]||path.join(dir,meta.file));
const report={file:meta.file,sha256:sha256(bytes),vendor:pins,stats:validate(meta,bytes)};
if(!process.argv[2]){
  assert.ok(fs.readFileSync(path.join(dir,'actor.bundle.js'),'utf8')===bundle(meta,bytes),'Stale file:// bundle. Run node dev/rig/pack.cjs');
  report.bundleMatches=true;
  const rejected=report.rejected=[];
  function reject(name,change,reason){
    const {doc,bin}=decode(Buffer.from(bytes)),m=structuredClone(meta);
    const attrs=doc.meshes[0].primitives[0].attributes;
    function offset(key){
      const a=doc.accessors[attrs[key]];
      return (doc.bufferViews[a.bufferView].byteOffset||0)+(a.byteOffset||0);
    }
    change(doc,bin,m,offset);
    assert.throws(()=>validate(m,encode(doc,bin)),reason,name);
    rejected.push(name);
  }
  reject('missing buffer',g=>g.buffers=[],/Missing or truncated buffer/);
  reject('invalid view',g=>g.bufferViews[0].byteLength=1e9,/Buffer view/);
  reject('excess actor height',(g,b,m,o)=>b.writeFloatLE(20,o('POSITION')+4),/Unsafe actor dimensions/);
  reject('oversized PNG',(g,b)=>b.writeUInt32BE(5000,g.bufferViews[g.images[0].bufferView].byteOffset+16),/texture dimensions/);
  reject('invalid weight',(g,b,m,o)=>b.writeFloatLE(-.1,o('WEIGHTS_0')),/joint index or weight/);
  reject('nonfinite weight',(g,b,m,o)=>b.writeFloatLE(NaN,o('WEIGHTS_0')),/joint index or weight/);
  reject('weight sum',(g,b,m,o)=>b.writeFloatLE(.3,o('WEIGHTS_0')),/weight sum/);
  reject('joint out of range',(g,b,m,o)=>b[o('JOINTS_0')]=253,/joint index or weight/);
  reject('duplicate action ID',(g,b,m)=>m.actions.push({...m.actions[0]}),/Duplicate action/);
  for(const key of ['weapon','offhand'])reject('missing '+key,g=>g.nodes.find(n=>n.name===meta.sockets[key]).name='Absent',/Missing socket/);
  reject('wrong data space',(g,b,m)=>m.textures[1].space='sRGB',/Texture usage/);
  reject('wrong target',(g,b,m)=>m.targets=['Arun'],/encounter target/);
  assert.throws(()=>validate(meta,bytes.subarray(0,-8)),/GLB header/);rejected.push('truncated GLB');
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'astra-asset-'));
  const json=path.join(tmp,'reed.gltf'),buffer=path.join(tmp,'reed.bin'),png=path.join(tmp,'tint.png');
  try{
    const {doc,bin}=decode(bytes);
    const b=doc.buffers[0];b.uri='reed.bin';
    fs.writeFileSync(json,JSON.stringify(doc));
    assert.throws(()=>readAsset(json),/ENOENT/);rejected.push('missing external buffer');
    fs.writeFileSync(buffer,bin.subarray(0,b.byteLength));
    assert.deepEqual(validate(meta,readAsset(json)),report.stats);
    report.externalBufferRoundTrip=true;
    const image=doc.images[0],view=doc.bufferViews[image.bufferView];
    image.uri='tint.png';delete image.bufferView;
    fs.writeFileSync(png,bin.subarray(view.byteOffset,view.byteOffset+view.byteLength));
    fs.writeFileSync(json,JSON.stringify(doc));
    assert.deepEqual(validate(meta,readAsset(json)),report.stats);
    report.externalPngRoundTrip=true;
  }finally{
    for(const f of [json,buffer,png])if(fs.existsSync(f))fs.unlinkSync(f);
    fs.rmdirSync(tmp);
  }
}
console.log(JSON.stringify({result:'PASS',...report},null,2));
