"""Check the delivered archive, all deployed resources and preserved originals."""
from pathlib import Path
import base64,io,re,hashlib,json,zipfile
from PIL import Image,ImageChops
root=Path(__file__).resolve().parents[2]
def sha(buf):return hashlib.sha256(buf).hexdigest()
def load(path):return json.loads(path.read_bytes())
def run():
    beta=root/'tmp/beta'
    receipt=load(root/'docs/beta/package.json')
    dist=root/'dist'
    archive=dist/receipt['archive'];site=dist/'astra-web'
    assert sha(archive.read_bytes())==receipt['sha256']
    assert {'astra-web','Astra-Web-Beta.zip'}<={x.name for x in dist.iterdir()}
    files=receipt['files']
    assert set(files)==set(load(root/'dev/beta/runtime.json'))
    assert {p.relative_to(site).as_posix() for p in site.rglob('*') if p.is_file()}==set(files)
    with zipfile.ZipFile(archive) as z:
        assert z.testzip() is None and len(z.namelist())==len(files)<=1000
        assert 'index.html' in z.namelist()
        assert all((site/name).read_bytes()==z.read(name) and sha(z.read(name))==h for name,h in files.items())
    before=root/'dev/beta/pre-19a.zip'
    with zipfile.ZipFile(before) as z:
        hashes=json.loads(z.read('before.json'))
        assert all(sha(z.read(name))==h for name,h in hashes.items())
    stage18=sha((root/'Astra-PC-Stage-18.zip').read_bytes())
    assert stage18=='1816e97606da8245120f88abae4b0ab4c0fa0c14f102bd2bab2a928829b67bfe'
    audit=load(root/'tmp/release/patch3/assets.json')
    baseline=root/'tmp/release/patch3/game'
    assert all(sha((baseline/name).read_bytes())==h for name,h in audit['files'].items())
    assert all(audit['files'][k]==v for k,v in files.items() if k.startswith(('assets/','output/','engine/vendor/')) or k in ('engine/story.js','engine/surface-data.js','engine/vistas.js'))
    def read(name):return (site/name).read_text('utf8')
    def image(raw):
        with Image.open(io.BytesIO(raw)) as im:
            assert im.format=='WEBP'
            im.load()
            return [im.width,im.height]
    images={name:image((site/name).read_bytes()) for name in files if name.endswith('.webp')}
    for path in ['engine/vistas.js','engine/surface-data.js']:
        for i,v in enumerate(re.findall('data:image/webp;base64,([A-Za-z0-9+/=]+)',read(path))):
            images[path+'#'+str(i)]=image(base64.b64decode(v,validate=True))
    assert len(images)==audit['checks']['raster']['decoded']==108
    buf=read('assets/audio/strait.js').split('window.AstraFoley=',1)[1]
    bank=json.JSONDecoder().raw_decode(buf)[0]
    clips=bank['clips']
    audio=audit['checks']['audio']['clips']
    assert set(clips)==set(audio) and bank['rate']==16000
    for key,s in clips.items():assert sha(base64.b64decode(s,validate=True))==audio[key]['sha256']
    app=read('engine/app.js');actor=read('engine/actors.js')
    assert 'const development=false;' in app and 'preloadRig' not in app+actor
    assert 'GLTFLoader' not in actor and 'KeyG' not in app and 'KeyT' not in app
    assert not any(t in read(name).lower() for name in files if name.endswith(('.html','.css','.js')) for t in ['localhost','127.0.0.1','kaspersky-labs.com','file:///','c:/users/'])
    for k in ('tmp/beta/checksB/site','tmp/beta/edge-verify'):
        doc=load(root/k/'report.json')
        if k.endswith('/site'):assert doc['files'].keys()==files.keys()
        assert doc['package']==receipt['sha256'] and not doc['unexpected404'] and len(doc['cases'])==6
        assert all(c.get('pass') and not c['external'] for c in doc['cases'])
    with Image.open(beta/'checks/before/low.png') as a,Image.open(beta/'checksB/after/low.png') as b:
        rect=ImageChops.difference(a.convert('RGB'),b.convert('RGB')).getbbox()
    result=dict(stage18=stage18,backup=sha(before.read_bytes()),verified_backup_files=len(hashes),package=receipt['sha256'],
        images=images,pcm_clips=list(clips),before_after_gate_difference=rect,
        missing_artist_handoff=audit['missingHandoff'],web='verified',production='HOLD')
    (root/'docs/beta/integrity.json').write_text(json.dumps(result,indent=1))
    print('PASS',receipt['sha256'],len(images),'images',len(clips),'audio clips',len(hashes),'backup files')
if __name__=='__main__':run()
