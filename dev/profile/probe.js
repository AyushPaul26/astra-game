// Isolated browser instrumentation only. Nothing from dev/ is loaded by index.html.
({id,options,tape,variant,screening})=>{
  localStorage.setItem('astra-settings-01',JSON.stringify(options));
  localStorage.setItem('astra-story-01',JSON.stringify({cursor:id,seen:{1:{}}}));
  const now=()=>performance.now(),$=s=>document.querySelector(s);
  const extended=options.quality==='native';
  const P=window.profile={id,variant,rows:[],events:[],loads:[],retries:[],inputs:0,step:0,lap:0,cycle:0,begin:0,run:0,
    invalid:0,rendered:0,hidden:0,shader:[],assets:[],start:now(),pending:[]};
  const cpu=(obj,key,metric)=>{
    if(!obj?.[key])return;
    const fn=obj[key];
    obj[key]=function(...args){
      const t=now();try{return fn.apply(this,args);}finally{if(row)row[metric]+=now()-t;}
    };
  };
  let row=null,ready=false,phase='',last,deadline,until,entryAt,edge=0,orbit=0,retry=false;
  const zero=()=>({t:0,raf:0,dt:null,step:P.step,cycle:P.cycle,phase,ticks:0,sim:0,pose:0,ui:0,input:0,sound:0,draw:0,
    main:0,reflect:0,shadow:0,mainN:0,shadowN:0,reflectN:0,mainCalls:0,shadowCalls:0,reflectCalls:0,mainTris:0,shadowTris:0,reflectTris:0,
    gpu:null,compile:0,shaders:0,links:0,upload:0,uploads:0,hero:0,blend:0,attachment:0,spawn:0});
  const note=(name,detail)=>P.events.push([+(now()-P.begin).toFixed(2),P.step,name,detail]);
  document.addEventListener('visibilitychange',()=>{P.hidden++;note('visibility',document.visibilityState);});
  document.addEventListener('click',e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.id==='play'||b.closest('#modal')&&/Restart encounter|Chapter I ·/.test(b.innerText))entryAt=now();
    note('UI',b.id||b.textContent.slice(0,22));
  },true);
  const glFactory=HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext=function(...args){
    const g=glFactory.apply(this,args);
    if(!g||this.id!=='arena'||g.watched)return g;
    g.watched=true;
    const dbg=g.getExtension('WEBGL_debug_renderer_info');
    P.info={gpu:dbg?g.getParameter(dbg.UNMASKED_RENDERER_WEBGL):null,gl:g.getParameter(g.VERSION),
      context:g.getContextAttributes(),output:[innerWidth,innerHeight],screen:[screen.width,screen.height],dpr:devicePixelRatio,
      ua:navigator.userAgent,clock:performance.timeOrigin,quality:options.quality};
    for(const name of ['compileShader','linkProgram','texImage2D','texSubImage2D','compressedTexImage2D']){
      const fn=g[name];if(!fn)continue;
      const shader=/Shader|Program/.test(name);
      g[name]=function(...args){
        const t=now(),value=fn.apply(this,args),ms=now()-t;
        if(row){row[shader?'compile':'upload']+=ms;row[!shader?'uploads':name==='compileShader'?'shaders':'links']++;}
        if(shader)P.shader.push([P.run,P.step,name,ms]);
        return value;
      };
    }
    return g;
  };
  let gl,timer,active,lastProgram=-1;
  function poll(){
    if(!timer)return;
    if(gl.getParameter(timer.GPU_DISJOINT_EXT)){
      for(const [q] of P.pending)gl.deleteQuery(q);
      P.invalid+=P.pending.length;P.pending.length=0;return;
    }
    while(P.pending.length&&gl.getQueryParameter(P.pending[0][0],gl.QUERY_RESULT_AVAILABLE)){
      const [q,r]=P.pending.shift(),ns=gl.getQueryParameter(q,gl.QUERY_RESULT);
      if(ns>0&&Number.isFinite(ns))r.gpu=ns/1e6;else P.invalid++;
      gl.deleteQuery(q);
    }
  }
  function hookRenderer(w){
    const r=w.renderer;if(r.traced)return;r.traced=true;
    gl=r.getContext();
    timer=gl.createQuery&&gl.getExtension('EXT_disjoint_timer_query_webgl2');
    P.info.timer=timer?'EXT_disjoint_timer_query_webgl2':null;
    // r128 normally resets its counters AFTER shadows on each render. Reset once
    // here before *any* passes. Shadow rendering is nested in renderer.render.
    r.info.autoReset=false;
    const sm=r.shadowMap,shadow=sm.render,render=r.render;
    sm.render=function(...args){
      if(!row||!this.enabled||(!this.autoUpdate&&!this.needsUpdate)||!args[0].length)return shadow.apply(this,args);
      const before=r.info.render,c=before.calls,n=before.triangles,t=now();
      const value=shadow.apply(this,args);
      row.shadow+=now()-t;row.shadowN++;row.shadowCalls+=before.calls-c;row.shadowTris+=before.triangles-n;
      return value;
    };
    r.render=function(...args){
      if(!row)return render.apply(this,args);
      const kind=args[1]===w.camera?'main':'reflect',b=r.info.render;
      const c=b.calls,n=b.triangles,sc=row.shadowCalls,sn=row.shadowTris,sm=row.shadow,t=now();
      const value=render.apply(this,args);
      row[kind]+=now()-t-(row.shadow-sm);row[kind+'N']++;
      row[kind+'Calls']+=b.calls-c-(row.shadowCalls-sc);row[kind+'Tris']+=b.triangles-n-(row.shadowTris-sn);
      return value;
    };
    cpu(r,'compile','compile');
  }
  function snapshot(a){
    const w=a.world,r=w.renderer,info=r.info;
    const g=gl||r.getContext();
    return {step:P.step,ms:now()-P.begin,w:g.drawingBufferWidth,h:g.drawingBufferHeight,
      textures:info.memory.textures,geos:info.memory.geometries,programs:info.programs.length,shadow:w.keyLight?.shadow.map?.width||0,
      hp:a.player?.hp,kills:a.stats.kills,phase:a.port?.id||id,skipped:a.droppedTime,quality:w.quality,
      usedHeap:performance.memory?.usedJSHeapSize||null};
  }
  function enterAgain(full){
    $('#pause').click();
    if(full&&id==='arrival'){
      const menu=[...document.querySelectorAll('#modal .option')].find(o=>o.innerText.startsWith('Main menu'));
      menu.click();$('[data-open="chronicle"]').click();document.querySelectorAll('#modal .option')[1].click();
    }else document.querySelectorAll('#modal .option')[1].click();
  }
  P.beginRun=(label,ticks=5400,cycles=0)=>{
    ready=false;
    P.rows=[];P.events=[];P.loads=[];P.retries=[];P.invalid=P.hidden=P.step=P.cycle=P.lap=P.inputs=P.rendered=0;
    P.run++;edge=0;phase='';P.label=label;P.begin=now();last=null;entryAt=now();until=ticks;deadline=cycles;retry=false;
    P.done=false;P.fail=null;P.final=null;P.draws=0;
    if(P.run===1)$('#play').click();else enterAgain(true);
  };
  P.take=()=>{
    poll();
    const {rows,info,events,loads,inputs,step,invalid,rendered,hidden,label,final,retries,fail,cycle,run}=P;
    return {rows,info,events,loads,inputs,step,invalid,rendered,hidden,label,final,retries,fail,cycle,extended,
      shader:P.shader.filter(v=>v[0]===run),unresolved:P.pending.length,
      assets:performance.getEntriesByType('resource').map(r=>[r.name.split('/').pop(),r.startTime,r.duration,r.transferSize])};
  };
  document.addEventListener('DOMContentLoaded',()=>{
    const A=AstraArena.prototype,W=Astra3D.World.prototype;
    const enter=A.enter,tick=A.tick,simulate=A.simulate,draw=W.draw,load=W.load;
    cpu(A,'input','input');cpu(A,'pointer','input');cpu(A,'sound','sound');
    cpu(AstraPresentation.prototype,'render','ui');cpu(AstraPresentation.prototype,'caption','ui');
    const fighter=Astra3D.fighter;
    Astra3D.fighter=function(...args){const f=fighter.apply(this,args);cpu(f,'pose','pose');return f;};
    // The motion controller replaces the stock pose after fighter() returns.
    // Keep the matched control/performance hook set unchanged. The native
    // series adds explicit authored-pose, attachment and interpolation probes.
    if(extended){
      const mount=Astra3D.mountMotion;
      Astra3D.mountMotion=function(model,...args){
        const result=mount.call(this,model,...args);
        if(model.motion){
          cpu(model,'pose','hero');cpu(model.motion,'attachments','attachment');
        }
        return result;
      };
      const cue=A.sound;
      A.sound=function(key,...args){note('sound',key);return cue.call(this,key,...args);};
      cpu(A,'spawn','spawn');
    }
    W.load=function(...args){
      const t=now(),value=load.apply(this,args);
      note('world.load',now()-t);
      window.costCase?.(this,variant);
      return value;
    };
    W.draw=function(...args){
      if(!row)return draw.apply(this,args);
      const r=this.renderer;
      r.info.reset();poll();
      if(timer&&P.pending.length<12&&!gl.getQuery(timer.TIME_ELAPSED_EXT,gl.CURRENT_QUERY)){
        active=gl.createQuery();gl.beginQuery(timer.TIME_ELAPSED_EXT,active);
      }
      const t=now();
      try{return draw.apply(this,args);}
      finally{
        row.draw=now()-t;
        if(active){gl.endQuery(timer.TIME_ELAPSED_EXT);P.pending.push([active,row]);active=null;}
        const b=r.info.render;
        row.calls=b.calls;row.tris=b.triangles;row.points=b.points;row.lines=b.lines;
        row.programs=r.info.programs.length;row.geos=r.info.memory.geometries;row.textures=r.info.memory.textures;
        if(extended&&row.links){
          const added=r.info.programs.filter(p=>p.id>lastProgram);
          for(const p of added){
            lastProgram=Math.max(lastProgram,p.id);
            const users=new Set();
            if(P.step>0&&added.length<=3)this.scene.traverse(o=>{
              for(const m of Array.isArray(o.material)?o.material:[o.material]){
                if(!m)continue;
                const props=r.properties.get(m);
                if(props.program===p||props.currentProgram===p)
                  users.add([m.name||m.type,o.name||o.type,o.geometry?.type].join('/'));
              }
            });
            note('program',{id:p.id,name:p.name,users:[...users].slice(0,8)});
          }
        }
        row.mod3=(this.reflectionFrame-1)%3;
        if(row.calls!==row.mainCalls+row.shadowCalls+row.reflectCalls||row.tris!==row.mainTris+row.shadowTris+row.reflectTris)
          P.fail='Pass accounting mismatch';
      }
    };
    A.enter=function(...args){
      P.a=this;hookRenderer(this.world);
      if(extended&&!this.poses.__watched){
        for(const k of ['blend','restore','snapshot'])cpu(this.poses,k,'blend');
        this.poses.__watched=true;
      }
      row=zero();const t=now();
      const result=enter.apply(this,args);
      const snap=snapshot(this);
      P.loads.push({fromClick:now()-entryAt,enter:now()-t,...snap,passes:row});
      row=null;ready=true;P.lap=0;edge=0;
      this.hooks.hud.__watched||['hud','toast','aim'].forEach(key=>{
        cpu(this.hooks,key,'ui');if(this.hooks[key])this.hooks[key].__watched=true;
      });
      return result;
    };
    A.simulate=function(...args){
      const t=now();
      if(!deadline&&(id!=='arrival'||P.cycle===0)){
        const e=tape.inputs;
        while(edge<e.length&&e[edge][0]===P.lap){
          const [,k,d,y]=e[edge++];
          if(k==='pointer')this.pointer(d,y);else this.input(k,d);
          P.inputs++;
        }
      }
      const local=id==='arrival'?P.step-4550:P.lap-16;
      if(!deadline&&local>=0&&local<24){this.pointer(local<12?22:-22,0);P.inputs++;if(!local)note('quick orbit',24);}
      const v=simulate.apply(this,args);
      P.step++;P.lap++;
      const state=this.port?.id||id,next=state+(this.wave?'/'+this.wave:'');
      if(next!==phase){phase=next;note('phase',{phase,hp:this.player?.hp,kills:this.stats.kills});}
      if(row){row.ticks++;row.sim+=now()-t;}
      return v;
    };
    A.tick=function(dt,skip,raf){
      if(!ready||P.done||this.paused||!this.active)return;
      const t=now();
      if(last){last.dt=t-last.start;last.rafDelta=raf-last.raf;}
      if(P.fail||P.step>=until||deadline&&P.cycle>=deadline&&P.lap>=42){
        ready=false;P.final=snapshot(this);P.done=true;return;
      }
      row=zero();row.start=t;row.raf=raf;row.t=t-P.begin;
      row.gap=last?t-last.start:null;
      tick.call(this,dt,skip,raf);
      row.cpu=now()-t;row.phase=phase;row.hp=this.player?.hp;row.kills=this.stats.kills;
      if(!row.mainN&&this.dead)P.fail='death';
      if(row.mainN)P.rendered++;
      P.rows.push(row);last=row;row=null;
      if(!this.active||this.dead){P.fail='premature end at '+P.step;P.done=true;return;}
      const redo=deadline?P.cycle<deadline&&P.lap>=42:id==='arrival'?P.cycle===0&&P.step>=4900:P.lap>=tape.end-80;
      if(redo){
        last.retry=1;ready=false;P.retries.push(snapshot(this));P.cycle++;
        enterAgain(false);
      }
    };
  });
}
