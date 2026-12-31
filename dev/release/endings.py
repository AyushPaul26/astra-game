"""Upgrade all four Stage 17 histories at a decision. No gameplay or full-run claim."""
import itertools
from faults import setup,db,option,sync_playwright,Path,sys,json,shutil,boot,root
def run(game,out):
    out.mkdir(parents=True)
    data=dict(build=json.loads((game.parent/'install.json').read_bytes())['sha256'],cases=[])
    tests=[(c,t,e) for c,t in itertools.product([False,True],repeat=2)
           for e in (['Shared','Keeper','Silence'] if c and t else ['Keeper','Silence'])]
    # The profiles are browser-isolated. Reuse one URL for an in-place upgrade.
    prev=root/'tmp/release/stage17/game'
    dest=out/'previous'
    shutil.copytree(prev,dest)
    with sync_playwright() as pw:
        b=pw.chromium.launch(headless=True)
        data['browser']=b.version
        for i,(crews,testimony,ending) in enumerate(tests):
            if i:shutil.copytree(prev,dest,dirs_exist_ok=True)
            c=b.new_context(offline=True,viewport={'width':1280,'height':720})
            p=c.new_page();p.set_default_timeout(18000)
            flags=dict(crews=crews,testimony=testimony)
            opts=dict(sound=False,quality=['native','performance','balanced','auto'][i%4],
                      difficulty='standard' if i%2 else 'story',timingAssist=True,aimAssist=True)
            setup(p,'lastChoice',opts,flags)
            row=dict(flags=flags,ending=ending,settings=opts,errors=[],external=[])
            p.on('pageerror',lambda e:row['errors'].append(str(e)))
            p.on('request',lambda r:row['external'].append(r.url) if r.url.startswith('http') else None)
            try:
                boot(p,dest)
                old=db(p)
                assert old['version']==2 and 'castScenes' not in old['settings']
                assert old['campaign']['choices']==flags
                shutil.copytree(game,dest,dirs_exist_ok=True)
                # A reload must retain the current checkpoint. No seeded v2 edits.
                p.reload()
                assert not p.locator('#save-warning').is_visible()
                p.click('#play')
                assert db(p)==old
                labels={'Shared':'Share the vow','Keeper':'Become keeper','Silence':'Break the bell'}
                availability={e:option(p,n).is_enabled() for e,n in labels.items()}
                assert availability==dict(Shared=crews and testimony,Keeper=True,Silence=True)
                row['availability']=availability
                option(p,labels[ending]).click()
                after=db(p)
                assert after['campaign']['cursor']==ending.lower() and after['campaign']['choices']==flags
                assert after['settings']==dict(old['settings'],castScenes=True)
                p.reload();p.click('#play')
                assert db(p)==after and p.locator('#cinematic.performed').count()
                p.click('#skip')
                assert p.locator('.credits').is_visible()
                p.reload()
                doc=db(p)
                assert doc['campaign']['cursor']=='end'+ending and doc['campaign']['choices']==flags
                assert doc['lifetime']['endings']==[ending]
                assert old['campaign']['record']==doc['campaign']['record']
                row.update(saved=doc['campaign'],skips=1)
                assert not row['errors'] and not row['external']
                row['status']='PASS'
            except Exception as e:
                import traceback
                row.update(status='FAIL',failure=traceback.format_exc()[-500:])
            finally:c.close()
            data['cases'].append(row)
            print(flags,ending,row['status'],row.get('failure',''),flush=True)
            (out/'endings.json').write_text(json.dumps(data,indent=2))
        b.close()
    return any(q['status']!='PASS' for q in data['cases'])
if __name__=='__main__':sys.exit(run(Path(sys.argv[1]).resolve(),Path(sys.argv[2]).resolve()))
