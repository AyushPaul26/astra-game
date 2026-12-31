"""Offline production gate for an extracted, trusted ASTRA build. No profile access."""
from __future__ import annotations
import argparse, base64, collections, csv, io, json, re, struct, subprocess, sys
from hashlib import sha256
from pathlib import Path
from PIL import Image

HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]
# These hashes bind this review to the local works and the outstanding handoffs.
# A new source requires an origin and release status review of its own.
REVIEW={
    'engine/actors.js':('043259ea15f18b7d7c04806cd8d2e674b5db9601087db0b4341b61a568b49af1','Provisional procedural cast'),
    'assets/animations/arun-study.js':('bcf76fd9a3d7810b871b3965b98a9b6d426ee57f997f57fa56e3d78848231e1c','Development motion bank'),
    'assets/audio/strait.js':('e964f8a1374b7a022bf4aab902c970f3ab368c9a9e1133105887b4fcedd8028e',None),
    'engine/audio.js':('cf8e575a944332eb38316e1692f23a8fff6fc69a413eaba3bd0e4580502deb38','Synthesized voice substitutes'),
}
HANDOFF=[
    'art/source/strait/Arun-final.blend','art/source/strait/Drowned-final.blend',
    'art/source/motion/Arun-performance.blend','art/source/motion/Arun-performance.glb',
    'art/source/motion/Arun-performance.events.json'
]
PCM=set('stepWood stepStone stepWater bow knock scrape guard hit parry bell surf boat cloth ui'.split())
ENGINE='actors app arena audio controls hall kitchen market motion oath places port presentation rig-check rig save shore story summit surface-data surfaces tide vistas world'.split()
def sha(data):return sha256(data).hexdigest()
def read(path):return path.read_text(encoding='utf-8-sig')
def extract_json(text):
    return json.loads(text.split('=',1)[1].strip().removesuffix(';'))

def inventory(game):
    facts={'files':{},'checks':{},'issues':[]}
    issues=facts['issues']
    def fail(code,detail):
        issues.append({'code':code,'detail':str(detail)})
    def run(name,fn):
        try:facts['checks'][name]=fn()
        except Exception as e:fail(name,f'{type(e).__name__}: {e}')
    manifest=game.parent/'install.json'
    files={p.relative_to(game).as_posix():sha(p.read_bytes()) for p in sorted(game.rglob('*')) if p.is_file()}
    facts['files']=files
    facts['fingerprint']=sha(json.dumps(files,sort_keys=True).encode())
    if manifest.exists():
        install=json.loads(manifest.read_bytes())
        facts['archive']=dict(name=install['archive'],sha256=install['sha256'])
        if files!=install['files']:fail('file-drift','Installed files differ from extraction receipt')
    # Baseline raster/reference hashes include embedded images keyed by layer.
    with (ROOT/'dev/evidence/assets.csv').open(encoding='utf-8-sig',newline='') as f:
        supplied={row[0]:row for row in list(csv.reader(f))[1:]
                  if row[0].startswith(('assets/','engine/')) or row[0].endswith('-Comic.pdf')}
    vendor={f'engine/vendor/{name}':h for name,h in re.findall(
        r"'([^']+\.(?:txt|js))':'([0-9a-f]{64})'",read(ROOT/'dev/rig/validate.cjs'))}
    if len(vendor)!=4:fail('license','Missing pinned r128 manifest')
    expected=set(vendor)|{k for k in supplied if '#' not in k}|set(REVIEW)|{
        'index.html','style.css','Start here.txt'}|{f'engine/{k}.js' for k in ENGINE}
    for name in sorted(set(files)-expected):fail('unexpected-content',name)
    for name in sorted(expected-set(files)):fail('missing',name)
    for name,digest in vendor.items():
        if files.get(name)!=digest:fail('license-or-vendor-drift',name)
    for name,(h,hold) in REVIEW.items():
        if files.get(name)!=h:fail('asset-review-needed',name)
        elif hold:fail('provisional',f'{name} · {hold}')
    facts['missingHandoff']=[p for p in HANDOFF if not (ROOT/p).is_file()]
    facts['sourceDigests']={p.relative_to(ROOT).as_posix():sha(p.read_bytes())
                           for p in sorted((ROOT/'art/source').rglob('*')) if p.is_file()}
    for name in ['art/source/strait-audio.py','art/source/motion/Arun-keys.blend','art/source/motion/studies.py']:
        if name not in facts['sourceDigests']:fail('missing-source',name)

    def images():
        data={}
        for name,row in supplied.items():
            if '#' not in name:data[name]=(game/name).read_bytes()
        for file in ('engine/vistas.js','engine/surface-data.js'):
            for key,layers in extract_json(read(game/file)).items():
                if isinstance(layers,str):layers={'vista':layers}
                for layer,encoded in layers.items():
                    if not encoded.startswith('data:image/webp;base64,'):raise ValueError(f'Invalid image {key}.{layer}')
                    data[f'{file}#{key}.{layer}']=base64.b64decode(encoded.split(',',1)[1],validate=True)
        if set(data)!=set(supplied):fail('image-list',sorted(set(data)^set(supplied)))
        sizes=collections.Counter()
        for name,buf in data.items():
            row=supplied[name]
            if sha(buf)!=row[6]:fail('unverified-content',name)
            if name.endswith('.pdf'):continue
            with Image.open(io.BytesIO(buf)) as source:
                if source.size!=(int(row[3]),int(row[4])) or source.format!='WEBP':fail('image-format',name)
                source.load()
                sizes[row[2]]+=1
        return dict(decoded=sum(sizes.values()),byUse=dict(sizes),embedded=sum('#' in k for k in data))
    run('raster',images)

    def audio():
        bank=extract_json(read(game/'assets/audio/strait.js'))
        if bank['rate']!=16000 or set(bank['clips'])!=PCM:fail('pcm-bank','Unexpected rate or incomplete PCM set')
        entries={}
        for key,src in bank['clips'].items():
            raw=base64.b64decode(src,validate=True)
            if not 0<len(raw)<=160000 or len(raw)%2:raise ValueError('Invalid PCM length '+key)
            peak=max(abs(n) for n, in struct.iter_unpack('<h',raw))
            if not peak:fail('silent-pcm',key)
            entries[key]=dict(seconds=len(raw)/32000,peak=peak,sha256=sha(raw))
        text=read(game/'engine/audio.js')
        defined=set(re.findall(r'\b(\w+):\[',text.split('const levels={',1)[1].split('};')[0]))
        triggered=set()
        for k in ENGINE:
            if k in ('surface-data','vistas'):continue
            triggered.update(re.findall(r"\b(?:sound|fx|cue)\(\s*(?:[\d.]+,\s*)?['\"](\w+)['\"]",read(game/f'engine/{k}.js')))
        if triggered-defined:fail('missing-cue',sorted(triggered-defined))
        aliases=set(re.findall(r'(\w+):',text.split('const aliases={')[1].split('};')[0]))
        return dict(clips=entries,aliased=sorted(aliases),synthOnly=sorted(defined-aliases-PCM),literalCues=sorted(triggered))
    run('audio',audio)

    def release_checks():
        app=read(game/'engine/app.js')
        if app.count('const development=false;')!=1:fail('development','Release constant is not disabled')
        for name in files:
            if re.search(r'(?:^|/)(?:dev|test|tmp|art|debug|assets/models)/|\.(?:blend|map|bak)$',name,re.I):
                fail('debug-file',name)
            if not name.endswith(('.html','.js','.txt','.css')) or name.startswith('engine/vendor/'):continue
            if name in ('engine/surface-data.js','engine/vistas.js','assets/audio/strait.js'):continue
            for i,line in enumerate(read(game/name).splitlines(),1):
                if re.search(r'\b(?:TODO|FIXME|TBD|XXX|placeholder|Lorem ipsum|debugger|godmode|noclip|test only)\b',line,re.I):
                    fail('placeholder-review',f'{name} line {i}')
        if re.search(r'\b(?:development build|temporary characters|review build)\b',read(game/'Start here.txt'),re.I):
            fail('development-label','Start here.txt identifies review content')
        return {'disabledConstant': 'const development=false;' in app}
    run('release',release_checks)
    def probe(command,timeout):
        p=subprocess.run([*command,str(game)],cwd=ROOT,encoding='utf-8',capture_output=True,timeout=timeout)
        if p.returncode:raise RuntimeError(p.stderr[-600:] or f'exit {p.returncode}')
        return json.loads(p.stdout)
    def rig():
        record=probe(['node',str(HERE/'assets-probe.cjs')],60)
        for e in record['errors']:fail('rig-clip',e)
        if len(record['models'])!=5 or len(record['clips'])!=32 or len(record['castActions'])!=10:
            fail('rig-coverage','Expected five source GLBs, 32 keys and ten V/VI conversations')
        return record
    def browser():
        record=probe([sys.executable,'-Bu',str(HERE/'assets-browser.py')],150)
        if len(record['cases'])!=3:fail('browser-coverage','Missing Chapter I probe')
        for tag,case in record['cases'].items():
            if case['issues']:fail('runtime-fallback',tag+' · '+', '.join(case['issues']))
            if set(case.get('state',{}).get('bank',[]))!=PCM:fail('decode',tag)
        return record
    run('rig',rig)
    run('browser',browser)
    facts['production']='FAIL' if issues else 'PASS'
    return facts

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('game',type=Path,help='Extracted game folder containing index.html')
    parser.add_argument('--report',type=Path,help='New local evidence JSON, outside the game')
    args=parser.parse_args()
    game=args.game.resolve()
    if not (game/'index.html').is_file():parser.error('Game entry missing')
    if args.report and (args.report.exists() or args.report.resolve().is_relative_to(game)):
        parser.error('Choose an unused report path outside the game')
    report=inventory(game)
    payload=json.dumps(report,ensure_ascii=False,indent=2)
    if args.report:
        with args.report.open('x',encoding='utf-8') as f:f.write(payload+'\n')
        print(args.report,report['production'],len(report['files']),'files')
        print(json.dumps(report['issues'],indent=2))
    else:print(payload)
    return int(report['production']!='PASS')

if __name__=='__main__':sys.exit(main())
