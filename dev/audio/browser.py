"""Exercise a scratch installation via file and loopback HTTP, without using personal saves."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import functools, http.server, json, sys, threading, statistics

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args): pass

game=Path(sys.argv[1]).resolve()
httpd=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(game)))
threading.Thread(target=httpd.serve_forever,daemon=True).start()
watch="""document.addEventListener('DOMContentLoaded',()=>{
    const setup=GameAudio.prototype.setup;
    GameAudio.prototype.setup=function(c){setup.call(this,c);window.mix=this};
    const enter=AstraArena.prototype.enter;
    AstraArena.prototype.enter=function(...args){window.room=this;return enter.apply(this,args);};
})"""
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel='chrome',headless=True,args=['--use-angle=d3d11','--force-high-performance-gpu'])
    for offline,url in [(True,(game/'index.html').as_uri()),(False,f'http://127.0.0.1:{httpd.server_port}/')]:
        for preset in ['balanced','native']:
            c=browser.new_context(offline=offline,viewport={'width':1920,'height':1080})
            p=c.new_page();p.set_default_timeout(25000)
            p.add_init_script(watch)
            bad=[];requests=[]
            p.on('pageerror',lambda e: bad.append(str(e)))
            p.on('request',lambda r: requests.append(r.url))
            p.on('requestfailed',lambda r: bad.append(r.url))
            p.goto(url)
            assert not any('/audio/voice/' in x for x in requests)
            p.click('[data-open=settings]')
            p.select_option('[data-option=quality]',value=preset)
            v=p.locator('input[data-option=voices]')
            assert v.is_checked()
            v.uncheck();assert p.evaluate("JSON.parse(localStorage['astra-profile-02']).settings.voices===false")
            v.check()
            p.locator('.option').filter(has_text='Done').first.click()
            p.wait_for_function('mix.music?.decks.some(d=>d.files?.length)')
            p.click('#play')
            p.wait_for_function("mix.line?.source&&mix.line.id==='opening-00'")
            assert len([x for x in requests if '/audio/voice/' in x])==5
            p.click('#pause');p.wait_for_function("mix.context.state==='suspended'")
            p.keyboard.press('Escape');p.wait_for_function("mix.context.state==='running'")
            p.click('#dialogue-next')
            p.wait_for_function("mix.line?.source&&mix.line.id==='opening-01'")
            p.click('#skip');p.wait_for_function('window.room?.active&&!room.paused')
            assert p.evaluate('!mix.line')
            p.wait_for_function('mix.music?.decks.some(d=>!d.ending&&d.files?.length)')
            p.wait_for_timeout(900)
            p.keyboard.down('w')
            data=p.evaluate("""async()=>{
              const gl=room.world.renderer.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info');
              const renderer=ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):'unknown';
              const times=[];let frames=0;
              const draw=room.world.draw;
              room.world.draw=function(...args){frames++;return draw.apply(this,args)};
              for(let i=0;i<330;i++)times.push(await new Promise(requestAnimationFrame));
              return {renderer,times,frames,w:gl.drawingBufferWidth,h:gl.drawingBufferHeight};
            }""")
            p.keyboard.up('w')
            times=data.pop('times');dt=sorted(b-a for a,b in zip(times,times[1:]))
            data.update(fps=round((data['frames']-1)*1000/(times[-1]-times[0]),1),p95=round(dt[int(.95*len(dt))],2))
            external=[x.split('/')[2] for x in requests if x.startswith(('http:','https:')) and not x.startswith(url)]
            # The Windows web filter can inject its own requests into localhost pages.
            # Report those separately and keep the offline file check strict.
            external_host='gc.kis.v2.scr.kaspersky-labs.com'
            if external:
                print('Other browser traffic',external_host,external.count(external_host))
                assert not offline and set(external)=={external_host},external
                bad=[x for x in bad if not x.startswith(('https://'+external_host+'/', 'http://'+external_host+'/'))]
            print('file' if offline else 'http',preset,data,'errors',bad)
            assert not bad and data['fps']>=60
            c.close()
    browser.close()
httpd.shutdown()
