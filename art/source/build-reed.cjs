'use strict';
// Original, non-production articulated training dummy. Rebuild with Node, no DCC or network.
const path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict');
const T=require('../../engine/vendor/three.min.js');
const {encode,writeAsset}=require('../../dev/rig/pack.cjs');
const nodes=[],joints=[],origins=[],accessors=[],bufferViews=[],blocks=[],animations=[];
let length=0;
function node(name,parent,x=0,y=0,z=0,joint=true){
  const n=nodes.length;
  nodes.push({name,translation:[x,y,z]});
  origins.push(new T.Vector3(x,y,z));
  if(parent!=null){
    (nodes[parent].children??=[]).push(n);
    origins[n].add(origins[parent]);
  }
  if(joint)joints.push(n);
  return n;
}
const root=node('RigRoot',null,0,0,0,false);
const hips=node('Hips',root,0,.99,0),chest=node('Chest',hips,0,.32),head=node('Head',chest,0,.32);
const limbs={};
for(const [side,s] of [['L',-1],['R',1]]){
  const upper=node('Arm_'+side,chest,s*.292,.167);
  const elbow=node('Elbow_'+side,upper,0,-.33);
  const hand=node('Hand_'+side,elbow,0,-.305);
  const leg=node('Thigh_'+side,hips,s*.149,-.015);
  const knee=node('Shin_'+side,leg,0,-.45);
  limbs[side]={s,upper,elbow,hand,leg,knee};
  const socket=node(side==='R'?'Weapon_R':'Offhand_L',hand,0,0,-.03,false);
  nodes[socket].extras={socket:true};
}
const mesh=node('SM_Reed_LOD0',null,0,0,0,false);
nodes[mesh].mesh=0;nodes[mesh].skin=0;
const data={POSITION:[],NORMAL:[],COLOR_0:[],TEXCOORD_0:[],JOINTS_0:[],WEIGHTS_0:[]},indices=[];
const sand=0xffbe6c,clay=0xcd452c,sea=0x166976,ink=0x182536,bone=0xffedbc;
function part(j,g,colour,at){
  const off=data.POSITION.length/3;
  const c=new T.Color(colour).convertSRGBToLinear(),joint=joints.indexOf(j);
  assert.ok(joint>=0);
  g.translate(...origins[j].clone().add(new T.Vector3(...at)).toArray());
  data.POSITION.push(...g.attributes.position.array);
  data.NORMAL.push(...g.attributes.normal.array);
  data.TEXCOORD_0.push(...g.attributes.uv.array);
  for(let i=0;i<g.attributes.position.count;i++){
    data.COLOR_0.push(c.r,c.g,c.b);data.JOINTS_0.push(joint,0,0,0);data.WEIGHTS_0.push(1,0,0,0);
  }
  for(const i of g.index.array)indices.push(i+off);
  g.dispose();
}
function drum(j,c,y,r1,r2,h,ratio=1){
  part(j,new T.CylinderBufferGeometry(r1,r2,h,10).scale(1,1,ratio),c,[0,y,0]);
}
function box(j,c,x,y,z,w,h,d){part(j,new T.BoxBufferGeometry(w,h,d),c,[x,y,z]);}
drum(hips,ink,-.024,.216,.295,.262,.73);
drum(hips,clay,.081,.23,.25,.103,.8);
drum(hips,sand,-.132,.294,.30,.03,.73);
drum(chest,sea,-.021,.282,.202,.396,.72);
drum(chest,sand,.142,.288,.28,.04,.72);
box(chest,clay,0,-.033,-.18,.127,.296,.05);
box(chest,bone,0,.017,-.212,.068,.068,.025);
drum(head,ink,.01,.173,.131,.31,.91);
drum(head,sand,.043,.183,.177,.04,.92);
drum(head,sea,.154,.086,.25,.142);
drum(head,clay,.085,.253,.256,.027);
drum(head,sand,.248,.035,.054,.064);
for(const {s,upper,elbow,hand,leg,knee} of Object.values(limbs)){
  drum(upper,ink,-.16,.063,.056,.32);
  drum(upper,clay,-.043,.09,.113,.16);
  drum(upper,sand,-.13,.113,.115,.019);
  drum(elbow,sea,-.144,.09,.066,.27);
  drum(elbow,sand,-.263,.071,.072,.029);
  box(hand,ink,0,-.017,0,.135,.15,.15);
  drum(leg,ink,-.23,.107,.088,.435);
  drum(knee,sea,-.196,.095,.068,.401);
  drum(knee,sand,-.043,.102,.107,.049);
  box(knee,ink,0,-.46,-.058,.193,.13,.323);
  box(head,ink,.065*s,.04,-.15,.035,.055,.025);
}
function bytes(buf,target){
  const view=bufferViews.length;
  bufferViews.push({buffer:0,byteOffset:length,byteLength:buf.length,...target?{target}:{}});
  blocks.push(buf);length+=buf.length;
  const padding=(4-length%4)%4;
  blocks.push(Buffer.alloc(padding));length+=padding;return view;
}
function accessor(values,type,bounds=false,target,integer=false){
  const width={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16}[type];
  const array=integer?new Uint16Array(values):new Float32Array(values);
  const entry={bufferView:bytes(Buffer.from(array.buffer),target),componentType:integer?5123:5126,
    count:array.length/width,type};
  if(bounds){
    for(const [key,fn] of [['min',Math.min],['max',Math.max]])
      entry[key]=Array.from({length:width},(_,i)=>fn(...array.filter((_,k)=>k%width===i)));
  }
  return accessors.push(entry)-1;
}
const attributes={};
for(const [id,width] of Object.entries({POSITION:3,NORMAL:3,COLOR_0:3,TEXCOORD_0:2,JOINTS_0:4,WEIGHTS_0:4}))
  attributes[id]=accessor(data[id],'VEC'+width,id==='POSITION',34962,id==='JOINTS_0');
const primitive={attributes,indices:accessor(indices,'SCALAR',false,34963,true),material:0};
const bind=accessor(joints.flatMap(i=>new T.Matrix4().makeTranslation(...origins[i].clone().negate().toArray()).toArray()),'MAT4');
function clip(name,seconds){
  const samplers=[],channels=[],time=accessor([0,.25,.5,.75,1].map(t=>t*seconds),'SCALAR',true);
  function rotate(j,fn){
    const values=[0,1,2,3,4].flatMap(i=>new T.Quaternion().setFromEuler(new T.Euler(...fn(i))).toArray());
    channels.push({sampler:samplers.length,target:{node:j,path:'rotation'}});
    samplers.push({input:time,output:accessor(values,'VEC4'),interpolation:'LINEAR'});
  }
  const wave=[0,1,0,-1,0],drive=[0,.25,.5,.75,1],run=name==='stride';
  const yaw=name==='wind'?[0,.12,.45,.73,.86]:name==='strike'?[.86,.57,-.12,-.85,-.92]:wave.map(t=>t*.085);
  rotate(chest,i=>[name==='hit'?-.35*(1-drive[i]):-.06,yaw[i],0]);
  for(const {s,upper,elbow,hand,leg,knee} of Object.values(limbs)){
    const swing=s===1&&(name==='wind'||name==='strike');
    const reach=name==='wind'?[.36,.8,1.36,1.9,2.22]:[2.22,1.94,1.48,1.2,.69];
    const arm=i=>swing?reach[i]:.23+wave[i]*(run?.48:.105)*s;
    rotate(upper,i=>[arm(i),0,s*.11]);
    rotate(elbow,i=>[swing?.27:.39,0,0]);
    rotate(hand,i=>[(swing?(name==='wind'?-.8+.55*drive[i]:-.25-1.52*Math.sin(drive[i]*2.3)):-.86+.28*wave[i])-arm(i)-.34,0,0]);
    rotate(leg,i=>[(run?wave[i]*s*.59:0)+.09,0,s*.038]);
    rotate(knee,i=>[-.155-(run?Math.max(0,-wave[i]*s)*.69:0),0,0]);
  }
  animations.push({name,samplers,channels});
}
for(const [name,seconds] of [['idle',2.4],['stride',.82],['wind',.57],['strike',.255],['hit',.27]])clip(name,seconds);
// Two tiny generated swatches exercise both colour and data decoding offline.
function u32(n){const b=Buffer.alloc(4);b.writeUInt32BE(n);return b;}
function chunk(type,body){
  const content=Buffer.concat([Buffer.from(type),body]);
  return Buffer.concat([u32(body.length),content,u32(zlib.crc32(content))]);
}
function png(pixel){
  const row=Buffer.from([0,...Array(8).fill(pixel).flat()]);
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),
    chunk('IHDR',Buffer.concat([u32(8),u32(8),Buffer.from([8,6,0,0,0])])),
    chunk('IDAT',zlib.deflateSync(Buffer.concat(Array(8).fill(row)))),chunk('IEND',Buffer.alloc(0))]);
}
const images=[[255,250,242,255],[255,182,91,255]].map((colour,i)=>({
  name:i?'ReedSurface':'ReedTint',bufferView:bytes(png(colour)),mimeType:'image/png'}));
const doc={asset:{version:'2.0',generator:'ASTRA Reed proxy generator 1.0'},scene:0,scenes:[{nodes:[root,mesh]}],
  nodes,accessors,bufferViews,buffers:[{byteLength:length}],images,textures:[{source:0},{source:1}],
  meshes:[{name:'SM_Reed_LOD0',primitives:[primitive]}],
  skins:[{name:'Reed',joints,skeleton:hips,inverseBindMatrices:bind}],animations,
  materials:[{name:'MAT_Reed',pbrMetallicRoughness:{baseColorTexture:{index:0},metallicRoughnessTexture:{index:1}}}]};
const {min,max}=accessors[attributes.POSITION];
const manifest={
  id:'reed-test',version:'1.0.0',file:'reed-test.glb',format:'glTF 2.0',proxy:true,
  source:'art/source/build-reed.cjs',creator:'ASTRA project · original procedural fixture by Codex',
  permission:'Created for this project. May be used, modified and distributed with ASTRA. No third-party art.',
  intendedUse:'Development rig only · two Drowned Armor actors in Chapter I gateFight and the local rig viewer',
  targets:['shade'],units:'metres',axisConversion:{up:'+Y',forward:'-Z',handedness:'right',toGame:'identity',scale:1},
  root:'RigRoot',skeleton:{root:'Hips',joints:joints.map(i=>nodes[i].name)},
  sockets:{weapon:'Weapon_R',offhand:'Offhand_L'},
  actions:animations.map(({name})=>({id:name,clip:name,loop:['idle','stride'].includes(name)})),
  bounds:{min,max},collision:{shape:'capsule',radius:.34,height:1.9,origin:'feet'},
  materialSlots:['MAT_Reed'],textures:images.map((img,i)=>({name:img.name,slot:i?'metallicRoughness':'baseColor',
    space:i?'linear':'sRGB',size:[8,8],source:'embedded'})),
  lods:[{level:0,mesh:'SM_Reed_LOD0',triangles:indices.length/3}],budget:{triangles:2000,materials:1,textureBytes:2048}
};
writeAsset(manifest,encode(doc,Buffer.concat(blocks)),path.resolve(__dirname,'../../assets/models'));
