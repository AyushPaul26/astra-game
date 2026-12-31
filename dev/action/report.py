"""Build an offline review next to the captures. Reads only measured values."""
from pathlib import Path
import hashlib, json, sys, zipfile

here=Path(__file__).resolve().parent
game=here.parents[1]
out=Path(sys.argv[1]).resolve()
assert out.is_relative_to(game/'tmp/action-runs')
read=lambda path:json.loads(path.read_bytes())
get=lambda name:read(out/(name+'.json'))
sha=lambda file:hashlib.sha256(file.read_bytes()).hexdigest()
src=get('source')
prev=read(here.parent/'characters/evidence/source.json')
checks=read(here/'evidence/checks.json')
assert all(sha(game/f)==h for f,h in src['files'].items())
with zipfile.ZipFile(here/'pre-action.zip') as z:
    assert all(hashlib.sha256(z.read(f)).hexdigest()==prev['files'][f] for f in z.namelist())
names=['combo','steps','flat','bow']
titles=['Three light cuts','Hurry to the steps','Plant and pivot','Draw and release']
sub=get('subframe')
boot=sub['boot']
assert boot['vertices']==4 and boot['samples']>60 and max(boot['drift'],boot['floorError'])<.03
summary=dict(current=src['id'],previous=prev['id'],backup=sha(here/'pre-action.zip'),
    scene=sha(game/'art/source/motion/Arun-keys.blend'),
    changed=[f for f in prev['files'] if prev['files'][f]!=src['files'][f]],
    added=sorted(set(src['files'])-set(prev['files'])),captures={})
files=['review.html']
for name in names:
    data=get(name)
    assert not any(data['log'].values()) and data['frames']==int(data['stream']['nb_frames'])
    filename=name+'.mp4'
    summary['captures'][name]=dict(stream=data['stream'],sha256=sha(out/filename))
    files.append(filename)
assert get('combo')['hits']==get('native')['hits']==get('reduced')['hits']
assert get('before')['hits']==get('off')['hits']==get('missing')['hits']
assert all(r['matchedTicks']==r['ticks']
    for rows in checks['runs'].values() for r in rows.values())
assert all(set(checks['clips'])=={s[1] for rows in checks['runs'].values() for s in rows[fps]['states']}
    for fps in ['30','60','120'])
for name in checks['runs']:
    record=get(name)
    assert record['motion'] and not any(record['log'].values()) and not record['outsideTick'],name
summary['coverage']={'traces':len(checks['runs']),'reached':len(checks['clips']),
    'webglActions':sorted({s[1] for name in checks['runs'] for s in get(name)['states']})}
flat=checks['runs']['flat']
impact=', '.join(str(h['tick']) for h in get('combo')['hits'])
captions=[
    'W to approach, F to lock, then three J presses. Contact ticks '+impact+'. The same suit went from 48 HP to 26, then 4, then zero.',
    'Movement inputs from the boat to the gangway, across the turn and up the three treads. First supported sole heights in metres were '+
        ', '.join(str(s[3]) for s in get('steps')['steps'])+'.',
    'Hold Z to walk. Turn right, reverse, turn back and brake. Separate 120 Hz verification measured '+format(boot['drift']*1000,'.2f')+' mm maximum heel or toe drift.',
    'Hold L from tick 10 to 34. The arrow left at tick '+str(get('bow')['shots'][0][0])+' and dealt 27 damage at tick '+str(get('bow')['hits'][0]['tick'])+'.']
buttons=''.join(f'<button data-case="{i}" aria-pressed="false">{title}</button>' for i,title in enumerate(titles))
frames=[24,134,144,168,194,224]
for frame in frames:
    files.extend(f'{name}-{frame}.png' for name in ['before','combo'])
stillbuttons=''.join(f'<button data-frame="{f}" aria-pressed="false">{f}</button>' for f in frames)
page='''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>ASTRA · Chapter I · Motion review</title>
<style>
*{box-sizing:border-box}body{margin:auto;background:#0c141b;color:#f2e9db;max-width:1080px;font:16px/1.55 system-ui,sans-serif;padding:40px 4% 80px}
h1,h2{font:normal clamp(28px,4vw,45px) Georgia,serif;margin:6px 0 14px}h2{font-size:28px;margin-top:40px}p{color:#c3d2da}
small,figcaption{font-size:12px;letter-spacing:.16em;text-transform:uppercase;color:#f1be76}video,figure img{width:100%;display:block;background:black}
nav{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0 16px}
button{font:inherit;cursor:pointer;color:inherit;background:#1b2b36;padding:7px 12px;border-radius:5px;border:1px solid #41525b}button:hover{border-color:#f0b577}
button[aria-pressed=true]{background:#eab87b;color:#092333}article{display:grid;grid-template-columns:1fr 1fr;gap:12px}figure{margin:0}figcaption{margin-bottom:9px}
@media(max-width:720px){article{grid-template-columns:1fr}}#caption{min-height:3em}a{color:#8ae7d4}
</style>
<small>ASTRA &nbsp; / &nbsp; Chapter I &nbsp; / &nbsp; Motion studies</small>
<h1>The Bell of Two Shores</h1>
<p>In-game captures with the medium proxy rig and Standard controls. Silent, 1280 × 720 at 30 fps. Each video frame advances two fixed simulation ticks. Playback is real time, including combat hit stop. Capture speed does not measure GPU performance.</p>
<nav aria-label="Choose footage">'''+buttons+'''</nav>
<video id="player" controls playsinline preload="auto" poster="combo-134.png"></video>
<p id="caption"></p>
<h2>Same input, same tick</h2>
<p>Select a completed tick to compare the procedural control with the keyframe study. Hits and enemy positions can diverge after the first cut. Open an image at its original size for a closer look.</p>
<nav aria-label="Completed tick">'''+stillbuttons+'''</nav>
<article><figure><figcaption>Stage 06 · Procedural</figcaption><a><img alt="Previous gate fight"></a></figure>
<figure><figcaption>Stage 07 · Keyframes</figcaption><a><img alt="Current gate fight"></a></figure></article>
<h2>What the checks measured</h2>
<p>'''+str(len(checks['runs']))+''' input sequences matched across 30, 60 and 120 Hz in the original-rig simulation. Peak drift of the sole reference at 120 Hz was '''+format(flat['120']['flatDisplay']['drift']*1000,'.2f')+''' mm. The separate medium-rig check measured '''+str(boot['samples'])+''' heel and toe samples over '''+str(sub['flatDisplay']['intervals'])+''' planted intervals, with '''+format(boot['drift']*1000,'.2f')+''' mm maximum drift against a 30 mm goal.</p>
<p>These studies test the animation and contact system. Final character and animation review is open. The step course is the optional Chapter I greybox. The combat footage uses the existing court.</p>
<script>
const files='''+json.dumps(names)+''', captions='''+json.dumps(captions)+''';
const player=document.querySelector('video');
for(const b of document.querySelectorAll('[data-case]'))b.onclick=()=>{
  for(const o of document.querySelectorAll('[data-case]'))o.setAttribute('aria-pressed',o===b);
  const i=Number(b.dataset.case);player.pause();player.src=files[i]+'.mp4';
  if(i!==0)player.removeAttribute('poster');document.querySelector('#caption').textContent=captions[i];
};
for(const b of document.querySelectorAll('[data-frame]'))b.onclick=()=>{
  for(const o of document.querySelectorAll('[data-frame]'))o.setAttribute('aria-pressed',o===b);
  document.querySelectorAll('figure a').forEach((link,i)=>{
    link.href=(i?'combo':'before')+'-'+b.dataset.frame+'.png';link.firstElementChild.src=link.href;
  });
};
document.querySelector('[data-case]').click();document.querySelector('[data-frame="144"]').click();
</script></html>'''
(out/'review.html').write_text(page,encoding='utf8')
(out/'verification.json').write_text(json.dumps(summary,indent=2)+'\n')
with zipfile.ZipFile(out/'Astra-motion-review.zip','w') as z:
    for name in files+['verification.json']:
        z.write(out/name,name)
print('Verified',src['count'],'shipping files.',out/'review.html')
