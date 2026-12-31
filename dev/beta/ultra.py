"""Use the existing release graphics-loss exercise with the new MSAA/depth composite."""
import json,sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'release'))
import recovery
def test(game,out):
    recovery.game=game.resolve()
    out.mkdir(parents=True)
    with recovery.sync_playwright() as pw:
        b=pw.chromium.launch(headless=True,args=['--use-angle=d3d11','--force-high-performance-gpu'])
        ctx=b.new_context(offline=True,viewport=dict(width=1280,height=720))
        p=ctx.new_page();p.set_default_timeout(35000)
        row=dict(cursor='gateFight',quality='ultra',errors=[],states=[],glWarnings=[],external=[],latencyMs=[])
        p.on('console',lambda m:row['glWarnings'].append(m.text[:175]) if m.type=='warning' and 'GL' in m.text else None)
        p.on('console',lambda m:row['errors'].append(m.text[:175]) if m.type=='error' else None)
        p.on('pageerror',lambda e:row['errors'].append(str(e)))
        p.on('request',lambda q:row['external'].append(q.url) if q.url.startswith('http') else None)
        try:
            recovery.exercise(p,row,out,'gateFight','ultra')
            row['filters']=p.evaluate('()=>[a.world.finish.ms,a.world.finish.u.useAO.value,a.world.finish.u.detailGain.value,a.world.keyLight.shadow.mapSize.x]')
            row['trace']=p.evaluate('window.glTrace||[]')
            assert row['filters']==[True,1,.28,2048] and not row['trace'] and not row['errors']
            row['pass']=True
            print(row['filters'],row['retryMs'])
        finally:
            (out/'ultra.json').write_text(json.dumps(row,indent=1))
            b.close()
if __name__=='__main__':test(Path(sys.argv[1]),Path(sys.argv[2]))
