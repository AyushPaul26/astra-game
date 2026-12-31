"""Check an unedited compositor take and the local screening page. Player data is never opened."""
from pathlib import Path
import json,sys,subprocess
from review import probe
from candidate import b,digest,save,verify
def check(take):
    root=take.parent
    pkg=verify(root)
    data=json.loads((take/'record.json').read_bytes())
    assert data['build']==pkg['sha256'] and data['end']['cursor']=='debt'
    capture=data['capture']
    assert not capture['errors'] and not capture['hidden'] and not any(data['log'].values())
    events=capture['events']
    marks={key:ms for ms,area,t,key,d in events if area=='port'}
    times=[marks[k]/1000 for k in ['Hurry','lethal','restored','scrape']]
    print('Arrival, lethal, retry, answer',times,flush=True)
    movie=take/'Hurry.mp4'
    report=probe(movie)
    s=report['streams']
    assert len(s)==1 and [s[0][k] for k in ('width','height','avg_frame_rate')]==[1920,1080,'30/1']
    frames=json.loads((take/'compositor.json').read_bytes())['frames']
    duration=float(report['format']['duration'])
    # The last row is the host's stop notification, not a compositor sample.
    assert abs(max(r[2] for r in frames)/30-duration)<.01
    assert abs(frames[-2][0]-duration)<.15
    assert abs(duration-capture['elapsed']/1000)<3
    report.update(sha256=digest(movie.read_bytes()),compositor=len(frames)-1,
        wall=capture['elapsed']/1000,staticHolds=[r for r in frames if r[2]-r[1]>30])
    for name,t in [('arrival',times[0]+2.5),('menu',times[1]+2.6),('restored',times[2]+.6),
                   ('miss',marks['miss']/1000+.53),('pin',marks['pin retry']/1000+.56),
                   ('knocks',marks['knock']/1000+.34),('answer',times[3]+.74)]:
        subprocess.run(['ffmpeg','-nostdin','-v','error','-ss',str(t),'-i',movie,
            '-frames:v','1','-update','1','-q:v','2','-y',take/(name+'.jpg')],check=True)
    print('Movie',duration,'seconds',report['sha256'],flush=True)
    save(take/'verified.json',report)
def page(out):
    with b.sync_playwright() as pw,pw.chromium.launch(headless=True,args=b.GPU_ARGS) as browser:
        ctx=browser.new_context(offline=True,viewport={'width':1440,'height':1040})
        p=ctx.new_page()
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.goto((out/'Review.html').as_uri())
        for attr in p.evaluate("Array.from(document.querySelectorAll('[href],[src],[poster]'),e=>e.getAttribute('href')||e.getAttribute('src')||e.getAttribute('poster'))"):
            assert (out/attr).is_file(),attr
        p.wait_for_function("Array.from(document.querySelectorAll('video')).every(e=>e.readyState&&e.muted&&!e.error)")
        p.screenshot(path=out/'screen.png')
        p.locator('nav button').filter(has_text='Defeat').click()
        p.wait_for_function("document.querySelector('video').currentTime>60")
        p.wait_for_timeout(5200)
        p.screenshot(path=out/'review-menu.png')
        p.wait_for_timeout(3200)
        p.screenshot(path=out/'review-retry.png')
        for w in [1280,375]:
            p.set_viewport_size(dict(width=w,height=800))
            assert p.evaluate('document.body.scrollWidth<=innerWidth')
        assert not errors,errors
        ctx.close()
        print('PASS screening links, muted metadata, bookmark playback and layout')
if __name__=='__main__':
    folder=Path(sys.argv[1]).resolve()
    if (folder/'Hurry.mp4').exists():check(folder)
    else:page(folder)
