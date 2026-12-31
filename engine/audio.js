// One bounded voice per event. Original local PCM and oscillator fallback share the same buses.
(() => {
  'use strict';
  const busFor=id=>['surf','boat','wash','murmur'].includes(id)?'ambience':
    ['cloth','knock','scrape','voiceKavi','voiceFumi','voiceEmi'].includes(id)?'dialogue':id==='ui'?'ui':'action';
  const limits={ambience:4,dialogue:3,action:10,ui:2};
  const aliases={heavy:'hit',counterHit:'parry',glance:'guard',loose:'bow'};
  const levels={glint:[2093,.17,.055,2637],warn:[1240,.24,.075,720],stepWater:[186,.21,.085,41],surf:[75,.81,.034,40],boat:[124,.44,.046,76],cloth:[320,.24,.035,115],ui:[714,.085,.054,285],stepWood:[103,.087,.045,48],stepStone:[178,.064,.036,79],land:[98,.145,.08,41],
        wood:[187,.13,.09,82],ready:[1170,.115,.045,668],jump:[120,.12,.043,200],swing:[420,.16,.065,115],bow:[247,.16,.075,83],
        hit:[212,.15,.12,82],heavy:[144,.24,.18,53],guard:[582,.2,.12,116],
        parry:[783,.38,.16,460],hurt:[141,.14,.12,55],dodge:[203,.17,.065,78],
        collect:[680,.19,.078,482],slam:[80,.43,.24,31],bell:[322,.85,.17,112],
        voiceKavi:[425,.81,.11,260],voiceFumi:[293,.92,.105,352],voiceEmi:[541,.75,.115,421],
        knock:[197,.145,.19,86],scrape:[448,.54,.072,152],wash:[79,.46,.018,48],murmur:[130,.39,.014,99],
        brace:[482,.32,.115,212],scuff:[135,.18,.12,53],rush:[166,.34,.105,425],bend:[197,.55,.076,341],
        drawCreak:[376,.30,.09,614],loose:[480,.19,.128,90],grip:[216,.117,.065,87],
        finishSwing:[307,.23,.1,54],counter:[497,.24,.109,217],counterHit:[184,.37,.173,58],
        crack:[134,.31,.18,44],glance:[642,.17,.121,401],snap:[517,.27,.13,102],
        rushHit:[105,.22,.156,43],shaftHit:[201,.126,.146,69]};

  class GameAudio {
    constructor(settings){
      this.settings=settings;this.buses={};this.bank={};this.voices=[];this.last={};this.paused=false;
    }
    unlock(){
      if(!this.settings.sound)return;
      if(!this.context){
        const Context=window.AudioContext||window.webkitAudioContext;
        if(!Context)return;
        try{this.setup(new Context());}catch{this.context=null;return;}
      }
      if(!this.paused&&this.context.state==='suspended')this.context.resume().catch(()=>{});
    }
    setup(c){
      this.context=c;
      this.master=c.createGain();this.master.connect(c.destination);
      for(const name in limits){
        const b=this.buses[name]=c.createGain();b.connect(this.master);
      }
      this.tide=c.createGain();this.tide.connect(this.buses.ambience);
      this.mix();
      const file=window.AstraFoley;
      if(file?.rate!==16000)return;
      for(const [id,encoded] of Object.entries(file.clips||{})){
        try{
          const bytes=atob(encoded);
          if(bytes.length%2||!bytes.length||bytes.length>160000)continue;
          const buffer=c.createBuffer(1,bytes.length/2,file.rate),samples=buffer.getChannelData(0);
          for(let i=0;i<samples.length;i++){
            const n=bytes.charCodeAt(i*2)+256*bytes.charCodeAt(i*2+1);
            samples[i]=(n>32767?n-65536:n)/32768;
          }
          this.bank[id]=buffer;
        }catch{} // A missing or broken clip falls through to the original synth.
      }
    }
    mix(){
      const c=this.context,s=this.settings;
      if(!c)return;
      const gain=(node,value)=>node.gain.setTargetAtTime(Math.min(1,Math.max(0,value)),c.currentTime,.012);
      gain(this.master,s.sound?s.volume:0);
      for(const name in this.buses)gain(this.buses[name],s[name+'Volume']??1);
    }
    pause(value){
      this.paused=value;
      const c=this.context;
      if(!c)return;
      if(value)c.suspend().catch(()=>{});
      else if(this.settings.sound)c.resume().catch(()=>{});
    }
    clear(){
      for(const voice of this.voices)voice.output.disconnect();
      this.voices=[];this.last={};
      if(this.tide){
        const now=this.context.currentTime;
        this.tide.gain.cancelScheduledValues(now);
        this.tide.gain.setValueAtTime(1,now);
      }
    }
    fx(id,pan=0,range=0){
      const c=this.context,values=levels[id];
      if(!values||this.paused||!c||!this.settings.sound||c.state!=='running')return;
      const at=c.currentTime,bus=busFor(id),gap=at-(this.last[id]??-10);
      this.voices=this.voices.filter(v=>v.until>at);
      if(gap<.045||this.voices.filter(v=>v.bus===bus).length>=limits[bus])return;
      this.last[id]=at;
      if(id==='bell'){
        const g=this.tide.gain;
        g.cancelScheduledValues(at);
        g.setTargetAtTime(.14,at,.045);
        g.setTargetAtTime(1,at+1.35,.54);
      }
      const [pitch,duration,level,end]=values;
      const volume=level*(gap<.16?.55:gap<.29?.83:1)/(1+.051*Math.max(0,range-2));
      const output=c.createStereoPanner?.()||c.createGain();
      if(output.pan)output.pan.value=pan;
      output.connect(bus==='ambience'?this.tide:this.buses[bus]);
      const amp=c.createGain(),sample=this.bank[aliases[id]||id];
      const life=sample?sample.duration:duration+.015;
      const voice={output,bus,until:at+life};
      this.voices.push(voice);
      const ended=()=>{output.disconnect();this.voices=this.voices.filter(v=>v!==voice);};
      if(sample){
        const source=c.createBufferSource();
        source.buffer=sample;
        amp.gain.value=volume*(id.startsWith('step')?2.65:id==='surf'||id==='boat'?2.9:1.65);
        source.connect(amp);amp.connect(output);source.onended=ended;source.start(at);return;
      }
      const osc=c.createOscillator();
      osc.onended=ended;
      osc.type=['bow','collect','bell','parry','glint'].includes(id)?'sine':'triangle';
      amp.gain.setValueAtTime(0,at);
      amp.gain.linearRampToValueAtTime(Math.max(.001,volume),at+.012);
      amp.gain.exponentialRampToValueAtTime(.0001,at+duration);
      osc.frequency.setValueAtTime(pitch,at);osc.frequency.exponentialRampToValueAtTime(end,at+duration);
      osc.connect(amp);amp.connect(output);osc.start(at);osc.stop(at+duration+.015);
      const metallic=({hit:[1381,2387,.12],heavy:[834,1741,.16],guard:[1063,2267,.17],parry:[1597,2983,.28],
        glint:[3136,4186,.13],warn:[1480,2217,.2],ready:[1831,2683,.09],brace:[936,1263,.32],glance:[1404,2303,.18],crack:[610,1887,.24],
        counterHit:[981,2287,.31],snap:[1170,1501,.13]})[id];
      if(metallic){
        const [low,high,decay]=metallic;
        for(const hz of [low,high]){
          const partial=c.createOscillator(),env=c.createGain();
          partial.frequency.setValueAtTime(hz*(.983+Math.random()*.034),at);
          env.gain.setValueAtTime(Math.max(.0001,volume*(hz===low?.34:.20)),at);
          env.gain.exponentialRampToValueAtTime(.0001,at+decay);
          partial.connect(env);env.connect(output);partial.start(at);partial.stop(at+decay);
        }
      }
      if(['stepWater','surf','boat','cloth','stepWood','stepStone','wood','ready','land','heavy','hit','slam','swing','dodge','hurt','guard','parry','knock','scrape','wash','murmur',
          'scuff','rush','rushHit','snap','brace','crack','loose','finishSwing','counter','counterHit','shaftHit','drawCreak'].includes(id)){
        if(!this.noise){
          this.noise=c.createBuffer(1,Math.floor(c.sampleRate*.46),c.sampleRate);
          const samples=this.noise.getChannelData(0);
          for(let i=0;i<samples.length;i++)samples[i]=2*Math.random()-1;
        }
        const noise=c.createBufferSource(),filter=c.createBiquadFilter(),gain=c.createGain();
        noise.buffer=this.noise;
        filter.type='lowpass';
        const cutoff=({stepWood:720,stepStone:1670,wood:1070,land:610,ready:4200,parry:5700,slam:490,dodge:950,knock:950,scrape:4550,wash:865,murmur:570})[id]||2600;
        filter.frequency.setValueAtTime(cutoff,at);
        filter.frequency.exponentialRampToValueAtTime(140,at+duration);
        gain.gain.setValueAtTime(Math.max(.001,volume*.7),at);
        gain.gain.exponentialRampToValueAtTime(.0001,at+duration);
        noise.connect(filter);filter.connect(gain);gain.connect(output);
        noise.start(at);noise.stop(at+duration);
      }
    }
  }
  window.GameAudio=GameAudio;
})();
