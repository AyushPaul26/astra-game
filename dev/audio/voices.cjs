'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {test}=require('node:test'),lines=require('./lines.cjs'),manifest=require('./manifest.json');
const root=path.resolve(process.argv[2]||path.join(__dirname,'../..'));
globalThis.window=globalThis;
const load=file=>require(path.join(root,file));
for(const file of ['assets/drop-in.js','engine/audio.js','engine/story.js','engine/controls.js','engine/save.js'])load(file);
const wait=()=>new Promise(resolve=>setImmediate(resolve));
test('Source, content hashes, duplicate references and shipped clips agree',()=>{
  assert.equal(manifest.length,lines.length);
  const release=require('../beta/runtime.json');
  let size=0;
  for(const [i,l] of manifest.entries()){
    for(const k of Object.keys(lines[i]))assert.equal(l[k],lines[i][k],l.id+' '+k);
    assert.ok(l.text&&!/[\[\]]/.test(l.text)&&l.duration>0&&l.voiceId&&l.settings.speed&&l.peak<0);
    assert.equal(l.file,'assets/'+AstraDropIn.voice[l.id]);assert.equal(l.duration,AstraDropIn.voiceSeconds[l.id]);
    if(l.id!==l.clip)continue;
    const raw=fs.readFileSync(path.join(root,l.file));
    assert.equal(raw.length,l.bytes);assert.equal(raw.subarray(0,4).toString(),'OggS');
    assert.equal(raw[raw.indexOf('OpusHead')+9],1);
    load(l.file+'.js');
    assert.deepEqual(Buffer.from(AstraDropInData[AstraDropIn.voice[l.id]],'base64'),raw);
    assert.ok(release[l.file]&&release[l.file+'.js']);
  }
  for(const f of Object.keys(release))if(/^assets\/audio\/(music|voice)\//.test(f))size+=fs.statSync(path.join(root,f)).size;
  assert.ok(size<25e6,String(size));
});
function fixture(){
  const starts=[],loads=[];
  const gain=()=>({gain:{cancelScheduledValues(){},setTargetAtTime(v){this.value=v;}}});
  const a=new GameAudio({sound:true,volume:.8,dialogueVolume:1,actionVolume:1});
  a.speech=gain();a.buses.action=gain();a.music={speech:gain()};
  a.context={currentTime:1,state:'running',
    async suspend(){this.state='suspended';},async resume(){this.state='running';},
    async decodeAudioData(data){if(!data.byteLength)throw Error('bad buffer');return {duration:2};},
    createBufferSource(){return {connect(){},start(t){this.at=t;starts.push(this);},stop(){this.stopped=true;},disconnect(){this.cut=true;}};}
  };
  globalThis.AstraAssets={has:(_,id)=>!!AstraDropIn.voice[id],voiceSeconds:id=>AstraDropIn.voiceSeconds[id],
    load:async(kind,id)=>{loads.push(id);return new ArrayBuffer(5);}};
  return {a,starts,loads};
}
test('Only the active scene loads. Next replaces the voice, pause keeps its position, skip and exit cancel',async()=>{
  const {a,starts,loads}=fixture();
  a.prepareLines('opening');assert.equal(loads.length,5);assert.ok(loads.every(id=>id.startsWith('opening-')));
  a.speak('opening-00');await wait();
  assert.equal(starts.length,1);assert.ok(a.music.speech.gain.value<1);
  a.pause(true);assert.equal(a.context.state,'suspended');a.pause(false);
  assert.equal(a.context.state,'running');assert.equal(starts.length,1);assert.ok(!starts[0].stopped);
  a.speak('opening-01');assert.ok(starts[0].stopped);await wait();
  assert.equal(starts.length,2);a.speak(null);assert.ok(starts[1].stopped);
  a.speak('opening-02');a.clear();await wait();assert.equal(starts.length,2);
  assert.equal(a.lines.size,0);assert.equal(a.music.speech.gain.value,1);
});
test('Late decode after Skip, missing and corrupt clips and muted voices are silent',async()=>{
  const {a,starts}=fixture();
  let resolve;
  AstraAssets.load=()=>new Promise(done=>{resolve=done;});
  a.speak('cut-01');a.stopSpeech();resolve(new ArrayBuffer(8));await wait();
  a.speak('unknown');await wait();
  AstraAssets.load=async()=>null;a.speak('cut-02');await wait();
  AstraAssets.load=async()=>new ArrayBuffer(0);a.speak('cut-03');await wait();
  a.settings.voices=false;a.speak('opening-02');await wait();
  assert.equal(a.line,null);assert.equal(starts.length,0);
});
test('Signals have priority, queued replies and old onended callbacks cannot cross a skip',async()=>{
  const {a,starts}=fixture();a.protectedUntil=3;
  a.speak('market-witness-00',0,['market-mira-02']);await wait();
  assert.equal(starts[0].at,3);const stale=starts[0].onended;
  a.speak('market-witness-01');await wait();stale();await wait();
  assert.equal(starts.length,2);assert.equal(a.line.id,'market-witness-01');
  a.clear();assert.ok(starts[1].stopped);
});
test('Strict v2 saves stay sparse with absent settings and reject malformed voice flags',()=>{
  const data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
  const s=AstraSave.open({storage}),doc=s.load();
  assert.ok(!('voices' in doc.settings));assert.ok(!('music' in doc.settings));
  assert.deepEqual(s.parseImport(s.exportText(doc)),doc);
  for(const flag of [false,true]){
    doc.settings.voices=flag;assert.ok(s.commit(doc));
    assert.deepEqual(AstraSave.open({storage}).load(),doc);
  }
  doc.settings.voices=1;assert.throws(()=>s.parseImport(JSON.stringify(doc)));
});
test('The scraped-sleeve checkpoint leaves time for the full restarted reply',()=>{
  const A={mat:()=>null,v:(x,y,z)=>({x,y,z})};
  require('node:vm').runInNewContext(fs.readFileSync(path.join(root,'engine/port.js'),'utf8'),
                                    {Astra3D:A,AstraStory});
  const p=Object.create(A.Port.prototype);
  const length=AstraDropIn.voiceSeconds['twoKnocks-02'];
  Object.assign(p,{a:{hooks:{voiceLength:()=>length}},clip:'twoKnocks-02',resumedReply:true});
  const dt=1/60;
  assert.ok((5.6-3.8)/p.storyDelta(dt)*dt>=length+.19);
  p.a.hooks.voiceLength=()=>0;
  assert.equal(p.storyDelta(dt),dt);
  p.resumedReply=false;
  p.a.hooks.voiceLength=()=>length;
  assert.equal(p.storyDelta(dt),dt);
});
