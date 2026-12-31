"""Offline live HUD and event checks. Generate images or a 30 fps real-input take."""
from pathlib import Path
import sys,json,tempfile,subprocess,base64
sys.dont_write_bytecode=True
here=Path(__file__).resolve().parent
sys.path.insert(0,str(here.parent/'resident'))
from show import page_for,GPU_ARGS,sync_playwright,ROOT,copy_source,dump,shot,check
base=ROOT/'tmp/exchange-runs'
tapes=Path(sys.argv[1]);movie='--movie' in sys.argv
out=Path(tempfile.mkdtemp(dir=base,prefix='film-' if movie else 'views-'))
print(out,flush=True)

def render(b,game,style,times):
    test=style=='idle'
    tape=json.loads((tapes/(style+'-standard.json')).read_text()) if not test else None
    inputs=tape['inputs'] if tape else []
    ctx,p,log=page_for(b,game,'gateFight',options=dict(motion=True,sound=movie,combatSeed=tape['options']['seed'] if tape else 90741))
    p.wait_for_function('window.act?.port')
    p.evaluate("""edges=>{
      film.events=edges;film.rows=[];film.sfx=[];
      act.hooks.combat=r=>film.rows.push(r);
      const fx=act.hooks.sound;
      act.hooks.sound=(id,pan)=>{film.sfx.push([film.at,id,pan]);fx(id,pan);};
      film.pose=()=>({tick:film.at,id:film.save().cursor,pos:act.player.pos.toArray(),camera:act.world.camera.position.toArray(),
        hp:act.player.hp,lit:act.markers[0]?.done,clip:act.player.model.motion?.state,
        threats:act.foes.filter(e=>e.hp>0).map(e=>[e.type,e.uid,e.mode,e.elapsed,e.model.sample(1.24).toArray()])});
    }""",inputs)
    def toggle():
        # These two DOM key edges use browser wall timestamps. Drain them at
        # the next test boundary before resuming the fixed simulation clock.
        p.keyboard.press('t')
        p.evaluate('act.consume(performance.now()+1)')
    if test:toggle()
    end=(tape['ticks']//2+1)*2 if tape else times[-1]
    frames=[]
    if movie:
        pipe=subprocess.Popen(['ffmpeg','-v','error','-nostdin','-f','image2pipe','-framerate','30','-vcodec','mjpeg','-i','pipe:0',
            '-an','-c:v','libx264','-threads','4','-preset','veryfast','-crf','17','-pix_fmt','yuv420p',str(out/'raw.mp4')],stdin=subprocess.PIPE)
    try:
        for i in (range(2,end+1,2) if movie else sorted(set(times+[end]))):
            if i in times or i==end:
                view=p.evaluate('t=>{film.advance(t);return film.pose()}',i);frames.append(view)
                if test and i==120:
                    check(p.locator('#strike-time').is_visible(),'T opens timeline')
                    toggle()
                if i in times:shot(p,out,style+'-'+str(i))
                if test and i==160:check(not p.locator('#strike-time').is_visible(),'T closes timeline')
            else:p.evaluate('t=>{film.advance(t)}',i)
            if movie:
                pipe.stdin.write(p.screenshot(type='jpeg',quality=89))
                if i%180==0:print('Tick',i,flush=True)
    finally:
        if movie:
            pipe.stdin.close();check(pipe.wait(timeout=90)==0,'video pipe')
    result=p.evaluate("""()=>({events:film.rows,sounds:film.sfx,save:film.save(),enters:film.enters,
         loads:film.loads,panels:!!film.panels,width:act.world.renderer.getContext().drawingBufferWidth})""")
    if movie:
        peak,n=p.evaluate('film.render()')
        result['audioPeak']=peak
        check(0<peak<1,'audio peak')
        with (game.parent/'stereo.raw').open('wb') as raw:
            for i in range(0,n,49152):
                raw.write(base64.b64decode(p.evaluate('i=>btoa(String.fromCharCode(...film.bytes.subarray(i,i+49152)))',i)))
        subprocess.run(['ffmpeg','-v','error','-i',str(out/'raw.mp4'),'-f','s16le','-ar','24000','-ac','2','-i',str(game.parent/'stereo.raw'),
            '-c:v','copy','-c:a','aac','-b:a','128k','-t',str(end/60),'-movflags','+faststart',str(out/'Gate.mp4')],check=True)
        result['streams']=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_entries','stream=codec_name,duration,nb_frames,avg_frame_rate,width,height','-of','json',str(out/'Gate.mp4')]))['streams']
        check(int(result['streams'][0]['nb_frames'])==end//2,'frame count')
    dump(out/(style+'.json'),dict(log=log,frames=frames,report=result))
    print(style,frames[-1]['id'],frames[-1]['hp'],len(result['events']),log,flush=True)
    check(not any(log.values()),'browser error')
    check(result['enters']==result['loads']==1 and not result['panels'],'continuous')
    if not test:
        check(result['save']['cursor']=='debt','exit')
        events=lambda rows:[(r['step'],r['kind'],r['who'],r.get('move'),r.get('target')) for r in rows]
        check(events(tape['records'])==events(result['events']),'event order')
        check(tape['hp']==frames[-1]['hp'],'life')
    print('PASS',style,flush=True)
    ctx.close()

with tempfile.TemporaryDirectory(dir=base) as folder:
    game=Path(folder)/'game';dump(out/'source.json',copy_source(game,False))
    with sync_playwright() as pw,pw.chromium.launch(headless=True,args=GPU_ARGS) as b:
        if not movie:
            render(b,game,'idle',[120,160,190,210,228,244,260,272,278,280,299,310,340,355,369,390,406])
            render(b,game,'defense',[236,256,270,278,282,292,304,338,369,382,395,530])
            render(b,game,'aggressive',[167,171,184,196,221,232,263,320,325,345,430,786,813,845])
        render(b,game,'mixed',[126,148,158,230,244,254,264,278,312,334,336,350,368,384,626,732,770,810,824,838,852,888,912,948,966,970,972,1004,1102,1250,1440,1870])
print('PASS browser',flush=True)
