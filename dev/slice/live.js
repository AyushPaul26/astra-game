// External tester. The unchanged game owns rAF, sim, camera, rendering, saves and transitions.
// Replays only key/relative pointer inputs. No debug functions or changes to time or game state.
tape=>{
  const log=window.take={at:0,edges:0,events:[],checks:[],history:[],errors:[],hitches:[],hidden:0};
  const now=()=>Math.round(performance.now());
  function note(name,data={}){log.events.push([now(),log.section,log.at,name,data]);}
  document.addEventListener('visibilitychange',()=>{if(document.hidden)log.hidden++;});
  document.addEventListener('click',e=>note('click',e.target.closest('button')?.innerText),true);
  document.addEventListener('DOMContentLoaded',()=>{
    const proto=AstraArena.prototype,{enter,simulate,sound}=proto;
    let next=0,mark=0,last='',lastOpening,prev,death=false;
    proto.enter=function(...args){
      const res=enter.apply(this,args);
      log.section=this.port?'port':'rope';log.at=next=0;
      const gl=this.world.renderer.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info');
      note('enter',{settings:{...this.settings},gpu:gl.getParameter(ext?ext.UNMASKED_RENDERER_WEBGL:gl.RENDERER),
        internal:[gl.drawingBufferWidth,gl.drawingBufferHeight],output:[innerWidth,innerHeight],
        depth:devicePixelRatio,task:this.node.task,revision:THREE.REVISION});
      return res;
    };
    proto.sound=function(cue,point,...args){
      if(['knock','scrape','wood','bow','bell','hurt','guard','parry','collect'].includes(cue))
        note(cue,{pos:point?.toArray?.(),pin:this.port?.opening?.index,phase:this.port?.id});
      return sound.call(this,cue,point,...args);
    };
    const state=a=>({pose:a.player.pos.toArray(),hp:a.player.hp,face:a.player.yaw,yaw:a.yaw,
      action:a.player.action.kind,shoulder:a.shoulder,kills:a.stats.kills,phase:a.port?.id,
      safe:a.port?.safe,wave:a.port?.wave,lit:a.port?.marker.done,lost:a.port?.lost,strokes:a.port?.strokes,
      pin:a.port?.opening?.index,knocks:a.port?.knocks,scraped:a.port?.scraped,looked:a.port?.looked});
    proto.simulate=function(...args){
      const t=log.at,z=this.port,arr=tape[log.section];
      if(z){
        if(death&&!this.dead){note('restored',state(this));death=false;}
        while(mark<tape.marks.length&&tape.marks[mark].t===t){
          const m=tape.marks[mark++];
          if(m.name==='defeat')continue;
          const q=state(this);
          const err=Math.hypot(...q.pose.map((x,i)=>x-m.position[i]));
          if(err>.04||Math.abs(m.hp-q.hp)>.01||q.kills!==m.kills||m.opening!==q.pin)
            log.errors.push({t,m,q,err});
          note(m.name,q);
        }
        const open=z.opening?.index||0;
        if(open!==lastOpening){note('opening',open);lastOpening=open;}
      }
      while(next<arr.length&&arr[next][0]===t){
        const [,key,v,y]=arr[next++];
        if(key==='pointer')this.pointer(v,y);else this.input(key,v);
        log.edges++;
      }
      const result=simulate.apply(this,args);
      log.at++;
      if(this.dead&&!death){
        death=true;note('lethal',{...state(this),cause:this.combat.lastHit,contacts:this.combat.log.filter(r=>r.action)});
      }
      const tag=z?[z.id,z.wave,z.knocks,!!z.scraped,!!z.looked].join('/'):'moor';
      if(last!==tag){note('phase '+tag,state(this));last=tag;}
      if(t%30===0)log.history.push([now(),log.section,t,state(this),this.world.camera.position.toArray()]);
      return result;
    };
    const frame=t=>{
      if(prev&&t-prev>50)log.hitches.push([now(),Math.round(t-prev),log.section,log.at]);
      prev=t;requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
}
