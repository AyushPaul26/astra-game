"""Check the unfilled form only. No claimed witness, test player or game session."""
from pathlib import Path
from campaigns import sync_playwright
with sync_playwright() as pw:
    browser=pw.chromium.launch(headless=True)
    for width,height in [(1280,720),(375,812)]:
        context=browser.new_context(offline=True,viewport=dict(width=width,height=height))
        p=context.new_page()
        errors=[];network=[];files=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.on('console',lambda m:errors.append(m.text) if m.type=='error' else None)
        p.on('request',lambda r:network.append(r.url) if not r.url.startswith('file:') else None)
        p.on('download',lambda _:files.append('unexpected download'))
        p.goto(Path(__file__).with_name('campaign-observer.html').resolve().as_uri())
        assert p.get_by_role('heading',name='One campaign from Play').is_visible()
        assert p.locator('#clock').text_content()=='00:00:00'
        assert p.locator('#notice').text_content().startswith('Unobserved.')
        for key in ['start','stop','mark','export']:assert p.locator('#'+key).is_disabled()
        assert p.locator('input:checked').count()==0
        assert p.locator('li').count()==0
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
        assert p.evaluate('localStorage.length+sessionStorage.length')==0
        assert not errors and not network and not files,(errors,network,files)
        print('PASS blank offline form',width,height)
        context.close()
    browser.close()
