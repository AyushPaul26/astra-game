'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const root=require('node:path').resolve(__dirname,'../../dist/astra-web/engine');
global.window=globalThis;
for(const name of ['story','controls','save','display'])require(root+'/'+name+'.js');
const fixture=()=>{
  const map=new Map();
  const storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
  return ()=>AstraSave.open({storage});
};
test('legacy and auto pixel budgets stay stable',()=>{
  const service=fixture()();
  const profile=service.load();
  assert.equal(profile.version,2);
  assert.ok(!Object.hasOwn(profile.settings,'display'));
  for(const [quality,scale,shadow] of [['low',.6,512],['performance',.6,512],['balanced',.8,1024],['high',1,1536],['native',1,1536],['ultra',1,2048]]){
    const opts=AstraDisplay.resolve({quality});
    assert.equal(opts.scale,scale);assert.equal(opts.shadowSize,shadow);
  }
  assert.equal(AstraDisplay.resolve(profile.settings,true).scale,.6);
  assert.equal(AstraDisplay.resolve(profile.settings,false).scale,.8);
  assert.equal(AstraDisplay.resolve({cameraWide:true}).fov,61);
  assert.equal(AstraDisplay.resolve({quality:'native',waterReflection:false}).reflections,'off');
});
test('custom profile survives v2 export, import and separate reader',()=>{
  const open=fixture(),s=open(),doc=s.load();
  const display={base:'balanced',fps:45,fov:72,shake:.4,aa:'edge',ao:'on',shadow:'economy',texture:'compact',post:'detail',vegetation:'sparse',particles:'light'};
  Object.assign(doc.settings,{display,quality:'custom',renderScale:'0.9',reflections:'mirror'});
  assert.ok(s.commit(doc));
  const saved=open().load();
  assert.deepEqual(saved.settings.display,display);
  assert.deepEqual(s.parseImport(s.exportText(saved)).settings.display,display);
  const plan=AstraDisplay.resolve(saved.settings);
  assert.equal(plan.scale,.9);assert.equal(plan.reflections,'mirror');
  assert.equal(plan.shake,.4);
  assert.equal(AstraDisplay.resolve({...saved.settings,motion:true}).shake,0);
  assert.equal(AstraDisplay.resolve({...saved.settings,motion:true}).shadowSize,512);
});
test('unsafe v2 quality fields are rejected without altering valid data',()=>{
  const open=fixture(),s=open(),d=s.load();
  const valid=structuredClone(d);assert.ok(s.commit(valid));
  d.settings.display={base:'unknown',shadow:'8k',aa:1,ao:'no',texture:null,vegetation:[],particles:{},post:true,fps:-60,shake:5,fov:'90'};
  assert.throws(()=>s.parseImport(JSON.stringify(d)),/version 2 profile/);
  assert.deepEqual(open().load(),valid);
  const legacy=AstraSave.open({storage:{getItem:k=>k==='astra-settings-01'?JSON.stringify(d.settings):null,setItem(){}}});
  assert.ok(!legacy.load().settings.display);
});
