"""Rebuild the pre-QA runnable development entry in a new directory. No in-place edits."""
from pathlib import Path
from zipfile import ZipFile
import hashlib,json,sys
from install import install,root
from tempfile import mkdtemp

digest=lambda b:hashlib.sha256(b).hexdigest()
def restore():
    folder=Path(mkdtemp(prefix='rollback-',dir=root/'tmp/release'))
    archive=root/'Astra-PC-Stage-18.zip'
    assert digest(archive.read_bytes())=='1816e97606da8245120f88abae4b0ab4c0fa0c14f102bd2bab2a928829b67bfe'
    install(archive,folder/'review')
    target=folder/'before'
    control=folder/'review/game'
    receipt=json.loads((folder/'review/install.json').read_bytes())
    copied={}
    with ZipFile(Path(__file__).with_name('pre-release.zip')) as z:
        assert z.testzip() is None
        originals=json.loads(z.read('hashes.json'))
        for k in sorted(set(originals)|set(receipt['files'])):
            if k=='Start here.txt':continue
            data=z.read(k) if k in originals else (control/k).read_bytes()
            assert digest(data)==originals.get(k,receipt['files'].get(k))
            path=(target/k).resolve()
            assert path.is_relative_to(target.resolve())
            path.parent.mkdir(exist_ok=True,parents=True)
            with path.open('xb') as f:f.write(data)
            assert path.read_bytes()==data
            copied[k]=digest(data)
    assert 'index.html' in copied and len(originals)==29
    (folder/'before.json').write_text(json.dumps(copied,indent=2))
    print('Rebuilt',target,len(copied),'files',len(originals),'snapshot hashes')
if __name__=='__main__':restore()
