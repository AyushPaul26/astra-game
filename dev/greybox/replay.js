// Dev-only observer in an isolated offline page. Suppress the wall clock while
// capturing fixed input ticks. Every rendered view still uses the live arena and HUD.
(mode) => {
  const b=window.probe={ticks:0,trace:[],inputs:[],mode};
  localStorage.setItem('astra-story-01',JSON.stringify({cursor:mode==='pursuit'?'gateFight':'lamp'}));
  localStorage.setItem('astra-settings-01',JSON.stringify({difficulty:'standard',quality:'high',touch:false}));
  document.addEventListener('DOMContentLoaded',()=>{
    const proto=AstraArena.prototype,enter=proto.enter,tick=proto.tick,input=proto.input;
    proto.enter=function(...args){
      const result=enter.apply(this,args);
      b.arena=this;
      const w=this.world,renderer=w.renderer,gl=renderer.getContext(),info=gl.getExtension('WEBGL_debug_renderer_info');
      b.device=gl.getParameter(info?info.UNMASKED_RENDERER_WEBGL:gl.RENDERER);
      b.internal=[gl.drawingBufferWidth,gl.drawingBufferHeight];
      const side=new THREE.OrthographicCamera(-11,11,6.1875,-6.1875,.1,110);
      b.render=()=>{
        const p=this.player.pos;
        if(w.overlay?.visible)w.overlay.updateBodies([this.player,...this.foes]);
        if(mode==='side'){
          side.position.set(p.x-28,17.5,p.z+12);
          side.lookAt(p.x,1.5,p.z-3);
          renderer.render(w.scene,side);
        }else renderer.render(w.scene,w.camera);
      };
      return result;
    };
    proto.tick=function(){}; // the driver below calls the saved method at 60 Hz
    proto.input=function(code,down,...rest){
      b.inputs.push([b.ticks,code,down]);
      return input.call(this,code,down,...rest);
    };
    const edges=mode==='pursuit'?[[0,'KeyS',true],[76,'KeyS',false]]:
      [[0,'KeyW',true],[153,'KeyW',false],[171,'KeyD',true],[246,'KeyD',false],
      [264,'KeyW',true],[341,'KeyW',false],[359,'KeyE',true],[359,'KeyE',false]];
    b.advance=n=>{
      const a=b.arena,w=a.world;
      while(b.ticks<n){
        for(const [t,key,down] of edges)if(t===b.ticks)a.input(key,down);
        tick.call(a,1/60,false);b.ticks++;
        const pos=a.player.pos;
        const s=w.space.support(pos.x,pos.z);
        b.trace.push([b.ticks,...pos.toArray(),s.surface?.id||'old',a.player.grounded]);
      }
      b.render();
    };
    b.result=()=>{
      const a=b.arena,w=a.world;
      return {mode,device:b.device,internal:b.internal,output:[innerWidth,innerHeight],
        settings:a.settings,ticks:b.ticks,trace:b.trace,inputs:b.inputs,
        overlay:!!w.overlay?.visible,hero:a.hero,stepHeight:w.space.stepHeight,slopeLimit:w.space.slopeLimit,
        level:w.level?.id,lit:a.markers[0]?.done,drawCalls:w.renderer.info.render.calls,
        foes:a.foes.map(e=>[e.type,...e.pos.toArray(),w.space.support(e.pos.x,e.pos.z).surface?.id]),
        triangles:w.renderer.info.render.triangles,hud:!!document.querySelector('#hud').getClientRects().length};
    };
  });
}
