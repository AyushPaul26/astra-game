([save,settings])=>{
  const f=window.film={at:0,events:[],transitions:[],loads:0,enters:0,clears:0,sounds:[]};
  // Schedule the actual GameAudio Web Audio nodes on the same simulation clock
  // as the video. Record no system audio and never alter the user's volume.
  if(settings.sound){
    const offline=new OfflineAudioContext(2,24000*96,24000);
    window.AudioContext=class{
      constructor(){
        return new Proxy(offline,{get(ctx,k){
          if(k==='currentTime')return f.at/60;
          if(k==='state')return 'running';
          const val=ctx[k];return typeof val==='function'?val.bind(ctx):val;
        }});
      }
    };
    f.render=async()=>{
      const rendered=await offline.startRendering();
      const l=rendered.getChannelData(0),r=rendered.getChannelData(1),pcm=new Int16Array(l.length*2);
      let peak=0;
      for(let i=0;i<l.length;i++){
        peak=Math.max(peak,Math.abs(l[i]),Math.abs(r[i]));
        pcm[i*2]=Math.max(-32767,Math.min(32767,l[i]*32767));
        pcm[i*2+1]=Math.max(-32767,Math.min(32767,r[i]*32767));
      }
      f.bytes=new Uint8Array(pcm.buffer);return [peak,f.bytes.length];
    };
  }
  if(!sessionStorage.festivalStarted){
    localStorage.setItem('astra-story-01',JSON.stringify(save));
    localStorage.setItem('astra-settings-01',JSON.stringify(settings));
    sessionStorage.festivalStarted='true';
  }
  document.addEventListener('DOMContentLoaded',()=>{
    const proto=AstraArena.prototype,{tick,enter,clear,sound}=proto,world=Astra3D.World.prototype,load=world.load;
    world.load=function(...args){f.loads++;return load.apply(this,args);};
    proto.tick=()=>{};
    proto.clear=function(){f.clears++;return clear.call(this);};
    proto.sound=function(id,...args){
      if(['bell','knock','scrape','collect','bow'].includes(id))f.sounds.push([f.at,id]);
      return sound.call(this,id,...args);
    };
    proto.enter=function(...args){
      f.enters++;const r=enter.apply(this,args);window.act=this;
      return r;
    };
    f.save=()=>JSON.parse(localStorage.getItem('astra-story-01'));
    f.state=()=>{
      const a=act,z=a.port,m=z?.cast;
      return {tick:f.at,id:f.save().cursor,area:z?.id,phase:z?.age,wave:z?.wave,hp:a.player?.hp,alive:a.foes?.filter(e=>e.hp>0).length,
        knocks:z?.knocks,scraped:z?.scraped,lost:z?.lost,lit:a.markers?.[0]?.done,opening:z?.opening?.index,safe:z?.safe,
        shots:z?.windowCount,active:a.active,dead:a.dead,pos:a.player?.pos.toArray(),
        camera:a.world.camera.position.toArray(),fov:a.world.camera.fov,
        caption:document.getElementById('port-line')?.textContent,hidden:document.getElementById('port-line')?.hidden,
        panels:!document.getElementById('cinematic').hidden,
        rigs:m&&['nao','tomoe','mira'].map(k=>{const g=m[k],r=g.stageRig;
          return [g.root.visible,r.actor.isSkinnedMesh,r.actor.skeleton.bones.length,
            ...[r.head,r.hand[0],r.hand[1]].map(b=>b.getWorldPosition(new THREE.Vector3()).toArray())];})};
    };
    f.advance=(n,draw=true)=>{
      const start=f.at,a=act;
      if(!f.scene){f.scene=a.world.scene;f.player=a.player;f.camera=a.world.camera;}
      while(f.at<n&&a.active&&!a.paused){
        for(const [t,key,down,dy] of f.events)if(t===f.at){
          if(key==='pointer')a.pointer(down,dy);
          else if(key==='look')a.pointer(...down);
          else a.input(key,down);
        }
        tick.call(a,1/60,true);f.at++;
        if(a.port){
          if(a.world.scene!==f.scene||a.player!==f.player||a.world.camera!==f.camera)throw Error('area reentered');
          f.panels=!!f.panels||!document.getElementById('cinematic').hidden;
          if(f.last!==a.port.id){f.last=a.port.id;f.transitions.push(f.state());}
        }
      }
      if(draw&&a.player&&a.port)a.present((f.at-start)/60,1);
      return f.state();
    };
  });
}
