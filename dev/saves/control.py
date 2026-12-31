"""Reconstruct the pre-save-service runtime in a fresh directory, verifying every file."""
from hashlib import sha256
import json, tempfile
from pathlib import Path
from zipfile import ZipFile

HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]

def restore():
    base=ROOT/'tmp/saves'
    base.mkdir(parents=True,exist_ok=True)
    out=Path(tempfile.mkdtemp(dir=base,prefix='stage13-'))
    game=out/'game'
    with ZipFile(HERE/'pre-saves.zip') as archive:
        manifest=json.loads(archive.read('source.json'))
        assert len(manifest['files'])==manifest['count']==129
        for name,digest in manifest['files'].items():
            target=(game/name).resolve()
            if not target.is_relative_to(game):
                raise ValueError(name)
            content=archive.read(name) if name in archive.namelist() else (ROOT/name).read_bytes()
            # Later art and room edits have their own original-file archive.
            for snapshot in ('dev/market/pre-market.zip','dev/hall/pre-hall.zip','dev/tide/pre-tide.zip'):
                if sha256(content).hexdigest()==digest:break
                if (ROOT/snapshot).exists():
                    with ZipFile(ROOT/snapshot) as previous:
                        if name in previous.namelist():content=previous.read(name)
            if sha256(content).hexdigest()!=digest:
                raise ValueError('Stage 13 bytes changed for '+name)
            target.parent.mkdir(parents=True,exist_ok=True)
            target.write_bytes(content)
        (out/'production-stage13.md').write_bytes(archive.read('docs/production.md'))
        (out/'source.json').write_bytes(archive.read('source.json'))
    print('Verified Stage 13',manifest['id'],game)
    return game

if __name__=='__main__':restore()
