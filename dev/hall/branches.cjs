'use strict';
// Story boundaries and HUD contract, separate from the input-driven arena runs.
// All saves and backups are held in private, disposable maps.
const assert=require('node:assert/strict');
const {test}=require('node:test');
global.window=globalThis;
for(const script of ['story','controls','save','presentation'])require('../../engine/'+script+'.js');
const {nodes,inventory,available,entryFlags}=AstraStory;
const {story,backup,primary}=AstraSave.keys;
const record={kills:9,parries:5,retries:1};
const both=[false,true];
function open(map=new Map()){
  const service=AstraSave.open({storage:{
    getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(key,value),removeItem:key=>map.delete(key)
  }});
  return {service,doc:service.load(),map};
}
function saveAndResume({service,doc,map}){
  assert(service.commit(doc),service.warning);
  const writes=[...map];
  const fresh=open(map);
  assert.deepEqual(fresh.doc,doc);
  assert.deepEqual(fresh.service.parseImport(service.exportText()),doc);
  assert(fresh.service.commit(fresh.doc));
  assert.deepEqual([...map],writes,'Continue may not rotate an unchanged checkpoint');
  return fresh;
}
function checkGear({cursor,choices}){
  const gear=inventory(cursor,choices);
  const received=['escortDone','signed','lowTide'].includes(cursor);
  const written=received&&choices.testimony===false;
  assert.equal(gear.hero,'Arun');
  assert.equal(gear.kit,received||cursor==='escort'?'naginata':'sword');
  assert.equal(gear.seal,received);
  assert.equal(Boolean(gear.gateKey),received);
  assert.equal(gear.confession,written);
  assert.equal(Boolean(gear.gateOrder),written);
  assert.equal(gear.ledger,true);
  assert.equal(gear.tokens,43);
  assert.equal(gear.roll,cursor==='lowTide');
  assert.deepEqual(gear,inventory(nodes[cursor],choices));
}
test('Public and signed branches publish once, reload and reach lowTide with their own items',t=>{
  const shared=nodes.lastChoice.options.find(option=>option.next==='shared');
  assert.deepEqual(nodes.escortDone.lines.slice(-3),nodes.signed.lines.slice(-3));
  assert.equal(nodes.signed.lines.at(-3)[2],'e8');
  for(const crews of both)for(const testimony of both){
    let run=open();
    const path=[];
    let id='reckoning';
    run.doc.campaign.choices={crews};
    run.doc.campaign.record={...record};
    while(id!=='tidalSteps'){
      assert(!path.includes(id),'repeated '+id);
      path.push(id);
      const node=nodes[id];
      run.doc.campaign.cursor=id;
      if(AstraStory.chapters[node.chapter][3]===id)
        run.doc.lifetime.seen[node.chapter]=entryFlags(node.chapter,run.doc.campaign.choices);
      run=saveAndResume(run);
      const {campaign,lifetime}=run.doc;
      checkGear(campaign);
      assert.deepEqual(campaign.record,record);
      assert.deepEqual(lifetime.seen[4],{crews});
      if(id==='testimony'){
        assert.deepEqual(campaign.choices,{crews});
        const choice=node.options.find(o=>o.flag[1]===testimony);
        assert(available(choice,campaign.choices));
        campaign.choices[choice.flag[0]]=choice.flag[1];
        id=choice.next;
      }else id=node.next;
    }
    assert.deepEqual(path,['reckoning','duel','keyConfession','testimony',
      ...(testimony?['escort','escortDone']:['signed']),'lowTide']);
    assert.deepEqual(run.doc.lifetime.seen[5],{crews,testimony});
    assert.deepEqual(run.doc.campaign.choices,{crews,testimony});
    assert.equal(available(shared,run.doc.campaign.choices),crews&&testimony);
    t.diagnostic(JSON.stringify({crews,testimony,path,gear:inventory('lowTide',{crews,testimony})}));
  }
});
test('Legacy Continue derives decisions from the hall checkpoint and rejects contradictory imports',()=>{
  for(const crews of both)for(const cursor of ['reckoning','duel','keyConfession','testimony','escort','escortDone','signed']){
    const signed=cursor==='signed',publicRoute=cursor==='escort'||cursor==='escortDone';
    const old=JSON.stringify({cursor,record,choices:{crews,testimony:signed||!publicRoute},seen:{4:{crews,testimony:true}}});
    const {doc,map,service}=saveAndResume(open(new Map([[story,old]])));
    assert.equal(JSON.parse(map.get(backup)).story,old);
    assert.equal(doc.campaign.cursor,cursor);
    assert.deepEqual(doc.campaign.choices,signed||publicRoute?{crews,testimony:publicRoute}:{crews});
    assert.deepEqual(doc.lifetime.seen[4],{crews});
    checkGear(doc.campaign);
    const corrupt=JSON.parse(map.get(primary));
    corrupt.campaign.choices.testimony=!publicRoute;
    assert.throws(()=>service.parseImport(JSON.stringify(corrupt)));
    assert.equal(service.commit(corrupt),false);
    assert.deepEqual(open(map).doc,doc);
  }
});
test('Contextual HUD shows the duel tell, remaps input, keeps the cord count and reports archer danger',()=>{
  const elements=new Map();
  global.document={getElementById(id){
    if(!elements.has(id))elements.set(id,{style:{},parentElement:{setAttribute(){}}});
    return elements.get(id);
  }};
  const prefs={guidance:'auto',combatHints:true,bindings:{keys:{guard:'KeyV'}}};
  const display=new AstraPresentation(prefs,new AstraActions(prefs,{}));
  display.reset();
  const foe={name:'Captain Tomoe',type:'tomoe',mode:'wind',hp:1,pos:{x:0,z:-2}};
  const a={hall:{},node:nodes.duel,markers:[],foes:[foe],time:7,yaw:0,
    player:{hp:100,focus:0,pos:{x:0,z:0}}};
  display.values={hint:'Sweep · Q or step inside',boss:{name:'Tomoe · 2 cords',value:2/3}};
  display.render(a);
  assert.equal(elements.get('mission-hint').textContent,'Sweep · V or step inside');
  assert.equal(elements.get('boss-name').textContent,'Tomoe · 2 cords');
  assert.equal(elements.get('boss-hp').style.width,'67%');
  foe.mode='rest';
  display.values={hint:'Tomoe deflected your arrow'};
  display.render(a);
  assert.equal(elements.get('mission-hint').textContent,display.values.hint);
  a.node=nodes.escort;
  Object.assign(foe,{type:'archer',ranged:true,mode:'wind'});
  display.values={hint:'Hold the stairs',extra:'Tomoe moving'};
  display.render(a);
  assert.match(elements.get('mission-hint').textContent,/Arrow.*ahead.*Tomoe moving/);
  assert.equal(elements.get('boss-bar').hidden,true);
  prefs.guidance='clean';
  display.render(a);
  assert.equal(elements.get('mission').hidden,true);
});
