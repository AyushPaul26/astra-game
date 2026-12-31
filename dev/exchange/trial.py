"""Build an isolated, file-openable new player test and smoke-test its two rounds."""
from pathlib import Path
import sys,tempfile,json
sys.dont_write_bytecode=True
here=Path(__file__).resolve().parent
sys.path.insert(0,str(here.parent/'resident'))
from show import page_for,GPU_ARGS,sync_playwright,ROOT,copy_source,dump,check,open_page
base=ROOT/'tmp/exchange-runs';base.mkdir(parents=True,exist_ok=True)
out=Path(tempfile.mkdtemp(dir=base,prefix='trial-'));print(out,flush=True)
dest=out/'game'
dump(out/'source.json',copy_source(dest,False))
app=dest/'engine/app.js'
data=app.read_text(encoding='utf8').replace('astra-story-01','astra-gate-trial-save').replace('astra-settings-01','astra-gate-trial-settings')
app.write_text(data,encoding='utf8')
index=dest/'index.html'
startup='<script defer src="engine/app.js"></script>'
index.write_text(index.read_text(encoding='utf8').replace(startup,'<script defer src="trial.js"></script>'+startup),encoding='utf8')
(dest/'trial.js').write_bytes((here/'trial.js').read_bytes())
with sync_playwright() as pw,pw.chromium.launch(headless=True,args=GPU_ARGS) as browser:
    c,p,log=open_page(browser)
    p.set_default_timeout(45000)
    p.on('pageerror',lambda error:print('error',error,flush=True))
    p.on('domcontentloaded',lambda:print('trial loaded',flush=True))
    p.goto(index.as_uri())
    p.get_by_role('button',name='Begin',exact=True).click()
    print('first round',flush=True)
    p.get_by_role('heading',name='What happened?').wait_for(state='visible')
    p.locator('textarea:visible').press_sequentially('Automated form validation only')
    check(p.locator('textarea:visible').input_value()=='Automated form validation only','key routing')
    print('first response',flush=True)
    p.get_by_role('button',name='Save and retry').click()
    p.get_by_role('button',name='Try again').click()
    print('second round',flush=True)
    p.wait_for_function('!document.getElementById("pause").hidden')
    p.keyboard.down('q')
    p.get_by_role('heading',name='Second attempt').wait_for(state='visible')
    p.keyboard.up('q')
    p.locator('textarea:visible').fill('Automated form validation only')
    p.get_by_role('button',name='Review both attempts').click()
    p.get_by_role('button',name='Save notes').wait_for(state='visible')
    check(p.evaluate("!localStorage.getItem('astra-story-01')&&!localStorage.getItem('astra-settings-01')"),'real saves')
    check(not any(log.values()),str(log))
    with p.expect_download() as download:
        p.get_by_role('button',name='Save notes').click()
    record=json.loads(download.value.path().read_text())
    check(any(x['kind']=='arc' for x in record['first']['events']),'expected a first strike')
    check(any(x['kind']=='block' for x in record['second']['events']),'expected second attempt guard')
    dump(out/'smoke.json',dict(automationOnly=True,humanTester=False,rounds=record,
        workflow='hit, response, retry, guard, second response, review, export',log=log))
    print('PASS isolated trial flow. Automated UI smoke test only.',flush=True)
    c.close()
