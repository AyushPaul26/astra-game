"""A separate player start with per-tab storage. No personal saves or debug controls."""
from browser import folder, HERE, sync_playwright

def prepare():
    game=folder('first-visit')/'game'
    app=game/'engine/app.js'
    source=app.read_text(encoding='utf-8')
    find='AstraSave.open({defaults:'
    assert source.count(find)==1
    app.write_text((HERE/'trial.js').read_text(encoding='utf-8')+'\n'+
                   source.replace(find,'AstraSave.open({storage:window.chapterTrial,defaults:'),encoding='utf-8')
    return game/'index.html'
if __name__=='__main__':
    target=prepare()
    with sync_playwright() as pw:
        b=pw.chromium.launch(headless=True)
        c=b.new_context(offline=True,viewport={'width':1280,'height':720})
        p=c.new_page()
        p.add_init_script("Object.defineProperty(window,'localStorage',{get(){throw Error('real storage forbidden')}})")
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.goto(target.as_uri())
        assert p.text_content('#play span')=='Play Chapter III'
        p.click('#play')
        assert p.text_content('#scene-title')=='The finest carp'
        p.click('#skip')
        p.wait_for_function("JSON.parse(chapterTrial.getItem(AstraSave.keys.primary)).campaign.cursor==='paperGuard'",timeout=40000)
        p.reload()
        assert p.text_content('#play span')=='Continue'
        # Check the empty observation form at a separate story fixture. No participant answer.
        p.evaluate("""()=>{
          const data=JSON.parse(chapterTrial.getItem(AstraSave.keys.primary));
          data.campaign.cursor='seal';delete data.campaign.market;
          chapterTrial.setItem(AstraSave.keys.primary,JSON.stringify(data));
        }""")
        p.reload();p.click('#play');p.click('#skip')
        p.wait_for_selector('dialog[open] textarea')
        assert p.locator('dialog[open] textarea').input_value()==''
        assert p.locator('dialog[open] button').first.is_disabled()
        p.locator('dialog[open] form button').click()
        assert not p.locator('dialog[open]').count()
        assert not errors,errors
        c.close();b.close()
        print('PASS session-only player entry and reload',target)
