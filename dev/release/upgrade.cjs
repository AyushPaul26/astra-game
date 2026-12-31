'use strict';
// Generate a previous-version profile using the previous service. No browser or disk writes.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {test}=require('node:test');
const base=path.resolve(__dirname,'../..');
function code(dir){
  const c=vm.createContext({});
  vm.runInContext('window=globalThis',c);
  for(const name of ['story','controls','save'])
    vm.runInContext(fs.readFileSync(path.join(dir,'engine',name+'.js'),'utf8'),c);
  return c.AstraSave;
}
const prior=code(path.resolve(process.env.ASTRA_OLD||path.join(base,'tmp/release/stage17/game')));
const next=code(path.resolve(process.env.ASTRA_GAME||base)),k=next.keys;
function store(){
  const s=new Map();
  return {getItem:key=>s.get(key)??null,setItem:(key,value)=>s.set(key,value),removeItem:key=>s.delete(key)};
}
function fixture(){
  const storage=store(),old=prior.open({storage});
  const doc=old.load();
  doc.campaign.cursor='lastChoice';
  doc.campaign.choices={crews:true,testimony:true};
  doc.campaign.record={kills:29,retries:3,parries:9};
  doc.lifetime.seen[6]=doc.campaign.choices;
  doc.lifetime.endings=['Silence'];
  Object.assign(doc.settings,{difficulty:'standard',captionScale:1.35,motion:true});
  assert.equal(old.commit(doc),true);
  assert(!('castScenes' in doc.settings));
  return {storage,raw:old.exportText(doc)};
}
test('Stage 17 Continue, choices, unlocks and accessibility survive opening, publication and reload',()=>{
  const {storage,raw}=fixture(),s=next.open({storage});
  const d=s.load();
  assert.equal(d.campaign.cursor,'lastChoice',s.warning);
  assert.equal(d.settings.castScenes,true);
  assert.deepEqual(JSON.parse(s.exportText()),{...JSON.parse(raw),settings:{...JSON.parse(raw).settings,castScenes:true}});
  assert.equal(s.commit(d),true);
  assert.equal(next.open({storage}).load().campaign.record.kills,29);
});
test('export from the old build imports strictly with the one historical omission',()=>{
  const {storage,raw}=fixture(),s=next.open({storage});
  assert.equal(s.parseImport(raw).campaign.cursor,'lastChoice');
  for(const corrupt of [d=>delete d.settings.sound,d=>d.settings.castScenes='yes',
      d=>d.version=1,d=>d.campaign.record.kills=-1,d=>d.settings.badField=1]){
    const doc=JSON.parse(raw);corrupt(doc);
    assert.throws(()=>s.parseImport(JSON.stringify(doc)));
  }
});
test('a damaged primary still restores the previous v2 backup',()=>{
  const {storage}=fixture();
  storage.setItem(k.primary,'{"version":2,');
  const s=next.open({storage});
  assert.equal(s.load().campaign.cursor,'lastChoice');
  assert.match(s.warning,/last good/);
});
test('an old valid primary outranks legacy raw data and can be restored after a later save',()=>{
  const {storage}=fixture();
  storage.setItem(k.backup,JSON.stringify({story:JSON.stringify({cursor:'opening'}),settings:null}));
  const s=next.open({storage}),d=s.load();
  assert.equal(d.campaign.cursor,'lastChoice');
  d.campaign.cursor='keeper';assert(s.commit(d));
  const t=next.open({storage});t.load();assert(t.restore());
  assert.equal(next.open({storage}).load().campaign.cursor,'lastChoice');
});
