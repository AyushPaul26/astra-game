"""Verify the local evidence index including filters, evidence links and human separation."""
import csv
from pathlib import Path
from soak import sync_playwright
from matrix import options
def check(out,paths):
    with (out/'matrix.csv').open(encoding='utf8') as f:cells=list(csv.DictReader(f))
    assert len(cells)==4536 and all(r['human']=='Unobserved' for r in cells)
    assert all(r['scripted']=='Not run' for r in cells if r['device']!='Keyboard + mouse')
    assert {r['branch'] for r in cells if r['ending']=='Shared'}=={'crews / public'}
    assert len({(c['chapter'],c['branch'],c['ending'],c['difficulty'],c['device'],c['preset'],c['save']) for c in cells})==len(cells)
    with sync_playwright() as pw:
        b=pw.chromium.launch(headless=True,args=['--disable-gpu'])
        p=b.new_page(offline=True,viewport={'width':1440,'height':850})
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.on('request',lambda q:errors.append(q.url) if not q.url.startswith('file:') else None)
        p.goto((out/'index.html').as_uri())
        rows=p.locator('table').first.locator('tbody tr')
        assert rows.count()==199 and p.locator('#fixtures tbody tr').count()==28
        for href in set(p.locator('a').evaluate_all('ls=>ls.map(l=>l.getAttribute("href"))')):
            if not href.startswith('#'):assert (out/href).is_file(),href
        s=lambda name,value:p.select_option('select[name="'+name+'"]',value)
        s('save','Stage 17 v2 to QA v2')
        assert rows.count()==45
        s('chapter','VI');assert rows.count()==9
        s('ending','Shared');assert rows.count()==1 and 'crews / public' in rows.first.inner_text()
        s('branch','tower / public');assert 'No matching' in rows.first.inner_text()
        p.click('#filters button');assert rows.count()==199
        s('device','Gamepad');assert 'No matching' in rows.first.inner_text()
        s('scripted','Not run');assert rows.count()==1512
        p.click('#filters button')
        for w,h in [(1440,850),(1280,720),(420,800)]:
            p.set_viewport_size({'width':w,'height':h})
            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
            p.screenshot(path=paths['candidate']/('matrix-'+str(w)+'.png'))
        assert not errors,errors
        b.close()
    print('PASS 4536 cells, 199 completed, 28 fixtures, linked evidence, filters, three sizes, offline')
if __name__=='__main__':check(*options())
