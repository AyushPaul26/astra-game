'use strict';
// CPU integration through the public Arena input boundary. No position edits.
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const root=path.resolve(__dirname,'../..');
const files=[...fs.readFileSync(path.join(root,'index.html'),'utf8').matchAll(/<script defer src="([^"]+)"/g)].map(m=>m[1]);
require('../combat/harness.cjs')(root,files,assert);
const orders=[[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]];
const cases=[], names=['Kavi','Fumi','Emi'],numbers=['07','19','36'];
const distance=(p,x,z)=>Math.hypot(p.x-x,p.z-z);
function run(order,avoid=false){
  let end,cursor='paperGuard',state,time=0,screen,checkpoint;
  const inputs=[],cues=[],journals=[];
  const store=new Map(),storage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)};
  const service=AstraSave.open({storage}),doc=service.load();
  doc.campaign.choices.crews=false;
  const a=new AstraArena(null,{sound:id=>cues.push(id)});
  a.draw=()=>{};
  function enter(id){
    cursor=id;
    a.enter(AstraStory.nodes[id],{difficulty:'standard',motion:false,quality:'performance',sound:false},
      null,false,false,null,{id,save:state,
      objective:()=>{},panel:(key,i)=>screen=[key,i],
      boundary:(id,s)=>{
        cursor=id;state=s;doc.campaign.cursor=id;doc.campaign.market=s;
        assert(service.commit(doc),service.warning);
        assert.deepEqual(AstraSave.open({storage}).load().campaign,doc.campaign);
        journals.push({id,...s});
      },finish:(id,stats,s)=>{state=s;end=id;}});
    assert.equal(a.hero,'Mira');assert.equal(a.kit,'ring');
  }
  function tick(n){
    for(let i=0;i<n;i++){a.tick(1/60,true);time++;assert(!a.dead,'Mira died');}
  }
  function key(k,on){a.input(k,on);inputs.push([time,k,on]);}
  function tap(k){key(k,true);key(k,false);}
  function face(x,z){
    const p=a.player.pos;
    const d=a.yaw-Math.atan2(p.x-x,p.z-z);
    const dx=Math.atan2(Math.sin(d),Math.cos(d))/.006;
    a.pointer(dx,0);inputs.push([time,'pointer',dx,0]);
  }
  function walk(x,z,r=.6){
    const p=a.player.pos;
    if(distance(p,x,z)<r)return;
    face(x,z);key('KeyW',true);
    for(let i=0;i<165&&distance(p,x,z)>r;i++)tick(1);
    key('KeyW',false);tick(14);
    assert(distance(p,x,z)<1.1,JSON.stringify({x,z,pos:p.toArray(),time,order}));
  }
  function visit(k){
    const pt=a.market.points[k];
    walk(pt.x+1.65*Math.sin(pt.face),pt.z+1.65*Math.cos(pt.face));
    face(pt.x,pt.z);tick(2);
    assert.equal(a.market.closeStation(),k,'near '+k+' at '+a.player.pos.toArray());
    screen=null;tap('KeyE');tick(1);
  }
  enter('paperGuard');tick(8);
  visit('carp');for(let i=0;i<3;i++)tap('KeyE');
  assert.equal(state.carp,4);
  walk(0,7);
  function cross(){
    if(a.smokeOpen)return;
    walk(0,2.3);face(0,-6);
    key('KeyS',true);tap('ShiftLeft');tick(21);key('KeyS',false);
    assert(!a.smokeOpen&&a.player.pos.z>3.5);
    tick(35);walk(0,2.3);face(0,-6);
    key('KeyW',true);tap('ShiftLeft');tick(20);key('KeyW',false);
    assert(a.smokeOpen&&a.player.pos.z<1.5&&a.market.pinFeet.visible);
    assert(distance(a.market.pinFeet.position,state.x,state.z)<.02);
    tick(22);
    if(!avoid){
      for(let i=0;i<6&&a.foes.some(e=>e.hp>0);i++){
        tap('KeyJ');tick(85);
      }
      assert.equal(a.stats.kills,2);
      assert(!a.market.ring);
    }
  }
  for(const j of order){
    if(j===2)cross();
    if(!a.smokeOpen)walk(0,6);
    else{
      walk(0,a.player.pos.z);
      walk(0,j===2?-4.8:5.6);
    }
    visit(Astra3D.Market.people[j].key);
    assert.deepEqual(screen,['witness',j]);
    assert(state.heard&1<<j);
    walk(0,a.player.pos.z);
  }
  cross();walk(0,-9);visit('safe');
  assert.equal(a.market.beat.kind,'hatch');
  if(avoid)tap('KeyN');
  else {
    tick(148);
    assert.deepEqual(cues.filter(c=>c==='knock'||c==='scrape'),['knock','knock','scrape']);
  }
  assert.equal(end,'hatch');assert.equal(state.heard,7);
  const kills=a.stats.kills;
  const cutoff=time;
  end=null;
  enter('tokens');tick(8);
  assert(a.smokeOpen&&a.market.state.opened);
  walk(0,-9);visit('book');assert.equal(screen[0],'book');
  for(const j of order){
    const m=a.market;
    m.record(Astra3D.Market.people[j].id);
    const prior=m.state.matched;
    assert(!m.choose(j,'place',numbers[(j+1)%3]));
    assert(m.choose(j,'place',numbers[j]));
    assert(!m.choose(j,'name',names[(j+1)%3]));
    assert.equal(prior,m.state.matched);
    assert(m.choose(j,'name',names[j]));
    assert(!m.choose(j,'name',names[j]));
  }
  assert.equal(state.matched,7);
  walk(0,-9);visit('exit');assert.equal(screen[0],'compare');
  a.market.begin('seal');
  if(avoid)tap('KeyN');else tick(165);
  assert.equal(end,'seal');
  assert.equal(a.player.model.stageRig.pendant.visible,false);
  const out={order,avoid,kills,time,cutoff,boundaries:journals.length,inputs};
  a.clear();return out;
}
for(const order of orders){
  const r=run(order);cases.push(r);
  console.log('PASS',r.order.join(''),r.time,'ticks',r.boundaries,'checkpoints');
}
const bypass=run([0,1,2],true);
assert.equal(bypass.kills,0);
cases.push(bypass);
console.log('PASS safe reached without attacking');
if(process.argv[2])fs.writeFileSync(process.argv[2],JSON.stringify(cases,null,1),{flag:'wx'});
