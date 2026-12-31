"""Use the real offline entry and full DOM. Only the simulation and WebAudio clocks are scheduled."""
from before import *
from show import copy_source
import base64, subprocess

route=Path(sys.argv[1])
kind=sys.argv[2]
out=Path(tempfile.mkdtemp(dir=BASE,prefix=kind+'-'))
print(out,flush=True)
tape=json.loads((route/'standard.json').read_bytes())
gate=json.loads((HERE.parent/'exchange/evidence/mixed-standard.json').read_bytes())
screen="""()=>{
  const ids=['hud','mission','port-line','port-skip','weapon-strip','object-cue','lock-mark','pause','boss-bar','toast'];
  const shown={},overlap=[],overflow=[];
  const intersects=(a,b)=>a.x<b.right&&a.right>b.x&&a.y<b.bottom&&a.bottom>b.y;
  for(const id of ids){
    const el=document.getElementById(id);
    if(!el.getClientRects().length)continue;
    const b=el.getBoundingClientRect();
    if(b.x<0||b.y<0||b.bottom>innerHeight||b.right>innerWidth||el.scrollWidth>el.clientWidth+2)overflow.push(id);
    for(const [other,info] of Object.entries(shown))if(intersects(info.box,b))overlap.push([other,id]);
    shown[id]={box:b.toJSON(),line:el.innerText,size:getComputedStyle(el).fontSize};
  }
  const c=act.world.renderer.getContext(),ext=c.getExtension('WEBGL_debug_renderer_info');
  return {shown,overlap,overflow,tick:film.at,buffer:[c.drawingBufferWidth,c.drawingBufferHeight],
    device:ext?c.getParameter(ext.UNMASKED_RENDERER_WEBGL):'unknown',output:[innerWidth,innerHeight]};
}"""
def setup(b,g,node,events,**options):
    ctx,p,log=page_for(b,g,node,options=dict(motion=True,combatSeed=90741,**options))
    p.wait_for_function('!!window.act?.port')
    p.evaluate("""edges=>{
      film.events=edges;film.audio=[];film.captions=[];
      const sound=act.hooks.sound,caption=act.port.hooks.caption;
      act.hooks.sound=(...args)=>{film.audio.push([film.at,...args]);sound(...args);};
      act.port.hooks.caption=(name,line,skip)=>{film.captions.push([film.at,name,line]);caption(name,line,skip);};
    }""",events)
    return ctx,p,log

def layout(b,g):
    failures=[]
    for node,times in [('arrival',[255,863,1740,1830]),('gateFight',[240,271]),('twoKnocks',[59,149])]:
        for large in (False,True):
            edges=tape['inputs'] if node=='arrival' else [[120,'KeyE',True],[121,'KeyE',False]] if node=='twoKnocks' else []
            ctx,p,log=setup(b,g,node,edges,sound=False,contrast=large,captionScale=1.6 if large else 1,
                            guidance='always' if large else 'auto')
            views=[]
            for t in times:
                state=p.evaluate('t=>film.advance(t,false)',t)
                for w,h in ([(1280,720),(1920,1080),(2560,1080)] if large else [(1280,720)]):
                    p.set_viewport_size(dict(width=w,height=h))
                    # Chromium can update dynamic viewport units on the next frame.
                    p.wait_for_function("""([w,h])=>{
                      const canvas=document.getElementById('arena');
                      return canvas.clientWidth===w&&canvas.clientHeight===h;
                    }""",arg=[w,h])
                    p.evaluate('act.present(0,1)')
                    name=node+str(t)+('-large-'+str(w) if large else '')
                    shot(p,out,name)
                    row=p.evaluate(screen)
                    check(row['buffer']==[min(w,1580),round(min(w,1580)*h/w)],str(row['buffer']))
                    views.append(dict(name=name,state=state,**row))
                    if row['overflow'] or row['overlap']:failures.append([name,row['overflow'],row['overlap']])
            dump(out/(node+str(large)+'.json'),dict(log=log,views=views))
            print(node,large,len(views),log,flush=True)
            check(not any(log.values()),str(log))
            ctx.close()
    dump(out/'layout.json',failures)
    check(not failures,str(failures))

def muted(b,g):
    ctx,p,log=setup(b,g,'arrival',tape['inputs'],sound=False,captions=False)
    rows=[]
    # Render checkpoints and both beats. Do not advance by setting stage, actor state or timers.
    t=tape['tag']
    for at in [244,863,1831,t['wick']+355,t['fight']+260,t['last']+24,t['draw']+12,
               t['knocks']-12,t['knocks']+29,t['scrape']+13,t['water']-3,tape['ticks']+2]:
        state=p.evaluate('i=>film.advance(i)',at)
        rows.append(state)
        print(at,state['id'],state.get('caption','')[:92],flush=True)
        if state.get('area'):shot(p,out,'muted-'+str(at))
    result=p.evaluate("()=>({save:film.save(),sounds:film.sounds,lines:film.captions,events:film.audio,transitions:film.transitions,loads:film.loads,panels:!!film.panels})")
    dump(out/'muted.json',dict(rows=rows,log=log,result=result))
    check(not any(log.values()),str(log))
    check(result['save']['cursor']=='debt' and result['loads']==1 and not result['panels'],'route continuity')
    check([id for _,id in result['sounds'] if id in ['knock','scrape']]==['knock','knock','scrape'],'answer')
    check(all(any(fragment in r.get('caption','') and not r.get('hidden') for r in rows) for fragment in ['[Knock.]','[Knock. Knock.]','scrapes along']),'signal captions')
    ctx.close()

def movie(b,g,walk):
    node='arrival' if walk else 'gateFight'
    first,last=(660,1080) if walk else (0,1950)
    ctx,p,log=setup(b,g,node,(tape if walk else gate)['inputs'],sound=True,
                    guidance='clean' if walk else 'always',captions=not walk)
    tmp=g.parent
    pipe=subprocess.Popen(['ffmpeg','-v','error','-nostdin','-f','image2pipe','-framerate','30','-vcodec','mjpeg','-i','pipe:0',
            '-an','-c:v','libx264','-threads','4','-preset','veryfast','-crf','17','-pix_fmt','yuv420p',str(tmp/'raw.mp4')],stdin=subprocess.PIPE)
    issues=[];frames=[]
    try:
        for i in range(first+2,last+1,2):
            state=p.evaluate('t=>{film.advance(t);return [film.at,act.player?.hp,act.port?.id]}',i)
            row=p.evaluate(screen)
            if row['overlap'] or row['overflow'] or (walk and row['shown']):issues.append(row)
            if i%120==0 or i in (240,272,810,1102,1180,1250,1350,last):
                frames.append(dict(state=state,**row));print(i,state,len(issues),flush=True)
                shot(p,out,'frame-'+str(i))
            pipe.stdin.write(p.screenshot(type='jpeg',quality=91))
    finally:
        pipe.stdin.close();check(pipe.wait(timeout=90)==0,'encode')
    if not walk:p.evaluate('film.advance(1956)')
    peak,n=p.evaluate('film.render()')
    report=p.evaluate('()=>({sounds:film.audio,captions:film.captions,transitions:film.transitions,cursor:film.save().cursor})')
    with (tmp/'audio.pcm').open('wb') as raw:
        for i in range(first*1600,last*1600,49152):
            raw.write(base64.b64decode(p.evaluate('([i,end])=>btoa(String.fromCharCode(...film.bytes.subarray(i,Math.min(end,i+49152))))',[i,last*1600])))
    target=out/('Walk.mp4' if walk else 'Gate.mp4')
    subprocess.run(['ffmpeg','-v','error','-i',str(tmp/'raw.mp4'),'-f','s16le','-ar','24000','-ac','2','-i',str(tmp/'audio.pcm'),
        '-c:v','copy','-c:a','aac','-b:a','128k','-movflags','+faststart',str(target)],check=True)
    streams=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_entries','stream=codec_name,duration,nb_frames,width,height','-of','json',str(target)]))
    dump(out/'recording.json',dict(first=first,last=last,frames=frames,log=log,peak=peak,streams=streams,report=report,issues=issues))
    print('peak',peak,streams,len(issues),log,flush=True)
    check(not any(log.values()) and 0<peak<1,'render')
    check(int(streams['streams'][0]['nb_frames'])==(last-first)//2,'duration')
    check(walk or report['cursor']=='debt','finish')
    check(not issues,'HUD conflicts')
    ctx.close()

with tempfile.TemporaryDirectory(dir=BASE) as work:
    g=Path(work)/'game'
    dump(out/'source.json',copy_source(g,False))
    with sync_playwright() as pw,pw.chromium.launch(headless=True,args=GPU_ARGS) as b:
        if kind=='views':layout(b,g)
        elif kind=='muted':muted(b,g)
        else:movie(b,g,kind=='walk')
    print('PASS',kind,flush=True)
