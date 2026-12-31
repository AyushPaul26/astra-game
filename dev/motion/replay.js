// Isolated offline test pages. The app still owns its HUD, renderer and pause dialog.
({fps,reduced,live=false,stage='gateFight'})=>{
  localStorage.setItem('astra-story-01',JSON.stringify({cursor:stage}));
  localStorage.setItem('astra-settings-01',JSON.stringify({quality:'high',difficulty:'standard',
    sound:false,motion:reduced,touch:false,greybox:true}));
  const b=window.study={fps,frames:[],inputs:[],time:0,live};
  document.addEventListener('DOMContentLoaded',()=>{
    const proto=AstraArena.prototype,{enter,tick,draw,input}=proto;
    proto.enter=function(...args){
      b.arena=this;
      const value=enter.apply(this,args);
      const w=this.world,gl=w.renderer.getContext(),info=gl.getExtension('WEBGL_debug_renderer_info');
      b.device=gl.getParameter(info?info.UNMASKED_RENDERER_WEBGL:gl.RENDERER);
      b.internal=[gl.drawingBufferWidth,gl.drawingBufferHeight];
      b.initial=this.player.pos.toArray();
      b.boots=[];
      this.player.model.root.traverse(o=>{if(o.isBone&&o.position.y===-.445)b.boots.push(o);});
      return value;
    };
    proto.tick=function(...args){
      if(b.live){b.start=performance.now();b.time=args[2];return tick.apply(this,args);}
    };
    proto.input=function(...args){
      b.inputs.push([b.time,...args]);return input.apply(this,args);
    };
    const pos=o=>o.toArray().map(n=>+n.toFixed(6));
    let last;
    proto.draw=function(...args){
      const value=draw.apply(this,args);
      const w=this.world,c=w.camera,p=this.player.pos;
      const pivot=p.clone();pivot.y+=1.55;
      const target=this.lock?this.lockedEnemy:null;
      const segment=target?this.bladePath(target):null;
      last={pos:pos(p),camera:pos(c.position),rotation:pos(c.quaternion),zoom:c.zoom,
        soles:(b.boots||[]).flatMap(bone=>[-.235,.09].map(z=>pos(bone.localToWorld(new THREE.Vector3(0,-.064,z)).project(c)))),
        feet:pos(p.clone().project(c)),tip:segment?pos(segment.tip.project(c)):null,
        base:segment?pos(segment.base.project(c)):null,locked:this.foes.indexOf(target),
        action:this.player.action.kind,mode:this.player.moveMode,
        obstruction:w.space.trace(pivot,c.position,.16)?.id||null,contact:w.contact?.id||null,
        boom:+c.position.distanceTo(pivot).toFixed(5),trail:this.effects.filter(e=>e.type==='edge').length,
        cameraKick:w.kick.length(),hp:this.player.hp,drawCalls:w.renderer.info.render.calls};
      if(b.live)b.frames.push({...last,start:b.start,submitted:performance.now(),
        blade:pos(this.bladePath(this.player).tip.project(c))});
      return value;
    };
    let cursor=0;
    b.step=()=>{
      const a=b.arena,step=60/fps,t=b.time;
      while(cursor<motionTape.edges.length&&motionTape.edges[cursor][0]<=t+1e-7){
        const [at,k,value,dy]=motionTape.edges[cursor++];
        if(k==='pause'){
          const button=value?document.querySelector('#pause'):Array.from(document.querySelectorAll('dialog button')).find(o=>o.textContent.includes('Resume'));
          button.click();
          if(a.paused!==value)throw Error('pause mismatch');
        }else if(k==='look'){
          if(a.queueLook)a.queueLook(value,dy,at*1000/60);else a.pointer(value,dy);
        }else if(a.queueInput)a.queueInput(k,value,false,at*1000/60);
        else a.input(k,value);
      }
      tick.call(a,1/fps,false,(t+step)*1000/60);
      b.time+=step;
      b.frames.push({...last,t:b.time,sim:pos(a.player.pos),arenaTime:a.time,paused:a.paused,side:a.shoulder});
    };
    b.report=()=>({device:b.device,internal:b.internal,viewport:[innerWidth,innerHeight],fps,settings:b.arena.settings,
      initial:b.initial,inputs:b.inputs,frames:b.frames,hud:!!document.querySelector('#hud').getClientRects().length});
  });
}
