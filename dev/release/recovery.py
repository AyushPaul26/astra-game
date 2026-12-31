"""Real offline WebGL and audio API recovery tests with no player profile."""
from faults import setup,db,option,capture,boot,sync_playwright,Path,sys,json,time
from soak import metrics
snap="""()=>{
 const w=a.world,r=w.renderer,g=r.getContext(),c=r.domElement,t=document.querySelector('#pause').getBoundingClientRect();
 return {draws:drawn,t:a.time,phase:a.port?.id||a.node.task,paused:a.paused,screen:[innerWidth,innerHeight],
   panel:[t.width,t.height],size:[g.drawingBufferWidth,g.drawingBufferHeight],shadow:w.keyLight?.shadow.map?.width,
   preset:w.quality,scale:w.scale,aspect:[w.camera.aspect,w.reflectCamera.aspect],gpuError:g.getError(),
   programs:r.info.programs.length,geo:r.info.memory.geometries,textures:r.info.memory.textures,
   held:a.keys.size,keys:a.pending.length,context:sound?.context?.state,voices:sound?.voices?.length,
   viewport:[c.clientWidth,c.clientHeight],hp:a.player.hp,action:a.player.action.kind,notifications:notifications.slice()}
}"""
def exercise(p,row,out,cursor,preset):
    setup(p,cursor,dict(quality=preset))
    p.add_init_script("""document.addEventListener('DOMContentLoaded',()=>{
      const proto=Astra3D.World.prototype,draw=proto.draw;
      window.drawn=0;window.notifications=[];window.audioProbe={start:0,ended:0,loops:0,peak:0};
      proto.draw=function(...args){const r=draw.apply(this,args);drawn++;return r};
      for(const k of ['webglcontextlost','webglcontextrestored'])
        document.querySelector('#arena').addEventListener(k,()=>notifications.push(k));
      for(const c of [AudioBufferSourceNode,OscillatorNode]){
        const original=c.prototype.start;
        c.prototype.start=function(...args){
          audioProbe.start++;if(this.loop)audioProbe.loops++;
          this.addEventListener('ended',()=>audioProbe.ended++,{once:true});
          return original.apply(this,args);
        }
      }
    });""")
    if '--trace-gl' in sys.argv:
        p.add_init_script("""(()=>{
          // Diagnostic runs only. Read the error queue after resource operations.
          const trace=window.glTrace=[];
          document.addEventListener('DOMContentLoaded',()=>{
            let pending='';
            const dispose=THREE.BufferGeometry.prototype.dispose;
            THREE.BufferGeometry.prototype.dispose=function(){
              pending=this.type+' '+this.id;
              const r=dispose.call(this);pending='';return r;
            };
            const get=HTMLCanvasElement.prototype.getContext;
            HTMLCanvasElement.prototype.getContext=function(...args){
              const gl=get.apply(this,args);
              if(!gl?.isContextLost||gl.watched)return gl;
              gl.watched=true;
              let generation=0;
              this.addEventListener('webglcontextrestored',()=>generation++);
              const at=new WeakMap();
              for(const suffix of ['Buffer','VertexArray','Texture','Program','Framebuffer','Renderbuffer','Shader']){
                for(const prefix of ['create','delete']){
                  const name=prefix+suffix,fn=gl[name];if(!fn)continue;
                  gl[name]=function(...args){
                    const result=fn.apply(gl,args);
                    if(prefix==='create'&&result)at.set(result,generation);
                    if(prefix==='delete'&&at.has(args[0])&&at.get(args[0])!==generation&&trace.length<12){
                      trace.push({name,pending,stack:new Error().stack});
                    }
                    return result;
                  };
                }
              }
              return gl;
            };
          });
        })()""")
    boot(p,game)
    def settled(name,n=8):
        p.wait_for_function("n=>drawn>=n",arg=p.evaluate("drawn")+n)
        d=p.evaluate(snap);row['states'].append(dict(name=name,**d))
        assert d['viewport']==d['screen'] and d['gpuError']==0 and d['programs']>0 and not d['paused']
        assert all(abs(v-d['screen'][0]/d['screen'][1])<1e-5 for v in d['aspect'])
        assert all(abs(a-b*d['scale'])<=1 for a,b in zip(d['size'],d['screen']))
        assert min(d['panel'])>15
        return d
    start=settled('start')
    first=db(p)['campaign']
    for w,h in [(1920,1080),(2560,1080),(1280,720)]:
        p.set_viewport_size(dict(width=w,height=h));settled('resize')
    if cursor=='oniFight':p.wait_for_function('a.time>=.91&&!a.effects.some(e=>e.type==="grain")')
    p.keyboard.down('w')
    p.wait_for_function("a.keys.has('KeyW')")
    p.evaluate("""()=>{window.lose=a.world.renderer.getContext().getExtension('WEBGL_lose_context');lose.loseContext()}""")
    p.wait_for_function("notifications.includes('webglcontextlost')&&a.paused&&document.querySelector('#modal').open")
    p.keyboard.up('w')
    p.wait_for_function("sound.context.state==='suspended'")
    lost=p.evaluate('a.time')
    option(p,'Resume').click()
    assert p.evaluate("a.paused&&document.querySelector('#modal').open")
    p.set_viewport_size(dict(width=1366,height=768));p.wait_for_timeout(300)
    p.evaluate("lose.restoreContext()")
    p.wait_for_function("notifications.includes('webglcontextrestored')")
    assert p.evaluate("a.paused&&a.keys.size===0&&a.pending.length===0&&a.time==="+str(lost))
    option(p,'Resume').click()
    p.wait_for_function("sound.context.state==='running'")
    d=settled('restore',15)
    assert d['t']>lost and d['shadow']==start['shadow'] and d['held']==0
    assert db(p)['campaign']==first,'loss altered checkpoint'
    capture(p,out,cursor+'-restored')
    yaw=p.evaluate("a.yaw")
    p.mouse.move(451,392);p.mouse.down(button='right');p.mouse.move(602,392,steps=6);p.mouse.up(button='right')
    settled('right drag')
    assert abs(p.evaluate("a.yaw")-yaw)>.15
    for i in range(10):
        p.click('#pause')
        entry=p.evaluate('entered')
        click=time.monotonic()
        option(p,'Restart encounter').click()
        p.wait_for_function("n=>entered===n+1&&a.active&&!a.paused",arg=entry)
        row['latencyMs'].append(round((time.monotonic()-click)*1000,2))
        d=settled('restart '+str(i+1))
        doc=db(p)['campaign']
        assert doc['cursor']==cursor and doc['record']['retries']==i+2,doc
        if cursor=='gateFight':assert doc['port']['wave']==2
    p.wait_for_timeout(950)
    row['retryMs']=metrics(row['latencyMs'])
    row['audio']=p.evaluate('audioProbe')
    row['last']=db(p)['campaign']
    assert row['audio']['start']>0 and row['audio']['ended']>0 and row['audio']['loops']==0
    assert not row['external'] and not row['errors'], row['errors']
def run(out):
    out.mkdir(parents=True)
    data=dict(sha256=json.loads((game.parent/'install.json').read_bytes())['sha256'],cases=[])
    with sync_playwright() as pw:
        b=pw.chromium.launch(headless=True,args=['--use-angle=d3d11','--force-high-performance-gpu'])
        for cursor,preset in [('oniFight','performance'),('burningPier','native'),('gateFight','balanced')]:
            if len(sys.argv)>3 and cursor not in sys.argv[3:]:continue
            c=b.new_context(offline=True,viewport=dict(width=1280,height=720))
            p=c.new_page();p.set_default_timeout(18000)
            row=dict(cursor=cursor,quality=preset,errors=[],external=[],states=[],latencyMs=[])
            row['glWarnings']=[]
            p.on('console',lambda m:row['glWarnings'].append(m.text[:260]) if m.type=='warning' and 'GL' in m.text and len(row['glWarnings'])<10 else None)
            p.on('pageerror',lambda e:row['errors'].append(str(e)))
            p.on('request',lambda r:row['external'].append(r.url) if r.url.startswith('http') else None)
            p.on('console',lambda m:row['errors'].append(m.text) if m.type=='error' else None)
            try:
                exercise(p,row,out,cursor,preset)
                row['trace']=p.evaluate('window.glTrace||[]')
                assert not row['trace'],'GL errors detected'
                row['status']='PASS'
            except Exception as e:
                row['trace']=p.evaluate('window.glTrace||[]')
                import traceback
                row['status']='FAIL';row['failure']=traceback.format_exc()[-1000:]
                capture(p,out,cursor+'-failure')
            finally:c.close()
            print(cursor,row['status'],row.get('failure','')[-350:],row.get('retryMs'),flush=True)
            data['cases'].append(row);(out/'recovery.json').write_text(json.dumps(data,indent=2))
        b.close()
    return any(x['status']=='FAIL' for x in data['cases'])
if __name__=='__main__':
    game=Path(sys.argv[1]).resolve()
    sys.exit(run(Path(sys.argv[2]).resolve()))
