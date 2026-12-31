"""Deterministic matched playback capture, no timing results from screenshots."""
from bench import *
from show import page_for
out=Path(tempfile.mkdtemp(prefix='views-',dir=BASE))
print(out,flush=True)
game=source('tuned',out)
reference,ref=control()
assert all(hashlib.sha256((reference/k).read_bytes()).hexdigest()==h for k,h in ref['files'].items())
results=dict(folder=out.name)
with sync_playwright() as pw,pw.chromium.launch(headless=True,args=GPU_ARGS) as b:
    for variant,g,quality in [('control',reference,'high'),('native',game,'native'),('balanced',game,'balanced'),('performance',game,'performance')]:
        c,p,log=page_for(b,g,options=dict(quality=quality,combatSeed=90741))
        p.wait_for_function('!!window.act?.port')
        p.set_viewport_size(dict(width=1920,height=1080))
        p.wait_for_function("document.querySelector('#arena').clientWidth===1920")
        p.evaluate('edges=>film.events=edges',data['arrival']['inputs'])
        results[variant]=dict(views=[],log=log)
        frames=[1000,1140,1370,1800,2960,3600]
        # The playback has a fixed 1/60 simulation clock and a 30 fps capture
        # clock. Match the draw schedule even for the three unrecorded variants.
        record=variant=='performance'
        if record:
            pipe=subprocess.Popen(['ffmpeg','-v','error','-nostdin','-f','image2pipe','-framerate','30','-vcodec','mjpeg','-i','pipe:0',
                '-an','-c:v','libx264','-threads','4','-preset','veryfast','-crf','17','-pix_fmt','yuv420p','-movflags','+faststart',str(out/'jetty.mp4')],stdin=subprocess.PIPE)
        try:
            for t in sorted(set(frames)|set(range(990,1410,2))):
                p.evaluate('t=>{film.advance(t);}',t)
                if t in frames:
                    row=p.evaluate("""()=>{
                      const a=act,w=a.world,gl=w.renderer.getContext();
                      return {tick:film.at,phase:a.port.id,position:a.player.pos.toArray(),yaw:a.yaw,hp:a.player.hp,
                        camera:w.camera.position.toArray(),pixels:[gl.drawingBufferWidth,gl.drawingBufferHeight],
                        screen:[innerWidth,innerHeight],shadow:w.keyLight.shadow.map?.width};
                    }""")
                    results[variant]['views'].append(row)
                    p.screenshot(path=out/(variant+'-'+str(t)+'.png'))
                if record and 990<=t<1410:pipe.stdin.write(p.screenshot(type='jpeg',quality=92))
        finally:
            if record:
                pipe.stdin.close()
                assert pipe.wait()==0
        c.close()
        print(variant,results[variant]['views'][-1],log,flush=True)
        assert not any(log.values())
        for x,y in zip(results[variant]['views'],results['control']['views']):
            for k in ['tick','phase','hp','screen']:assert x[k]==y[k],(x,y)
            for k in ['position','camera']:assert max(abs(i-j) for i,j in zip(x[k],y[k]))<.001,(x,y)
            assert abs(x['yaw']-y['yaw'])<.001
    result=subprocess.check_output(['ffprobe','-v','error','-show_entries','stream=width,height,nb_frames,duration,avg_frame_rate','-of','json',str(out/'jetty.mp4')])
    results['video']=json.loads(result)['streams'][0]
    assert results['video']['nb_frames']=='210'
    write(HERE/'evidence/views.json',results)
    print('PASS',results['video'],flush=True)
