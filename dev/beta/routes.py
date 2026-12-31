"""Adapt the Stage 19 driver to HTTP. Only the transport and report destination change."""
from pathlib import Path
import json,sys,hashlib,traceback,csv
from localweb import serve,prefix,isolated,ambient,console_error
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'release'))
import campaigns as c, campaign_report, continuity
class Site:
    def __init__(self,base):self.base=base
    def __truediv__(self,entry):
        assert entry=='index.html'
        return self
    def as_uri(self):return self.base+'index.html'
class HostedPage:
    def __init__(self,p,base,row):
        self.p=p;self.base=base;self.row=row
        p.on('response',lambda r:row['failures'].append([r.url,r.status]) if r.status>=400 else None)
        p.on('requestfailed',lambda q:row['failures'].append([q.url,q.failure]) if not ambient(q.url) else None)
    def on(self,key,handler):
        if key=='request':
            def log(q):
                if q.url.startswith(self.base):self.row['local']+=1
                elif not ambient(q.url):handler(q)
            self.p.on(key,log)
        elif key=='console':
            self.p.on(key,lambda m:handler(m) if m.type!='error' or console_error(m) else None)
        else:self.p.on(key,handler)
    def __getattr__(self,name):return getattr(self.p,name)
class Harness:
    def __init__(self,b,base,row):self.b=b;self.base=base;self.row=row
    def new_context(self,viewport,offline):
        self.ctx=self.b.new_context(viewport=viewport)
        isolated(self.ctx,self.base,self.row['environment'])
        return self
    def new_page(self):return HostedPage(self.ctx.new_page(),self.base,self.row)
    def close(self):self.ctx.close()
def fresh(browser,game,out,install,limit):
    out.mkdir(parents=True)
    result=dict(hash=install['sha256'],package=install['archive'],mode='HTTP, fixed 60 Hz input, selected renders',
        chromium=browser.version,helperHashes={n:hashlib.sha256((c.HERE/n).read_bytes()).hexdigest() for n in ['campaigns.py','campaign.js']},cases=[])
    perms=[(True,True,'shared'),(False,False,'silence'),(False,True,'keeper'),(True,False,'silence'),
           (True,True,'keeper'),(False,False,'keeper'),(False,True,'silence'),(True,False,'keeper'),(True,True,'silence')]
    with serve(game) as (base,missing):
        for i in range(limit):
            case=('story' if i%2 else 'standard',*perms[i%9],['balanced','performance','native','auto'][i%4],i%3!=1,i>=9)
            transport=dict(failures=[],local=0,environment=[],root=i%2==0)
            r=c.campaign(Harness(browser,base,transport),Site(base if i%2==0 else base+prefix[1:]),out,case)
            keys=['name','difficulty','flags','ending','quality','muted','source','pass','errors','network','skips','allowed','finishSeconds','simTicks','reload','advanceClicks']
            row={k:r.get(k) for k in keys}
            if r.get('profile'):
                row['record']=r['profile']['campaign']['record']
                row['version']=r['profile']['version']
            row['http']=transport
            result['cases'].append(row);c.dump(out/'results.json',result)
            assert r['pass'] and not transport['failures'] and not missing,row
    if limit==18:assert campaign_report.report(out)['pass']
def upgrades(browser,game,source,out,install):
    # Stage 17 also shipped optional development loaders, absent from this clean ZIP.
    # Retain those unreferenced files in the upgrade sandbox, as a stale install would.
    previous=continuity.receipt(continuity.BASE/'stage17/game')
    check=continuity.load(source/'verification.json')
    assert check['pass'] and check['build']==install['sha256']
    out.mkdir(parents=True)
    suite=dict(build=install['sha256'],previous=previous['sha256'],reference=source.name,browser=browser.version,cases=[])
    with (source/'routes.csv').open() as f:refs=list(csv.DictReader(f))[:9]
    assert len({(r['harbor'],r['testimony'],r['ending']) for r in refs})==9
    for case in refs:
        row={k:case[k] for k in ('name','difficulty','quality','harbor','testimony','ending')}
        suite['cases'].append(row)
        try:
            continuity.play(browser,game,continuity.load(source/(row['name']+'.json')),out,row)
            row['status']='PASS'
        except Exception:
            row.update(status='FAIL',failure=traceback.format_exc()[-1300:])
            raise
        finally:c.dump(out/'continuity.json',suite)
    print('PASS',len(suite['cases']),'upgrades')
if __name__=='__main__':
    game,out,receipt=map(Path,sys.argv[1:4])
    out=out.resolve()
    install=json.loads(receipt.read_bytes())
    for path,digest in install['files'].items():assert hashlib.sha256((game/path).read_bytes()).hexdigest()==digest
    limit=int(sys.argv[4]) if len(sys.argv)>4 else 18
    with c.sync_playwright() as pw:
        browser=pw.chromium.launch(headless=True,args=['--use-angle=d3d11','--force-high-performance-gpu'])
        if limit:fresh(browser,game.resolve(),out/'fresh',install,limit)
        if limit in (0,18):upgrades(browser,game.resolve(),out/'fresh',out/'upgraded',install)
        browser.close()
