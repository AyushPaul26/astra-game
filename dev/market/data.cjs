'use strict';
// node --test dev/market/data.cjs
// Story graph and persistence checks only. Every store is a private map.
const assert=require('node:assert/strict');
const {test}=require('node:test');
const baseline=require('../baseline/expected.json').graph;
global.window=globalThis;
require('../../engine/story.js');
require('../../engine/controls.js');
require('../../engine/save.js');
const {nodes,available,marketState,inventory}=AstraStory;
const {primary,good,story,backup}=AstraSave.keys;
const stops=['market','paperGuard','hatch','tokens','cricketToken','fumiToken','emiToken','seal'];
const quizzes=stops.slice(4,7);
const blank={heard:0,placed:0,matched:0,hints:[0,0,0],carp:0,opened:false,passed:false};
const desk={...blank,passed:true,opened:true};
function open(seed={}){
  const map=new Map(Object.entries(seed));
  const service=AstraSave.open({storage:{
    getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,String(v)),removeItem:k=>map.delete(k)
  }});
  return {service,data:service.load(),contents:()=>Object.fromEntries(map)};
}
// Frozen pre-market settings. Adding a required v2 preference would otherwise
// silently invalidate both old Continue and its last-good backup.
function profile(cursor,crews){
  return {version:2,campaign:{cursor,choices:{crews},record:{kills:12,parries:5,retries:2}},
    lifetime:{seen:{0:{},1:{},2:{},3:{crews}},endings:['Keeper']},
    settings:{
      sound:false,volume:.66,motion:false,cameraWide:false,difficulty:'standard',quality:'auto',
      lookX:1,lookY:1,lookDeadZone:.1,aimScale:1,characterStudy:'off',authoredMotion:true,
      coastalRoute:true,waterReflection:true,residentPort:true,combatHints:true,threatRings:true,
      renderScale:'preset',reflections:'preset',guidance:'auto',captions:true,captionScale:1.25,
      contrast:true,invertY:false,padDeadZone:.18,guardToggle:false,bowToggle:false,walkToggle:false,
      timingAssist:false,ambienceVolume:.8,dialogueVolume:1,actionVolume:1,uiVolume:.8,
      touch:false,aimAssist:true,bowTap:'cancel'
    }};
}

test('The legacy route still traverses the original 50 nodes and nine legal paths',()=>{
  assert.equal(AstraStory.chapters[3][3],'market');
  assert.deepEqual(stops.map(id=>nodes[id].next),[...stops.slice(1),'reckoning']);
  const counts={},reached=new Set(),outcomes=[];
  for(const node of Object.values(nodes))counts[node.type]=(counts[node.type]||0)+1;
  function walk(id,flags,path){
    assert.ok(!path.includes(id),'cycle at '+id);
    reached.add(id);
    const node=nodes[id],nextPath=path.concat(id);
    if(node.type==='end')outcomes.push([flags.crews,flags.testimony,id]);
    else if(node.type==='choice'){
      for(const option of node.options)if(available(option,flags)){
        const choices={...flags};
        if(option.flag)choices[option.flag[0]]=option.flag[1];
        walk(option.next,choices,nextPath);
      }
    }else walk(node.next,flags,nextPath);
  }
  walk('opening',{},[]);
  assert.deepEqual(counts,baseline.counts);
  assert.deepEqual(outcomes,baseline.outcomes);
  assert.equal(reached.size,baseline.reachable);
  assert.deepEqual(Object.keys(nodes).filter(id=>!reached.has(id)),baseline.unreachable);
  for(const [i,id] of quizzes.entries()){
    const node=nodes[id];
    assert.equal(node.answer,['Kavi','Fumi','Emi'][i]);
    assert.ok(node.names.includes(node.answer));
    assert.doesNotMatch(node.intro,/Kavi|Fumi|Emi/);
  }
  const text=nodes.seal.lines.map(line=>line[1]).join(' ');
  assert.match(text,/forty-two names/i);
  assert.match(text,/certified empty/i);
  assert.match(text,/forty-three unpaid meals/i);
  assert.match(text,/two hours earlier/i);
  assert.doesNotMatch(text,/her own|Mira’s token|her name/i);
});

test('All eight checkpoints support legacy migration, v2 Continue, fallback and import for either crews choice',()=>{
  const initial=[blank,blank,{...blank,passed:true},desk,
    ...[0,1,3,7].map(matched=>({...desk,heard:7,placed:matched,matched}))];
  for(const crews of [true,false])for(const [i,id] of stops.entries()){
    const doc=profile(id,crews),text=JSON.stringify(doc);
    // Saves from before Chapters V and VI performances gain that one preference.
    doc.settings.castScenes=true;
    const legacy=JSON.stringify({...doc.campaign,...doc.lifetime});
    const old=open({[story]:legacy,'astra-settings-01':JSON.stringify(doc.settings)});
    assert.deepEqual(old.data,doc);
    assert.equal(JSON.parse(old.contents()[backup]).story,legacy);
    const fallback=open({[primary]:'{',[good]:text});
    assert.deepEqual(fallback.data,doc);
    assert.ok(fallback.service.warning);
    const {service,data,contents}=open({[primary]:text});
    assert.deepEqual(data,doc);
    assert.deepEqual(service.parseImport(text),doc);
    assert.equal(contents()[primary],text);
    assert.equal(inventory(id).tokens,i>=3?43:0);
    const state=marketState(id,data.campaign.market);
    assert.deepEqual(state,initial[i],id);
    data.campaign.market=state;
    assert.equal(service.commit(data),true);
    const restored=open(contents());
    assert.deepEqual(restored.data,data);
    assert.deepEqual(restored.service.previous(),doc);
    assert.equal(restored.service.restore(),true);
    assert.deepEqual(open(restored.contents()).data,doc);
  }
});

test('All six matching orders preserve partial placements and hints through reload and export',()=>{
  for(const order of ['012','021','102','120','201','210']){
    let current=open({[primary]:JSON.stringify(profile('tokens',true))});
    let state=marketState('tokens');
    Object.assign(state,{carp:4,x:-25,z:25,yaw:-1.5});
    for(const index of order){
      const id=quizzes[index],bit=1<<index;
      state.hints[index]=Number(index)+1;
      for(const field of ['heard','placed','matched']){
        state[field]|=bit;
        const {data,service}=current;
        data.campaign.cursor=id;
        data.campaign.market=state;
        assert.equal(service.commit(data),true,id+' '+field);
        current=open(current.contents());
        assert.deepEqual(current.data,data);
        assert.deepEqual(current.service.parseImport(service.exportText()),data);
        state=marketState(id,current.data.campaign.market);
        assert.deepEqual(state,data.campaign.market);
        assert.notEqual(state.hints,data.campaign.market.hints);
      }
    }
    assert.equal(state.matched,7);
    current.data.campaign.cursor='seal';
    assert.equal(current.service.commit(current.data),true);
    assert.equal(inventory('seal').tokens,43);
  }
});

test('Only valid Chapter III progress may replace a saved checkpoint',()=>{
  for(const id of Object.keys(nodes))if(!stops.includes(id))assert.equal(marketState(id,desk),null);
  const {service,data,contents}=open({[primary]:JSON.stringify(profile('tokens',false))});
  const original=contents();
  const reject=(id,state)=>{
    const doc={...data,campaign:{...data.campaign,cursor:id,market:state}};
    assert.throws(()=>service.parseImport(JSON.stringify(doc)));
    assert.equal(service.commit(doc),false);
    assert.deepEqual(contents(),original);
  };
  for(const extra of [{heard:8},{heard:-1},{placed:2},{matched:4},{heard:3,placed:1,matched:2},
    {hints:[0,0]},{hints:[0,4,0]},{hints:[1,'1',3]},{carp:5},{carp:2.5},{opened:1},{passed:false},
    {x:0},{x:-25.1,z:5},{x:1,z:26},{yaw:null},{yaw:1e7},{unlocked:true}])reject('tokens',{...desk,...extra});
  reject('seal',{...desk,heard:7,placed:7,matched:3});
  reject('paperGuard',{...blank,opened:true});
  reject('reckoning',desk);
  reject('tokens',null);
  const trimmed=marketState('tokens',{...desk,heard:5,placed:2,matched:3});
  assert.deepEqual(trimmed,{...desk,heard:5,placed:1,matched:1});
  const optional={...desk,heard:3,matched:2};
  delete optional.placed;
  data.campaign.market=optional;
  assert.equal(service.commit(data),true);
  assert.equal(marketState('tokens',open(contents()).data.campaign.market).placed,2);
});
