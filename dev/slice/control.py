"""Restore Stage 12 to a new directory. Fail on any mismatch without changing the workspace."""
from pathlib import Path
from zipfile import ZipFile
import hashlib,json,tempfile
HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]
def restore():
    manifest=json.loads((HERE/'stage12.json').read_bytes())
    base=ROOT/'tmp/slice'
    base.mkdir(exist_ok=True)
    out=Path(tempfile.mkdtemp(dir=base,prefix='stage12-'))
    game=out/'game'
    with ZipFile(HERE/'pre-slice.zip') as z:
        for k,h in manifest['files'].items():
            dst=(game/k).resolve()
            assert dst.is_relative_to(game)
            data=z.read(k) if k in z.namelist() else (ROOT/k).read_bytes()
            assert hashlib.sha256(data).hexdigest()==h,k
            dst.parent.mkdir(parents=True,exist_ok=True)
            dst.write_bytes(data)
        (out/'production-stage12.md').write_bytes(z.read('docs/production.md'))
    print('Verified Stage 12',manifest['id'],game)
    return game
if __name__=='__main__':restore()
