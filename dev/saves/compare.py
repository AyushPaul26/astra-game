"""Reproduce the same failed checkpoint in the old and new offline clients."""
from browser import ROOT, DEFAULT, seed, copy_source, opt, sync_playwright
from control import restore
import json, tempfile, os
from pathlib import Path

before=restore()
out=Path(tempfile.mkdtemp(dir=ROOT/'tmp/saves',prefix='comparison-'))
print(out,flush=True)
after=out/'game'
copy_source(after,False)
cache=Path.home()/'AppData/Local/ms-playwright'
if cache.is_dir():os.environ.setdefault('PLAYWRIGHT_BROWSERS_PATH',str(cache))
view={'width':1280,'height':720}
result={}
with sync_playwright() as pw:
    browser=pw.chromium.launch(headless=True)
    for tag,game in [('before',before),('after',after)]:
        ctx=browser.new_context(offline=True,viewport=view,record_video_size=view,record_video_dir=out)
        p=ctx.new_page()
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.add_init_script("""(()=>{
          if(!sessionStorage.seeded){
            localStorage.setItem('astra-story-01',JSON.stringify(%s));
            localStorage.setItem('astra-settings-01',JSON.stringify(%s));
            sessionStorage.seeded='yes';
          }
          const put=Storage.prototype.setItem;
          Storage.prototype.setItem=function(k,v){
            if(window.fault && ['astra-story-01','astra-profile-02'].includes(k))
              throw new DOMException('Full','QuotaExceededError');
            put.call(this,k,v);
          };
        })();"""%(json.dumps(seed('blackWater',choices={'crews':False})),json.dumps(DEFAULT)))
        p.goto((game/'index.html').as_uri())
        p.wait_for_timeout(850)
        p.click('#play')
        p.wait_for_timeout(900)
        p.evaluate('window.fault=true')
        p.click('#skip')
        assert 'What the Dead Ate' in p.text_content('#scene-kicker')
        p.wait_for_timeout(1300)
        p.keyboard.press('Escape')
        p.wait_for_timeout(1200)
        opt(p,'Main menu').click()
        p.wait_for_timeout(1800)
        shown=p.text_content('#save-caption')
        p.screenshot(path=out/(tag+'.png'))
        p.reload()
        p.wait_for_timeout(1500)
        actual=p.text_content('#save-caption')
        result[tag]={'shown':shown,'onReload':actual}
        video=p.video
        ctx.close()
        video.save_as(str(out/(tag+'.webm')))
        assert not errors,errors
        assert 'Fire on the Water' in actual
        assert (shown==actual)==(tag=='after')
        print(tag,ascii(result[tag]),flush=True)
    browser.close()
(out/'comparison.json').write_text(json.dumps(result,indent=2,ensure_ascii=False),encoding='utf8')
