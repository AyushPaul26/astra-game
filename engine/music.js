// The live score. Five moods, each with three stems: drone, melody and pulse.
// Everything is played by Web Audio from short tones made here at start-up.
// Files named <mood>-<stem>.ogg or .mp3 in assets/audio/music/ replace a mood.
(() => {
  'use strict';
  const STEMS=['drone','melody','pulse'],AHEAD=2.4,TONE=24000,LOUD=.6;
  // Semitones above the tonic. Each row is at home on both shores:
  // yo is also raga Durga, warm is Bhupali, dusk is the in scale, iron is hirajoshi.
  const scales={yo:[0,2,5,7,9],warm:[0,2,4,7,9],dusk:[0,1,5,7,8],iron:[0,2,3,7,8]};
  // The tonic moves a little from chapter to chapter.
  const tonic=[0,0,-2,2,-2,3,0];
  const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));

  // Short original tones. Each entry returns mono samples at TONE Hz.
  function noise(seed){
    let n=seed;
    return ()=>{n^=n<<13;n^=n>>>17;n^=n<<5;return (n>>>0)/2147483648-1;};
  }
  // A plucked string: noise circulating in a delay the length of one period.
  function pluck(hz,seconds,damp,bright){
    const out=new Float32Array(Math.floor(TONE*seconds)),r=noise(9181);
    const period=TONE/hz-.5,size=Math.floor(period),part=period-size,line=new Float32Array(size+1);
    let low=0;
    for(let i=0;i<=size;i++){low+=bright*(r()-low);line[i]=low;}
    const pick=Math.max(1,Math.floor(size*.17));
    for(let i=size;i>=pick;i--)line[i]-=line[i-pick]*.8;
    let at=0,last=0;
    for(let i=0;i<out.length;i++){
      const next=(at+1)%(size+1),x=line[at]*(1-part)+line[next]*part;
      out[i]=x;line[at]=damp*(x+last)*.5;last=x;at=next;
    }
    return out;
  }
  // Struck modes: [hertz, decay, gain, pitch drop]. A two-term recurrence is enough for steady ones.
  // Yields between modes, so a long tone is spread over several frames.
  function* struck(seconds,modes,click=0,clickTime=.006){
    const out=new Float32Array(Math.floor(TONE*seconds)),r=noise(4377);
    for(const [hz,decay,gain,drop=0] of modes){
      let phase=0,amp=gain;const fall=Math.exp(-1/(decay*TONE)),rate=2*Math.PI/TONE;
      for(let i=0;i<out.length&&amp>.0004;i++){
        out[i]+=Math.sin(phase)*amp*Math.min(1,i/24);
        phase+=rate*(hz+drop*Math.exp(-i/(TONE*.032)));amp*=fall;
      }
      yield;
    }
    if(click)for(let i=0,e=click;e>.0005&&i<out.length;i++,e*=Math.exp(-1/(clickTime*TONE)))out[i]+=r()*e;
    return out;
  }
  // The tanpura buzz: overtones take turns at the front as the string settles.
  function* tanpura(hz){
    const seconds=3.6,out=new Float32Array(TONE*seconds);
    for(let n=1;n<=18&&n*hz<9000;n++){
      const k=2*Math.cos(2*Math.PI*hz*n*(1+n*n*.000013)/TONE),peak=.05+n*.052,gain=.8/Math.pow(n,.62);
      let a=0,b=Math.sin(2*Math.PI*hz*n/TONE);
      for(let i=0;i<out.length;i++){
        const t=i/TONE,wave=a;const c=k*b-a;a=b;b=c;
        out[i]+=wave*gain*Math.exp(-t*(.75+.055*n))*(.32+.9*Math.exp(-.5*((t-peak)/(.10+.035*n))**2))*Math.min(1,t/.004);
      }
      yield;
    }
    return out;
  }
  const recipes={
    koto:()=>pluck(293.66,2.4,.9965,.62),
    kotoLow:()=>pluck(146.83,3,.9975,.48),
    tanpura:()=>tanpura(146.83),
    taiko:()=>struck(1.5,[[52,.34,1,62],[91,.16,.42,40],[148,.07,.26,30]],.34,.007),
    shime:()=>struck(.32,[[338,.055,.8,80],[611,.03,.34],[987,.018,.2]],.4,.009),
    rim:()=>struck(.2,[[842,.022,.7],[1630,.013,.42]],.3,.003),
    ge:()=>struck(.9,[[88,.23,1,-26],[176,.08,.22,-30]],.12,.004),
    na:()=>struck(.5,[[587.3,.11,.7],[881,.075,.34],[1174.7,.04,.24],[293,.03,.3]],.32,.003),
    tin:()=>struck(.7,[[587.3,.2,.7],[1176,.09,.16]],.1,.003),
    gong:()=>struck(6,[[73.4,2.2,.9],[74.1,2,.6],[147.6,1.6,.5],[201,1.1,.32],[292,.8,.26],[402,.5,.2],[561,.35,.14]],.05,.03)
  };

  // Parts. One call writes one bar. b counts bars since the mood began.
  // m.flute(time,step,length,volume,slideTo) and friends take scale steps, 5 to an octave.
  // Two equal notes and a slide are the siblings' knock, knock, scrape.
  const signal=(m,t,beat,step,level)=>{
    m.flute(t,step,beat*.42,level);m.flute(t+beat*.75,step,beat*.42,level*.94);
    m.flute(t+beat*1.75,step,beat*3.1,level,step+1);
  };
  const phrases=[
    [[0,3,1.5],[1.5,4,.5],[2,5,2.4,4],[4.5,3,1],[5.5,2,2.3]],
    [[.5,5,1],[1.5,6,.5],[2,5,1],[3,4,.5],[3.5,3,3.6,2]],
    [[0,2,1],[1,3,1.9,4],[3.5,3,.5],[4,2,1],[5,1,.5],[5.5,0,2.4]]
  ];
  const moods={
    explore:{beat:.92,beats:4,gain:1.4,scale:'yo',fade:2.6,play(m,t,b){
      const c=b%16;
      m.sea(t,3.68,.5+.35*Math.sin(b*.9));
      [[0,3,-1],[1,0,0],[2,0,0],[3,0,-1]].forEach(([k,s,o])=>m.drone(t+k*.92,s+o*5,k===3?.30:.22));
      if(b%4===0)m.bow(t,[0,3],14.7,.075,520);
      if(c===10)signal(m,t,.92,3,.17);
      else if(c%4===2&&c!==10&&m.chance(.8))phrases[(b>>2)%3].forEach(([at,s,n,to])=>m.flute(t+at*.92,s,n*.92,.155,to));
      if(c%4!==3)[[0,0],[1.5,2],[2,3],[3,5]].forEach(([at,s])=>{if(m.chance(at?.55:.85))m.koto(t+at*.92,s+(m.chance(.3)?5:0),.15);});
      if(b%4===0)m.hit('taiko',t,.42);
      if(b%2===1)m.hit('ge',t+.92*3,.24);
    }},
    tension:{beat:1.02,beats:4,gain:1.15,scale:'dusk',fade:1.6,play(m,t,b){
      const c=b%8;
      m.sea(t,4.08,.34);m.drone(t,0-5,.24);
      if(b%2===0)m.bow(t,c===4?[0-5,1]:[0-5,0,3-5],8,.115,c===6?860:560,5.6);
      if(c===3)m.bow(t+2.04,[6],3.2,.03,1500,7.5);
      if(c===1)signal(m,t,1.02,3,.14);
      if(c===5)m.flute(t+.5,6,2.4,.16,5);
      if(m.chance(.62))m.kotoLow(t+1.02*(m.chance(.5)?1.5:2.5),[1,3,4,0][c%4]-5,.24);
      if(m.chance(.3))m.koto(t+3.06,5+(c%3),.09);
      m.hit('taiko',t,.26);m.hit('taiko',t+.34,.17);
      m.hit('rim',t+2.04,.05);if(c%4===3)[0,.5,.75].forEach(k=>m.hit('rim',t+3.06+k*.51,.045+.02*k));
    }},
    combat:{beat:.517,beats:4,gain:.86,scale:'iron',fade:.55,play(m,t,b){
      const q=.517,c=b%8,turn=c===7;
      m.drone(t,0-5,.17);
      // Low strings push the eighths. The accent moves so the bar never sits still.
      [0,0,3,0,0,2,0,c%2?1:4].forEach((s,i)=>m.bow(t+i*q/2,[s-10],.20,i%3?.105:.17,i%3?900:1350));
      if(b%2===0)m.bow(t,[0-5,3-5],q*7.6,.055,760);
      // Tabla keherwa over taiko.
      [['ge',0,.30],['na',.5,.15],['tin',1,.11],['rim',1.5,.06],['na',2,.17],['rim',2.5,.05],['ge',2.75,.20],['tin',3,.12],['na',3.5,.14]].forEach(([n,at,g])=>m.hit(n,t+at*q,g));
      (c%4===3?[0,1.5,2.5,3,3.5]:[0,1.5,2.5]).forEach((at,i)=>m.hit('taiko',t+at*q,i?.30:.46));
      if(turn)for(let i=0;i<8;i++)m.hit('shime',t+q*(2+i/4),.06+.018*i);
      if(c===0||c===4)signal(m,t,q*1.02,5,.15);
      else if(c===2)[[0,7],[1,6],[1.5,5],[2,4],[3,3]].forEach(([at,s])=>m.flute(t+at*q,s,q*.9,.12));
      if(c===5||c===6)[0,1,2,3,4,3,2,4].forEach((s,i)=>m.koto(t+i*q/2,s+5,.11));
    }},
    boss:{beat:.47,beats:7,gain:.8,scale:'dusk',fade:.45,play(m,t,b){
      const q=.47,c=b%8;                      // Rupak: seven beats, 3 + 2 + 2.
      if(b%4===0)m.hit('gong',t,.34);
      m.bow(t,c>3?[1-10,1-5]:[0-10,3-10,0-5],q*6.9,.15,c>5?1150:700,6.2);
      [0,1.5,3,4,5,6].forEach((at,i)=>m.bow(t+at*q,[(c%2?[0,0,1,0,4,3]:[0,0,3,1,0,4])[i]-10],.26,.15,1200));
      [[0,.62],[.5,.24],[3,.48],[5,.48],[6,.28],[6.5,.32]].forEach(([at,g])=>m.hit('taiko',t+at*q,g));
      [1,2,4,4.5,6].forEach(at=>m.hit('na',t+at*q,.13));[1.5,3.5,5.5].forEach(at=>m.hit('ge',t+at*q,.19));
      if(c===7)for(let i=0;i<8;i++)m.hit('shime',t+q*(5+i/4),.08+.02*i);
      if(c===1)signal(m,t,q*1.5,3,.17);
      else if(c===4)m.flute(t,6,q*6,.15,5);
      else if(c===6)[[0,8],[1.5,6],[3,5]].forEach(([at,s])=>m.flute(t+at*q,s,q*1.5,.14));
      if(c%2)[0,1,3,4,5].forEach((s,i)=>m.koto(t+q*(2+i),s+5,.10));
    }},
    reunion:{beat:1.05,beats:4,gain:1.35,scale:'warm',fade:3.2,play(m,t,b){
      const c=b%16,chord=[[0,4,7,14],[-3,4,7,12],[-7,5,9,12],[-5,2,7,14]][(b>>1)%4];
      m.sea(t,4.2,.32);
      if(b%2===0)m.pad(t,chord,8.7,.062);
      m.drone(t,0,.15);
      [0,1,2,3,2,1].forEach((k,i)=>{if(i<4||m.chance(.7))m.kotoAt(t+i*.7,chord[k%4]+(i===3?12:0),.125);});
      if(c===2||c===10)signal(m,t,1.05,c===2?3:4,.22);
      else if(c===6)[[0,5,1.5],[1.5,6,.5],[2,7,2,6],[4,5,1],[5,4,2.6,3]].forEach(([at,s,n,to])=>m.flute(t+at*1.05,s,n*1.05,.21,to));
      else if(c===13)[[0,4,1],[1,3,1],[2,2,1],[3,0,3.4]].forEach(([at,s,n])=>m.flute(t+at*1.05,s,n*1.05,.19));
      if(b%4===0)m.hit('taiko',t,.36);
      if(b%2===1)m.hit('ge',t+2.1,.2);
    }}
  };

  // One playing mood. A change starts a new deck and fades the old one.
  class Deck{
    constructor(score,mood,root,at,levels,whole=false){
      const c=score.context;
      Object.assign(this,{score,mood,root,at,bar:0,def:moods[mood],levels:null,seed:noise(5077+mood.length*31),ending:0});
      this.out=c.createGain();this.out.gain.value=0;this.out.connect(score.speech);
      this.stems=STEMS.map(()=>{const g=c.createGain();g.gain.value=0;g.connect(this.out);return g;});
      this.level(levels,at,.01);
      // Whole recordings are loudness matched. The individual gains balance live instruments.
      this.out.gain.setTargetAtTime(whole?1:this.def.gain,at,this.def.fade/3);
    }
    level(levels,at,time=.5){
      if(this.levels?.every((x,i)=>Math.abs(x-levels[i])<.01))return;
      this.levels=levels.slice();
      this.stems.forEach((g,i)=>g.gain.setTargetAtTime(levels[i],at,time));
    }
    fill(now){
      if(this.files||this.ending)return;
      const length=this.def.beat*this.def.beats;
      if(this.at<now)this.at=now+.06;           // A long stall skips time instead of bunching notes.
      while(this.at<now+AHEAD){this.def.play(this,this.at,this.bar++);this.at+=length;}
    }
    end(now,time=this.def.fade){
      if(this.ending)return;
      this.out.gain.cancelScheduledValues(now);
      this.out.gain.setTargetAtTime(0,now,time/3);
      this.ending=now+time*2;
    }
    close(){
      for(const s of this.files||[])try{s.stop();}catch{}
      this.out.disconnect();
    }
    chance(p){return (this.seed()+1)/2<p;}
    hz(step){
      const row=scales[this.def.scale],o=Math.floor(step/5);
      return this.note(row[step-o*5]+12*o);
    }
    note(semitones){return 293.66*2**((semitones+this.root)/12);}
    tone(name,t,rate,volume,stem){
      const c=this.score.context,buffer=this.score.tones[name];
      if(!buffer)return;
      const s=c.createBufferSource(),g=c.createGain();
      s.buffer=buffer;s.playbackRate.value=rate;g.gain.value=volume;
      s.connect(g);g.connect(this.stems[stem]);s.start(t);
      s.onended=()=>g.disconnect();
    }
    hit(name,t,volume){this.tone(name,t+.004*(this.seed()+1),['na','tin','gong'].includes(name)?2**(this.root/12):1,volume,2);}
    drone(t,step,volume){this.tone('tanpura',t,this.hz(step)/293.66,volume*.42,0);}
    koto(t,step,volume){this.tone('koto',t+.006*(this.seed()+1),this.hz(step)/293.66,volume*1.9,1);}
    kotoAt(t,semitones,volume){this.tone('koto',t+.008*(this.seed()+1),this.note(semitones)/293.66,volume*1.7,1);}
    kotoLow(t,step,volume){this.tone('kotoLow',t,this.hz(step)/146.83,volume*1.9,1);}
    // Bowed strings. Two uneven saws a note, a soft filter and optional tremolo.
    bow(t,steps,length,volume,cut,shiver=0){
      const c=this.score.context,g=c.createGain(),f=c.createBiquadFilter(),short=length<.5;
      const rise=short?.028:Math.min(1.4,length*.24),fall=short?.07:Math.min(1.8,length*.3);
      f.type='lowpass';f.Q.value=.6;f.frequency.setValueAtTime(cut*.5,t);
      f.frequency.linearRampToValueAtTime(cut,t+rise);f.frequency.linearRampToValueAtTime(cut*.45,t+length+fall);
      g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(volume,t+rise);
      g.gain.setValueAtTime(volume,t+Math.max(rise,length-fall*.3));g.gain.linearRampToValueAtTime(0,t+length+fall);
      const stop=t+length+fall+.05;
      let last;
      for(const step of steps)for(const cents of short?[-4,5]:[-7,6]){
        const o=c.createOscillator();o.type='sawtooth';o.frequency.value=this.hz(step);
        o.detune.value=cents+this.seed()*2;o.connect(f);o.start(t);o.stop(stop);last=o;
      }
      f.connect(g);
      if(shiver){
        const wave=c.createOscillator(),depth=c.createGain(),shake=c.createGain();
        wave.frequency.value=shiver;depth.gain.value=.34;shake.gain.value=.66;
        wave.connect(depth);depth.connect(shake.gain);g.connect(shake);shake.connect(this.stems[0]);
        wave.start(t);wave.stop(stop);last.onended=()=>shake.disconnect();
      }else{g.connect(this.stems[0]);last.onended=()=>g.disconnect();}
    }
    pad(t,chord,length,volume){
      const c=this.score.context,g=c.createGain(),f=c.createBiquadFilter();
      f.type='lowpass';f.frequency.setValueAtTime(520,t);f.frequency.linearRampToValueAtTime(1050,t+length*.45);f.frequency.linearRampToValueAtTime(480,t+length+1.6);
      g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(volume,t+1.7);
      g.gain.setValueAtTime(volume,t+length-.6);g.gain.linearRampToValueAtTime(0,t+length+1.5);
      let last;
      for(const s of chord)for(const cents of [-6,6]){
        const o=c.createOscillator();o.type='sawtooth';o.frequency.value=this.note(s-12);
        o.detune.value=cents+this.seed()*2;o.connect(f);o.start(t);o.stop(t+length+1.6);last=o;
      }
      f.connect(g);g.connect(this.stems[0]);last.onended=()=>g.disconnect();
    }
    // Bamboo flute: a few harmonics, breath around the note, a scooped start and late vibrato.
    flute(t,step,length,volume,slide){
      const c=this.score.context,hz=this.hz(step),out=c.createGain(),end=t+length,stop=end+.32;
      t+=.008*(this.seed()+1);
      const o=c.createOscillator(),v=c.createOscillator(),d=c.createGain(),amp=c.createGain();
      o.setPeriodicWave(this.score.bamboo);
      o.frequency.setValueAtTime(hz*.965,t);o.frequency.exponentialRampToValueAtTime(hz,t+.09);
      if(slide!==undefined){
        const to=this.hz(slide);
        o.frequency.setValueAtTime(hz,t+length*.42);o.frequency.exponentialRampToValueAtTime(to,t+length*.42+Math.min(.55,length*.25));
      }
      v.frequency.value=4.7+.3*this.seed();d.gain.setValueAtTime(0,t);
      d.gain.setValueAtTime(0,t+Math.min(.45,length*.4));d.gain.linearRampToValueAtTime(length>1?17:7,t+Math.min(1.5,length));
      v.connect(d);d.connect(o.detune);
      const rise=length<.5?.045:.12;
      amp.gain.setValueAtTime(0,t);amp.gain.linearRampToValueAtTime(volume,t+rise);
      amp.gain.linearRampToValueAtTime(volume*.78,t+Math.max(rise+.02,length*.7));amp.gain.setTargetAtTime(0,Math.max(t+rise+.03,end-.05),.085);
      const n=c.createBufferSource(),band=c.createBiquadFilter(),breath=c.createGain();
      n.buffer=this.score.hiss;n.loop=true;band.type='bandpass';band.frequency.value=hz*2;band.Q.value=1.6;
      breath.gain.setValueAtTime(0,t);breath.gain.linearRampToValueAtTime(volume*.62,t+.035);
      breath.gain.setTargetAtTime(volume*.15,t+.05,.07);breath.gain.setTargetAtTime(0,end-.04,.07);
      o.connect(amp);amp.connect(out);n.connect(band);band.connect(breath);breath.connect(out);
      out.connect(this.stems[1]);
      o.start(t);v.start(t);n.start(t,Math.abs(this.seed()));o.stop(stop);v.stop(stop);n.stop(stop);
      o.onended=()=>out.disconnect();
    }
    // One wave of the coast: noise that opens and closes.
    sea(t,length,volume){
      const c=this.score.context,n=c.createBufferSource(),f=c.createBiquadFilter(),g=c.createGain();
      n.buffer=this.score.hiss;n.loop=true;f.type='lowpass';
      f.frequency.setValueAtTime(170,t);f.frequency.linearRampToValueAtTime(560,t+length*.45);f.frequency.linearRampToValueAtTime(170,t+length*1.3);
      g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(volume*.085,t+length*.5);g.gain.linearRampToValueAtTime(0,t+length*1.3);
      n.connect(f);f.connect(g);g.connect(this.stems[0]);n.start(t,Math.abs(this.seed()));n.stop(t+length*1.32);
      n.onended=()=>g.disconnect();
    }
  }

  class Score{
    constructor(context,out){
      this.context=context;this.decks=[];this.tones={};this.files=new Map();this.mood=null;
      this.input=context.createGain();this.input.gain.value=LOUD;this.input.connect(out);
      // Separate envelopes let bells, whispers and dialogue release independently.
      this.speech=context.createGain();this.speech.connect(this.input);
      this.bamboo=context.createPeriodicWave(new Float32Array(7),new Float32Array([0,1,.27,.17,.05,.035,.012]));
      this.hiss=context.createBuffer(1,TONE*2,TONE);
      const h=this.hiss.getChannelData(0),r=noise(733);for(let i=0;i<h.length;i++)h[i]=r();
      this.waiting=Object.keys(recipes);
    }
    // Makes tones a few milliseconds at a time. Returns true when all are ready.
    prepare(budget=3){
      const until=performance.now()+budget;
      while(this.waiting.length&&performance.now()<until)this.make();
      return this.ready();
    }
    make(){
      const work=this.work??=recipes[this.waiting[0]]();
      let samples=work;
      if(work.next){const step=work.next();if(!step.done)return;samples=step.value;}
      const name=this.waiting.shift();this.work=null;
      let peak=0;for(const x of samples)peak=Math.max(peak,Math.abs(x));
      const fade=480;for(let i=0;i<samples.length;i++)samples[i]=samples[i]/peak*Math.min(1,(samples.length-i)/fade);
      const buffer=this.context.createBuffer(1,samples.length,TONE);
      buffer.copyToChannel(samples,0);this.tones[name]=buffer;
    }
    ready(){return !this.waiting.length;}
    // mood null fades to silence. levels are the three stem gains.
    play(mood,{chapter=0,levels=[1,1,1]}={}){
      if(!this.prepare())return;
      const now=this.context.currentTime;
      for(const d of this.decks.filter(d=>d.ending&&now>d.ending))d.close();
      this.decks=this.decks.filter(d=>!d.ending||now<=d.ending);
      const root=tonic[chapter]||0,live=this.decks.find(d=>!d.ending);
      if(live&&(live.mood!==mood||live.root!==root)){
        const next=mood&&moods[mood];
        live.end(now,next?Math.min(3,Math.max(next.fade,.7)):2.2);
      }
      if(mood&&moods[mood]&&(!live||live.ending)){
        while(this.decks.length>2)this.decks.shift().close();
        const deck=new Deck(this,mood,root,now+.05,levels);
        this.decks.push(deck);this.recorded(deck);
      }
      this.mood=mood;
      const deck=this.decks.find(d=>!d.ending);
      if(deck){deck.level(levels,now);deck.fill(now);}
    }
    // Optional recordings. The live score plays until they are decoded, and stays if they fail.
    recorded(deck){
      const store=window.AstraAssets,mood=deck.mood;
      const names=[...STEMS.map(s=>mood+'-'+s),mood];
      if(!store||!names.some(n=>store.has('music',n)))return;
      if(!this.files.has(mood)){
        // Decoded music is large. Keep this mood and the one before it.
        while(this.files.size>1)this.files.delete(this.files.keys().next().value);
        this.files.set(mood,Promise.all(names.map(n=>store.has('music',n)?store.load('music',n)
          .then(data=>data&&this.context.decodeAudioData(data)).catch(()=>null):null)));
      }
      this.files.get(mood).then(buffers=>{
        if(deck.ending||!buffers.some(Boolean))return;
        const c=this.context,at=c.currentTime+.1,next=new Deck(this,mood,deck.root,at,deck.levels,!!buffers[3]);
        next.files=buffers.map((buffer,i)=>{
          if(!buffer)return null;
          const s=c.createBufferSource();s.buffer=buffer;s.loop=true;
          s.connect(i<3?next.stems[i]:next.out);s.start(at);return s;
        }).filter(Boolean);
        deck.end(c.currentTime,1.2);this.decks.push(next);
      });
    }
    // Steps the music back so a signal is heard clearly, then returns it.
    duck(level,seconds){
      const g=this.input.gain,now=this.context.currentTime;
      g.cancelScheduledValues(now);g.setTargetAtTime(level*LOUD,now,.05);g.setTargetAtTime(LOUD,now+seconds,.7);
    }
  }

  // Which music belongs to a moment. Fights override the list while enemies stand.
  const scenes={
    opening:'explore',cut:'reunion',arrival:'explore',bellRings:'tension',twoKnocks:'reunion',
    debt:'tension',crewsSafe:'reunion',towerSafe:'reunion',blackWater:'explore',
    market:'explore',hatch:'tension',seal:'reunion',reckoning:'tension',keyConfession:'reunion',
    escortDone:'reunion',signed:'reunion',lowTide:'explore',exchange:'reunion',oneMinute:'tension',
    dawn:'explore',ironTalk:'tension',names:'reunion',lowerBow:'reunion',
    shared:'reunion',keeper:'reunion',silence:'reunion',endShared:'reunion',endKeeper:'reunion',endSilence:'reunion',
    harborTurn:'tension',testimony:'tension',lastChoice:'reunion',
    moor:'tension',lamp:'explore',gateFight:'tension',burningPier:'tension',rescueCrews:'tension',rescueTower:'tension',
    paperGuard:'tension',tokens:'explore',cricketToken:'explore',fumiToken:'explore',emiToken:'explore',
    duel:'boss',escort:'tension',tidalSteps:'explore',astra:'explore',stairs:'tension',oniFight:'boss',flame:'reunion'
  };
  // Captions for the score. A change of mood is described once in a while.
  const words={tension:'[Low strings and a slow drum]',combat:'[Battle drums]',boss:'[Heavy drums and a bronze gong]',reunion:'[A bamboo flute, gentle]',explore:'[Quiet strings and waves]'};
  class Conductor{
    constructor(){this.calm=0;this.current=null;this.said={};}
    // Returns {mood, chapter, levels}. time is in seconds.
    choose({mode,id,node,arena},time){
      if(mode==='title')return {mood:'explore',chapter:0,levels:[.8,.75,.3]};
      if(mode==='error'||!node)return {mood:null,levels:[0,0,0]};
      const chapter=node.chapter,base=scenes[id]||'explore';
      if(mode!=='play'||!arena?.active){
        const quiet=id==='endSilence'||id==='silence';
        return {mood:base,chapter,levels:quiet?[.9,.55,0]:mode==='loading'?this.current?.levels||[.8,.6,.4]:[.85,.85,.6]};
      }
      if(arena.dead)return {mood:'tension',chapter,levels:[.7,0,.25]};
      const p=arena.player.pos,near=arena.foes.filter(e=>e.hp>0).map(e=>Math.hypot(e.pos.x-p.x,e.pos.z-p.z));
      if(near.length&&Math.min(...near)<18)this.calm=time+3.2;
      const fighting=time<this.calm;
      const mood=base==='boss'?(near.length||fighting?'boss':'tension'):fighting?'combat':base;
      const press=near.length?clamp(1.25-Math.min(...near)/16,.45,1):.4;
      const levels=mood==='combat'?[.9,.8,press]:mood==='boss'?[1,.85,clamp(press+.15,.6,1)]:[.95,.9,.7];
      return {mood,chapter,levels:levels.map(x=>Math.round(x*10)/10)};
    }
    next(state,time){return this.current=this.choose(state,time);}
    // A caption line when the mood has really changed, or an empty string.
    caption(mood,time){
      if(mood!==this.heard){this.heard=mood;this.since=time;this.told=false;}
      if(this.told||!mood||time-this.since<1.1)return '';
      this.told=true;
      if(time-(this.said[mood]??-99)<75)return '';
      this.said[mood]=time;return words[mood];
    }
  }
  window.AstraMusic={Score,Conductor,scenes,moods:Object.keys(moods),stems:STEMS,words};
})();
