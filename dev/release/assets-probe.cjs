'use strict';
// Geometry and motion checks only. No saves, injected game state or renderer.
const path = require('node:path'), fs = require('node:fs');
const hash = b => require('node:crypto').createHash('sha256').update(b).digest('hex');
const assert = require('node:assert/strict');
const {validate} = require('../../engine/rig-check.js');
const {bundle} = require('../rig/pack.cjs');
const source = path.resolve(__dirname,'../..'), game = path.resolve(process.argv[2]);
const scripts=[...fs.readFileSync(path.join(game,'index.html'),'utf8').matchAll(/<script defer src="([^"]+)"/g)].map(m=>m[1]);
const {start,v} = require('../combat/harness.cjs')(game,scripts,assert);
require(path.join(game,'assets/animations/arun-study.js'));
require(path.join(game,'engine/motion.js'));

const result={three:THREE.REVISION,models:{},body:{},clips:{},castActions:{},panels:[],errors:[]};
function check(ok,reason){ if(!ok)result.errors.push(reason); }
check(result.three==='128','unexpected Three.js revision');
for(const item of ['manifest','strait/arun-0','strait/arun-1','strait/drowned-0','strait/drowned-1']){
  const file = path.join(source,'assets/models',item+'.json');
  try{
    const m=JSON.parse(fs.readFileSync(file,'utf8')),dir=path.dirname(file);
    const b=fs.readFileSync(path.join(dir,m.file)), stats=validate(m,b);
    const js=item==='manifest'?'actor.bundle.js':m.id+'.js';
    let expected=bundle(m,b);
    if(item!=='manifest')expected=expected.replace('window.AstraRigBundle=',"window.Astra3D.strait['"+m.id+"']=");
    check(expected===fs.readFileSync(path.join(dir,js),'utf8'),m.id+' stale local bundle');
    check(!!m.permission&&!!m.creator&&fs.existsSync(path.join(source,m.source)),m.id+' incomplete provenance');
    check(m.units==='metres'&&m.axisConversion.up==='+Y'&&m.axisConversion.forward==='-Z'&&m.axisConversion.scale===1,m.id+' inconsistent scale');
    const {id,source:origin,creator,permission,intendedUse,proxy,units,axisConversion,collision}=m;
    result.models[id]={origin,creator,permission,intendedUse,proxy,units,axisConversion,collision,...stats,sha256:hash(b)};
  }catch(err){result.errors.push(item+': '+err.message);}
}

const required='idle ready start walk run strafeL strafeR backpedal stopL stopR pivot90L pivot90R pivot180L pivot180R jump land dodge light1 light2 light3 heavy guard deflect draw hold release hitFront hitBack hitL hitR stagger defeat'.split(' ');
for (const name of required){
  const c=ArunStudy.clips[name];
  if(!c){result.errors.push('missing clip '+name);continue;}
  check(c.frames.length>1&&c.duration>0&&c.name===name,'empty or mislabeled '+name);
  if(c.loop)check(JSON.stringify(c.frames[0].slice(1))===JSON.stringify(c.frames.at(-1).slice(1)),name+' seam');
  for(const t of Object.values(c.events||{}))check(t>=0&&t<=c.duration,name+' event out of range');
  result.clips[name]={keys:c.frames.length,duration:c.duration,events:c.events};
}

const panels=new Set(['Arun','Mira','Tomoe','Kurogane']);
for(const [, ,art] of AstraStory.chapters)panels.add(art);
for(const node of Object.values(AstraStory.nodes)){
  if(node.art)panels.add(node.art);
  for(const [, ,art] of node.lines||[])if(art)panels.add(art);
}
result.panels=[...panels].sort();
for(const art of panels)check(fs.existsSync(path.join(game,'assets/panels',art+'.webp')),'missing panel '+art);

// Bind-pose body and clothing only. Weapons and the per-scene child size multipliers
// would distort a neutral scale comparison. Runtime placement has separate tests.
const actors=['Arun','Mira','Nao','oni','tomoe','aunt','child','deckhand','shade','archer','runner','ward','paper'];
for(const id of ['gateFight','paperGuard','duel','tidalSteps','oniFight']){
  const {a}=start(id);
  const w=a.world;
  const group=result.body[w.stage]={};
  for(const name of actors){
    if(!['river','bell'].includes(w.stage)&&!['Arun','Mira',...a.node.waves?.flat()||[]].includes(name))continue;
    const f=Astra3D.fighter(w,name,name==='oni'?'oni':name==='Mira'?'ring':'sword');
    f.root.updateMatrixWorld(true);
    const m=f.stageRig.actor;
    m.skeleton.update();
    const p=v(),box=new THREE.Box3();
    for(let i=0;i<m.geometry.attributes.position.count;i++)
      box.expandByPoint(m.getVertexPosition(i,p).applyMatrix4(m.matrixWorld));
    const min=box.min.y,top=box.max.y,head=f.stageRig.head.getWorldPosition(p).y;
    group[name]={scale:f.scale,feet:+min.toFixed(4),headPivot:+head.toFixed(4),top:+top.toFixed(4)};
    check(Math.abs(head/f.scale-(name==='oni'?1.838:1.8))<.001&&Math.abs(min)<.06&&top>head,w.stage+' '+name+' bind scale');
  }
  a.clear();
}
for(const name of actors){
  const scales=new Set(Object.values(result.body).map(group=>group[name]?.scale).filter(x=>x!==undefined));
  check(scales.size===1,'scale drift '+name);
}

// Test the actual stage methods in every conversation, including direct joins.
for(const [id,node] of Object.entries(AstraStory.nodes)){
  if(node.type!=='scene'||node.chapter<5)continue;
  const {a}=start(node.chapter===5?'tidalSteps':'oniFight');
  const w=a.world;
  const director=node.chapter===5?Astra3D.Tide:['shared','keeper','silence'].includes(id)?Astra3D.Oath:Astra3D.Summit;
  a.clear();w.load(node.chapter===5?'river':'bell');
  const keys = {},make=Astra3D.fighter;
  try{
    Astra3D.fighter=(...args)=>{
      const f=make(...args),perform=f.perform;
      if(perform)f.perform=(action,...rest)=>{
        const set=keys[args[1]]??=new Set();
        set.add(action||'idle'); return perform(action,...rest);
      };
      return f;
    };
    const scene=director.scene(a,id,{crews:true,testimony:true});
    for(let i=0;i<node.lines.length;i++){
      scene.line(i);
      for(let j=0;j<14;j++)scene.tick(.17);
      check(w.camera.matrixWorld.elements.every(Number.isFinite),id+' invalid camera');
    }
    scene.finish();
    result.castActions[id]=Object.fromEntries(Object.entries(keys).map(([k,s])=>[k,[...s].sort()]));
  }catch(err){result.errors.push(id+' staging failure '+err.message);}
  finally{Astra3D.fighter=make;a.clear();}
}
console.log(JSON.stringify(result));
