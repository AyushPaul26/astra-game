"""Isolate presentation raster cost on an otherwise unchanged QA extraction."""
from pathlib import Path
import shutil,sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'release'))
from pacing import measure
def build(source,dest):
    shutil.copytree(source,dest)
    with (dest/'game/style.css').open('a') as f:
        f.write("""
/* isolated raster trial */
#object-cue,#object-cue::after,#lock-mark {box-shadow:none}
.bow-sight {filter:none}
.health i {background:#dd7456}
.hud {background:#07121ce0}
dialog::backdrop {backdrop-filter:none}
""")
if __name__=='__main__':
    dst=Path(sys.argv[1]) if len(sys.argv)>1 else Path('tmp/beta/raster')
    build(Path('tmp/release/patch3'),dst)
    sys.exit(measure((dst/'game').resolve(),(dst/'runs').resolve(),1,'performance',['arrival']))
