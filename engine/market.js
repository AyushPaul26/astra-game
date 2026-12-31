// The flooded market. Persistent evidence belongs to the campaign. Render objects
// and transient effects belong to one Arena entry, including when reusing the room.
(()=>{
  'use strict';
  const A=window.Astra3D,{T,v,mesh,mat}=A,pi=Math.PI;
  const people=[
    {key:'cricket',id:'cricketToken',title:'Cricket',thing:'Mango stone',number:'07',
     words:'I gave up half my rice for that mango. I kept the stone to plant after the rains.',
     line:'Half rice · one mango',where:'Left of the shutters, by the fruit tray',
     hints:['What did the cook give him in trade?','Look for the smaller rice portion.','Use the half-rice entry, token 07.']},
    {key:'pickle',id:'fumiToken',title:'Auntie Pickle',thing:'Pickle jar',number:'19',
     words:'Charge me for the pickle, certainly. But that jar was mine. I brought it from home!',
     line:'Pickle · jar fee struck out',where:'Right of the shutters, beside the jars',
     hints:['She disputes part of the bill.','Which charge did the cook cross out?','Use the cancelled jar fee, token 19.']},
    {key:'shell',id:'emiToken',title:'Girl with a shell clip',thing:'Shell clip',number:'36',
     words:'I sat by the window so I could see my aunt coming. I left a little shell on the sill for her.',
     line:'Window seat · shell on sill',where:'Through the shutters, beside the east window',
     hints:['Her place matters more than her meal.','Look for the seat where she could watch the street.','Use the window seat, token 36.']}
  ];
  const count=n=>(n&1)+(n>>1&1)+(n>>2&1);
  const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
  const titles={safe:'Kitchen safe',book:'Kitchen book',exit:'Return to Arun',carp:'Fishmonger',door:'Kitchen shutters'};
  people.forEach((o,i)=>{o.bit=1<<i;titles[o.key]=o.title;});
  const deals=['Eight coppers. Look at the size of him!','Four coppers. But I keep the basket.','One copper. He’s been watching me all night.','I’ll pay you two coppers to take him. He’s learning my prices.'];
  class Market {
    constructor(a,hooks){
      this.a=a;this.hooks=hooks;this.id=hooks.id;this.w=a.world;this.p=a.player;
      this.room=this.w.kitchen;
      this.points={...this.room.points,door:{x:0,z:1.5,face:0}};
      const s=this.state=AstraStory.marketState(this.id,hooks.save);
      const defaultPos=s.opened?[0,-10.3]:s.passed?[0,-2]:[0,9.3];
      const saved=Number.isFinite(s.x)&&Math.abs(s.x)<10.1&&s.z>=-15&&s.z<11.8&&
        (s.passed||s.z>=1.75)&&this.w.space.stand(s.x,s.z);
      this.p.pos.copy(saved||this.w.space.spawn(...defaultPos));
      this.p.yaw=this.p.model.root.rotation.y=a.yaw=s.yaw||0;
      this.unlocking=hooks.fromHatch;
      this.room.open(s.passed);this.room.unlock(s.opened&&!this.unlocking);
      a.smokeOpen=s.passed;
      if(a.markers[0]){
        a.markers[0].root.visible=false;
        a.markers[0].done=s.passed;
      }
      this.scraps=[];this.nextWash=0;this.guardAt=s.passed&&!s.opened?1:Infinity;
      this.coins=people.map((person,i)=>{
        const g=new T.Group();this.w.dynamic.add(g);
        g.name='Meal token '+person.number;
        g.position.set(.38+.42*i,.923,-12.27);
        mesh(g,'cylinder',mat(0xb5703c,.62,.34,.23),0,0,0,.28,.038,.28);
        mesh(g,'ring',mat(0xffd981,.7,.33,.32),0,.022,0,.231,.231,.231,pi/2);
        mesh(g,'box',mat(0x311e16),0,.021,0,.056,.009,.056);
        return g;
      });
      this.pinFeet=mesh(this.w.dynamic,'ring',mat(0x90ebe7,.15,.55,.42),0,0,0,1,1,1,pi/2);
      this.pinFeet.visible=false;
      // Thin, independently drifting trails follow the path of Mira's braid and hem.
      this.wisps=Array.from({length:4},(_,i)=>{
        const material=new T.LineBasicMaterial({color:0xbff9ed,transparent:true,opacity:.52,depthWrite:false});
        const g=new T.BufferGeometry();
        g.setAttribute('position',new T.BufferAttribute(new Float32Array(17*3),3));
        const line=new T.Line(g,material);
        line.frustumCulled=false;line.visible=false;this.w.dynamic.add(line);
        return line;
      });
      this.refresh();
    }
    refresh(){
      const s=this.state;
      this.coins.forEach((g,i)=>{
        g.visible=s.opened;
        g.position.x=(s.placed&1<<i)?-.94+.36*i:.38+.42*i;
        g.position.y=(s.placed&1<<i)?1.016:.923;
        g.rotation.y=i*1.68;
      });
      this.hooks.objective(this.goal());
    }
    snapshot(){return AstraStory.marketState(this.id,{...this.state,x:this.p.pos.x,z:this.p.pos.z,yaw:this.a.yaw});}
    record(id=this.id){
      this.id=id;this.refresh();this.hooks.boundary(id,this.snapshot());
    }
    goal(){
      const s=this.state;
      if(s.matched===7)return 'Compare the records · Return to Arun';
      if(!s.passed)return 'Ask the passengers · Smoke through the shutters';
      if(!s.opened)return 'Knock at the kitchen safe';
      if(s.heard!==7)return 'Find the passengers · '+count(s.heard)+' / 3 accounts';
      return 'Match meals in the kitchen book · '+count(s.matched)+' / 3';
    }
    closeStation(){
      const s=this.state,p=this.p.pos;
      let key=null,d=2.52;
      for(const [k,pt] of Object.entries(this.points)){
        if(k==='door'||k==='safe'&&s.opened||k==='exit'&&s.matched!==7)continue;
        if(!s.passed&&pt.z<1.5)continue;
        const range=gap(p,pt);
        if(range>=d)continue;
        const near=v(pt.x+Math.sin(pt.face)*.88,1.34,pt.z+Math.cos(pt.face)*.88);
        const hit=this.w.space.trace(v(p.x,1.34,p.z),near);
        if(hit&&hit.t<.80)continue;
        key=k;d=range;
      }
      return key;
    }
    objective(){
      const s=this.state,p=this.p.pos,local=this.closeStation();
      let key=local;
      if(!key){
        const missing=people.filter(o=>!(s.heard&o.bit)&&(s.passed||o.key!=='shell'));
        missing.sort((l,r)=>gap(p,this.points[l.key])-gap(p,this.points[r.key]));
        key=!s.passed&&p.z<4?'door':!s.opened&&s.passed&&p.z<-7?'safe':
          missing[0]?.key||(!s.passed?'door':!s.opened?'safe':s.matched===7?'exit':'book');
      }
      const pt=this.points[key],door=key==='door',step=door&&gap(p,pt)<3.6;
      const label=step?'Step forward in smoke':titles[key];
      return {point:v(pt.x+Math.sin(pt.face)*.32,door?1.65:1.77,pt.z+Math.cos(pt.face)*.32),
        label,key:local?'use':step?'dodge':null};
    }
    use(){
      if(!this.p.grounded||this.p.action.kind==='dodge')return;
      const k=this.closeStation(),s=this.state;
      const index=people.findIndex(o=>o.key===k);
      if(index>=0){
        s.heard|=1<<index;
        this.record();this.hooks.panel('witness',index);return;
      }
      if(k==='carp'){
        s.carp=Math.min(4,s.carp+1);
        this.record();this.hooks.panel('carp');return;
      }
      if((k==='safe'||k==='exit')&&this.ring)return this.a.say('Catch the ring first.');
      if(k==='safe'&&s.passed&&!s.opened){
        this.begin('hatch');return;
      }
      if(k==='exit'&&s.matched===7)return this.hooks.panel('compare');
      if(k==='book'&&s.opened)return this.hooks.panel('book');
      if(!s.passed&&gap(this.p.pos,this.points.door)<3.6){
        this.a.say('Face the kitchen. Move forward and use Shift through the center.',2500);return;
      }
      this.hooks.panel('notes');
    }
    // A failed attempt consumes no item. One bit records each physical token
    // placement, independently of the subsequent identification in the ledger.
    choose(i,phase,value){
      const row=people[i],s=this.state;
      if(!row||!s.opened||!(s.heard&row.bit)||s.matched&row.bit)return false;
      if(phase==='place'&&!(s.placed&row.bit)&&value===row.number)s.placed|=row.bit;
      else if(phase==='name'&&(s.placed&row.bit)&&value===AstraStory.nodes[row.id].answer)s.matched|=row.bit;
      else return false;
      this.a.sound('collect');this.record(row.id);
      if(phase==='name')this.hooks.named?.(row.id);
      return true;
    }
    begin(kind){
      if(this.beat||this.a.dead)return;
      this.a.resetKeys();
      this.a.setAction('idle');this.a.lock=false;this.a.lockedEnemy=null;
      this.p.velocity.set(0,0,0);this.p.speed=0;
      this.beat={kind,t:0,yaw:this.p.yaw,cue:-1};
      this.perform(0);
    }
    perform(dt,skip=false){
      const {a,p,beat}=this;
      const hatch=beat.kind==='hatch';
      const t=beat.t=skip?3:beat.t+dt;
      const reach=hatch?this.points.safe:null;
      const yaw=hatch?Math.atan2(p.pos.x-reach.x,p.pos.z-reach.z):a.yaw+pi-.2;
      const blend=Math.min(1,t/.62);
      p.model.root.rotation.y=p.yaw=beat.yaw+Math.atan2(Math.sin(yaw-beat.yaw),Math.cos(yaw-beat.yaw))*
        (blend*blend*(3-2*blend));
      p.model.pose({time:a.time,dt,action:p.action,grounded:true,speed:0,phase:'idle',drive:0,weapon:'ring'});
      if(!hatch)p.model.conceal?.(Math.min(1,Math.max(0,(t-.47)/2.02)));
      const n=hatch?(t<.68?0:t<1.26?1:2):3;
      if(beat.cue!==n&&!skip){
        beat.cue=n;a.sound(['knock','knock','scrape','cloth'][n],p.pos);
        beat.line=['[Knock.]','[Knock. Knock.]','[A blade scrapes the hatch above.]','Forty-two. Leave the last line blank.'][n];
        beat.speaker=n===2?'Arun · Above':'Mira';
        if(!hatch)a.hooks.speak?.('market-seal-03');
      }
      a.world.follow(p.pos,a.yaw,a.pitch,dt,0,hatch||a.settings.motion?'travel':'keepsake',a.shoulder);
      if(skip||t>=(hatch?2.45:Math.max(2.72,(a.hooks.voiceLength?.('market-seal-03')||0)+.15))){
        if(skip)a.hooks.speak?.(null);
        this.beat=null;
        this.hooks.finish(hatch?'hatch':'seal',a.stats,this.snapshot());
      }
    }
    cross(){
      this.state.passed=true;this.room.open(true);this.a.sound('wash');
      this.guardAt=this.a.time+.45;this.saveLanding=true;
      this.record();
    }
    footstep(at){
      const wet=at.z>1.5||at.x< -6.6;
      if(wet&&!this.a.settings.motion)this.a.shock(at.clone(),0x73ada9,.22,.28,false);
      return wet?'stepWater':'stepWood';
    }
    smoke(drive){
      if(!this.a.settings.motion){
        const p=this.p.pos,yaw=this.p.yaw;
        this.wisps.forEach((line,i)=>{
          const pos=line.geometry.attributes.position;
          const phase=i*1.68+drive*6;
          const spread=.13+.15*Math.sin(phase);
          pos.array.copyWithin(3,0,pos.array.length-3);
          pos.setXYZ(0,p.x+Math.cos(yaw)*spread,p.y+.52+i*.23+Math.cos(phase)*.13,p.z-Math.sin(yaw)*spread);
          if(!line.visible||drive<.065)for(let j=1;j<pos.count;j++)pos.copyAt(j,pos,0);
          pos.needsUpdate=true;line.visible=true;line.material.opacity=.58;
        });
        this.trailTime=.31;
      }
      if(drive>=1){
        this.pinFeet.position.copy(this.p.pos);this.pinFeet.position.y+=.035;
        this.pinFeet.visible=true;this.until=this.a.time+.5;
        this.a.sound('stepWater',this.p.pos);
        if(this.saveLanding){this.saveLanding=false;this.record();}
      }
    }
    hand(){
      const h=this.p.model.ringSocket?.()||this.p.pos.clone().add(v(0,1.08,0));
      // A wall can clip the extended wrist. Keep the projectile in the reachable half-space.
      const anchor=this.p.pos.clone().add(v(0,1.16,0));
      const block=this.w.space.trace(anchor,h,.13);
      return block?anchor.lerp(h,Math.max(0,block.t-.12)):h;
    }
    // Press the throw again just as the ring lands in her palm: an exact catch
    // goes straight back out, brighter, faster and through a raised guard.
    get catchTime(){const c=this.a.combat;return (c.story?.24:.15)+c.assist;}
    reach(heavy){
      if(this.reachAt!=null)return;
      this.reachAt=this.a.time;this.reachHeavy=heavy;
    }
    caught(){
      const a=this.a,c=a.combat,at=this.reachAt;
      this.reachAt=null;
      if(at==null){c.sweet=a.time+this.catchTime*.8;return;}
      if(a.time-at>this.catchTime){c.hint('Too early · J again as the ring reaches her hand',1.1);return;}
      c.sweet=a.time+.1;
      a.flare(()=>this.hand(),'star',.22);a.sound('parry',this.hand());
      c.event('catch',null,{early:+(a.time-at).toFixed(4)});
      a.requestStrike(false);
    }
    throwRing(move){
      if(this.ring)return;
      const a=this.a,h=this.hand();
      const target=a.target(10);
      a.launch(h,this.p.yaw,move.damage,'ring',target,null,true,null,true);
      const r=this.ring=a.arrows.at(-1);
      this.reachAt=null;
      if(move.empowered){
        r.velocity.multiplyScalar(1.45);r.returnAt=Math.max(.3,r.returnAt/1.45);
        r.mesh.scale.setScalar(1.3);
        a.burst(h,0xffdf9b,14,.34,0);
      }
      this.p.model.setRingAway?.(true);
      r.route=[h.clone()];r.walk=[this.p.pos.clone().add(v(0,1.16,0))];
      r.mesh.rotation.x=1.15;
    }
    block(from,to){
      const h=this.w.space.trace(from,to,.13);
      if(this.room.viewHit)return this.room.viewHit(from,to,.13,h)?.t??Infinity;
      const door=!this.state.passed&&from.z>1.5&&to.z<=1.5?(from.z-1.5)/(from.z-to.z):Infinity;
      return Math.min(h?.t??Infinity,door);
    }
    flight(r,dt){
      const a=this.a,old=r.pos.clone(),home=this.hand();
      r.age+=dt;
      r.mesh.rotation.z+=dt*15;
      const body=this.p.pos.clone().add(v(0,1.16,0));
      if(body.distanceTo(r.walk.at(-1))>.12)r.walk.push(body);
      if(!r.returning){
        const target=old.clone().addScaledVector(r.velocity,dt);
        const hit=this.block(old,target);
        if(hit<=1){
          target.lerpVectors(old,target,Math.max(0,hit-.09));
          a.sound('wood',target);a.burst(target,0xf0c174,4,.16);
          r.returning=true;
        }
        r.pos.copy(target);
        if(r.age>=r.returnAt)r.returning=true;
        if(!r.returning&&r.pos.distanceTo(r.route.at(-1))>.42)r.route.push(r.pos.clone());
      }else{
        // Take the shortest unobstructed return. If Mira moved around a corner,
        // retrace the outward arc and her walked path until the hand is visible.
        let dest=home;
        if(this.block(old,home)<=1){
          dest=null;
          for(let i=r.walk.length-1;i>=0;i--)if(this.block(old,r.walk[i])>1){
            dest=r.walk[i];r.route.length=0;r.walk.splice(0,i);break;
          }
          if(!dest){
            while(r.route.length&&old.distanceTo(r.route.at(-1))<.04)r.route.pop();
            dest=r.route.at(-1)||body;
          }
        }
        const d=dest.distanceTo(old);
        r.pos.lerp(dest,Math.min(1,dt*19/Math.max(.001,d)));
        if(dest===home&&d<=dt*19+.02){
          this.p.model.setRingAway?.(false);
          this.w.dynamic.remove(r.mesh);r.ttl=0;this.ring=null;
          a.sound('collect',home);this.caught();
        }
      }
      const delta=r.pos.clone().sub(old);
      for(const e of a.foes){
        if(e.hp<=0||r.seen.has(e)||a.bodyEntry(old,delta,e)>1)continue;
        r.seen.add(e);a.damageEnemy(e,r.damage,true,r.pos,'ring');
      }
    }
    scatter(e){
      const origin=e.pos.clone();this.a.sound('cloth',origin);
      for(let i=0;i<12;i++){
        const piece=new T.Group(),angle=2.4*i;
        this.w.dynamic.add(piece);
        mesh(piece,'box',mat(0xedd9a9),0,0,0,.20,.25,.005);
        mesh(piece,'box',mat(0xa62920),.048,-.064,0,.055,.051,.01);
        for(let k=0;k<3;k++)mesh(piece,'box',mat(0x59453a),-.058+.045*k,.037,0,.009,.105-k*.012,.009);
        const start=origin.clone().add(v(0,.54+.1*i,0));
        this.scraps.push({piece,start,age:0,dx:Math.cos(angle),dz:Math.sin(angle),i});
      }
    }
    tick(dt){
      const a=this.a,s=this.state;
      if(this.unlocking){
        const k=Math.min(1,a.time/1.2);this.room.unlock(k);
        if(k>=1){this.unlocking=false;a.sound('wood',this.points.safe);}
      }
      if(a.time>=this.guardAt){
        this.guardAt=Infinity;a.wave=1;
        a.spawn('paper',-1.25,-5.4);a.spawn('paper',1.35,-7.6);
      }
      if(a.time>this.nextWash){
        a.sound('wash',v(0,0,4));this.nextWash=a.time+4.3;
      }
      if(a.time>=this.until)this.pinFeet.visible=false;
      if(this.trailTime>0){
        this.trailTime-=dt;
        for(const line of this.wisps){
          line.visible=this.trailTime>0;line.material.opacity=Math.max(0,this.trailTime*1.8);
          const attr=line.geometry.attributes.position;
          for(let j=0;j<attr.count;j++)attr.setY(j,attr.getY(j)+dt*(.17+j*.022));
          attr.needsUpdate=true;
        }
      }
      for(const scrap of this.scraps){
        const {piece,start,dx,dz,i}=scrap,t=scrap.age+=dt;
        const reach=Math.min(1.35,t*1.25);
        piece.position.set(start.x+dx*reach,Math.max(.024,start.y+t*(1+i*.08)-1.6*t*t),start.z+dz*reach);
        piece.rotation.set(t<1.55?Math.sin(4*t+i):pi/2,0,t*2*dx);
        if(t>1.75)piece.scale.setScalar(Math.max(0,(2.45-t)/.7));
        if(t>=2.45)this.w.dynamic.remove(piece);
      }
      this.scraps=this.scraps.filter(x=>x.age<2.45);
      const station=this.closeStation();
      const fight=a.foes.some(e=>e.hp>0);
      const hint=station?'E · '+titles[station]:fight?'J · Throw the ring or slip past to the safe':
        !s.passed&&this.p.pos.z<4?'Forward + Shift · Smoke through the middle':this.goal()+' · E for notes';
      return {hp:this.p.hp,focus:this.p.focus,hint};
    }
    dispose(){this.p.model.setRingAway?.(false);}
  }
  // The cook wrote orders and loan accounts on opposite sides of the page.
  // They can be revisited at any time. Only the physical desk accepts a match.
  Market.show=function(m,page,index,ui){
    const {el,optionsList,close,active}=ui,s=m.state;
    const show=(kind,i,feedback='')=>{
      if(!active())return;
      let title,tag='Mira’s notes';
      const row=people[i],data=[],buttons=[];
      const line=(str,style='')=>data.push(el('p',style,str));
      const add=(name,hint,action,disabled=false)=>buttons.push([name,hint,()=>{
        if(active()&&!disabled)action();
      },disabled]);
      const name=o=>AstraStory.nodes[o.id].answer;
      const status=o=>s.matched&o.bit?name(o)+' · '+o.number:s.placed&o.bit?'Token '+o.number+' placed':s.heard&o.bit?o.thing:o.where;
      const ledger=()=>{
        const table=el('table','market-ledger'),caption=el('caption','','Back of the bill · Diners');
        table.append(caption);
        for(const o of [people[1],people[2],people[0]]){
          const tr=el('tr');
          tr.append(el('th','','No. '+o.number),el('td','',name(o)));
          table.append(tr);
        }
        data.push(table);
      };
      const records=()=>{
        const records=el('div','market-records');
        for(const [label,quantity,text] of [
          ['Kitchen bill','43 meals','Unpaid · lower pier'],
          ['Official roll','Pier empty','Certified two hours later']
        ]){
          const slip=el('section');
          slip.append(el('span','small-label',label),el('strong','',quantity),
            el('span','',text),el('span','seal-imprint','Tomoe’s seal'));
          records.append(slip);
        }
        data.push(records);
      };
      if(feedback){
        const msg=el('p','market-feedback',feedback);
        msg.setAttribute('role','status');data.push(msg);
      }
      if(kind==='carp'){
        title='The finest carp';tag='Fishmonger · Offer '+s.carp;
        line('“'+deals[s.carp-1]+'”','statement');
        line(s.carp<4?'Mira · I’ll think about it.':'Mira · Ask him what he charges for the basket.');
      }else if(kind==='witness'){
        title=row.title;tag='Testimony · '+row.thing;
        line('“'+row.words+'”','statement');
        line(s.matched&row.bit?'Restored · '+status(row):'Copied into your notes · '+count(s.heard)+' of 3 passengers heard.');
        if(!s.opened)line('Mira · The cook wrote everything down. We need his book.');
        add('Mira’s notes','Read any account again.',()=>show('notes'));
      }else if(kind==='notes'||kind==='book'){
        const desk=kind==='book';
        title=desk?'The kitchen book':'Mira’s notes';
        tag=count(s.heard)+' accounts · '+count(s.matched)+' of 3 names restored';
        if(desk&&s.matched===7){
          show('compare');return;
        }
        line(desk?'Match an account to a meal. Turn the page to check the name.':
          !s.passed?'Stand by the lamp at the shutters. Smoke-step forward through the middle.':
          !s.opened?'Knock on the safe at the back left of the kitchen. You can slip past the guards.':
          'Use the kitchen book at the back counter to place a token. You can go back through the shutters.');
        for(const [j,o] of people.entries()){
          const known=!!(s.heard&o.bit);
          add(o.title,status(o),()=>{
            if(desk&&!(s.matched&o.bit)){m.record(o.id);show('match',j);}
            else show('witness',j);
          },!known);
        }
        if(s.opened)add('Consult the ledger','Read the back of the meal bill.',()=>show('ledger',desk?'book':'notes'));
        if(!desk&&s.matched===7)add('Compare the records','Review the two documents.',()=>show('compareNotes'));
      }else if(kind==='match'){
        title=row.title;
        const placed=!!(s.placed&row.bit);
        tag=placed?'Token '+row.number+' · Restore a name':'Kitchen bill · Place a token';
        line('“'+row.words+'”','statement');
        const h=s.hints[i];
        if(h)line('Hint '+h+' of 3 · '+(placed?[
          'The cook wrote on the back too.','Look for the number stamped on your token.',
          'The back lists '+name(row)+' beside '+row.number+'.'][h-1]:row.hints[h-1]),'market-hint');
        if(placed){
          line('Whose name is beside '+row.number+' in the ledger?');
          for(const o of [people[2],people[0],people[1]])add(name(o),'',()=>{
            if(!m.choose(i,'name',name(o)))return show('match',i,'That name belongs to a different token. Check the back of the bill.');
            show('book',null,name(row)+' · '+row.number+' restored.');
          });
        }else{
          for(const o of [people[2],people[0],people[1]])add('Token '+o.number,o.line,()=>{
            if(!m.choose(i,'place',o.number))return show('match',i,'That meal does not fit the account. Try another token.');
            show('match',i,'Token '+o.number+' fits the meal. Turn to the ledger for the name.');
          },!!(s.placed&o.bit));
        }
        add('Consult the ledger','',()=>show('ledger',i));
        if(h<3)add('Hint '+(h+1)+' of 3','',()=>{s.hints[i]++;m.record();show('match',i);});
        add('Back to the book','',()=>show('book'));
      }else if(kind==='ledger'){
        title='The cook’s ledger';tag='Two sides of one page';
        ledger();line('The cook recorded one name for each stamped number.');
        add('Turn back','',()=>typeof i==='number'?show('match',i):show(i));
      }else{
        title='Two sets of books';tag='Lower pier · The same night';
        records();
        line('Mira · Pass the brush. Check every line before you hand it on.');
        line('42 names restored · The last line stays blank.','market-hint');
        if(kind==='compare'&&m.closeStation()==='exit')
          add('Return to Arun','Carry the bill to the captain.',()=>{close();m.begin('seal');});
        else line('Go to the light at the right end of the kitchen counter to meet Arun.');
      }
      add('Back to the market','',close);
      const list=optionsList(buttons);list.classList.add('market-options');
      data.push(list);
      ui.open('market',title,tag,data);
      // A single panel can contain both the witness and Mira's response.
      // Reopening it cancels the previous reading, including any queued reply.
      const say=(id,reply)=>m.a.hooks.speak?.(id,0,reply?[reply]:[]);
      if(kind==='carp')say('market-offer-0'+(s.carp-1),s.carp<4?'market-mira-00':'market-mira-01');
      else if(kind==='witness')say('market-witness-0'+i,!s.opened&&'market-mira-02');
      else if(kind==='match'&&!feedback)say('market-witness-0'+i);
      else if(kind==='compare'||kind==='compareNotes')say('market-mira-03');
      else say(null);
      const dialog=document.getElementById('modal');
      dialog.dataset.sheet=kind;
      // Do not let an old key repeat choose an answer on the following page.
      if(feedback){dialog.querySelector('.market-feedback').tabIndex=-1;dialog.querySelector('.market-feedback').focus({preventScroll:true});}
    };
    show(page,index);
  };
  Object.assign(Market,{people,count,deals});
  A.Market=Market;
})();
