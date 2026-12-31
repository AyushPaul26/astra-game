"""Build a separate PC archive and run its extracted index offline. Never overwrite the control."""
from before import *
from show import copy_source,open_page
import re
out=Path(tempfile.mkdtemp(prefix='package-',dir=BASE))
print(out,flush=True)
with tempfile.TemporaryDirectory(dir=BASE) as folder:
    staged=Path(folder)/'files'
    manifest=copy_source(staged,False)
    dump(out/'source.json',manifest)
    zipfile_path=out/'Astra-PC-Stage-11.zip'
    with zipfile.ZipFile(zipfile_path,'x',zipfile.ZIP_DEFLATED,compresslevel=6) as z:
        for name in manifest['files']:
            if not (name.startswith(('engine/','assets/','output/pdf/')) or name in ('index.html','style.css')):continue
            if name.endswith('.md'):continue
            z.write(staged/name,'ASTRA/'+name)
        readme=(ROOT/'README.md').read_text(encoding='utf8')
        text=readme.split('Developer previews')[0].replace('[index.html](index.html)','index.html')
        text=re.sub(r'\[strait-audio.py\]\(.+?\)','the project’s local sound generator',text)
        z.writestr('ASTRA/Start here.txt',('Extract this folder before playing.\r\n\r\n'+text+
           '\nThree.js and its loader tools are distributed under the MIT license in engine/vendor/THREE-LICENSE.txt.').encode('utf8'))
    with zipfile.ZipFile(zipfile_path) as z:
        check(z.testzip() is None,'CRC')
        files=z.namelist()
        check(not any(n.endswith(('.mp4','.blend','.py','.zip')) for n in files),'production files')
        z.extractall(Path(folder)/'test')
    game=Path(folder)/'test/ASTRA'
    entry=(game/'index.html').as_uri()
    result=dict(archive=zipfile_path.name,sha256=hashlib.sha256(zipfile_path.read_bytes()).hexdigest(),
                size=zipfile_path.stat().st_size,files=len(files),source=manifest['id'])
    with sync_playwright() as pw,pw.chromium.launch(headless=True,args=GPU_ARGS) as b:
        for case in ['fresh','chapter','developer']:
            ctx,p,log=open_page(b)
            p.set_default_timeout(65000)
            if case!='fresh':
                p.add_init_script("""localStorage.setItem('astra-story-01',JSON.stringify({cursor:'arrival'}));
                  localStorage.setItem('astra-settings-01',JSON.stringify({sound:false,quality:'low'}));""")
            p.add_init_script("""document.addEventListener('DOMContentLoaded',()=>{
              const proto=AstraArena.prototype,enter=proto.enter;
              proto.enter=function(...args){const r=enter.apply(this,args);window.live=this;return r;};
            });""")
            p.goto(entry+('?dev=1' if case=='developer' else ''))
            p.keyboard.press('Enter')
            if case=='fresh':
                p.locator('#cinematic').wait_for()
                for i in range(5):p.keyboard.press('Enter')
                p.wait_for_function('window.live?.active')
                check(p.evaluate('live.node.task')=='rope','start')
            else:
                p.wait_for_function('!!window.live?.port')
            p.wait_for_function('live.time>.16')
            if case!='developer':
                p.keyboard.down('w')
                start=p.evaluate('live.player.pos.z')
                p.wait_for_function('z=>live.player.pos.z<z-.32',arg=start)
                p.keyboard.up('w')
                p.keyboard.down(']')
                p.wait_for_function('Math.abs(live.yaw)>.06')
                p.keyboard.up(']')
                p.keyboard.press('Escape')
                p.wait_for_function('live.paused')
                p.keyboard.press('Enter')
                p.wait_for_function('!live.paused')
                check(p.evaluate("!document.querySelector('#strike-time')"),'production overlay')
            else:
                p.keyboard.press('g')
                p.wait_for_function('live.world.overlay?.visible')
            row=p.evaluate("""()=>({z:live.player.pos.z,time:live.time,cursor:JSON.parse(localStorage.getItem('astra-story-01')).cursor,
              yaw:live.yaw,keys:[...live.keys],overlay:!!live.world.overlay?.visible,paused:live.paused})""")
            result[case]=dict(state=row,log=log)
            dump(out/'package.json',result)
            print(case,row,log,flush=True)
            check(not any(log.values()),str(log))
            ctx.close()
    print('PASS archive',result['size'],result['sha256'],flush=True)
