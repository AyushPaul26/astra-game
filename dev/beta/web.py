"""Host the exact package at / and /releases/astra/ with no remote services."""
from pathlib import Path
import sys,json,traceback,shutil,os
from localweb import serve,prefix,check,ambient,isolated,console_error
from graphics import setup,db,option,sync_playwright,args
def scenario(b,base,out,kind,row):
    url=base+prefix[1:]
    ctx=b.new_context(viewport={'width':1280,'height':720},accept_downloads=True)
    row['environment']=[];isolated(ctx,base,row['environment'])
    p=ctx.new_page();p.set_default_timeout(20000)
    errors=row['errors']=[];failed=row['failed']=[];external=row['external']=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('console',lambda m:errors.append(m.text[:220]) if console_error(m) else None)
    p.on('requestfailed',lambda q:failed.append([q.url,q.failure]) if not ambient(q.url) else None)
    p.on('response',lambda r:failed.append([r.url,r.status]) if r.status>=400 else None)
    p.on('request',lambda q:external.append(q.url) if q.url.startswith('http') and not q.url.startswith(base) and not ambient(q.url) else None)
    try:
        if kind=='fresh':
            setup(p)
            p.goto(base);assert not p.locator('#boot').count()
            assert not (db(p) or {}).get('campaign')
            p.click('.fullscreen');p.wait_for_function('!!document.fullscreenElement')
            p.click('.fullscreen');p.wait_for_function('!document.fullscreenElement')
            p.click('[data-open=settings]')
            p.select_option('[data-option=quality]','performance')
            p.locator('[data-option=motion]').check()
            p.select_option('[data-option=fps]','30')
            p.locator('[data-option=sound]').uncheck()
            option(p,'Done').click()
            p.click('#play');p.click('#skip')
            p.wait_for_function('window.a?.active')
            saved=db(p)
            assert saved['campaign']['cursor']=='moor' and saved['settings']['motion']
            p.set_viewport_size(dict(width=1440,height=810))
            p.wait_for_function("a.world.renderer.domElement.width===864")
            row['gpu']=p.evaluate("""()=>{const gl=a.world.renderer.getContext();return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)}""")
            row['cadence']=p.evaluate("""async()=>{
              let renders=0,steps=0,frames=0;
              for(const key of ['present','simulate']){
                const orig=a[key];a[key]=function(...args){if(key==='present')renders++;else steps++;return orig.apply(this,args)}
              }
              const start=performance.now();
              while(performance.now()-start<2400){await new Promise(requestAnimationFrame);frames++}
              return {renders,steps,frames,elapsed:performance.now()-start}
            }""")
            assert row['cadence']['steps']>row['cadence']['renders']*1.4,row['cadence']
            p.screenshot(path=out/'moor.png')
            p.reload()
            row['continue']=p.locator('#play').text_content()
            assert db(p)==saved and 'Continue' in row['continue'],[k for k in saved if saved[k]!=db(p)[k]]
            p.click('[data-open=saves]')
            with p.expect_download() as f:option(p,'Export save').click()
            save=f.value.path()
            p.goto(url+'?dev=1');p.click('[data-open=settings]')
            assert not p.locator('#strike-time').count() and not p.locator('[data-option=rigTest]').count()
            p.select_option('[data-option=quality]','native');option(p,'Done').click()
            p.click('[data-open=saves]')
            with p.expect_file_chooser() as f:option(p,'Import save').click()
            f.value.set_files(save)
            p.locator('dialog[open] input[type=checkbox]').check()
            with p.expect_navigation():option(p,'Replace campaign').click()
            assert db(p)==saved
            p.click('#play');p.wait_for_function('window.a?.active')
            assert db(p)['campaign']['cursor']=='moor'
            row['actions']='fullscreen, Play, skip, Moor, resize, 30 cap, refresh, export, subdirectory, change graphics, import with settings, Continue'
        elif kind=='iframe':
            p.goto(base+'frame.html')
            frame=p.frames[1]
            frame.click('.fullscreen');frame.wait_for_function('!!document.fullscreenElement')
            frame.click('.fullscreen');frame.wait_for_function('!document.fullscreenElement')
            frame.click('#play');assert db(frame)['campaign']['cursor']=='opening'
        elif kind=='storage':
            p.add_init_script("Object.defineProperty(window,'localStorage',{get(){throw new DOMException('Unavailable','SecurityError')}})")
            p.goto(url);p.click('#play')
            p.locator('#save-warning').wait_for()
            row['notice']=p.locator('#save-warning').inner_text()
        elif kind=='webgl':
            p.add_init_script("""const get=HTMLCanvasElement.prototype.getContext;
              HTMLCanvasElement.prototype.getContext=function(id,...args){return id.includes('webgl')?null:get.call(this,id,...args)}""")
            p.goto(url);p.click('#play');p.click('#skip')
            p.locator('dialog[data-page=error]').wait_for()
            row['notice']=p.locator('dialog').inner_text()
            option(p,'Main menu').click();assert p.locator('#play').is_visible()
            assert all('webgl' in s.lower() for s in errors),errors
        elif kind=='missing':
            setup(p,'oniFight',{'quality':'performance'})
            p.route('**/engine/surface-data.js',lambda req:req.fulfill(status=404,body='missing',content_type='text/javascript'))
            p.goto(url);p.click('#play');p.wait_for_function('window.a?.active')
            row['notice']=p.locator('#toast').inner_text()
            assert p.evaluate('!AstraMaterials.stone') and db(p)['campaign']['cursor']=='oniFight'
            p.unroute('**/engine/surface-data.js')
            p.reload();assert db(p)['campaign']['cursor']=='oniFight'
            assert p.evaluate('!!AstraMaterials.stone')
            asset='engine/'+('app.js' if kind=='startup' else 'surface-data.js')
            assert [url+asset,404] in failed and all(u==url+asset and code in (404,'net::ERR_ABORTED') for u,code in failed)
            assert all('404' in s for s in errors)
        elif kind=='startup':
            p.route('**/engine/app.js',lambda req:req.fulfill(status=404,body='missing',content_type='text/javascript'))
            p.goto(url);p.locator('#boot.failed').wait_for();p.unroute('**/engine/app.js')
            p.click('#boot button');p.wait_for_selector('#boot',state='detached')
            asset='engine/'+('app.js' if kind=='startup' else 'surface-data.js')
            assert [url+asset,404] in failed and all(u==url+asset and code in (404,'net::ERR_ABORTED') for u,code in failed)
            assert all('404' in s for s in errors)
        assert not external
        if kind not in ('missing','startup'):assert not failed,failed
        if kind not in ('missing','startup','webgl'):assert not errors,errors
        row['pass']=True
    except Exception:
        row['exception']=traceback.format_exc()[-1000:]
        print(row['exception'][-550:],str(errors)[:230],str(failed)[:130],flush=True)
        try:p.screenshot(path=out/(kind+'-failure.jpg'))
        except Exception:pass
    finally:ctx.close()
def main(game,out,receipt,channels):
    out.mkdir(parents=True)
    data={'cases':[],'unavailable':[]}
    with serve(game) as (base,missing),sync_playwright() as pw:
        data.update(check(game,base,receipt));data['unexpected404']=missing
        for channel in channels:
            if channel=='firefox':
                if not Path(pw.firefox.executable_path).exists():
                    data['unavailable'].append('firefox');continue
                b=pw.firefox.launch(headless=True)
            else:b=pw.chromium.launch(channel=channel,headless=True,args=args)
            folder=out/channel;folder.mkdir()
            for kind in ('fresh','iframe','storage','webgl','missing','startup'):
                row=dict(channel=channel,version=b.version,case=kind)
                data['cases'].append(row)
                scenario(b,base,folder,kind,row)
                print(channel,kind,bool(row.get('pass')),flush=True)
                (out/'report.json').write_text(json.dumps(data,indent=1))
            b.close()
    (out/'report.json').write_text(json.dumps(data,indent=1))
    print('HTTP',data['requests'],'missing',missing)
    return bool(missing) or any(not r.get('pass') for r in data['cases'])
if __name__=='__main__':sys.exit(main(*map(Path,sys.argv[1:4]),sys.argv[4:] or ['chrome','msedge','firefox']))
