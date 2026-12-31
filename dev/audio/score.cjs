'use strict';
// Runs the shipped score and effects engine on a recording double of Web Audio.
// It checks what is scheduled. It cannot judge how the music sounds.
const assert=require('node:assert/strict'),{test}=require('node:test'),path=require('node:path'),fs=require('node:fs');
const root=path.resolve(process.argv[2]||process.env.GAME||path.join(__dirname,'../..'));
globalThis.window=globalThis;globalThis.location={protocol:'http:',href:'http://127.0.0.1/'};
for(const file of ['assets/audio/strait.js','assets/audio/shrine.js','engine/music.js','engine/audio.js','engine/story.js'])require(path.join(root,file));
let log=[];
const good=(...x)=>x.forEach(n=>assert.ok(Number.isFinite(n),'non-finite value'));
class Param{constructor(v=0){this.value=v;}}
for(const name of ['setValueAtTime','linearRampToValueAtTime','exponentialRampToValueAtTime'])Param.prototype[name]=function(v,t){good(v,t);assert.ok(t>=0);if(name[0]==='e')assert.ok(v>0,'exponential ramp to zero');this.value=v;this.last=t;};
Param.prototype.setTargetAtTime=function(v,t,k){good(v,t,k);assert.ok(k>0&&t>=0);this.target=v;};
Param.prototype.cancelScheduledValues=function(){};
class Node_{
  constructor(kind,c){this.kind=kind;this.c=c;this.to=[];for(const p of ['gain','frequency','detune','Q','pan','playbackRate','threshold','knee','ratio','attack','release'])this[p]=new Param(p==='gain'||p==='playbackRate'?1:0);}
  connect(n){this.to.push(n);return n;}disconnect(){this.cut=true;}setPeriodicWave(){}
  start(t=0){good(t);assert.ok(t>=this.c.currentTime-1e-6,'started in the past');this.at=t;log.push(this);}stop(t=0){good(t);this.end=t;}
}
class Ctx{
  constructor(){this.currentTime=0;this.sampleRate=48000;this.state='running';this.destination=new Node_('out',this);}
  createBuffer(n,length,rate){const d=Array.from({length:n},()=>new Float32Array(length));return {duration:length/rate,length,getChannelData:i=>d[i],copyToChannel:(x,i)=>d[i].set(x)};}
  createPeriodicWave(){return {};}resume(){return Promise.resolve();}suspend(){return Promise.resolve();}
  async decodeAudioData(data){if(data.byteLength<8)throw Error('bad');return {duration:4};}
}
for(const [k,name] of Object.entries({Gain:'gain',Oscillator:'osc',BiquadFilter:'filter',BufferSource:'source',StereoPanner:'pan',Convolver:'room',DynamicsCompressor:'limit'}))
  Ctx.prototype['create'+k]=function(){return new Node_(name,this);};
const M=AstraMusic,settings=()=>({sound:true,volume:.66,ambienceVolume:.8,dialogueVolume:1,actionVolume:1,uiVolume:.8});
function score(){const c=new Ctx(),s=new M.Score(c,c.createGain());while(!s.ready())s.prepare(50);return {c,s};}
function run(c,s,mood,seconds,opt){log=[];for(const end=c.currentTime+seconds;c.currentTime<end;c.currentTime+=.11)s.play(mood,opt);return log;}

test('Every tone is made in small steps, normalised and finite',()=>{
  const {s}=score();
  for(const [name,b] of Object.entries(s.tones)){
    let peak=0;for(const x of b.getChannelData(0)){assert.ok(Number.isFinite(x),name);peak=Math.max(peak,Math.abs(x));}
    assert.ok(peak>.5&&peak<=1.0001,name+' '+peak);assert.ok(Math.abs(b.getChannelData(0).at(-1))<.01,name+' ends cleanly');
  }
});
test('Five moods each fill three stems for a full cycle without gaps',()=>{
  assert.deepEqual(M.moods,['explore','tension','combat','boss','reunion']);
  for(const mood of M.moods){
    const {c,s}=score(),events=run(c,s,mood,66).slice().sort((a,b)=>a.at-b.at),deck=s.decks[0];
    const reaches=(n,goal,seen=new Set())=>n===goal||!seen.has(n)&&(seen.add(n),(n.to||[]).some(x=>reaches(x,goal,seen)));
    deck.stems.forEach((g,i)=>assert.ok(events.some(e=>reaches(e,g)),mood+' '+M.stems[i]));
    for(let i=1;i<events.length;i++)assert.ok(events[i].at-events[i-1].at<4.3,mood+' silent gap');
    assert.ok(events.length/66<45,mood+' too many voices '+events.length/66);
    assert.equal(s.decks.length,1);
  }
});
test('A mood change crossfades, and rapid changes never pile up',()=>{
  const {c,s}=score();run(c,s,'explore',5);run(c,s,'combat',.3);
  assert.equal(s.decks.length,2);assert.ok(s.decks[0].ending);assert.equal(s.decks[0].out.gain.target,0);assert.ok(s.decks[1].out.gain.target>0);
  run(c,s,'combat',9);assert.equal(s.decks.length,1);
  for(let i=0;i<40;i++)run(c,s,M.moods[i%5],.12);
  assert.ok(s.decks.length<=3);assert.equal(s.decks.filter(d=>!d.ending).length,1);
  run(c,s,null,8);assert.equal(s.decks.length,0);
});
test('A long stall skips ahead and does not bunch notes',()=>{
  const {c,s}=score();run(c,s,'combat',4);c.currentTime+=20;const n=run(c,s,'combat',.2).length;assert.ok(n<120,String(n));
});
test('Every story node has a mood that exists',()=>{
  for(const id of Object.keys(AstraStory.nodes)){assert.ok(M.moods.includes(M.scenes[id]),id);}
  for(const id of Object.keys(M.scenes))assert.ok(AstraStory.nodes[id],id);
  for(const m of M.moods)assert.match(M.words[m],/^\[.+\]$/);
});
test('Fights raise the music, and it calms after the last foe',()=>{
  const k=new M.Conductor(),player={pos:{x:0,z:0}},foe=(x,hp=5)=>({hp,pos:{x,z:0}});
  const at=(id,foes,t,extra)=>k.choose({mode:'play',id,node:AstraStory.nodes[id],arena:{active:true,player,foes,...extra}},t).mood;
  assert.equal(at('stairs',[],0),'tension');assert.equal(at('stairs',[foe(4)],1),'combat');
  assert.equal(at('stairs',[foe(4,0)],3),'combat');assert.equal(at('stairs',[foe(4,0)],5),'tension');
  assert.equal(at('stairs',[foe(40)],20),'tension');
  assert.equal(at('duel',[foe(3)],30),'boss');assert.equal(at('oniFight',[foe(5)],40),'boss');
  assert.equal(at('stairs',[foe(2)],50,{dead:true}),'tension');
  assert.equal(k.choose({mode:'end',id:'endSilence',node:AstraStory.nodes.endSilence},60).levels[2],0);
});
test('Music captions wait for a settled mood and do not repeat',()=>{
  const k=new M.Conductor();
  assert.equal(k.caption('combat',0),'');assert.equal(k.caption('combat',2),M.words.combat);assert.equal(k.caption('combat',4),'');
  k.caption('tension',5);k.caption('combat',6);assert.equal(k.caption('combat',9),'');
});
test('Recordings replace a mood, and a broken file keeps the live score',async()=>{
  const store=files=>({has:(kind,n)=>kind==='music'&&n in files,load:async(kind,n)=>files[n]});
  globalThis.AstraAssets=store({'combat-pulse':new ArrayBuffer(64),'combat-drone':new ArrayBuffer(64),boss:new ArrayBuffer(2)});
  const {c,s}=score();run(c,s,'combat',.3);await new Promise(r=>setTimeout(r,5));
  const live=s.decks.find(d=>!d.ending);assert.equal(live.files.length,2);assert.ok(live.files.every(f=>f.loop));
  const n=run(c,s,'combat',6).length;assert.equal(n,0);
  run(c,s,'boss',.3);await new Promise(r=>setTimeout(r,5));assert.ok(!s.decks.find(d=>!d.ending).files);assert.ok(run(c,s,'boss',4).length>20);
  delete globalThis.AstraAssets;
});
test('Music and effects follow the five sliders',()=>{
  const c=new Ctx(),a=new GameAudio(settings());a.setup(c);
  a.settings.ambienceVolume=.2;a.settings.actionVolume=0;a.mix();
  assert.equal(a.buses.ambience.gain.target,.2);assert.equal(a.buses.action.gain.target,0);
  const state={mode:'title'};for(let i=0;i<60;i++){c.currentTime+=.11;a.score(state);}
  assert.ok(a.music.input.to.includes(a.buses.ambience));assert.equal(a.music.mood,'explore');
  a.settings.music=false;for(let i=0;i<90;i++){c.currentTime+=.11;a.score(state);}
  assert.equal(a.music.decks.length,0);
});
test('Signals have their own clear clips, duck the music and vary the footsteps',()=>{
  const c=new Ctx(),a=new GameAudio(settings());a.setup(c);for(let i=0;i<60;i++){c.currentTime+=.11;a.score({mode:'title'});}
  for(const id of ['motif','knock','scrape','voiceKavi','voiceFumi','voiceEmi','whisper','bell','parry','drawCreak','stepWood','stepWet','stepWater','stepStone'])assert.ok(a.bank[id]?.length,id);
  assert.ok(a.bank.motif[0].duration>1.5);
  for(const id of ['motif','voiceKavi','bell']){c.currentTime+=3;a.music.input.gain.target=1;let low=9;const g=a.music.input.gain,set=g.setTargetAtTime;g.setTargetAtTime=function(v,...x){low=Math.min(low,v);return set.call(this,v,...x);};a.fx(id);g.setTargetAtTime=set;assert.ok(low<.25,id+' '+low);}
  let last;for(let i=0;i<24;i++){c.currentTime+=.4;log=[];a.fx('stepWood');const b=log[0].buffer;assert.notEqual(b,last);last=b;}
  log=[];c.currentTime+=5;a.fx('motif',0,0,.8);assert.ok(Math.abs(log[0].at-c.currentTime-.8)<1e-6);
});
test('Without the new files the older sounds still play',()=>{
  const m=window.AstraMusic,b=window.AstraShrineSounds;window.AstraMusic=window.AstraShrineSounds=undefined;
  const c=new Ctx(),a=new GameAudio(settings());a.setup(c);assert.equal(a.score({mode:'title'}),'');log=[];a.fx('parry');a.fx('motif');assert.ok(log.length>2);
  window.AstraMusic=m;window.AstraShrineSounds=b;
});
test('The shipped audio stays small',()=>{
  const size=['assets/audio/shrine.js','engine/music.js'].reduce((n,f)=>n+fs.statSync(path.join(root,f)).size,0);assert.ok(size<5e6,String(size));
});
