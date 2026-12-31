'use strict';
// CPU-only replay of the Chapter I controls at 60 Hz. Each load creates a new
// Arena from a validated save. No browser storage, position edits or HP edits.
const {test,before}=require('node:test');
const {gate,assert}=require('../exchange/harness.cjs');
const {inputs}=require('../profile/inputs.json').arrival;
require('../../engine/controls.js');
require('../../engine/save.js');

const cues=run=>run.report().events.map(e=>e[2]).filter(c=>['collect','bell','knock','scrape'].includes(c));
const snapshot=({t,...save})=>save; // t is the diagnostic timestamp added by the harness
let journal;
before(()=>{
  const run=gate({id:'arrival'});
  try{
    for(const [tick,code,value,dy] of inputs){
      run.step(tick-run.ticks);
      assert.equal(run.ticks,tick);
      if(code==='pointer')run.turn(value,dy);
      else if(value)run.down(code);
      else run.up(code);
    }
    run.until(()=>run.a.port.looked,400);
    run.press('KeyE');
    assert.equal(run.a.end,'debt');
    assert.deepEqual(cues(run),['collect','bell','knock','knock','scrape']);
    journal=run.a.snaps.map(snapshot);
  }finally{run.a.clear();}
});

function reload(save,check){
  assert.ok(save,'missing boundary');
  const raw=new Map();
  const storage={getItem:k=>raw.get(k)??null,setItem:(k,v)=>raw.set(k,String(v)),removeItem:k=>raw.delete(k)};
  const service=AstraSave.open({storage}),doc=service.load();
  doc.lifetime.seen={0:{},1:{}};
  doc.campaign.cursor=save.id;
  doc.campaign.port=save;
  assert.equal(service.commit(doc),true,service.warning);
  const fresh=AstraSave.open({storage}),data=fresh.load();
  assert.deepEqual(data,doc);
  assert.deepEqual(fresh.parseImport(fresh.exportText()),doc);
  const run=gate({id:data.campaign.cursor,save:data.campaign.port});
  try{
    assert.deepEqual(run.a.port.snapshot(),save,'restored '+save.id);
    assert.deepEqual(cues(run),[]);
    const lit=!['arrival','lamp'].includes(save.id);
    assert.equal(!!run.a.port.marker.done,lit);
    assert.equal(run.a.port.carry,!lit);
    check(run);
  }finally{run.a.clear();}
}

test('Hurry to debt publishes resumable checkpoints with one lamp, bell, two knocks and one scrape',t=>{
  assert.deepEqual([...new Set(journal.map(s=>s.id))],['arrival','lamp','bellRings','gateFight','twoKnocks']);
  for(const key of ['queuedLight','pinReady','waterPrompt','looked'])assert.ok(journal.some(s=>s[key]),key);
  assert.ok(journal.some(s=>s.id==='gateFight'&&s.wave===1&&s.safe));
  assert.ok(journal.some(s=>s.id==='bellRings'&&s.lost));
  assert.deepEqual(journal.filter(s=>s.id==='twoKnocks'&&!s.scraped).map(s=>s.knocks),[0,1,2]);
  for(const s of journal)reload(s,run=>{
    const port=run.a.port;
    if(s.queuedLight){
      run.until(()=>port.id==='bellRings',600);
      assert.deepEqual(cues(run),['collect']);
    }else if(s.pinReady){
      run.until(()=>port.opening,90);
      assert.equal(run.a.foes.length,0);
      run.press('KeyE');
      run.until(()=>port.id==='twoKnocks',100);
      assert.equal(run.shots,1);
      assert.equal(run.a.stats.kills,5);
    }else if(s.id==='twoKnocks'){
      assert.equal(port.arrow.visible,true);
      run.step(120);
      assert.deepEqual(cues(run),Array(2-s.knocks).fill('knock'));
      assert.equal(port.knocks,2);
      if(s.waterPrompt){
        run.press('KeyE');
        assert.equal(run.a.end,s.looked?'debt':undefined);
      }
    }else{
      run.step(s.lost&&s.id==='bellRings'?300:90);
      assert.deepEqual(cues(run),[]);
      if(s.lost&&s.id==='bellRings')assert.equal(port.id,'gateFight');
    }
  });
  t.diagnostic(journal.length+' original boundaries committed, exported, imported and re-entered through Arena');
});

test('Skip on either side of the first stroke saves a completed stroke exactly once',()=>{
  for(const beforeStroke of [true,false]){
    reload(journal.find(s=>s.id==='bellRings'&&!s.lost),run=>{
      run.until(()=>run.a.port.age>=5.88,370);
      if(!beforeStroke)run.until(()=>run.a.port.lost,4);
      assert.equal(run.a.port.lost,!beforeStroke);
      const count=run.a.snaps.length;
      run.press('KeyN');
      assert.equal(run.a.snaps.length,count+1);
      const saved=snapshot(run.a.snaps.at(-1));
      assert.ok(saved.skipStroke&&saved.lost);
      run.step();
      assert.equal(run.a.port.id,'gateFight');
      assert.equal(run.a.port.strokes,1);
      assert.deepEqual(cues(run),['bell']);
      reload(saved,restarted=>{
        restarted.step();
        assert.equal(restarted.a.port.id,'gateFight');
        assert.deepEqual(cues(restarted),[]);
      });
    });
  }
});

test('Standing still in wave two causes a death and Retry restores the wave, lamp and prior kills',t=>{
  const wave=journal.find(s=>s.id==='gateFight'&&s.wave===2&&!s.pinReady);
  reload(wave,run=>{
    assert.equal(wave.stats.kills,3);
    run.until(()=>run.a.dead,3600);
    const death=run.ticks;
    run.press('KeyE');
    run.press('KeyN');
    assert.deepEqual(snapshot(run.a.snaps.at(-1)),wave,'no transition on the killing blow');
    run.until(()=>!run.a.active,120);
    t.diagnostic('Standard wave two, fatal blow at tick '+death+', defeat finished at '+run.ticks);
    assert.deepEqual(snapshot(run.a.snaps.at(-1)),wave,'no transition during defeat');
    assert.equal(run.a.port.retry(),true);
    assert.equal(run.a.port.retry(),false);
    assert.equal(run.a.active,true);
    assert.equal(run.p.hp,100);
    assert.deepEqual(snapshot(run.a.snaps.at(-1)),wave);
    assert.equal(run.a.port.marker.done,true);
    run.step(240);
    assert.equal(run.a.foes.length,3);
    assert.deepEqual(cues(run),[]);
  });
});
