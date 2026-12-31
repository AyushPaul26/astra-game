// Capture-only observer. Chrome runs the unmodified game and its normal rAF loop.
document.addEventListener('DOMContentLoaded',()=>{
  const enter=AstraArena.prototype.enter, setup=GameAudio.prototype.setup;
  window.events=[];window.moves=[0,0];
  window.note=(...args)=>events.push([performance.now()/1000,...args]);
  AstraArena.prototype.enter=function(...args){
    const result=enter.apply(this,args);
    window.room=this;
    note('enter',this.world.stage,this.settings.quality,this.settings.scheme);
    return result;
  };
  const connect=AudioNode.prototype.connect;
  AudioNode.prototype.connect=function(dest,...args){
    if(dest===this.context.destination)window.mixOut=this;
    return connect.call(this,dest,...args);
  };
  GameAudio.prototype.setup=function(c){setup.call(this,c);window.mix=this;};
  const start=AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start=function(at,...args){
    if(window.mix?.line?.source===this){
      const line=mix.line.id;note('voice',line,at-this.context.currentTime,this.buffer.duration);
      this.addEventListener('ended',()=>note('voiceEnd',line));
    }else if(this.loop)note('score',mix.music?.mood);
    return start.call(this,at,...args);
  };
  const fx=GameAudio.prototype.fx;
  GameAudio.prototype.fx=function(id,...args){
    if(['knock','scrape','motif','parry','voiceKavi','voiceEmi','voiceFumi','bell','loose','swing','bow','counterHit','heavy','hit','hurt','guard','slam'].includes(id))note('fx',id,args[2]||0);
    return fx.call(this,id,...args);
  };
  document.addEventListener('mousemove',e=>{
    if(document.pointerLockElement){
      moves[0]+=Math.max(-260,Math.min(260,e.movementX));
      moves[1]+=Math.max(-260,Math.min(260,e.movementY));
    }
  },true);
  for(const type of ['keydown','keyup','mousedown','mouseup'])addEventListener(type,e=>note('input',type,e.code??e.button,e.isTrusted),true);
  window.recordAudio=async()=>{
    const c=mix.context;
    const source=`class Stereo extends AudioWorkletProcessor {
      constructor(){super();this.buffer=new Int16Array(8192);this.n=0;}
      process(inputs){
        const [l,r=l]=inputs[0];
        if(!this.n)this.start=currentFrame;
        for(let i=0;i<128;i++){
          this.buffer[this.n++]=l?Math.max(-32767,Math.min(32767,l[i]*32767)):0;
          this.buffer[this.n++]=r?Math.max(-32767,Math.min(32767,r[i]*32767)):0;
        }
        if(this.n===this.buffer.length){this.port.postMessage([this.start,this.buffer]);this.n=0;}
        return true;
      }
    }
    registerProcessor('stereo',Stereo)`;
    await c.audioWorklet.addModule('data:application/javascript;base64,'+btoa(source));
    const tap=new AudioWorkletNode(c,'stereo',{numberOfInputs:1,numberOfOutputs:0,channelCount:2,channelCountMode:'explicit'});
    const chunks=[],gaps=[];let sample0=null,last=null,errors=0;
    tap.port.onmessage=e=>{
      const [sample,block]=e.data;
      if(sample0===null)sample0=sample;
      if(last!==null&&sample!==last+4096){errors++;gaps.push([chunks.length,sample-last-4096]);}
      last=sample;
      chunks.push(block);
    };
    const sync=window.sync=[];
    const slow=[];
    let previous=0;
    const frame=t=>{
      if(previous&&t-previous>40)slow.push([t/1000,t-previous,!!window.room?.active,!!document.querySelector('dialog[open]')]);
      previous=t;
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
    const clock=()=>sync.push([performance.now()/1000,c.currentTime]);
    c.addEventListener('statechange',()=>{clock();note('clock',c.state,c.currentTime);});
    const timer=setInterval(clock,200);
    mixOut.connect(tap);clock();
    window.saveAudio=()=>{
      clearInterval(timer);clock();mixOut.disconnect(tap);
      const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(chunks));a.download='sound.pcm';a.click();
      return {rate:c.sampleRate,start:sample0/c.sampleRate,errors,gaps,sync,events,slow,seconds:chunks.length*4096/c.sampleRate};
    };
  };
});
