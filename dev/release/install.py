"""Verify the release and unpack to a new local test tree."""
import hashlib,sys,json
from pathlib import Path
from zipfile import ZipFile
root=Path(__file__).resolve().parents[2]
def install(archive,out):
    out=out.resolve()
    game=out/'game'
    assert not game.exists(), f'Already installed at {game}. Use a fresh directory.'
    game.mkdir(parents=True)
    files={};diff=[]
    with ZipFile(archive) as z:
        assert z.testzip() is None
        for item in z.infolist():
            if item.is_dir():continue
            assert item.filename.startswith('ASTRA/')
            name=item.filename[6:]
            dst=(game/name).resolve()
            assert dst.is_relative_to(game) and name not in files
            data=z.read(item)
            dst.parent.mkdir(parents=True,exist_ok=True)
            with dst.open('xb') as f:f.write(data)
            files[name]=hashlib.sha256(dst.read_bytes()).hexdigest()
            if name=='Start here.txt':continue
            src=root/name
            if not src.exists() or src.read_bytes().replace(b"const development=new URLSearchParams(location.search).get('dev')==='1';",b'const development=false;')!=data:diff.append(name)
    assert 'index.html' in files
    record=dict(archive=archive.name,sha256=hashlib.sha256(archive.read_bytes()).hexdigest(),files=files,differences=diff)
    (out/'install.json').write_text(json.dumps(record,indent=2))
    print(game,record['sha256'],len(files),diff)
if __name__=='__main__':install(Path(sys.argv[1]),Path(sys.argv[2]))
