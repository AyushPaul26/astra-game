"""Play Stage 17 through the gate. Replace files at debt. Continue in the same tab.
Re-use the verified fresh decisions and observed checkpoint sequence as the oracle.
"""
import csv,hashlib,json,shutil,sys,time
from campaigns import HERE,BASE,DB,EVENTS,RUNS,drive,point,option,dump,Path,sync_playwright

def load(f):return json.loads(f.read_bytes())
def receipt(game):
    receipt=load(game.parent/'install.json')
    for name,value in receipt['files'].items():
        assert hashlib.sha256((game/name).read_bytes()).hexdigest()==value
    return receipt

def play(browser,game,ref,out,row):
    start=time.monotonic()
    context=browser.new_context(offline=True,viewport=dict(width=1280,height=720))
    p=context.new_page()
    p.set_default_timeout(12000)
    p.add_init_script(EVENTS+(HERE/'campaign.js').read_text(encoding='utf8'))
    r=dict(runs=[],errors=[],external=[],warnings=[],skips=[],decisions=[],boundaries=[])
    p.on('pageerror',lambda e:r['errors'].append(str(e)))
    p.on('console',lambda m:r['errors' if m.type=='error' else 'warnings'].append(m.text)
        if m.type in ('warning','error') else None)
    p.on('request',lambda q:r['external'].append(q.url) if q.url.startswith(('http:','https:')) else None)
    dest=out/row['name']
    shutil.copytree(BASE/'stage17/game',dest)
    p.goto((dest/'index.html').as_uri())
    assert p.evaluate(DB+'?.campaign?.cursor == null')
    p.click('[data-open=settings]')
    for label,key in [('Difficulty','difficulty'),('Graphics','quality')]:
        select=p.locator('label.setting').filter(has_text=label).locator('select')
        i=select.evaluate('(e,v)=>[...e.options].findIndex(o=>o.value===v)',row[key])
        assert i>=0
        select.press('Home')
        for _ in range(i):select.press('ArrowDown')
        assert select.input_value()==row[key]
    if ref['muted']:p.locator('label.setting').filter(has_text='Sound').locator('input').uncheck()
    option(p,'Done').click()
    p.click('#play')
    for expected in ref['boundaries']:
        node=expected['node']
        progress=point(p,node)
        if node=='debt':
            r['stage17']=p.evaluate(DB)
            assert 'castScenes' not in r['stage17']['settings'] and r['stage17']['version']==2
            assert progress['record']['kills']>=5 and progress['record']['retries']==0
            r['beforeInputs']=p.evaluate('evidence')
            shutil.copytree(game,dest,dirs_exist_ok=True)
            p.reload()
            assert not p.locator('#save-warning').is_visible()
            p.click('#play')
            assert point(p,node)==progress
            r['resumed']=p.evaluate(DB)
            assert r['resumed']==r['stage17']
        assert progress['choices']==expected['flags'] and progress['record']==expected['record'],(progress,expected)
        r['boundaries'].append(node)
        story=p.evaluate('id=>AstraStory.nodes[id]',node)
        if node in RUNS:
            drive(p,node,r)
        elif story['type']=='scene':
            if node in ref['skips']:
                p.click('#skip');r['skips'].append(node)
            else:
                for _ in story['lines']:p.click('#dialogue-next')
        elif story['type']=='choice':
            label=dict(ref['decisions'])[node]
            if node=='lastChoice':
                row['allowed']=[option(p,s).is_enabled() for s in ['Share the vow','Become keeper','Break the bell']]
                assert row['allowed']==ref['allowed']
            option(p,label).click()
            r['decisions'].append([node,label])
        else:assert story['type']=='end' and p.locator('.credits').is_visible()
    r['afterInputs']=p.evaluate('evidence')
    assert all(v['synthetic']==0 for k in ('beforeInputs','afterInputs') for v in r[k].values())
    r['profile']=p.evaluate(DB)
    assert r['profile']==ref['profile'],r['profile']
    assert r['decisions']==ref['decisions'] and r['skips']==ref['skips']
    row['seconds']=round(time.monotonic()-start,3)
    row['ticks']=sum(s['ticks'] for s in r['runs'])
    row['retries']=r['profile']['campaign']['record']['retries']
    row['skips']=len(r['skips'])
    p.reload()
    assert p.evaluate(DB)==r['profile'] and not r['errors'] and not r['external']
    row.update(reloaded=True,warnings=len(r['warnings']),trace=row['name']+'.json')
    dump(out/row['trace'],r)
    context.close()

def run(game,source,out):
    check=load(source/'verification.json')
    previous,latest=receipt(BASE/'stage17/game'),receipt(game)
    assert check['pass'] and check['build']==latest['sha256']
    assert set(previous['files'])<=set(latest['files'])
    out.mkdir(parents=True)
    suite=dict(build=latest['sha256'],previous=previous['sha256'],reference=source.name,cases=[])
    with (source/'routes.csv').open() as f:refs=list(csv.DictReader(f))[:9]
    assert len({(r['harbor'],r['testimony'],r['ending']) for r in refs})==9
    with sync_playwright() as pw:
        browser=pw.chromium.launch(headless=True,args=['--use-angle=d3d11','--force-high-performance-gpu'])
        suite['browser']=browser.version
        for case in refs:
            row={k:case[k] for k in ('name','difficulty','quality','harbor','testimony','ending')}
            suite['cases'].append(row)
            print(row['name'],flush=True)
            try:
                play(browser,game,load(source/(row['name']+'.json')),out,row)
                row['status']='PASS'
            except Exception:
                import traceback
                row.update(status='FAIL',failure=traceback.format_exc()[-1300:])
                raise
            finally:dump(out/'continuity.json',suite)
        browser.close()
    print('PASS',len(suite['cases']),'in-place upgrades')
if __name__=='__main__':run(*(Path(s).resolve() for s in sys.argv[1:]))
