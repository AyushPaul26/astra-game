"""Full campaign QA using trusted Playwright inputs in isolated offline contexts.
Run after install.py. See campaign.js for the simulation clock and observations.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright
import argparse,hashlib,itertools,json,os,re,tempfile,time,traceback
HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]
BASE=ROOT/'tmp/release'
CACHE=Path.home()/'AppData/Local/ms-playwright'
if CACHE.exists():os.environ.setdefault('PLAYWRIGHT_BROWSERS_PATH',str(CACHE))
DB="JSON.parse(localStorage.getItem('astra-profile-02'))"
RUNS={'moor':'cut','arrival':'debt','burningPier':'harborTurn','rescueCrews':'crewsSafe',
      'rescueTower':'towerSafe','paperGuard':'hatch','tokens':'seal','duel':'keyConfession',
      'escort':'escortDone','tidalSteps':'exchange','astra':'oneMinute','stairs':'ironTalk',
      'oniFight':'names','flame':'lowerBow'}
EVENTS="""(()=>{
 window.evidence={};
 window.moved=[0,0];const near=n=>Math.max(-260,Math.min(260,n));
 document.addEventListener('mousemove',e=>{if(document.pointerLockElement){moved[0]+=near(e.movementX);moved[1]+=near(e.movementY)}},true);
 for(const name of ['keydown','keyup','pointerdown','pointermove','pointerup','click','change']){
   const e=window.evidence[name]={trusted:0,synthetic:0};
   addEventListener(name,ev=>e[ev.isTrusted?'trusted':'synthetic']++,true);
 }
})();"""
def dump(path,obj):
    path.write_text(json.dumps(obj,indent=1,ensure_ascii=False),encoding='utf-8')
def option(p,label):
    return p.locator('dialog[open] .option').filter(has=p.locator('strong',has_text=re.compile('^'+re.escape(label)+'$'))).first
def point(p,id):
    p.wait_for_function('id=>'+DB+'?.campaign?.cursor===id',arg=id,timeout=30000)
    assert not p.locator('#save-warning').is_visible()
    return p.evaluate(DB+'.campaign')
# campaign.js speaks the canonical (Classic) keys. The Action layout moves these four.
ACTION={'KeyE':'KeyF','KeyK':'KeyE','KeyJ':'left','KeyL':'right'}
def press(p,code,on,layout):
    name=ACTION.get(code,code) if layout=='action' else code
    target=p.mouse if name in ('left','right') else p.keyboard
    if target is p.mouse:(p.mouse.down if on else p.mouse.up)(button=name)
    else:(p.keyboard.down if on else p.keyboard.up)(name)
def turn(p,dx,dy,layout,cursor=[640,360]):
    if layout!='action':
        p.mouse.move(640,360);p.mouse.down(button='right')
        p.mouse.move(640+dx,360+dy);p.mouse.up(button='right');return
    # A captured mouse counts .42 of its movement, 260 px at most per event.
    # Automation reports one false jump after each capture, so read what really arrived.
    p.evaluate('window.moved=[0,0]')
    for _ in range(12):
        got=p.evaluate('moved')
        rx,ry=dx/.42-got[0],dy/.42-got[1]
        if abs(rx)<1.2 and abs(ry)<1.2:return
        k=min(1,240/max(abs(rx),abs(ry)))
        cursor[0]+=round(rx*k) or (rx>0)-(rx<0);cursor[1]+=round(ry*k) or (ry>0)-(ry<0);p.mouse.move(*cursor)
    raise AssertionError('mouse look did not settle')
def drive(p,id,r):
    layout=r['layout']
    stage={'id':id,'inputs':[]}
    r['runs'].append(stage)
    before=time.monotonic()
    result=p.evaluate('name=>routeProbe.start(name)',id)
    while not result['done']:
        batch=result['value']
        stage['inputs'].append(batch)
        for act,*args in batch['events']:
            if act=='look':
                turn(p,*args,layout)
            elif act=='option':
                option(p,args[0]).click()
            elif act in ('down','up'):press(p,args[0],act=='down',layout)
            else:raise ValueError(act)
        result=p.evaluate('routeProbe.reply()')
    stage.update(result['value'])
    stage['elapsed']=round(time.monotonic()-before,3)
    if id=='arrival':
        assert [k for t,k in stage['cursors']]==['arrival','lamp','bellRings','gateFight','twoKnocks','debt'],stage['cursors']
    if id=='tokens':
        assert set(k for t,k in stage['cursors'])>={'cricketToken','fumiToken','emiToken'},stage['cursors']
    print(id,stage['ticks'],stage['points'][-1]['hp'],stage['elapsed'],flush=True)
def campaign(b,game,out,case,layout='classic'):
    diff,crews,testimony,ending,preset,muted,skip=case
    flags=dict(crews=crews,testimony=testimony)
    name=f'{diff}-{int(crews)}{int(testimony)}-{ending}'
    print(name,preset,flush=True)
    context=b.new_context(viewport=dict(width=1280,height=720),offline=True)
    p=context.new_page();p.set_default_timeout(7000)
    r=dict(name=name,difficulty=diff,flags=flags,ending=ending,quality=preset,muted=muted,layout=layout,
           source='fresh browser storage',errors=[],warnings=[],network=[],runs=[],boundaries=[],skips=[],advanceClicks=0,decisions=[])
    p.on('pageerror',lambda e:r['errors'].append(str(e)))
    def console(m):
        if m.type in ('warning','error'):r['warnings' if m.type=='warning' else 'errors'].append(m.text)
    p.on('console',console)
    p.on('request',lambda q:r['network'].append(q.url) if q.url.startswith(('http:','https:')) else None)
    p.add_init_script(EVENTS+(HERE/'campaign.js').read_text(encoding='utf8'))
    clock=time.monotonic()
    try:
        p.goto((game/'index.html').as_uri())
        assert p.evaluate(DB+'?.campaign?.cursor == null')
        p.click('[data-open=settings]')
        for label,value in [('Difficulty',diff),('Graphics',preset)]:
            selector=p.locator('label.setting').filter(has_text=label).locator('select')
            idx=selector.evaluate('(e,v)=>[...e.options].findIndex(o=>o.value===v)',value)
            assert idx>=0
            selector.press('Home')
            for _ in range(idx):selector.press('ArrowDown')
            assert selector.input_value()==value
        if muted:p.locator('label.setting').filter(has_text='Sound').locator('input').uncheck()
        option(p,'Done').click()
        # A new player starts in Action. Classic is chosen in the menu, as a player would.
        if layout=='classic':
            p.click('[data-open=controls]');p.locator('dialog[open] .option').filter(has_text='Layout').first.click()
            p.keyboard.press('Escape')
        assert p.evaluate(DB)['settings']['scheme']==layout
        p.click('#play')
        id='opening'
        nodes=p.evaluate('AstraStory.nodes')
        while True:
            c=point(p,id)
            r['boundaries'].append(dict(node=id,record=c['record'],flags=c['choices'],wall=round(time.monotonic()-clock,2)))
            node=nodes[id]
            if id in RUNS:
                assert p.evaluate('routeProbe.status().active')
                drive(p,id,r);id=RUNS[id]
            elif node['type']=='scene':
                if skip and id not in ['shared','keeper','silence']:
                    p.click('#skip');r['skips'].append(id)
                else:
                    for _ in node['lines']:
                        p.click('#dialogue-next');r['advanceClicks']+=1
                id=node['next']
            elif node['type']=='choice':
                if id=='harborTurn':selection='Free the crews' if crews else 'Save the signal tower'
                elif id=='testimony':
                    assert c['choices']=={'crews':crews}
                    selection='Demand public testimony' if testimony else 'Take the signed confession'
                elif id=='lastChoice':
                    assert c['choices']==flags
                    labels=['Share the vow','Become keeper','Break the bell']
                    allowed=[option(p,l).is_enabled() for l in labels]
                    assert allowed==[crews and testimony,True,True],allowed
                    r['allowed']=allowed
                    selection=labels[['shared','keeper','silence'].index(ending)]
                else:raise AssertionError(id)
                r['decisions'].append([id,selection])
                option(p,selection).click()
                id=next(o['next'] for o in node['options'] if o['label']==selection)
            elif node['type']=='end':
                assert id=='end'+ending.title() and p.locator('.credits').is_visible()
                saved=p.evaluate(DB)
                assert saved['lifetime']['endings']==[ending.title()]
                assert saved['settings']['quality']==preset and saved['settings']['difficulty']==diff
                assert c['choices']==flags
                r['profile']=saved
                r['gear']=p.evaluate('c=>AstraStory.inventory(c.cursor,c.choices)',c)
                assert r['gear']['oathArrow']==('unused' if ending=='silence' else 'spent')
                r['finishSeconds']=round(time.monotonic()-clock,3)
                r['events']=p.evaluate('evidence')
                assert all(count['synthetic']==0 for count in r['events'].values()),r['events']
                assert saved['settings']['sound']==(not muted) and c['record']['retries']==0
                r['simTicks']=sum(s['ticks'] for s in r['runs'])
                assert not r['errors'] and not r['network'],(r['errors'],r['network'])
                p.screenshot(path=out/(name+'.jpg'),quality=84)
                p.reload()
                assert p.evaluate(DB)==saved,'save changed on loading title'
                r['reload']=True;r['pass']=True
                break
            else:raise AssertionError((id,node['type']))
            assert len(r['boundaries'])<55
        print('PASS',name,r['finishSeconds'],r['simTicks'],flush=True)
    except Exception:
        r['pass']=False;r['exception']=traceback.format_exc()
        print(r['exception'][-1000:],flush=True)
        try:
            r['snapshot']=p.evaluate('routeProbe.status()')
            r['screen']=p.locator('body').inner_text()[-470:]
            p.screenshot(path=out/(name+'-failure.jpg'))
            print(ascii((r['snapshot'],r['screen'],r['errors'],r['warnings'][-1:]))[:1280],flush=True)
        except Exception:pass
    finally:
        dump(out/(name+'.json'),r)
        context.close()
    return r
def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('game',type=Path,nargs='?',default=BASE/'control/game')
    ap.add_argument('--limit',type=int,default=18)
    ap.add_argument('--offset',type=int,default=0)
    ap.add_argument('--layout',choices=['classic','action'],default='classic')
    ap.add_argument('--channel',default=None,help='for example chrome')
    ap.add_argument('--out',type=Path,default=BASE)
    ap.add_argument('--continue-on-failure',action='store_true')
    opts=ap.parse_args()
    root=opts.game.resolve()
    install=json.loads((root.parent/'install.json').read_bytes())
    for f,h in install['files'].items():
        assert hashlib.sha256((root/f).read_bytes()).hexdigest()==h,f
    opts.out.mkdir(parents=True,exist_ok=True)
    out=Path(tempfile.mkdtemp(dir=opts.out,prefix='campaign-'))
    print(out,flush=True)
    result=dict(hash=install['sha256'],package=install['archive'],mode='Fixed 60Hz with trusted input and selected renders',
                helperHashes={n:hashlib.sha256((HERE/n).read_bytes()).hexdigest() for n in ['campaigns.py','campaign.js']},cases=[])
    perms=[(True,True,'shared'),(False,False,'silence'),(False,True,'keeper'),(True,False,'silence'),
           (True,True,'keeper'),(False,False,'keeper'),(False,True,'silence'),(True,False,'keeper'),(True,True,'silence')]
    with sync_playwright() as pw:
        b=pw.chromium.launch(channel=opts.channel,headless=True,args=['--use-angle=d3d11','--force-high-performance-gpu'])
        result['chromium']=b.version
        for i in range(opts.offset,min(18,opts.offset+opts.limit)):
            j=i%9
            case=('story' if (i%2) else 'standard',*perms[j],
                  ['balanced','performance','native','auto'][i%4],i%3!=1,i>=9)
            r=campaign(b,root,out,case,opts.layout)
            keys=['name','difficulty','flags','ending','quality','layout','muted','source','pass','errors','network','skips','allowed','finishSeconds','simTicks','reload','advanceClicks']
            row={k:r.get(k) for k in keys}
            if r.get('profile'):
                row['record']=r['profile']['campaign']['record']
                row['version']=r['profile']['version']
            result['cases'].append(row)
            dump(out/'results.json',result)
            if not r['pass'] and not opts.continue_on_failure:break
        b.close()
    raise SystemExit(int(any(not r['pass'] for r in result['cases'])))
if __name__=='__main__':main()
