"""Verify every control in the local viewer, then package only this run's evidence."""
import sys,zipfile,hashlib,json
sys.dont_write_bytecode=True
from preview import *

out=Path(sys.argv[1]).resolve()
check(out.parent==BASE.resolve(),'use tmp/coast-runs')
with sync_playwright() as pw,pw.chromium.launch(headless=True,args=GPU_ARGS) as b:
    ctx,p,log=open_page(b,900)
    p.goto((out/'review.html').as_uri())
    p.wait_for_function('document.querySelector("#base").naturalWidth===1920')
    p.screenshot(path=out/'sheet.png')
    tested=p.evaluate("""async()=>{
        const seen=[];
        async function scan(){
            const images=[...document.images].filter(o=>!o.hidden);
            for(const item of images){
              await item.decode();
              if(!item.naturalWidth)throw Error(item.src);
              seen.push(item.src.split('/').pop());
            }
        }
        for(const button of document.querySelectorAll('nav button')){
            button.click();
            if(!document.querySelector('video').hidden)break;
            const menu=document.querySelector('select');
            for(let i=0;i<Math.max(1,menu.options.length);i++){
                if(menu.options.length){menu.selectedIndex=i;menu.dispatchEvent(new Event('change'));}
                for(const opt of document.querySelectorAll('#options button')){
                    opt.click();await scan();
                    const split=document.querySelector('#compare');
                    if(!split.hidden){
                       split.click();await scan();
                       split.click();
                    }
                }
            }
        }
        return [...new Set(seen)];
    }""")
    p.locator('video').evaluate('v=>v.play()')
    p.wait_for_function("document.querySelector('video').ended || document.querySelector('video').error",timeout=65000)
    media=p.locator('video').evaluate("""v=>[v.videoWidth,v.videoHeight,v.currentTime,v.duration,
        v.error?.code??0,v.ended,v.getVideoPlaybackQuality().totalVideoFrames]""")
    # Chromium may abandon a file range while resolving MP4 metadata. Preserve
    # every request and check that this specific video decoded through the end.
    failures=[r for r in log['failed'] if r!=[(out/'Hurry.mp4').as_uri(),'net::ERR_ABORTED']]
    print(len(tested),'images',media,log,flush=True)
    check(len(tested)==82 and media[:6]==[1920,1080,20,20,0,True] and media[6]>0,'offline check')
    check(not failures and not any(val for k,val in log.items() if k!='failed'),'load failure')
    for f in log['failed']:f[0]='file:///…/Hurry.mp4'
    dump(out/'playback.json',dict(images=tested,media=media,log=log))
    ctx.close()
files=['review.html','Hurry.mp4']+sorted(f.name for f in out.glob('*.json'))+tested+['sunset-background.png','foes-background.png']
archive=out/'Astra-shore-review.zip'
with zipfile.ZipFile(archive,'w') as z:
    for name in files:
        z.write(out/name,name,compress_type=zipfile.ZIP_DEFLATED if name.endswith(('.json','.html')) else zipfile.ZIP_STORED)
with zipfile.ZipFile(archive) as z:
    check(z.testzip() is None and len(z.namelist())==len(set(files)),'bad archive')
    for name,value in json.loads((out/'metrics.json').read_text())['hashes'].items():
        check(hashlib.sha256(z.read(name)).hexdigest()==value,name)
print('PASS',archive,archive.stat().st_size,flush=True)
