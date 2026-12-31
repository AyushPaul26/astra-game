"""Verify captures and write a compact account of costs, placement and export fidelity."""
import sys,json,hashlib,zipfile
from pathlib import Path
from PIL import Image,ImageChops
ROOT=Path(__file__).resolve().parents[2]
D=Path(sys.argv[1])
def read(name):return json.loads((D/(name+'.json')).read_bytes())
def sha(file):return hashlib.sha256(file.read_bytes()).hexdigest()
prior=json.loads((ROOT/'dev/rig/evidence/source.json').read_bytes())
current=read('source')
for key,h in current['files'].items():
    assert sha(ROOT/key)==h,key
assert not any(k.startswith(('art/','dev/','tmp/','docs/')) for k in current['files'])
archive=ROOT/'dev/characters/pre-characters.zip'
changed=[k for k,v in prior['files'].items() if current['files'][k]!=v]
with zipfile.ZipFile(archive) as z:
    assert set(changed)<=set(z.namelist())
    for k in z.namelist():assert hashlib.sha256(z.read(k)).hexdigest()==prior['files'][k]
result=dict(current=current['id'],previous=prior['id'],changed=changed,new=sorted(set(current['files'])-set(prior['files'])),
            sourceBlend=sha(ROOT/'art/source/strait/Strait.blend'),backup=sha(archive))
control=json.loads((ROOT/'dev/baseline/control.json').read_bytes())
assert sha(ROOT/control['archive'])==control['archiveSha256']
result['originalArchiveUnchanged']=True
if (D/'clip.json').exists():
    clip=read('clip')
    assert [clip['width'],clip['height'],int(clip['nb_frames'])]==[1280,720,120]
    result['film']=sha(D/'gate.mp4')
def change(a,b):
    return sum(ImageChops.difference(Image.open(D/a).convert('RGB'),Image.open(D/b).convert('RGB')).convert('L').histogram()[12:])
result['differencePixels']={str(level):change('front-%d.png'%level,'overhead-%d.png'%level) for level in (0,1)}
assert min(result['differencePixels'].values())>5000
for case in ['medium','reduced','before','attack','lamp','grey','live','review','missing','bad']:
    test=read(case)
    assert not test['log']['pageerror'] and not test['log']['external']
    if case not in ('missing','bad'):assert not any(test['log'].values())
    if case in ['live','review','missing','bad']:continue
    assert test['internal']==[1280,720]
    stats={k:test[k] for k in ['hp','actors','shots','gripError']}
    if case!='before':
        samples=[s['cloak'] for s in test['samples'] if s['cloak'] and s['cloak']['n']]
        stats.update(cloakSamples=sum(p['n'] for p in samples),minClearance=min(p['min'] for p in samples),inside=sum(p['inside'] for p in samples))
        assert stats['inside']==0 and stats['gripError']<1e-5
    if case in ['medium','reduced','before']:
        g=test['geometry']
        stats['skinnedGeoBytes']=g['arun']['geometryBytes']+g['shell']['geometryBytes']*(2 if case=='before' else 1)
        stats['bodyDraws']=g['arun']['calls']+g['shell']['calls']*2
        stats['frame']=g['memory']
        assert all(test[k]==read('before')[k] for k in ('hp','actors','stats','events','pos'))
    result[case]=stats
print(json.dumps(result,indent=2))
