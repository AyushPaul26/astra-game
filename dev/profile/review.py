"""Smoke-test the stand-alone timeline with no network access."""
from bench import *
f=HERE/'evidence/inspector.html'
out=Path(tempfile.mkdtemp(prefix='report-',dir=BASE))
with sync_playwright() as pw,pw.chromium.launch(headless=True,args=GPU_ARGS) as b:
    ctx,p,log=open_page(b,870)
    p.goto(f.as_uri())
    opts=p.locator('#series option').all_text_contents()
    assert len(opts)==len(json.loads((HERE/'evidence/runs.json').read_bytes()))
    for name in opts:
        p.locator('#series').select_option(label=name)
        for r in ('cold','warm1','warm2','warm3'):
            p.locator('#run').select_option(r)
            assert p.locator('#plot polyline').count()==3
            assert p.locator('#hitches tr').count()
            assert not any(t in p.locator('body').inner_text() for t in ['undefined','NaN'])
    p.locator('#series').select_option(label='Chapter I · Performance')
    p.locator('#run').select_option('warm1')
    p.locator('#live').check()
    p.screenshot(path=out/'chart.png')
    assert not any(log.values()),log
    print('PASS',len(opts)*4,out,flush=True)
    ctx.close()
