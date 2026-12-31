// In-world prompts use the presented camera, including interpolation and obstruction correction.
(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const text=(node,s)=>{if(node.textContent!==s)node.textContent=s;};
  const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
  const v=(x,y,z)=>new THREE.Vector3(x,y,z);
  function direction(a,source){
    if(!source)return '';
    const dx=source.x-a.player.pos.x,dz=source.z-a.player.pos.z;
    const x=dx*Math.cos(a.yaw)-dz*Math.sin(a.yaw);
    const z=-dx*Math.sin(a.yaw)-dz*Math.cos(a.yaw);
    if(Math.hypot(x,z)<.45)return 'nearby';
    if(z<-.42*Math.abs(x))return Math.abs(x)>-z*.6?(x<0?'behind left':'behind right'):'behind';
    return Math.abs(x)<.36*z?'ahead':x<0?'left':'right';
  }
  function objective(a){
    if(a.market)return a.market.objective();
    if(a.tide)return a.tide.objective();
    if(a.summit)return a.summit.objective();
    const z=a.port,p=a.player,pos=p.pos;
    if(z?.id==='gateFight'){
      if(z.spared){
        const open=z.opening&&gap(pos,z.target)>1.22&&a.visibleShot(pos.clone().add(v(0,1.15,0)),z.target,null);
        return {point:z.target,key:open?'use':null,label:open?'Assist pin':z.opening?'Find a clear shot':'Wait for the cuff'};
      }
      if(!z.safe&&z.signalAt==null&&!z.wait&&!z.landing.length&&pos.z<=-3.1&&
        (a.foes.some(e=>e.hp<e.max||e.stagger>0)||a.stats.parries))
        return {point:v(2.05,3.45,-8.4),key:'use',label:'Call children'};
      return;
    }
    if(z?.id==='twoKnocks'){
      if(!z.scraped){
        if(z.knocks!==2)return;
        const near=gap(pos,z.target)<=2.12&&p.grounded;
        return {point:z.target,key:near?'use':null,label:near?'Answer with a scrape':'Pinned sleeve'};
      }
      if(z.after>=8.69)return {point:z.looked?z.cast.mira.root.position.clone().add(v(0,1.65,0)):v(1,3,-15.43),
        key:'use',label:z.looked?'Listen to Mira':z.channel?'Look at water':'Face the rail'};
      return;
    }
    if(z&&z.id!=='lamp')return;
    const m=a.markers.find(o=>!o.done);
    if(!m||z?.queuedLight)return;
    const point=m.root.position.clone().add(v(0,m.type==='shutter'?1.65:1.02,0));
    const d=gap(pos,point);
    if(m.type==='clasp'){
      if(!a.exposed(m))return;
      return {point,key:'bow',label:m.label};
    }
    if(m.type==='shutter')return {point,key:d<3.5?'dodge':null,label:d<3.5?'Step forward':'Shutter'};
    const rope=m.type==='rope',near=d<=(m.reach??2.18)&&p.grounded;
    if(d>9&&!rope)return;
    return {point,key:near?(rope?'strike':'use'):null,
      label:near?m.label:rope?'Mooring':z?'Shrine lamp':m.label};
  }
  function project(a,point){
    const camera=a.world.camera,eye=camera.position;
    const ndc=point.clone().project(camera);
    const inFront=point.clone().applyMatrix4(camera.matrixWorldInverse).z< -camera.near;
    if(!inFront||Math.abs(ndc.z)>1||Math.abs(ndc.x)>.98||Math.abs(ndc.y)>.96)return {edge:true};
    const hit=a.world.space.trace(eye,point,.015);
    if(hit&&(1-hit.t)*point.distanceTo(eye)>.26)return {blocked:true};
    return {x:50*(ndc.x+1),y:50*(1-ndc.y)};
  }
  function place(el,p){
    const x=p.x.toFixed(2)+'%',y=p.y.toFixed(2)+'%';
    if(el.style.left!==x)el.style.left=x;
    if(el.style.top!==y)el.style.top=y;
    if(el.hidden)el.hidden=false;
  }
  class Presentation {
    constructor(settings,input){this.prefs=settings;this.input=input;}
    reset(){
      for(const id of ['object-cue','lock-mark','port-skip','port-line','weapon-strip','hud','mission','boss-bar'])$(id).hidden=true;
      this.values={};this.caption('','');this.cacheKey='';this.seenMotion=false;
    }
    caption(speaker,line,skip){
      this.name=speaker;this.line=line;this.skip=skip;
      text($('port-words'),line||'');
      $('port-line').hidden=!line;
    }
    subtitles(a){
      if(a.summit?.voice){
        const {name,line,source}=a.summit.voice;
        this.caption(name,line,false);
        text($('port-name'),name+' · '+direction(a,source));
        $('port-skip').hidden=true;
        return;
      }
      if(a.market?.beat||a.tide?.beat?.line){
        const b=a.market?.beat||a.tide.beat;
        this.caption(b.speaker,b.line,true);
        text($('port-name'),b.speaker);
        $('port-skip').hidden=this.prefs.guidance==='clean';
        text($('port-skip'),this.input.device==='touch'?'Skip':'Skip · '+this.input.label('skip'));
        return;
      }
      const z=a.port;
      if(!z||!this.line){$('port-line').hidden=$('port-skip').hidden=true;return;}
      const source=z.cast[this.name.toLowerCase()]?.root.position||
        (['Inside the armour','At the red post'].includes(this.name)||this.line.includes('scrapes along')?z.target:
        this.name==='At the water'?v(9,0,-6):this.name==='First stroke'?v(1,6,-13):null);
      const dir=direction(a,source);
      text($('port-name'),this.name+(dir?' · '+dir:''));
      const mandatory=!this.prefs.sound||!this.prefs.volume||!this.prefs.dialogueVolume||this.line.startsWith('[');
      $('port-line').hidden=!this.prefs.captions&&!mandatory;
      const skip=$('port-skip');
      skip.hidden=!this.skip||this.prefs.guidance==='clean';
      text(skip,this.input.device==='touch'?'Skip':'Skip · '+this.input.label('skip'));
    }
    meters(a,fight,always){
      const {hp,focus}=a.player,boss=this.values.boss;
      const showHealth=always||fight||hp<100||a.wind;
      const showFocus=always||a.node.chapter===6&&a.hero==='Arun';
      $('hud').hidden=!(showHealth||showFocus);
      $('health-row').hidden=!showHealth;
      $('focus-row').hidden=!showFocus;
      for(const [k,n] of [['hp',hp],['focus',focus]]){
        const amount=String(Math.max(0,Math.round(n)));
        if($(k+'-number').textContent===amount)continue;
        text($(k+'-number'),amount);$(k).style.width=amount+'%';
        $(k).parentElement.setAttribute('aria-valuenow',amount);
      }
      $('boss-bar').hidden=!boss;
      if(boss){text($('boss-name'),boss.name);$('boss-hp').style.width=Math.round(boss.value*100)+'%';}
    }
    strip(a,always,fight){
      const input=this.input,bar=$('weapon-strip');
      if(a.player.speed>.4)this.seenMotion=true;
      const teach=!fight&&!this.seenMotion&&a.time<5&&(!a.port||a.port.id==='arrival');
      bar.hidden=this.prefs.touch||!always&&!teach;
      if(bar.hidden)return;
      const entries=[['forward','Move']];
      if(always){
        entries.push(['strike',a.kit==='ring'?'Ring':'Strike'],['heavy','Heavy'],['dodge','Dodge'],['guard','Guard']);
        if(a.hero!=='Mira')entries.push(['bow','Bow']);
        if(a.node.chapter===6&&a.hero==='Arun')entries.push(['astra','Resonate']);
        if(a.markers.length||a.port)entries.push(['use','Use']);
      }
      const key=JSON.stringify(entries)+input.device;
      if(key===this.cacheKey)return;
      this.cacheKey=key;bar.replaceChildren();
      for(const [action,label] of entries){
        const item=document.createElement('div'),k=document.createElement('kbd');
        k.textContent=action==='forward'&&input.device==='keys'?['forward','left','back','right'].map(id=>input.label(id)).join(' '):input.label(action);
        item.append(k,document.createTextNode(label));bar.append(item);
      }
    }
    mark(a){
      const node=$('lock-mark'),e=a.lockedEnemy;
      if(!a.lock||!e||e.hp<=0){if(!node.hidden)node.hidden=true;return;}
      const p=project(a,e.pos.clone().add(v(0,e.type==='oni'?2.9:2.06,0)));
      if(p.y>19&&p.y<70&&p.x>2&&p.x<98)place(node,p);
      else if(!node.hidden)node.hidden=true;
    }
    cue(a){
      const node=$('object-cue'),o=objective(a);
      if(!o||a.player.action.kind==='draw'){if(!node.hidden)node.hidden=true;return;}
      const p=project(a,o.point),dir=direction(a,o.point);
      const edge=p.edge||p.x<15||p.x>85||p.y<24||p.y>75;
      if(p.blocked){node.hidden=true;return 'blocked';}
      const label=edge?o.label+' · '+dir:o.label;
      // Never pin an interaction key to a wall or to an offscreen point.
      const key=edge?null:o.key;
      if(edge){
        p.x=dir.includes('left')?17:dir.includes('right')?83:50;
        p.y=dir.includes('behind')||p.y>75?73:29;
      }
      const k=node.firstElementChild;
      k.hidden=!key;if(key)text(k,this.input.label(key));
      text(node.lastElementChild,label);
      node.classList.toggle('edge',!!edge);
      node.classList.toggle('ready',!!key);
      const lock=$('lock-mark');
      if(!lock.hidden&&Math.abs(parseFloat(lock.style.left)-p.x)<12&&Math.abs(parseFloat(lock.style.top)-p.y)<11)p.y-=9;
      // During the retreat give a live enemy's silhouette priority. Fall back
      // to the normal, non-spatial instruction in the upper safe band.
      for(const enemy of a.foes){
        if(enemy.hp<=0)continue;
        const head=project(a,enemy.pos.clone().add(v(0,1.85,0)));
        if(Math.abs(head.x-p.x)<13&&head.y<p.y&&head.y>p.y-29){node.hidden=true;return 'blocked';}
      }
      place(node,p);
      return edge?'edge':'shown';
    }
    render(a){
      const s=this.prefs,z=a.port;
      const always=s.guidance==='always',clean=s.guidance==='clean';
      const fight=a.market?a.foes.some(e=>e.hp>0):z?z.id==='gateFight'&&!z.spared:!!(a.node.waves||a.node.task==='oni'||a.hazards.length);
      const pin=z?.id==='gateFight'&&z.spared;
      this.subtitles(a);
      if(a.hall?.quiet)$('toast').hidden=true;
      if(clean||a.market?.beat||a.hall?.quiet){
        for(const id of ['hud','mission','boss-bar','object-cue','lock-mark','weapon-strip'])$(id).hidden=true;
        return;
      }
      this.meters(a,fight,always);this.strip(a,always,fight);this.mark(a);
      const cue=this.cue(a);
      const threat=a.foes.find(e=>e.hp>0&&e.mode==='wind'&&(!a.combat||e.elapsed>.14));
      const {hint='',extra=''}=this.values;
      let detail='';
      if(always||a.wind||a.node.task==='oni'||a.node.task==='tower'||pin)detail=hint;
      if(fight){
        if(a.combat?.advice?.until>a.time&&s.combatHints)detail=a.combat.advice.line;
        else if(threat){
          const move=threat.ranged?'Arrow':threat.type==='runner'?'Rush':threat.type==='shade'?'Blade':threat.name||'Attack';
          const tactic=threat.ranged?'Find cover':threat.type==='runner'?'Sidestep':'Q to guard';
          detail=move+' · '+direction(a,threat.pos)+(s.combatHints?'  /  '+tactic:'');
        }else if(z&&!z.safe&&cue!=='shown'&&z.signalAt==null&&z.waveAge>3&&s.combatHints)detail=hint;
      }else if(!always){
        if(cue==='blocked'||z?.id==='lamp'&&!cue&&z.age<4||z?.id==='twoKnocks'&&z.after>=8.69)detail=hint;
        if(cue==='shown'&&!pin&&!a.wind)detail='';
      }
      if(a.node.chapter===6&&a.player.focus>=100&&!threat)detail=this.input.device==='touch'?'Resonance ready':'R · Resonance ready';
      if(a.market&&!threat&&(cue!=='shown'||a.market.closeStation()||fight))detail=hint;
      // The teacher's tells and parried arrows need their own explanation.
      // During the escort an incoming attack takes priority over route advice.
      if(a.hall&&hint&&(!threat||threat.type==='tomoe'))detail=hint;
      if(a.tide||a.summit&&(!threat||threat.type==='oni'))detail=hint;
      const summary=this.input.prompt([detail,extra].filter(Boolean).join(' · '));
      const title=a.market?!summary&&a.time<4:always||!cue&&!fight&&(z?.age??a.time)<4||!!pin||a.wind||!z&&a.time<4;
      $('mission').hidden=!title&&!summary;
      $('mission-text').hidden=!title;
      $('mission-hint').hidden=!summary;text($('mission-hint'),summary);
    }
  }
  window.AstraPresentation=Presentation;
})();
