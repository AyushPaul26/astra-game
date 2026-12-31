"""Exercise the two earlier decisions in isolation on both sides of a full page reload.
Run against the package from build.py. The final choice and all nine endings are in review.py.
"""
from pathlib import Path
import json,sys
from review import setup,start,checkpoint,reload,option,sync_playwright
out=Path(sys.argv[1]).resolve()
results=[]
with sync_playwright() as pw:
    b=pw.chromium.launch(headless=True)
    for node,crews,options in [
        ('harborTurn',False,[('Free the crews','rescueCrews'),('Save the signal tower','rescueTower')]),
        *[('testimony',flag,[('Demand public testimony','escort'),('Take the signed confession','signed')]) for flag in (True,False)]
    ]:
        for choose,(label,target) in enumerate(options):
            c=b.new_context(offline=True,viewport=dict(width=1280,height=720))
            p=c.new_page();errors=[]
            p.on('pageerror',lambda e:errors.append(str(e)))
            setup(p,node,True,crews,False)
            start(p,out/'game/index.html');reload(p,node)
            old=checkpoint(p,node)
            option(p,label);reload(p,target)
            new=checkpoint(p,target)
            if node=='harborTurn':
                assert old['choices']=={} and new['choices']==dict(crews=not choose)
            else:
                assert old['choices']==dict(crews=crews)
                assert new['choices']==dict(crews=crews,testimony=not choose)
            assert old['record']==new['record'] and not errors
            print('PASS',node,label,new['choices'],flush=True)
            results.append(dict(before=old,option=label,after=new))
            c.close()
    b.close()
(out/'decisions.json').write_text(json.dumps(results,indent=2))
