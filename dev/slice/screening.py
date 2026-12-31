"""Build a private screening page. No copies or edits to the recordings."""
from pathlib import Path
from html import escape
from os.path import relpath
import json,sys

take,pair,review,hardware=[Path(arg).resolve() for arg in sys.argv[1:]]
root=take.parent
def link(path):return escape(Path(relpath(path,root)).as_posix())
def read(folder,key):return json.loads((folder/key).read_bytes())
movie=read(take,'record.json')
trace=read(hardware,'measurements.json')
info=read(root,'package.json')
assert movie['build']==trace['sha256']==info['sha256']
assert movie['end']['cursor']=='debt'
assert not movie['capture']['errors']
covers=sorted(take.glob('review-*/motion-0146.jpg'))
poster=f' poster="{link(covers[-1])}"' if covers else ''
clip='Hurry.mp4' if (take/'compositor.json').is_file() else 'Hurry.webm'
if (take/'arrival.jpg').is_file():poster=f' poster="{link(take)}/arrival.jpg"'
stops={'Hurry':'Aboard Hurry','collect':'Wick','bell':'First stroke','gate':'First wave','back start':'Backstep and orbit',
       'lethal':'Defeat','restored':'Retry','wall':'Blocked arrow','miss':'Missed cuff','pin retry':'Pin',
       'knock':'Two knocks','answer':'Scrape','water':'Channel'}
links=[]
for ms,area,t,key,d in movie['capture']['events']:
    if key not in stops or area!='port':continue
    sec=max(0,ms//1000-(2 if clip.endswith('mp4') else 4))
    links.append(f'<button data-time="{sec}"><b>{sec//60:02}:{sec%60:02}</b> {stops.pop(key)}</button>')
rows=''
for label,run in trace['runs'].items():
    f=run['full']
    values=[label,*f['ms'][:3],f['over33'],f['over50'],f['ms'][3]]
    rows+='<tr>'+''.join('<td>'+str(v)+'</td>' for v in values)+'</tr>'
def compare(view,description):
    return f'<figure><a href="{link(pair)}/pair-{view}.png"><img loading="lazy" src="{link(pair)}/pair-{view}.png" alt="{escape(description)}"></a><figcaption>{escape(description)}</figcaption></figure>'
def fix(page,what):
    return '<figure><div class="pair">'+''.join(f'<a href="{link(review)}/{m}-{page}.png"><img loading="lazy" src="{link(review)}/{m}-{page}.png" alt="{m}"></a>' for m in ['before','after'])+'</div><figcaption>'+escape(what)+'</figcaption></figure>'
html=f"""<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>ASTRA · The Empty Pier</title>
<style>
*{{box-sizing:border-box}}body{{max-width:1200px;margin:0 auto;background:#101619;color:#f2eee2;padding:3.5vw;font:17px/1.5 Segoe UI,sans-serif}}
h1,h2{{font:normal clamp(32px,4.5vw,62px)/1.08 Georgia,serif;margin:.42em 0}}h2{{font-size:clamp(26px,3.4vw,44px)}}
header,section{{margin:1.6em 0 2.4em}}section{{border-top:1px solid #475057;padding-top:1.2em}}
small{{letter-spacing:.17em;text-transform:uppercase;color:#ffb28c;font-size:13px;font-weight:600}}p{{max-width:78ch;color:#d0d6d9}}
a,b{{color:#ffd29e}}b{{font-variant-numeric:tabular-nums;margin-right:.45em}}
video,img{{display:block;width:100%;background:#070709}}video{{max-height:78vh}}nav{{margin:.9em 0;display:flex;flex-wrap:wrap;gap:.5em}}
button{{font:inherit;font-size:15px;background:#1b2529;border:1px solid #46535b;border-radius:5px;padding:.4em .7em;color:inherit;cursor:pointer}}
button:hover,button:focus-visible{{border-color:#ffd29e}}figure{{margin:1.5em 0}}figcaption{{font-size:16px;color:#b5c4cc;margin:.5em 0 1.5em}}
.pair{{display:grid;grid-template-columns:1fr 1fr;gap:2px}}table{{width:100%;font-variant-numeric:tabular-nums;border-collapse:collapse}}
td,th{{padding:.55em;text-align:right;border-bottom:1px solid #394349;white-space:nowrap}}td:first-child,th:first-child{{text-align:left}}.wrap{{overflow-x:auto}}
</style>
<header><small>ASTRA &nbsp; / &nbsp; The Bell of Two Shores</small><h1>The Empty Pier</h1>
<p>Chapter I review · Stage 13 · <strong>Revise before expanding</strong></p>
<p><a href="ASTRA/index.html">Open game</a> &nbsp; · &nbsp; <a href="{info['archive']}">PC archive</a> &nbsp; · &nbsp; <a href="../../../docs/production.md" id="log">Production record</a></p></header>
<small>01 &nbsp; / &nbsp; Continuous take</small>
<p>Standard · Native 1080p · Muted · Automated inputs from a fresh Play through the prologue and the gate. The first control point in Chapter I is aboard Hurry. The recording includes one defeat. Bookmarks are approximate.</p>
<video id="route" controls muted playsinline preload="metadata"{poster} src="{link(take)}/{clip}"></video>
<nav>{''.join(links)}</nav>
<section><small>02 &nbsp; / &nbsp; Gate comparison</small><h2>Stage 01 on the left, current on the right</h2>
<p>Both halves display at 1920 × 1080. Stage 01 rendered internally at 1580 × 889. Native renders at 1920 × 1080. Enlarge the stills to inspect them.</p>
<figure><video controls muted preload="metadata" src="{link(pair)}/pair-match.mp4"></video><figcaption><a href="{link(pair)}/pair-match.mp4">Matched shoulder</a> · Same lens and orientation. The diagnostic camera moves by the change in Arun’s position each tick.</figcaption></figure>
<figure><video controls muted preload="metadata" src="{link(pair)}/pair-current.mp4"></video><figcaption><a href="{link(pair)}/pair-current.mp4">Gameplay cameras</a> · Identical inputs. At 2.83 seconds the incoming swing crosses Arun and Nao. The runner on the right remains easier to see.</figcaption></figure>
{compare('world-lamp','Original eye and target in world space. The new route starts outside this frame.')}
{compare('world-gateFight','Original gate camera in world space. The new court is raised and farther along the route.')}
{compare('match-lamp','Matched shoulder at the lamp checkpoint. The bend and post now conceal the destination.')}
{compare('match-gateFight','Matched shoulder at the gate. The marked difference is the occupied foreground around the lamp.')}
</section>
<section><small>03 &nbsp; / &nbsp; Checkpoint retest</small><h2>Stage 12 on the left, repaired build on the right</h2>
{fix('death','The fatal swing deals reduced damage through a held guard. The old screen blamed the runner.')}
{fix('gateFight','The children are already through at the start of wave two.')}
{fix('twoKnocks','After the scrape, the objective changes to listening to Mira.')}
</section>
<section><small>04 &nbsp; / &nbsp; Separate hardware trace</small><h2>Native at 1920 × 1080</h2>
<p>RTX 3050 A Laptop GPU · Chromium {trace['version']} · D3D11. Intervals in milliseconds include restarts. The two count columns show intervals above each threshold.</p>
<div class="wrap"><table><thead><tr><th>Run</th><th>p50</th><th>p95</th><th>p99</th><th>&gt; 33.3</th><th>&gt; 50</th><th>Max</th></tr></thead><tbody>{rows}</tbody></table></div>
<p><a href="{link(hardware)}/measurements.json">Trace summary</a> · <a href="{link(take)}/record.json">Route log</a> · <a href="{link(review)}/ui.json">Retest log</a></p>
<p>No first-time play sessions observed. Completion, recall, comfort and voluntary replay remain open.</p></section>
<script>
const route=document.getElementById('route');
for(const b of document.querySelectorAll('button'))b.onclick=()=>{{route.currentTime=Number(b.dataset.time);route.play()}};
for(const v of document.querySelectorAll('video'))v.onplay=()=>{{for(const u of document.querySelectorAll('video'))if(u!==v)u.pause()}};
</script></html>"""
(root/'Review.html').write_text(html,encoding='utf8')
print(root/'Review.html')
