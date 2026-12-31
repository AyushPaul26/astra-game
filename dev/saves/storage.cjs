'use strict';
// Run from the game root with node dev/saves/storage.cjs. Never open a real profile.
const assert = require('node:assert/strict');
const { test } = require('node:test');
global.window = globalThis;
Object.defineProperty(window, 'localStorage', {
  get() { throw new Error('Storage access denied'); }
});
require('../../engine/story.js');
require('../../engine/controls.js');
require('../../engine/save.js');
const { AstraSave } = window;
const story = 'astra-story-01', preferences = 'astra-settings-01';
const primary = 'astra-profile-02', good = primary + '-good', backup = 'astra-legacy-backup-01';

// Every case owns its store. The only durable observations come from a separate
// service instance reading a copy of these strings, including after a fault.
class Store {
  constructor(seed = {}) {
    this.values = new Map(Object.entries(seed));
    this.writes = [];
  }
  getItem(key) {
    if (this.denyRead) throw new Error('Read denied');
    return this.values.get(key) ?? null;
  }
  setItem(key, value) {
    this.writes.push(key);
    if (this.reject === key || this.reject === '*') throw new Error('Quota exceeded');
    if (this.drop !== key) this.values.set(key, String(value));
  }
  removeItem(key) { this.values.delete(key); }
  copy() { return new Store(this.strings()); }
  strings() { return Object.fromEntries(this.values); }
}

function open(storage) {
  const service = AstraSave.open({storage});
  return { service, data: service.load() };
}
function legacy(save, prefs = {}) {
  return new Store({[story]: JSON.stringify(save), [preferences]: JSON.stringify(prefs)});
}
function campaign(cursor = 'lastChoice') {
  const crews = false, testimony = true;
  return {cursor, choices:{crews, testimony},
    seen:{0:{},1:{},2:{},3:{crews},4:{crews},5:{crews,testimony},6:{crews,testimony}},
    endings:['Keeper','Silence'], record:{kills:41, parries:5, retries:3}};
}
function settings() {
  return {quality:'high', difficulty:'standard', guardToggle:'true', captions:'0',
    motion:1, sound:'false', lookX:1.25, volume:0, bindings:{keys:{strike:'KeyI'}}};
}
function checkWarning(service) {
  assert.equal(typeof service.warning,'string');
  assert.ok(service.warning.trim(), 'expected a persistent failure message');
}
function newGame(storage) {
  const {service,data} = open(storage);
  data.campaign.cursor = 'opening';
  data.lifetime.seen[0] = {};
  assert.equal(service.commit(data),true);
  return {service,data};
}

test('A clean profile has no Continue or unlocks and defaults to Story', () => {
  const {data} = open(new Store());
  assert.equal(data.version, 2);
  assert.equal(data.campaign.cursor, null);
  assert.deepEqual(data.campaign.choices, {});
  assert.deepEqual(data.campaign.record, {kills:0, parries:0, retries:0});
  assert.deepEqual(data.lifetime, {seen:{}, endings:[]});
  assert.equal(data.settings.difficulty, 'story');
});

test('Legacy migration keeps exact originals, real choices, unlocks, bindings and accessibility', () => {
  const original = campaign(), source = campaign();
  source.choices = {crews:'false', testimony:'1'};
  const store = legacy(source, settings());
  const raw = store.strings();
  const {data} = open(store);
  assert.equal(data.campaign.cursor, original.cursor);
  assert.deepEqual(data.campaign.choices, original.choices);
  assert.deepEqual(data.campaign.record, original.record);
  assert.deepEqual(data.lifetime.seen, original.seen);
  assert.deepEqual(data.lifetime.endings, original.endings);
  for (const [k,v] of Object.entries({quality:'native', difficulty:'standard', guardToggle:true,
    captions:false, motion:true, sound:false, lookX:1.25, volume:0})) assert.equal(data.settings[k],v,k);
  assert.equal(data.settings.bindings.keys.strike,'KeyI');
  assert.equal(store.getItem(story),raw[story]);
  assert.equal(store.getItem(preferences),raw[preferences]);
  const savedBackup = JSON.parse(store.getItem(backup));
  assert.equal(savedBackup.story, raw[story]);
  assert.equal(savedBackup.settings, raw[preferences]);
  assert.ok(store.writes.indexOf(backup) < store.writes.indexOf(primary));
  assert.deepEqual(open(store.copy()).data,data);
});

test('Legacy low maps to Performance, malformed settings fall back per field', () => {
  const store = legacy({cursor:'moor'}, {quality:'low',difficulty:'hard',bowTap:[],motion:'0',
    volume:-5, lookX:{}, touch:'false', guardToggle:'1',bindings:{keys:{strike:55},pad:[],mouse:null}});
  const {data:{settings:s}} = open(store);
  assert.equal(s.quality,'performance');
  assert.equal(s.difficulty,'story');
  assert.equal(s.bowTap,'cancel');
  assert.equal(s.motion,false);
  assert.equal(s.touch,false);
  assert.equal(s.guardToggle,true);
  assert.ok(Number.isFinite(s.volume) && s.volume >= 0 && s.volume <= 1);
  assert.ok(Number.isFinite(s.lookX) && s.lookX >= .25 && s.lookX <= 2);
  assert.notEqual(s.bindings?.keys?.strike,55);
});

test('Bad legacy records cannot introduce choices, invalid numbers or bogus unlocks', () => {
  const store = legacy({cursor:'arrival', choices:{crews:true,testimony:true},
    record:{kills:-3,parries:'forty',retries:2},seen:{1:{crews:true},99:'bogus'},
    endings:['Shared','Shared',null,'bogus'],port:{id:'twoKnocks',scraped:true}});
  const {data:{campaign:c,lifetime:l}} = open(store);
  assert.deepEqual(c.choices,{});
  assert.deepEqual(c.record,{kills:0,parries:0,retries:2});
  assert.ok(!c.port);
  assert.deepEqual(l.endings,['Shared']);
  assert.deepEqual(l.seen[1],{});
  assert.ok(!Object.hasOwn(l.seen,'99'));
});

test('Legacy inherited names and unknown nodes cannot manufacture a Continue', () => {
  for (const cursor of ['missing-node','constructor','toString','__proto__',['gateFight'],12]) {
    const {data} = open(legacy({cursor,record:null,choices:[],seen:'wrong',endings:{}}));
    assert.equal(data.campaign.cursor, null);
    assert.deepEqual(data.campaign.choices, {});
    assert.deepEqual(data.lifetime.endings, []);
  }
});

test('Truncated story still allows valid settings and raw recovery', () => {
  const fragment='{"cursor":"dawn","record":';
  const store = new Store({[story]:fragment, [preferences]:JSON.stringify({contrast:true})});
  const {data} = open(store);
  assert.equal(data.campaign.cursor,null);
  assert.equal(data.settings.contrast,true);
  assert.equal(store.getItem(story),fragment);
  assert.equal(JSON.parse(store.getItem(backup)).story,fragment);
});

test('Wave-two and post-scrape checkpoints round trip through migration, disk and import', () => {
  for (const id of ['gateFight','twoKnocks']) {
    const done=id==='twoKnocks';
    const port={id, x:done?1.87:.45, z:done?-11.63:-9.91, face:.27, yaw:-1.23, pitch:.24,
      wave:2,lost:true,safe:true,knocks:done?2:0,scraped:done,argued:true,stats:{kills:done?5:3,parries:0,retries:0}};
    const store=legacy({cursor:id,port,seen:{0:{},1:{}}});
    const {service,data}=open(store);
    const saved = open(store.copy()).data;
    assert.deepEqual(saved,data);
    const imported = service.parseImport(service.exportText(data));
    for (const [key,value] of Object.entries(port)) {
      assert.deepEqual(imported.campaign.port[key],value,key);
    }
  }
});

test('A malformed port cannot persist impossible facing, duplicate signals or late flags', () => {
  const store = legacy({cursor:'lamp',port:{id:'lamp',wave:2,safe:'true',lost:'1',
    x:[],z:4,face:1e12,yaw:'east',pitch:7,stats:{kills:-1,retries:1.5},knocks:2,
    argued:'false',scraped:1,queuedLight:'true',waterPrompt:true,looked:true,pinReady:true}});
  const {service,data}=open(store);
  const p=data.campaign.port;
  assert.ok(p);
  for (const key of ['face','yaw','pitch','x','z']) assert.equal(p[key],undefined,key);
  assert.equal(p.wave,0);
  assert.equal(p.knocks,0);
  assert.equal(p.queuedLight,true);
  for (const key of ['safe','lost','argued','scraped','waterPrompt','looked','pinReady'])
    assert.equal(p[key],false,key);
  assert.deepEqual(p.stats,{kills:0,parries:0,retries:0});
  const invalid=structuredClone(data);
  invalid.campaign.port.looked=true;
  assert.throws(()=>service.parseImport(JSON.stringify(invalid)));
  assert.equal(service.commit(invalid),false);
  checkWarning(service);
  assert.deepEqual(open(store.copy()).data,data);
});

test('Denied browser storage getter and denied reads stay playable without a false save', () => {
  const storage = new Store();
  storage.denyRead=true;
  for (const options of [{}, {storage}]) {
    const service = AstraSave.open(options);
    const data = service.load();
    assert.equal(data.campaign.cursor,null);
    checkWarning(service);
    data.campaign.cursor='opening';
    assert.equal(service.commit(data),false);
    assert.ok(!service.saved()?.campaign.cursor);
    checkWarning(service);
    assert.equal(service.parseImport(service.exportText(data)).campaign.cursor,'opening');
  }
});

test('A first failed write leaves an empty title checkpoint and allows a portable export', () => {
  for (const target of ['*',primary]) {
    const store = new Store();
    store.reject=target;
    const {service,data}=open(store);
    data.campaign.cursor='opening';
    data.lifetime.seen[0]={};
    assert.equal(service.commit(data),false);
    checkWarning(service);
    assert.ok(!service.saved()?.campaign.cursor);
    assert.equal(open(store.copy()).data.campaign.cursor,null);
    const other = new Store();
    const fresh = open(other).service;
    const incoming=fresh.parseImport(service.exportText(data));
    assert.equal(fresh.commit(incoming),true);
    assert.equal(open(other.copy()).data.campaign.cursor,'opening');
  }
});

test('The first confirmed save remains recoverable if its primary becomes unreadable', () => {
  const store=new Store();
  const {service}=newGame(store);
  const original=service.saved();
  const damaged=store.copy();
  damaged.setItem(primary,'{"version":2,"campaign":{');
  const recovered=open(damaged);
  checkWarning(recovered.service);
  assert.deepEqual(recovered.data,original);
  assert.equal(recovered.service.restore(),true);
  assert.deepEqual(open(damaged.copy()).data,original);
});

test('Quota failure or silent dropped writes never move the durable checkpoint', () => {
  for (const fault of ['reject','drop']) {
    const store = new Store();
    const {service,data} = newGame(store);
    data.campaign.cursor='moor';
    store[fault]=primary;
    assert.equal(service.commit(data),false);
    checkWarning(service);
    assert.equal(service.saved().campaign.cursor,'opening');
    assert.equal(open(store.copy()).data.campaign.cursor,'opening');
    store[fault]=null;
    assert.equal(service.commit(data),true);
    assert.equal(open(store.copy()).data.campaign.cursor,'moor');
    assert.ok(!service.warning);
  }
});

test('In-memory edits and caller-owned copies cannot contaminate saved state', () => {
  const store = new Store();
  const {service,data}=newGame(store);
  const snapshot=service.saved();
  data.campaign.record.kills=500;
  snapshot.lifetime.seen[0].testimony=true;
  assert.equal(service.saved().campaign.record.kills,0);
  assert.deepEqual(service.saved().lifetime.seen[0],{});
  assert.deepEqual(open(store.copy()).data,service.saved());
});

test('Failure to rotate the previous record blocks a destructive replacement', () => {
  const store=new Store();
  const {service,data}=newGame(store);
  data.campaign.cursor='moor';
  assert.equal(service.commit(data),true);
  const snapshot=store.strings();
  store.reject=good;
  data.campaign.cursor='cut';
  assert.equal(service.commit(data),false);
  assert.deepEqual(store.strings(),snapshot);
  assert.equal(service.saved().campaign.cursor,'moor');
  checkWarning(service);
});

test('A failed publish preserves both Continue and the prior recovery slot', () => {
  const store=new Store();
  const {service,data}=newGame(store);
  data.campaign.cursor='moor';
  assert.equal(service.commit(data),true);
  assert.equal(service.previous().campaign.cursor,'opening');
  store.reject=primary;
  data.campaign.cursor='cut';
  assert.equal(service.commit(data),false);
  checkWarning(service);
  assert.equal(service.saved().campaign.cursor,'moor');
  const reload=open(store.copy());
  assert.equal(reload.data.campaign.cursor,'moor');
  assert.equal(reload.service.previous().campaign.cursor,'opening');
});

test('An old tab cannot replace a newer Continue and can export its own run', () => {
  const store = new Store();
  const first = newGame(store);
  const second = open(store);
  second.data.campaign.cursor='cut';
  assert.equal(second.service.commit(second.data),true);
  const durable=store.strings();
  first.data.campaign.cursor='moor';
  assert.equal(first.service.commit(first.data),false);
  checkWarning(first.service);
  assert.deepEqual(store.strings(),durable);
  assert.equal(open(store.copy()).data.campaign.cursor,'cut');
  assert.equal(first.service.parseImport(first.service.exportText(first.data)).campaign.cursor,'moor');
});

test('Truncated, wrong-version and invalid-node primaries recover the previous valid record', () => {
  const store = new Store();
  const {service,data}=newGame(store);
  const previous=service.saved();
  data.campaign.cursor='moor';
  assert.equal(service.commit(data),true);
  const current=service.saved();
  assert.ok(store.getItem(good));
  for (const raw of ['{"version":2,', 'null', JSON.stringify({...current,version:999}),
    JSON.stringify({...current,campaign:{...current.campaign,cursor:'not-a-node'}})]) {
    const broken = store.copy();
    broken.setItem(primary,raw);
    const recovered = open(broken);
    checkWarning(recovered.service);
    assert.deepEqual(recovered.data,previous);
    assert.equal(broken.getItem(primary),raw,'Do not destroy corrupt source while opening it');
    assert.equal(recovered.service.restore(),true);
    assert.deepEqual(open(broken.copy()).data,previous);
  }
});

test('Migration stops before replacing progress when the backup or main write fails', () => {
  for (const key of [backup,primary]) {
    const store=legacy(campaign(),settings());
    const raw=store.strings();
    store.reject=key;
    const {service,data}=open(store);
    checkWarning(service);
    assert.equal(data.campaign.cursor,'lastChoice');
    assert.equal(store.getItem(primary),null);
    assert.equal(store.getItem(story),raw[story]);
    assert.equal(store.getItem(preferences),raw[preferences]);
    assert.equal(open(store.copy()).data.campaign.cursor,'lastChoice');
  }
});

test('Re-run the original migration after a broken migration without a player profile', () => {
  const store=legacy(campaign(),settings());
  const original=open(store).data;
  const rawBackup=store.getItem(backup);
  store.setItem(primary,'{"version":2,');
  store.setItem(good,'[false]');
  store.removeItem(story);
  store.removeItem(preferences);
  const {service}=open(store);
  checkWarning(service);
  assert.equal(service.restoreLegacy(),true);
  assert.equal(store.getItem(backup),rawBackup);
  assert.deepEqual(open(store.copy()).data,original);
});

test('Invalid imports leave the existing campaign and every stored string untouched', () => {
  const store=legacy(campaign(),settings());
  const {service,data}=open(store);
  const snapshot=store.strings();
  const edits=[
    d=>d.version=99, d=>d.campaign.cursor='bad-id', d=>d.campaign.cursor='constructor',
    d=>d.campaign.choices.crews='false', d=>d.campaign.record.kills=-1, d=>d.campaign.record=null,
    d=>d.settings.difficulty='unknown', d=>d.settings=null, d=>d.lifetime.seen[1]=[],
    d=>d.lifetime.endings=['unknown'], d=>d.campaign.port={id:'lamp',stats:{kills:'bad'}}
  ];
  const inputs=['null','{}','[]','{"version":2', ...edits.map(edit=>{
    const doc=JSON.parse(service.exportText(data));
    edit(doc);
    return JSON.stringify(doc);
  })];
  for (const [index,text] of inputs.entries()) {
    assert.throws(()=>service.parseImport(text), 'invalid import '+index);
  }
  assert.deepEqual(store.strings(),snapshot);
  assert.deepEqual(service.saved(),data);
});
