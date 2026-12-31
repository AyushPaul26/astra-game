"""Offline app integration. Fresh non-persistent browser contexts only."""
from contextlib import contextmanager
from pathlib import Path
import copy, json, os, re, sys, tempfile

ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'dev/baseline'))
from run import copy_source
from playwright.sync_api import sync_playwright

PRIMARY='astra-profile-02'
DEFAULT={'sound':False,'quality':'performance','difficulty':'standard','motion':True,'captionScale':1.35}
def seed(cursor,**fields):
    return {'cursor':cursor,'choices':{},'seen':{'0':{}},'endings':['Silence'],
            'record':{'kills':17,'parries':4,'retries':2},**fields}

def db(p):
    return p.evaluate("JSON.parse(localStorage.getItem('astra-profile-02'))")

def opt(p,name):
    return p.locator('#modal .option').filter(has_text=re.compile('^'+re.escape(name))).first

def menu(p,key):
    p.locator('[data-open="'+key+'"]').click()
    p.wait_for_selector('dialog[open][data-page="'+key+'"]')

def leave(p,label='Main menu'):
    p.keyboard.press('Escape')
    opt(p,label).click()
    p.wait_for_selector('#title-screen')

def shot(p,name):
    p.screenshot(path=OUT/(name+'.png'),animations='disabled')

def downloaded(p):
    with p.expect_download() as download:
        opt(p,'Export save').click()
    return json.loads(download.value.path().read_bytes())

def upload(p,doc):
    text=doc if isinstance(doc,str) else json.dumps(doc)
    p.locator('#modal input[type=file]').set_input_files(
        {'name':'import.json','mimeType':'application/json','buffer':text.encode()})

def accept(p):
    with p.expect_navigation(wait_until='domcontentloaded'):
        opt(p,'Replace campaign').click()
    p.wait_for_selector('#title-screen')

def check(name,**evidence):
    results.append(dict(name=name,**evidence))
    print('PASS',name,flush=True)
    (OUT/'browser.json').write_text(json.dumps(results,indent=2,ensure_ascii=False),encoding='utf-8')

@contextmanager
def page(browser,old=None,prefs=DEFAULT,deny=False):
    ctx=browser.new_context(offline=True,accept_downloads=True,viewport={'width':1280,'height':720})
    p=ctx.new_page()
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('console',lambda m:errors.append(m.text) if m.type=='error' else None)
    p.set_default_timeout(15000)
    data={k:json.dumps(v) for k,v in [('astra-story-01',old),('astra-settings-01',prefs)] if v is not None}
    p.add_init_script("""
    if (%s) {
      Object.defineProperty(window,'localStorage',{get(){throw new DOMException('denied','SecurityError')}});
    } else {
      if (!sessionStorage.once) {
        for(const [k,v] of Object.entries(%s)) localStorage.setItem(k,v);
        sessionStorage.once='seeded';
      }
      const write=Storage.prototype.setItem;
      Storage.prototype.setItem=function(k,v){
        if(window.failWrites && k==='astra-profile-02')throw new DOMException('full','QuotaExceededError');
        return write.call(this,k,v);
      };
    }
    // Observe real Arena entry. All saves and subsequent navigation go through the app.
    document.addEventListener('DOMContentLoaded',()=>{
      const proto=window.AstraArena.prototype,enter=proto.enter;
      proto.enter=function(...args){const r=enter.apply(this,args);window.live=this;return r;};
    });
    """%(json.dumps(deny),json.dumps(data)))
    try:
        p.goto((OUT/'game/index.html').as_uri(),wait_until='load')
        p.wait_for_function("!!window.AstraSave")
        yield p
        assert not errors,errors
    except Exception:
        print(ascii((errors,p.url,p.locator('body').inner_text()[-800:])),flush=True)
        shot(p,'failure')
        raise
    finally:
        ctx.close()

def faults(browser):
    with page(browser,deny=True) as p:
        assert p.locator('#save-warning').is_visible()
        p.click('#play')
        assert p.locator('#save-warning').is_visible()
        leave(p)
        assert p.text_content('#play span')=='Resume session' and 'Saved' not in p.text_content('#save-caption')
        shot(p,'denied')
        menu(p,'saves')
        assert downloaded(p)['campaign']['cursor']=='opening'
        opt(p,'Retry saving').click()
        assert p.locator('#dialog-warning').is_visible() and 'unavailable' in p.text_content('.save-feedback')
        check('Denied storage stays session-only, warns through navigation and still exports')
    with page(browser,seed('blackWater',choices={'crews':False})) as p:
        p.click('#play')
        assert db(p)['campaign']['cursor']=='blackWater'
        p.evaluate("window.failWrites=true")
        p.click('#skip')
        assert 'What the Dead Ate' in p.text_content('#scene-kicker')
        assert p.locator('#save-warning').is_visible()
        leave(p)
        caption=p.text_content('#save-caption')
        assert 'Fire on the Water' in caption and 'What the Dead Ate' not in caption
        assert db(p)['campaign']['cursor']=='blackWater'
        p.click('#play')
        opt(p,'Resume this session').click()
        assert 'What the Dead Ate' in p.text_content('#scene-kicker')
        leave(p)
        menu(p,'saves')
        shot(p,'failed-save')
        assert downloaded(p)['campaign']['cursor']=='market'
        p.evaluate("window.failWrites=false")
        opt(p,'Retry saving').click()
        assert p.locator('#dialog-warning').is_hidden()
        p.click('#close-modal')
        p.reload()
        assert db(p)['campaign']['cursor']=='market' and 'What the Dead Ate' in p.text_content('#save-caption')
        check('Failed publish keeps Continue at Chapter II until a verified retry saves Chapter III',caption=caption)

def imports(browser):
    with page(browser,seed('market',choices={'crews':False},seen={'3':{'crews':False}})) as p:
        original=db(p)
        assert original['version']==2
        menu(p,'saves')
        assert downloaded(p)==original
        assert 'Mira' in p.text_content('.inventory')
        bad=copy.deepcopy(original)
        bad['campaign']['cursor']='not-a-node'
        for broken in ['{"version":',bad]:
            upload(p,broken)
            p.wait_for_function("document.querySelector('.save-feedback')?.textContent.includes('Invalid')")
            assert db(p)==original
        doc=copy.deepcopy(original)
        doc['campaign'].update(cursor='lastChoice',choices={'crews':True,'testimony':True})
        doc['settings']['motion']=False
        doc['lifetime']={'seen':{'6':doc['campaign']['choices']},'endings':['Keeper']}
        upload(p,doc)
        opt(p,'Cancel').click()
        assert db(p)==original
        p.evaluate("window.failWrites=true")
        upload(p,doc)
        opt(p,'Replace campaign').click()
        p.wait_for_function("document.querySelector('.save-feedback')?.textContent.includes('failed')")
        assert db(p)==original and downloaded(p)==original
        p.evaluate("window.failWrites=false")
        upload(p,doc)
        p.wait_for_selector('dialog[data-page=replace]')
        shot(p,'import')
        accept(p)
        imported=db(p)
        assert imported['campaign']==doc['campaign'] and imported['settings']==original['settings']
        assert set(imported['lifetime']['endings'])=={'Keeper','Silence'}
        assert set(imported['lifetime']['seen'])=={'6','3'}
        menu(p,'saves')
        opt(p,'Restore backup').click()
        accept(p)
        assert db(p)['campaign']==original['campaign']
        menu(p,'saves')
        upload(p,doc)
        p.locator('dialog[data-page=replace] input[type=checkbox]').check()
        accept(p)
        assert db(p)['settings']['motion'] is False
        check('Download, reject, cancel, failed replace, successful merge, restore and explicit preferences import')
    with page(browser,seed('cut')) as p:
        migrated=db(p)
        p.evaluate("""()=>{
          localStorage.setItem('astra-profile-02','{');
          localStorage.setItem('astra-profile-02-good','false');
          localStorage.removeItem('astra-story-01');localStorage.removeItem('astra-settings-01');
        }""")
        p.reload()
        assert p.locator('#save-warning').is_visible()
        menu(p,'saves')
        assert downloaded(p)==migrated
        opt(p,'Retry saving').click()
        p.reload()
        assert db(p)==migrated and p.locator('#save-warning').is_hidden()
        check('Broken migration rolls back from the raw legacy backup in a disposable browser profile')

def endings(browser):
    for crews in [False,True]:
        for testimony in [False,True]:
            flags=dict(crews=crews,testimony=testimony)
            old=seed('lastChoice',choices=flags,seen={'2':flags,'4':flags,'6':flags})
            with page(browser,old) as p:
                p.click('#play')
                assert opt(p,'Share the vow').is_enabled()==(crews and testimony)
                assert opt(p,'Become keeper').is_enabled() and opt(p,'Break the bell').is_enabled()
                saved=db(p)
                assert saved['lifetime']['seen']=={'2':{},'4':{'crews':crews},'6':flags}
                if not crews and not testimony:shot(p,'choice')
                opt(p,'Share the vow' if crews and testimony else 'Become keeper').click()
                p.click('#skip')
                reward='Shared' if crews and testimony else 'Keeper'
                assert db(p)['campaign']['cursor']=='end'+reward
                opt(p,'Back to title').click()
                p.click('#new-story')
                assert p.evaluate("document.activeElement.textContent")=='Cancel'
                opt(p,'Cancel').click()
                assert db(p)['campaign']['cursor']=='end'+reward
                p.click('#new-story')
                opt(p,'Replace campaign').click()
                p.reload()
                new=db(p)
                assert new['campaign']==dict(cursor='opening',record=dict(kills=0,parries=0,retries=0),choices={})
                assert new['settings']==saved['settings'] and new['lifetime']['endings']==['Silence',reward]
                assert new['lifetime']['seen']['6']==flags
                check('Final choice, ending and confirmed New Story',flags=flags,shared=crews and testimony)

def gameplay(browser):
    flags={'crews':False,'testimony':True}
    with page(browser,seed('lastChoice',choices=flags,seen={'0':{},'1':{},'6':flags})) as p:
        original=db(p)['campaign']
        menu(p,'chronicle')
        opt(p,'Prologue').click()
        p.click('#skip')
        p.wait_for_function('window.live?.active',timeout=45000)
        assert p.locator('#replay-label').is_visible()
        p.keyboard.press('Escape')
        opt(p,'Restart encounter').click()
        p.wait_for_function('live.active && !live.paused')
        # Inject stale lifecycle notifications, not a claimed player win.
        p.evaluate("""()=>{
          const {complete,death}=live.hooks;
          const stats={kills:4,parries:3};
          complete(stats);complete(stats);death();
        }""")
        assert 'Too far to jump' in p.text_content('#scene-title')
        p.click('#skip')
        opt(p,'Return to title').click()
        assert db(p)['campaign']==original and p.locator('#replay-label').is_hidden()
        menu(p,'chronicle')
        opt(p,'Chapter I ·').click()
        p.wait_for_function("live?.port?.id==='arrival' && live.active",timeout=45000)
        p.keyboard.press('n')
        p.wait_for_function("live.port.id==='lamp'")
        leave(p,'Leave replay')
        p.reload()
        assert db(p)['campaign']==original
        p.click('#play')
        assert not opt(p,'Share the vow').is_enabled()
        check('Replay restart, simulated completion, chapter end, in-world skip and early return leave Continue intact')
    with page(browser,seed('moor')) as p:
        p.click('#play')
        p.wait_for_function('window.live?.active',timeout=45000)
        during=p.evaluate("""()=>{
          const {complete,death}=live.hooks;
          const stats={kills:4,parries:3};
          complete(stats);
          document.getElementById('skip').click();
          death();complete(stats);
          return JSON.parse(localStorage.getItem('astra-profile-02')).campaign.cursor;
        }""")
        assert during=='cut'
        p.wait_for_function("live?.port?.id==='arrival' && live.active",timeout=45000)
        assert not p.locator('dialog').is_visible()
        assert db(p)['campaign']['record']=={'kills':21,'parries':7,'retries':2}
        p.keyboard.press('n')
        p.wait_for_function("live.port.id==='lamp'")
        p.keyboard.press('n')
        p.wait_for_function('live.port.argued')
        assert db(p)['campaign']['port']['argued']
        p.reload()
        p.click('#play')
        p.wait_for_function("window.live?.port?.id==='lamp' && live.active",timeout=45000)
        assert p.evaluate('live.port.argued && live.port.carry && !live.port.marker.done')
        assert p.locator('#save-warning').is_hidden()
        check('Delayed death and duplicate completion during real loading, lamp skip then full page reload')

def replay_ending(browser):
    # The active campaign chose the tower. Only the earlier Chronicle run has both flags.
    old=seed('market',choices={'crews':False},seen={'3':{'crews':False},'6':{'crews':True,'testimony':True}})
    with page(browser,old) as p:
        active=db(p)['campaign']
        menu(p,'chronicle')
        opt(p,'Chapter VI').click()
        for task in ['fight','oni','flame']:
            p.click('#skip')
            p.wait_for_function('task=>window.live?.active && live.node.task===task',arg=task,timeout=45000)
            # Only the completion notifications are synthetic. This tests ownership
            # of the tally and flags, without claiming three combat victories.
            p.evaluate('live.hooks.complete({kills:3,parries:2})')
        p.click('#skip')
        opt(p,'Share the vow').click()
        p.click('#skip')
        assert '9 foes defeated' in p.text_content('#modal-content')
        opt(p,'Back to title').click()
        p.reload()
        assert db(p)['campaign']==active and db(p)['lifetime']['endings']==['Silence','Shared']
        p.click('#play')
        assert 'The finest carp' in p.text_content('#scene-title')
        check('Replay-only Shared unlock survives reload while Continue retains the tower choice and tally')

def death_retry(browser):
    # Legacy checkpoint at wave two. Let the ordinary enemies kill the idle hero.
    wave=dict(id='gateFight',wave=2,safe=True,lost=True,argued=True,knocks=0,scraped=False,
              stats={'kills':3,'parries':1,'retries':0},x=.45,z=-9.91,face=.26,yaw=-1.23,pitch=.24)
    with page(browser,seed('gateFight',port=wave,seen={'1':{}})) as p:
        p.click('#play')
        p.wait_for_function("window.live?.port?.wave===2 && live.active",timeout=45000)
        before=db(p)['campaign']
        death=p.evaluate("""()=>{
          for(let i=0;i<3600 && live.active;i++)live.tick(1/60,true);
          return live.dead && !live.active;
        }""")
        assert death and db(p)['campaign']==before
        opt(p,'Retry encounter').click()
        expected=copy.deepcopy(before)
        expected['record']['retries']+=1
        assert db(p)['campaign']==expected
        p.reload()
        p.click('#play')
        p.wait_for_function("window.live?.port?.wave===2 && live.active",timeout=45000)
        assert p.evaluate('live.port.marker.done && live.port.safe && live.stats.kills===3 && !live.dead')
        assert db(p)['campaign']==expected and p.locator('#save-warning').is_hidden()
        check('Defeat, Retry and reload preserve wave two and count exactly one campaign retry')

def handoff(browser):
    last=dict(id='twoKnocks',wave=2,safe=True,lost=True,argued=True,knocks=2,scraped=True,
              waterPrompt=True,looked=True,stats={'kills':5,'parries':2,'retries':0},
              x=.92,z=-15.49,face=0,yaw=.05,pitch=.51)
    with page(browser,seed('twoKnocks',port=last,seen={'1':{}})) as p:
        p.click('#play')
        p.wait_for_function('window.live?.port?.looked && live.active',timeout=45000)
        p.evaluate('window.oldPort=live.port.hooks')
        p.keyboard.press('e')
        p.wait_for_function("JSON.parse(localStorage.getItem('astra-profile-02')).campaign.cursor==='debt'")
        p.evaluate("""()=>{
          oldPort.finish({kills:5,parries:2});
          oldPort.boundary({id:'twoKnocks'});
        }""")
        p.reload()
        data=db(p)
        assert data['campaign']==dict(cursor='debt',record=dict(kills=22,parries=6,retries=2),choices={})
        assert data['lifetime']['seen']['2']=={}
        check('E at the rail transfers the gate tally once and drops the resident snapshot despite late callbacks')

def run(out):
    global OUT,results
    OUT=out
    results=[]
    copy_source(OUT/'game',False)
    default=Path.home()/'AppData/Local/ms-playwright'
    if default.is_dir():os.environ.setdefault('PLAYWRIGHT_BROWSERS_PATH',str(default))
    with sync_playwright() as pw:
        browser=pw.chromium.launch(headless=True,args=['--use-angle=d3d11','--force-high-performance-gpu'])
        print('Chromium',browser.version,'offline 1280x720',flush=True)
        for suite in [faults,imports,endings,gameplay,replay_ending,death_retry,handoff]:
            suite(browser)
        browser.close()
    return results

if __name__=='__main__':
    base=ROOT/'tmp/saves'
    base.mkdir(exist_ok=True,parents=True)
    directory=Path(tempfile.mkdtemp(prefix='browser-',dir=base))
    print(directory,flush=True)
    run(directory)
