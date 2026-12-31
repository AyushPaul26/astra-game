({name,detail,authored,fps})=>{
  const tape=MotionQA.tapes[name];
  localStorage.setItem('astra-story-01',JSON.stringify({cursor:tape.stage}));
  localStorage.setItem('astra-settings-01',JSON.stringify({characterStudy:detail,quality:'high',
    difficulty:'standard',sound:false,touch:false,motion:false,greybox:tape.greybox,authoredMotion:authored}));
  const b=window.take={frames:tape.ticks*fps/60};
  document.addEventListener('DOMContentLoaded',()=>{
    const proto=AstraArena.prototype,{enter,tick}=proto;
    proto.enter=function(...args){
      const result=enter.apply(this,args);
      const gl=this.world.renderer.getContext(),info=gl.getExtension('WEBGL_debug_renderer_info');
      const device=gl.getParameter(info?info.UNMASKED_RENDERER_WEBGL:gl.RENDERER);
      const internal=[gl.drawingBufferWidth,gl.drawingBufferHeight];
      const report=MotionQA.probe(this,tape);
      b.step=(n=1)=>{for(let i=0;i<n;i++)tick.call(this,1/fps,false);};
      b.finish=()=>{
        const data={...report(),device,internal,detail,fps,stage:tape.stage,options:this.settings,
          mission:document.querySelector('#mission-text').textContent};
        this.clear();this.world.draw(0);
        data.unloaded=Astra3D.rigs?.stats();
        return JSON.parse(JSON.stringify(data));
      };
      return result;
    };
    proto.tick=()=>{};
  });
}
