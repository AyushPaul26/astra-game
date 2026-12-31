"""One complete normal-speed attempt from fresh Play, with a real death and menu retry."""
import sys,tempfile,json,subprocess,time
from pathlib import Path
from candidate import b,verify,save,HERE,digest
from browser_checks import attach_log
def run(root,stream=False):
    pkg=verify(root)
    out=Path(tempfile.mkdtemp(dir=root,prefix='take-'))
    print(out,flush=True)
    tape=json.loads((root/'tape.json').read_bytes())
    assert not any(e[1] in ['KeyN','KeyG','KeyT'] for e in tape['port'])
    screen={'width':1920,'height':1080}
    with b.sync_playwright() as pw,pw.chromium.launch(headless=True,args=b.GPU_ARGS) as browser:
        options={} if stream else dict(record_video_dir=out,record_video_size=screen)
        context=browser.new_context(offline=True,viewport=screen,device_scale_factor=1,**options)
        page=context.new_page()
        info={'build':pkg['sha256'],'version':browser.version,'args':b.GPU_ARGS,
              'tape':digest((root/'tape.json').read_bytes())}
        log=info['log']={k:[] for k in ('error','warning','pageerror','failed','external')}
        attach_log(page,log)
        page.on('pageerror',lambda err:print('Page error',str(err)[:300],flush=True))
        page.set_default_timeout(30000)
        page.add_init_script('('+ (HERE/'live.js').read_text(encoding='utf8')+')('+json.dumps(tape)+')')
        video=page.video
        recorder=None
        try:
            page.goto((root/'ASTRA'/'index.html').as_uri())
            if stream:
                from stream import Stream
                recorder=Stream(page,out)
            assert page.evaluate("localStorage.getItem('astra-story-01')") is None
            page.wait_for_timeout(1000)
            page.locator('.sound-toggle:visible').first.click()
            page.locator('[data-open="settings"]:visible').first.click()
            for name,opt in [('Difficulty','standard'),('Graphics','native')]:
                page.locator('#modal label.setting').filter(has_text=name).locator('select').select_option(opt)
                page.wait_for_timeout(520)
            assert 'greybox' not in page.locator('#modal').inner_text()
            page.locator('#close-modal').click()
            page.wait_for_timeout(720)
            page.locator('#play').click()
            page.mouse.move(1888,1010)
            for name,durations in [('The last place',[5300,3200,3100,3000,3700]),('Too far to jump',[3200,5100,2000,2300,3400])]:
                page.locator('#cinematic').wait_for()
                assert page.locator('#scene-title').inner_text().lower()==name.lower()
                print(name,flush=True)
                for delay in durations:
                    page.wait_for_timeout(delay)
                    page.keyboard.press('Enter')
            page.wait_for_function("take.section==='port'")
            print('Aboard Hurry',flush=True)
            page.locator('#modal[data-page=death]').wait_for(timeout=125000)
            info['death']=page.locator('#modal').inner_text()
            print('Death',info['death'],flush=True)
            if stream:page.screenshot(path=out/'dialog.png')
            page.wait_for_timeout(4000)
            page.locator('#modal .option').first.click()
            page.mouse.move(1888,1010)
            page.locator('#cinematic').wait_for(timeout=74500)
            page.wait_for_timeout(1900)
            info['end']=page.evaluate("JSON.parse(localStorage.getItem('astra-story-01'))")
            print(info['end']['cursor'],flush=True)
        finally:
            info['capture']=page.evaluate("()=>({elapsed:performance.now(),...window.take})")
            info['lastUI']=page.locator('body').inner_text()[:800]
            save(out/'record.json',info)
            if recorder:recorder.close()
            context.close()
            if video:video.path().rename(out/'Hurry.webm')
        t=info['capture']
        assert info['end']['cursor']=='debt' and info['end']['record']['retries']==1
        assert not any(log[k] for k in ('pageerror','error','failed','external')),log
        assert not t['errors'] and not t['hidden'] and t['edges']==len(tape['port'])+len(tape['rope']),t['errors'][:1]
        def events(name):return [e[-1] for e in t['events'] if e[3]==name]
        assert len(events('knock'))==2 and len(events('scrape'))==len(events('bell'))==1
        assert 'shade' in info['death'].lower() and 'right' in info['death'].lower()
        for e in events('enter'):
            assert not e['settings']['sound'] and e['settings']['difficulty']=='standard'
            assert e['settings']['quality']=='native' and e['output']==e['internal']==[1920,1080]
        [restored]=events('restored')
        assert restored['wave']==2 and restored['lit'] and restored['safe'] and restored['lost'] and restored['hp']==100
        wood=events('wood')
        assert len(wood)==3 and abs(wood[0]['pos'][0]+2.62)<.17 and -9.2<wood[0]['pos'][2]<-3.55,wood
        assert wood[1]['phase']=='gateFight' and wood[1]['pin']==2 and wood[2]['phase']=='twoKnocks'
    print('Verified route',out)
if __name__=='__main__':run(Path(sys.argv[1]).resolve(),'--stream' in sys.argv)
