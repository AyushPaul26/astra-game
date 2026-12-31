"""Replay the uncut take muted from first frame to last at playbackRate 1.
Store playback statistics and periodic review frames, separate from the video."""
import sys,subprocess,json,tempfile,time
from pathlib import Path
from candidate import b,save,digest
def probe(movie):
    return json.loads(subprocess.check_output(['ffprobe','-v','error','-show_entries',
        'stream=codec_name,codec_type,width,height,avg_frame_rate:format=duration,size','-of','json',movie]))
def review(folder):
    movie=folder/('Hurry.mp4' if (folder/'compositor.json').exists() else 'Hurry.webm')
    log=json.loads((folder/'record.json').read_bytes())['capture']
    out=Path(tempfile.mkdtemp(dir=folder,prefix='review-'))
    print(out,flush=True)
    report=probe(movie)
    assert len(report['streams'])==1 and report['streams'][0]['width']==1920
    duration=float(report['format']['duration'])
    report.update(sha256=digest(movie.read_bytes()),browserElapsed=log['elapsed']/1000)
    save(out/'movie.json',report)
    print(report,flush=True)
    (out/'watch.html').write_text("""<!doctype html><meta charset="utf-8"><title>ASTRA · Chapter I</title>
    <style>body{background:#090d12;margin:0}video{display:block;width:100vw;height:100vh}</style>
    <video muted playsinline controls preload="metadata" src="../Hurry.webm"></video>""".replace('Hurry.webm',movie.name),encoding='utf8')
    # Browser file URLs can play the WebM but may disallow canvas readback.
    # Decode a separate set of stills at real time, without touching the original.
    frames=subprocess.Popen(['ffmpeg','-v','error','-nostdin','-n','-re','-i',movie,'-an','-vf',
                             'fps=2,scale=896:-2','-q:v','2',out/'motion-%04d.jpg'])
    with frames,b.sync_playwright() as pw,pw.chromium.launch(headless=True,args=b.GPU_ARGS) as browser:
        ctx=browser.new_context(offline=True,viewport=dict(width=1920,height=1080))
        page=ctx.new_page()
        page.goto((out/'watch.html').as_uri())
        page.evaluate("""async()=>{
          const v=document.querySelector('video');
          v.muted=true;v.playbackRate=1;
          const info=window.playback={hidden:0,rate:v.playbackRate,muted:v.muted,ratechanges:0,
            seek:0,samples:[],points:[],fail:null,done:false,start:performance.now()};
          document.onvisibilitychange=()=>{if(document.hidden)info.hidden++};
          v.onseeking=()=>info.seek++;v.onratechange=()=>{if(v.playbackRate!==1)info.ratechanges++};
          v.onerror=()=>info.fail=v.error.message;
          v.onended=()=>{
            info.elapsed=(performance.now()-info.start)/1000;
            info.pos=v.currentTime;info.stats=v.getVideoPlaybackQuality().toJSON?.()||
              {total:v.getVideoPlaybackQuality().totalVideoFrames,dropped:v.getVideoPlaybackQuality().droppedVideoFrames};
            info.done=true;
          };
          let last=-1;
          function view(now,m){
            info.points.push([Math.round(now-info.start),m.presentedFrames,m.mediaTime]);
            if(Math.floor(m.mediaTime*2)>last){
              last=Math.floor(m.mediaTime*2);const ms=Math.round(m.mediaTime*1000);
              info.samples.push(ms);
            }
            v.requestVideoFrameCallback(view);
          }
          v.requestVideoFrameCallback(view);await v.play();
        }""")
        page.wait_for_function('playback.done||playback.fail',polling=500,timeout=(duration+55)*1000)
        report['playback']=p=page.evaluate('playback')
        save(out/'movie.json',report)
        print({k:v for k,v in p.items() if k not in ('samples','points')},flush=True)
        assert p['done'] and not any(p[k] for k in ['fail','seek','ratechanges','hidden'])
        assert abs(p['pos']-duration)<.2 and abs(p['elapsed']-duration)<4
        ctx.close()
    assert frames.returncode==0 and abs(len(list(out.glob('motion-*.jpg')))-duration*2)<1
def pairs(folder):
    for name in ['pair-match','pair-current']:
        movie=folder/(name+'.mp4')
        out=Path(tempfile.mkdtemp(dir=folder,prefix=name+'-playback-'))
        print(out,flush=True)
        start=time.perf_counter()
        subprocess.run(['ffmpeg','-nostdin','-v','error','-re','-i',movie,'-an','-vf',
            'fps=5,scale=1344:-2','-q:v','2',out/'%02d.jpg'],check=True)
        elapsed=time.perf_counter()-start
        save(out/'info.json',dict(movie=probe(movie),seconds=elapsed,rate=1,mute=True))
        print(elapsed,flush=True)
        assert 4.5<elapsed<8 and len(list(out.glob('*.jpg')))==25
if __name__=='__main__':
    folder=Path(sys.argv[1]).resolve()
    if any(folder.glob('Hurry.*')):review(folder)
    else:pairs(folder)
