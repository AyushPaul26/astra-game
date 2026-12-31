"""Distribute measurements without duplicating game assets, profiles or video."""
from report import E,BASE,HERE,read,write
from zipfile import ZipFile,ZIP_DEFLATED
import hashlib
dest=E/'raw-traces.zip'
names=read(E/'runs.json')
bundles={}
for name in names:
    d=BASE/name
    r=read(E/(name+'.json'))
    for key,res in r['samples'].items():
        f=d/(key+'.json.gz')
        assert hashlib.sha256(f.read_bytes()).hexdigest()==res['sha256']
    for f in d.iterdir():
        if f.name.endswith(('.json','.json.gz')):bundles[name+'/'+f.name]=f
lab=read(E/'lab.json')
for f in (BASE/lab['source']).iterdir():
    if f.name.endswith(('.json','.json.gz')):bundles['lab/'+f.name]=f
for series in ('shaft','startup','restore','views'):
    f=E/(series+'.json')
    bundles[series+'/result.json']=f
    d=BASE/read(f)['folder']
    for raw in d.iterdir():
        if raw.name.endswith(('.json','.json.gz')):bundles[series+'/'+raw.name]=raw
for f in [BASE/'later-census.json',HERE/'inputs.json',E/'machine.json',E/'runs.json']:
    bundles[f.name]=f
with ZipFile(dest,'w',ZIP_DEFLATED,compresslevel=6) as z:
    for name,f in sorted(bundles.items()):z.write(f,name)
with ZipFile(dest) as z:
    assert z.testzip() is None
    assert set(z.namelist())==set(bundles)
    for name,f in bundles.items():assert z.read(name)==f.read_bytes()
print(len(bundles),dest.stat().st_size,hashlib.sha256(dest.read_bytes()).hexdigest())
