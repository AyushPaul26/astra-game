'use strict';
// Graph and boundary checks only. No browser, player profile, simulated players or combat wins.
// Run from the game root with node dev/saves/routes.cjs.
const assert=require('node:assert/strict');
const {test}=require('node:test');
const path=require('node:path');
global.window=globalThis;
require('../../engine/story.js');
require('../../engine/controls.js');
const {nodes,chapters,entryFlags,available,inventory}=AstraStory;

// Independent expectations for the original branching points and equipment.
const choices=[
  {crews:false,testimony:false,ends:['Keeper','Silence']},
  {crews:false,testimony:true, ends:['Keeper','Silence']},
  {crews:true, testimony:false,ends:['Keeper','Silence']},
  {crews:true, testimony:true, ends:['Keeper','Shared','Silence']}
];
const ring=['paperGuard','tokens','flame'];
const naginata=['escort','tidalSteps','astra','stairs','oniFight'];
const sword=['moor','lamp','gateFight','burningPier','rescueCrews','rescueTower','duel'];
const allRuns=[...ring,...naginata,...sword];
const clone=value=>JSON.parse(JSON.stringify(value));
function open(seed={}){
  require('../../engine/save.js');
  const raw=new Map(Object.entries(seed));
  const service=AstraSave.open({storage:{
    getItem:key=>raw.get(key)??null,setItem:(key,value)=>raw.set(key,String(value)),
    removeItem:key=>raw.delete(key)
  }});
  return {service,data:service.load(),strings:()=>Object.fromEntries(raw)};
}
function roundTrip(current){
  const {service,data}=current;
  assert.equal(service.commit(data),true,'commit at '+data.campaign.cursor+' '+service.warning);
  const fresh=open(current.strings());
  assert.deepEqual(fresh.data,data,'reload at '+data.campaign.cursor);
  assert.deepEqual(fresh.service.parseImport(service.exportText()),data,'import at '+data.campaign.cursor);
  return fresh;
}

test('Only decided, boolean flags enter the next chapter',()=>{
  for(const {crews,testimony} of choices){
    const flags={crews,testimony,unknown:true};
    assert.deepEqual(chapters.map((_,i)=>entryFlags(i,flags)),[
      {},{}, {},{crews},{crews},{crews,testimony},{crews,testimony}
    ]);
  }
  const inherited=Object.create({crews:true,testimony:true});
  for(const bad of [inherited,null,{}, {crews:'false',testimony:1},{crews:[],testimony:'0'}]){
    assert.deepEqual(entryFlags(6,bad),{});
    assert.equal(available(nodes.lastChoice.options.find(o=>o.next==='shared'),bad),false);
  }
});

test('All 15 playable nodes still equip the correct hero and weapon in Arena.enter',()=>{
  assert.deepEqual(Object.keys(nodes).filter(id=>nodes[id].type==='run').sort(),allRuns.slice().sort());
  const root=path.resolve(__dirname,'../..');
  const {start}=require('../combat/harness.cjs')(root,require('../baseline/expected.json').scripts,assert);
  for(const id of allRuns){
    const expected=ring.includes(id)?['Mira','ring',false]:['Arun',naginata.includes(id)?'naginata':'sword',true];
    const inv=inventory(id);
    assert.deepEqual([inv.hero,inv.kit,inv.bow],expected,id);
    assert.deepEqual(inventory(nodes[id]),inv,id+' object lookup');
    const {a,p}=start(id);
    try{
      assert.deepEqual([a.hero,a.kit,p.weapon],[expected[0],expected[1],expected[1]],id);
      a.input('KeyL',true);
      assert.equal(p.action.kind==='draw',inv.bow,id+' bow input');
    }finally{a.clear();}
  }
});

test('The 50-node graph retains nine legal paths and three blocked Shared combinations after reload',t=>{
  const reached=new Set(),outcomes=[],blocked=[];
  let checkpoints=0;
  function walk(id,current,chain){
    assert.ok(Object.hasOwn(nodes,id),'unknown destination '+id);
    assert.ok(!chain.includes(id),'cycle at '+id);
    reached.add(id);
    const node=nodes[id],at=chain.concat(id);
    const {campaign,lifetime}=current.data;
    campaign.cursor=id;
    if(chapters[node.chapter][3]===id)
      lifetime.seen[node.chapter]=entryFlags(node.chapter,campaign.choices);
    if(node.type==='end')lifetime.endings.push(node.title);
    const saved=roundTrip(current);
    checkpoints++;
    const flags=saved.data.campaign.choices;
    const expectedFlags={};
    if(chain.includes('harborTurn'))expectedFlags.crews=at.includes('rescueCrews');
    if(chain.includes('testimony'))expectedFlags.testimony=at.includes('escort');
    assert.deepEqual(flags,expectedFlags,id+' active choices');
    const inv=inventory(saved.data.campaign.cursor,flags);
    // This oracle uses completed nodes on the actual path, independent of chapter numbering.
    assert.equal(inv.ledger,chain.includes('hatch'),id+' ledger');
    assert.equal(inv.tokens,chain.includes('hatch')?43:0,id+' meal tokens');
    assert.equal(inv.confession,at.includes('signed'),id+' confession');
    assert.equal(inv.seal,at.includes('signed')||at.includes('escortDone'),id+' seal');
    assert.equal(inv.roll,at.includes('lowTide'),id+' corrected roll');
    assert.equal(inv.astra,chain.includes('astra'),id+' Astra');
    if(node.type==='end'){
      const {crews,testimony}=flags;
      assert.deepEqual(saved.data.lifetime.endings,[node.title]);
      assert.deepEqual(Object.values(saved.data.lifetime.seen),[
        {},{},{},{crews},{crews},{crews,testimony},{crews,testimony}]);
      outcomes.push({crews,testimony,ending:node.title});
      return;
    }
    if(node.type==='choice'){
      for(const opt of node.options){
        const child=open(saved.strings());
        if(!available(opt,flags)){
          assert.equal(opt.next,'shared');
          blocked.push(flags);
          for(const cursor of ['shared','endShared']){
            const fake=clone(child.data);
            fake.campaign.cursor=cursor;
            assert.throws(()=>child.service.parseImport(JSON.stringify(fake)),cursor+' may not bypass choices');
            assert.deepEqual(child.strings(),saved.strings());
          }
          continue;
        }
        if(opt.flag)child.data.campaign.choices[opt.flag[0]]=opt.flag[1];
        walk(opt.next,child,at);
      }
      return;
    }
    if(node.type==='quiz'){
      assert.equal(node.answer,({cricketToken:'Kavi',fumiToken:'Fumi',emiToken:'Emi'})[id]);
      assert.ok(node.names.includes(node.answer));
    }
    walk(node.next,saved,at);
  }
  walk('opening',open(),[]);
  for(const {crews,testimony,ends} of choices){
    const match=p=>p.crews===crews&&p.testimony===testimony;
    assert.deepEqual(outcomes.filter(match).map(p=>p.ending).sort(),ends);
    assert.equal(blocked.filter(match).length,crews&&testimony?0:1);
    t.diagnostic(JSON.stringify({crews,testimony,legal:ends,sharedBlocked:!(crews&&testimony)}));
  }
  assert.equal(Object.keys(nodes).length,50);
  assert.equal(reached.size,50);
  assert.equal(outcomes.length,9);
  assert.equal(blocked.length,3);
  t.diagnostic(checkpoints+' node boundaries committed, reloaded and imported. Graph walk only.');
});

test('Earlier legacy checkpoints remove future decisions and late inventory, preserving lifetime endings',()=>{
  for(const [id,expected] of [['opening',{}],['arrival',{}],['harborTurn',{}],['market',{crews:true}],
      ['testimony',{crews:true}],['lowTide',{crews:true,testimony:false}]]){
    const old={cursor:id,choices:{crews:true,testimony:false},
      seen:{0:{crews:true},2:{testimony:true},3:{crews:true,testimony:true},4:{crews:true,testimony:false}},
      endings:['Keeper']};
    const migrated=open({'astra-story-01':JSON.stringify(old)});
    const {campaign,lifetime}=roundTrip(migrated).data;
    assert.deepEqual(campaign.choices,expected,id);
    assert.deepEqual(lifetime.endings,['Keeper']);
    assert.deepEqual(lifetime.seen[0],{});
    assert.deepEqual(lifetime.seen[2],{});
    assert.deepEqual(lifetime.seen[4],{crews:true});
    const inv=inventory(campaign.cursor,campaign.choices);
    assert.equal(inv.astra,false);
    assert.equal(inv.confession,id==='lowTide');
    if(id==='opening')assert.deepEqual(inv,{hero:'Arun',kit:'sword',bow:true,ledger:false,
      tokens:0,roll:false,seal:false,confession:false,astra:false});
  }
});
