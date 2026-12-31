"""Build the local evidence index for one package and three live.py output directories."""
from pathlib import Path
import json,sys,os
from html import escape
from urllib.parse import quote
out=Path(sys.argv[1]).resolve()
clips=[Path(f).resolve() for f in sys.argv[2:]]
info=json.loads((out/'package.json').read_bytes())
assert len(clips)==3 and len(info['routes'])==9 and info['before']==info['after']
assert len(json.loads((out/'decisions.json').read_bytes()))==6
def link(f):return quote(Path(os.path.relpath(f,out)).as_posix())
def gallery(items):
    return '<div class="grid">'+''.join(f'<a href="{file}.jpg"><img loading="lazy" src="{file}.jpg" alt="{escape(caption)}">{escape(caption)}</a>' for file,caption in items)+'</div>'
def clip(i):
    path=clips[i]/(['tide','summit','ending'][i]+'.webm')
    assert path.is_file()
    record=json.loads((path.parent/'events.json').read_bytes())
    assert not record['errors']
    return f'<video controls preload="metadata" playsinline src="{link(path)}"></video><p>{record["events"][-1]["seconds"]:.1f} seconds · <a href="{link(path.parent/"events.json")}">View input log</a></p>'
def scene(id,heading,desc,index,items):
    return f'<section id="{id}"><h2>{heading}</h2><p>{desc}</p>{clip(index)}{gallery(items)}</section>'
def choice(row):
    flags=row['flags']
    return '<tr>'+''.join('<td>'+escape(label)+'</td>' for label in [
      'Both crews' if flags['crews'] else 'Tower',
      'Public' if flags['testimony'] else 'Signed',
      row['mode'].title(),row['scene'].title(),row['gear']['oathArrow'].title()])+'</tr>'
s="""<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>ASTRA · The last crossing</title>
<style>
*{box-sizing:border-box}body{margin:auto;width:min(1060px,92%);background:#0c161e;color:#ede8dc;font:17px/1.55 system-ui;padding:44px 0 100px}
h1,h2{font:normal clamp(36px,5vw,64px)/1.1 Georgia;margin:.28em 0}h2{font-size:clamp(26px,4vw,42px)}
b,a{color:#f5c78b}a{text-underline-offset:.23em}b{letter-spacing:.2em;font-size:13px}p{max-width:76ch;color:#c5ccd0}
nav{display:flex;gap:1.3em;flex-wrap:wrap}section{margin:44px 0;padding-top:24px;border-top:1px solid #455059}
img,video{display:block;width:100%;aspect-ratio:16/9;background:#04080b;margin:.65em 0}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(320px,100%),1fr));gap:16px}.grid a{text-decoration:none;font-size:15px}
video{max-height:72vh}table{width:100%;border-collapse:collapse;font-size:clamp(11px,2.2vw,16px)}
th,td{padding:.48em .2em;border-bottom:1px solid #36414a;text-align:left}a:hover{color:white}
</style><body><b>ASTRA &nbsp; / &nbsp; 18 &nbsp; / &nbsp; LOCAL REVIEW</b><h1>The last crossing</h1>
<p>Three continuous, muted gameplay recordings. An automated keyboard and mouse driver used the browser’s normal clock. Each recording begins from its own checkpoint. The stills also include selected frames from fixed-step input tests. Character rigs and voices are temporary.</p>
<nav><a href="chapter/index.html">Start Chapter V in a separate tab save</a><a href="#tide">Chapter V</a><a href="#summit">Chapter VI</a><a href="#ends">Endings</a><a href="#proof">Checks</a></nav>
"""
s+=scene('tide','V &nbsp; One Seat Left','From the falling tide to the split striker. Arun offers his place. Mira decides when her name goes on the roll.',0,[
 ('tidalSteps-29','The exposed stairs'),('exchange-1','Mira answers Arun'),('astra-65','The last entry'),('astra-216','Nao opens the striker')])
s+=scene('summit','VI &nbsp; The Second Stroke','The stills include the stair defense. The recording begins at the ferry fight. Watch for two jumps and Bell Resonance on the third wave, then Mira’s three calls and the answer in bronze.',1,[
 ('stairs-56','First wave on the stairs'),('stairs-766','Nao and the roll'),('oniFight-137','The first wave from the club'),('oniFight-197','Drawing on the exposed iron'),('flame-128','Mira shields the lamp'),('lowerBow-1','Emi’s aunt keeps the shell')])
s+='<section><h2>At Arun’s shoulder</h2><p>Stage 17 and Stage 18, the same camera at tick 98. Balanced at 1280 × 720 with 1024 × 576 internal pixels. These frames do not measure performance.</p>'
s+=gallery([('before','17 · Earlier terrace'),('after','18 · Ferry lines and the bell')])+'</section>'
s+=scene('ends','Three answers','The recording follows Shared through the credits. Select any still below to inspect a branch at full size. These views reveal the endings.',2,[
 ('shared-3','Shared · Both crews answer'),('shared-7','Mira boards'),('shared-9','One year later'),
 ('keeper-1','Keeper · The bronze line'),('keeper-6','Mira chooses the crossing'),('keeper-9','A seat for Arun'),
 ('silence-2','Silence · The bell splits'),('silence-5','Mira takes the oar'),('silence-9','The bowl goes to a child')])
s+='<section id="proof"><h2>Decisions and reloads</h2><p>Each legal ending was opened again after the decision. The save was checked again after credits. Shared stayed locked in all three histories missing a condition.</p>'
s+='<table><tr><th>Harbor</th><th>Tomoe</th><th>Ending</th><th>Scene</th><th>Arrow</th></tr>'+''.join(choice(row) for row in info['routes'])+'</table>'
s+='<p><a href="decisions.json">Earlier choices</a> · <a href="route.json">Simulation results</a> · <a href="package.json">Build and browser results</a></p></section></body></html>'
(out/'review.html').write_text(s,encoding='utf8')
