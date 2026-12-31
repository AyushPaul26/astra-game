"""Smoke test the offline comparison and the rig viewer controls after report.py."""
import sys, json
from pathlib import Path
sys.dont_write_bytecode=True
here=Path(__file__).resolve().parent
sys.path.insert(0,str(here.parent/'characters'))
from check import sync_playwright, GPU_ARGS, open_page
base=Path(sys.argv[1]).resolve()
assert base.is_relative_to(here.parents[1]/'tmp/action-runs')
with sync_playwright() as pw,pw.chromium.launch(headless=True,args=GPU_ARGS) as browser:
 ctx,page,log=open_page(browser,900)
 page.goto((base/'review.html').as_uri())
 times=[]
 for b in page.locator('[data-case]').all():
  b.click()
  v=page.locator('video')
  t=v.evaluate("""async video=>{try{await video.play();await new Promise(r=>setTimeout(r,380));video.pause();return [video.videoWidth,video.currentTime,video.duration]}catch(e){return String(e)}}""")
  print(t,flush=True);times.append(t)
  if len(times)==1:page.screenshot(path=base/'sheet.png')
 for b in page.locator('[data-frame]').all():
  b.click()
  page.wait_for_function('Array.from(document.images).every(i=>i.complete && i.naturalWidth===1280)')
 print(log,flush=True)
 (base/'playback.json').write_text(json.dumps(dict(times=times,log=log),indent=2))
 assert not any(log.values()) and len(times)==4 and all(t[0]==1280 and t[1]>0 for t in times),times
 ctx.close()
 c,p,log=open_page(browser,840)
 p.goto((here/'viewer.html').as_uri())
 p.wait_for_function("window.studio?.ready",timeout=40000)
 p.locator("#play").click();p.locator("#clip").select_option(label="walk")
 p.locator("#view").select_option(label="Side")
 p.locator("#rig").check()
 p.locator("#rate").select_option(".125")
 def t():return float(p.locator("#time").inner_text().split()[0])
 assert t()==0.
 p.locator('#next').click();t1=t()
 assert abs(t1-1/60)<.001
 p.locator('#play').click();p.wait_for_function("parseFloat(document.querySelector('#time').textContent)>.05")
 p.locator('#play').click();t2=t()
 p.screenshot(path=base/'view-controls.png')
 p.locator("#prev").click();t3=t()
 assert abs(t2-t3-1/60)<.001
 p.locator('#plants').uncheck();p.locator('#trails').uncheck()
 assert not any(log.values()),log
 report=dict(step=t1,paused=t2,previous=t3,speed=p.locator('#rate').input_value(),log=log)
 print(report)
 (base/'controls.json').write_text(json.dumps(report,indent=2))
 c.close()
