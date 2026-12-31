"""Real-time Windows game-window capture. Run from the project root.
Uses a new Chrome process, isolated offline storage, native input through
Playwright, Windows Graphics Capture and a stereo tap after the game limiter.
"""
from playwright.sync_api import sync_playwright
from pathlib import Path
import ctypes,sys,time,threading,subprocess,statistics,shutil,re,json
from ctypes import wintypes
ROOT=Path(__file__).resolve().parents[2]
HERE=Path(__file__).parent
T=time.perf_counter
user=ctypes.windll.user32
user.SetProcessDPIAware()
def size_window(p):
    title='ASTRA Take '+str(time.time_ns())
    p.evaluate('t=>document.title=t',title)
    p.wait_for_timeout(300)
    found=[]
    @ctypes.WINFUNCTYPE(wintypes.BOOL,wintypes.HWND,wintypes.LPARAM)
    def query(hwnd,_):
        buf=ctypes.create_unicode_buffer(150)
        user.GetWindowTextW(hwnd,buf,len(buf))
        if title in buf.value:found.append(hwnd)
        return True
    user.EnumWindows(query,0)
    assert len(found)==1,found
    hwnd=found[0]
    # Only resize the new game window. Crop the browser frame at capture time.
    user.ShowWindow(hwnd,9)
    for _ in range(4):
        p.wait_for_timeout(350)
        w,h,x,y=p.evaluate('[innerWidth,innerHeight,outerWidth,outerHeight]')
        if (w,h)==(1920,1080):break
        user.SetWindowPos(hwnd,0,-8,-80,x+1920-w,y+1080-h,0x0404)
    assert (w,h)==(1920,1080),(w,h,x,y)
    r=wintypes.RECT()
    user.GetClientRect(hwnd,ctypes.byref(r))
    print('Client',r.right,r.bottom,'outer',x,y,'game',w,h)
    return hwnd,y-h-8

def calibrate(p):
    offsets=[]
    for _ in range(12):
        t=T();z=p.evaluate('performance.now()/1000');u=T()
        offsets.append((u-t,(t+u)*.5-z))
    return min(offsets)[1]

def prepare(p,entry,warm=False):
    # A fresh version-two checkpoint, validated by the game's own save service.
    p.evaluate("""id=>{
      const save=AstraSave.open(), d=save.load(), n=AstraStory.nodes[id];
      Object.assign(d.settings,{quality:'native',difficulty:'story',scheme:'action',captions:true,
          actionVolume:.78,dialogueVolume:1,ambienceVolume:.93,volume:.79});
      if(n){
        d.campaign.cursor=id;
        d.campaign.choices=AstraStory.entryFlags(n.chapter,{crews:true,testimony:true});
        if(id==='rescueCrews')d.campaign.choices.crews=true;
        for(let i=0;i<=n.chapter;i++)d.lifetime.seen[i]=AstraStory.entryFlags(i,{crews:true,testimony:true});
      }
      if(id==='paperGuard'&&window.preparedWitness)
        d.campaign.market=AstraStory.marketState('paperGuard',{heard:1});
      if(!save.commit(d))throw Error(save.warning);
    }""",entry)
    p.reload();p.wait_for_selector('#play')
    # A real menu interaction unlocks music in Chrome.
    p.click('[data-open=settings]');p.locator('.option').filter(has_text='Done').first.click()
    p.mouse.move(1900,900)
    p.wait_for_function('mix.music?.decks.some(d=>d.files?.length)')
    p.wait_for_timeout(1550)
    assert p.evaluate("innerWidth===1920 && innerHeight===1080 && mix.settings.quality==='native' && mix.settings.scheme==='action'")
    if warm:
        return
    p.evaluate('recordAudio()')

def warmup(p,entry):
    """Exercise one-off shader compilation before keeping a take.
    This is the new, private, offline context. Restore its initial empty
    storage before opening the checkpoint again for the actual capture.
    """
    checkpoint=p.evaluate('Object.entries(localStorage)')
    prepare(p,entry,True)
    p.click('#play')
    if entry=='paperGuard':
        p.wait_for_function('window.room?.active')
        p.keyboard.down('w')
        p.wait_for_function('room.player.pos.z<2.68')
        p.keyboard.press('ShiftLeft')
        p.wait_for_timeout(430)
        p.keyboard.up('w')
        p.wait_for_function('room.foes.length>0')
        p.mouse.click(960,540)
        p.wait_for_timeout(1400)
    if entry=='lowTide':
        for i in range(3):
            p.wait_for_timeout(500);p.keyboard.press('Enter')
        p.wait_for_function('window.room?.active')
        p.keyboard.down('w');p.wait_for_function('room.player.pos.z<1.32')
        p.keyboard.up('w');p.keyboard.press('f');p.wait_for_timeout(2600)
    p.evaluate('items=>{localStorage.clear();for(const [k,v] of items)localStorage.setItem(k,v);}',checkpoint)
    p.reload();p.wait_for_selector('#play')

class Recording:
    def __init__(self,p,hwnd,crop,folder,seconds):
        self.p=p;self.folder=folder;self.stamps=[]
        self.offset=calibrate(p)
        cmd=['ffmpeg','-nostdin','-hide_banner','-filter_complex',
             f'gfxcapture=hwnd={hwnd}:capture_cursor=0:max_framerate=144:crop_top={crop},hwdownload,format=bgra,showinfo=checksum=0,fps=60,format=nv12[v]',
             '-map','[v]','-t',str(seconds),'-c:v','h264_nvenc','-preset','p3','-b:v','32M','-maxrate','44M','-bufsize','68M','-g','60','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',str(folder/'picture.mkv')]
        self.proc=subprocess.Popen(cmd,stderr=subprocess.PIPE)
        self.thread=threading.Thread(target=self.read,daemon=True);self.thread.start()
        self.seconds=seconds
        p.wait_for_timeout(1200)
        if not self.stamps:raise RuntimeError('Capture did not start')
        self.t0=self.stamps[0][0]
        self.end=self.t0+seconds
    def read(self):
        with (self.folder/'frames.tsv').open('w') as log:
            for raw in self.proc.stderr:
                now=T()
                line=raw.decode(errors='replace')
                match=re.search(r'pts_time:([0-9.]+).* s:(\d+x\d+)',line)
                if match:
                    if not self.stamps:print('Capture size',match[2],flush=True)
                    pair=(now,float(match[1]))
                    self.stamps.append(pair)
                    log.write('%.6f\t%.6f\n'%pair)
                elif 'error' in line.lower() or 'failed' in line.lower():print(line[:150])
    def finish(self):
        p=self.p
        if self.proc.poll() is None:
            p.wait_for_timeout(max(0,self.end-T()+.45)*1000)
            # Static dialogue cards stop DWM updates. Trigger a final repaint after the out point.
            if self.proc.poll() is None:
                p.keyboard.press('Escape')
                p.wait_for_timeout(220)
                p.keyboard.press('Escape')
                p.wait_for_timeout(160)
                if self.proc.poll() is None:p.keyboard.press('Tab')
        try:self.proc.wait(timeout=5)
        except subprocess.TimeoutExpired:self.proc.terminate()
        self.thread.join(timeout=2)
        offset2=calibrate(p)
        with p.expect_download(timeout=15000) as result:
            meta=p.evaluate('saveAudio()')
        result.value.save_as(self.folder/'mix.pcm')
        # Earliest observed frame arrival bounds capture latency. Worker messages
        # include their audio sample number, independent of the main render thread.
        times=sorted(x-y for x,y in self.stamps)
        self.t0=times[len(times)//50]-.010
        meta.update(origin=self.t0-self.offset,offsetChange=offset2-self.offset,secondsVideo=self.seconds,
                    frames=len(times),exit=self.proc.poll())
        for event in meta['events']:event[0]=round(event[0]-meta['origin'],4)
        for frame in meta.get('slow',[]):frame[0]=round(frame[0]-meta['origin'],4)
        zero=statistics.median(x-y for x,y in meta['sync'])
        # Sometimes the first worklet block is rendered at graph connection,
        # before the output device catches up. Discard only pre-roll discontinuities.
        prior=sum(frames for block,frames in meta['gaps'] if block<3)
        meta['trim']=meta['origin']-zero-meta['start']-prior/meta['rate']
        meta['preRollFrames']=prior
        meta['errors']=sum(block>=3 for block,frames in meta['gaps'])
        print('Capture',len(times),'frames, stereo',meta['rate'],'Hz, trim',round(meta['trim'],4),
            'clock delta',round(meta['offsetChange'],4), 'audio gaps',meta['errors'],flush=True)
        (self.folder/'info.json').write_text(json.dumps(meta,indent=1))
        if meta['errors']:print('Review audio before editing',meta['gaps'][:5],flush=True)
        assert len(times)>1
        assert all(ev[-1] for ev in meta['events'] if ev[1]=='input')

def run(name,entry,seconds,driver,game):
    free=shutil.disk_usage(ROOT).free
    assert free>10e9,free
    folder=ROOT/'output/Recordings/Voiced'/name
    folder.mkdir(parents=True,exist_ok=False)
    print('Recording',name,entry,seconds,round(free/1e9,1),'GB available',flush=True)
    with sync_playwright() as pw:
        b=pw.chromium.launch(channel='chrome',headless=False,ignore_default_args=['--enable-automation'],
            args=['--use-angle=d3d11','--force-high-performance-gpu','--disable-backgrounding-occluded-windows',
                '--disable-renderer-backgrounding','--disable-background-timer-throttling','--window-position=0,0',
                '--window-size=1660,950','--force-device-scale-factor=1','--mute-audio'])
        c=b.new_context(no_viewport=True,offline=True,accept_downloads=True)
        p=c.new_page();p.set_default_timeout(14000)
        p.on('pageerror',lambda e: print('PAGE ERROR',str(e)[:200],flush=True))
        p.add_init_script(path=HERE/'capture.js')
        p.goto((game/'index.html').resolve().as_uri())
        hwnd,crop=size_window(p)
        if entry in ('paperGuard','lowTide'):
            warmup(p,entry)
        if name.startswith('crossing-'):p.evaluate('window.preparedWitness=true')
        prepare(p,entry)
        recording=Recording(p,hwnd,crop,folder,seconds)
        try:
            driver(p,recording)
        finally:
            recording.finish()
            b.close()

if __name__=='__main__':
    def check(p,r):
        p.click('#play')
        p.wait_for_function("window.room?.active")
        print('pointerlock',p.evaluate('!!document.pointerLockElement'))
        p.mouse.move(920,510)
        p.keyboard.down('w');p.wait_for_timeout(1100);p.keyboard.up('w')
        print(p.evaluate("({pos:room.player.pos.toArray(),yaw:room.yaw,moves,age:room.time})"))
    run(sys.argv[1],'arrival',11,check,ROOT/'dist/astra-web')
