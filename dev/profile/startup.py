"""Matched first entries with and without explicit compile, each in its own process."""
from bench import *
out=Path(tempfile.mkdtemp(prefix='startup-',dir=BASE))
g=source('tuned',out)
proof=dict(folder=out.name,tests=[])
print(out,flush=True)
with sync_playwright() as pw:
    for mode in ('compile','base'):
        with pw.chromium.launch(headless=True,args=GPU_ARGS) as b:
            ctx,p,log=page(b,g,'arrival','native','lab')
            p.evaluate('name=>window.testMode=name',mode)
            r=sample(p,log,out,mode,90)
            first=r['loads'][0]
            assert '3050' in r['info']['gpu'] and not any(log.values())
            d=dict(mode=mode,click=first['fromClick'],enter=first['enter'],draw=first['passes']['draw'],
                   programs=first['programs'],extra=p.evaluate('window.caseInfo'),assets=p.evaluate('window.localLoads'))
            proof['tests'].append(d)
            print(mode,d['click'],d['draw'],d['extra'],flush=True)
            ctx.close()
write(HERE/'evidence/startup.json',proof)
print('PASS',out,flush=True)
