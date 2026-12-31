"""Export the player-only site from an explicit list. Never update an old install in place."""
from pathlib import Path
import sys,json,hashlib,zipfile,re,subprocess
root=Path(__file__).resolve().parents[2]
def digest(data):return hashlib.sha256(data).hexdigest()
def cut(s,start,end,replace=''):
    a=s.index(start);b=s.index(end,a+len(start))
    return s[:a]+replace+s[b:]
def player(path,data):
    if path not in ('engine/app.js','engine/actors.js','engine/arena.js'):return data
    s=data.decode().replace('\r\n','\n')
    if path=='engine/app.js':
        s=cut(s,'  const development=','  const portraits=',"  const development=false;\n")
        s=cut(s,'  async function preloadGate','  const modal=')
        s=cut(s,"      ...(development?", "      ['bowTap'")
        s=cut(s,"    if(development&&['KeyG'", "    const action=controlsMap.key")
        s=cut(s,'      const study=', '      const areaScript=',"      const pending=null;\n")
        s=cut(s,'        const fallback=()=>{','        try {')
        s=cut(s,"          $('mission-text').textContent=node.text+(rig", '          const stage=',"          $('mission-text').textContent=node.text;\n")
        s=cut(s,'            if(preview&&!rig)', 'if(options.retry)',"            ")
        s=cut(s,"timeline:text=>",'\n')
        s=s.replace('    if(timeline)timeline.hidden=true;','')
        assert not re.search(r'GLB|preloadRig|[?&]dev=|\btimeline\b|\bpreview\b',s)
    if path=='engine/actors.js':
        s=cut(s,'  async function loadTools','  Astra3D.preloadMotion')
        s=cut(s,'  Astra3D.preloadRig','  Astra3D.prepareArmor')
    if path=='engine/arena.js':
        s=cut(s,"      if(code==='KeyG'&&this.level)", "if(code==='Space'",'      ')
    subprocess.run(['node','--check'],input=s.encode(),check=True)
    return s.encode()
def build(base):
    live=base.resolve()==(root/'dist').resolve()
    game=base/('astra-web' if live else 'game')
    receipt=root/'tmp/beta/final' if live else base
    archive=base/'Astra-Web-Beta.zip'
    assert not any(x.exists() for x in (game,archive,receipt/'install.json')),'Choose a new build directory, or move the prior beta out first'
    manifest=json.loads(Path(__file__).with_name('runtime.json').read_bytes())
    files={}
    for path,expected in manifest.items():
        assert path=='index.html' or path=='style.css' or path.startswith(('assets/','engine/','output/')),'Not a player file: '+path
        assert len(path)<=240 and re.fullmatch('[a-zA-Z0-9_./-]+',path) and not path.startswith('/') and '..' not in path
        data=(root/path).read_bytes()
        if path.startswith(('assets/','output/','engine/vendor/')) or path in ('engine/surface-data.js','engine/story.js','engine/vistas.js'):
            assert digest(data)==expected,path
        files[path]=player(path,data)
    assert len(set(p.lower() for p in files))==len(files)<=1000
    for link in re.findall(r'(?:src|href)="([^"]+)"',files['index.html'].decode()):
        if not link.startswith(('data:','#')):assert link in files,link
    assert not any(re.search(rb'(?:localhost|127\.0\.0\.1|[Cc]:[/\\]Users|file:///)',data) for p,data in files.items() if p.endswith(('.css','.js','.html')))
    sizes={p:len(f) for p,f in files.items()}
    assert max(sizes.values())<200000000 and sum(sizes.values())<500000000
    base.mkdir(parents=True,exist_ok=True)
    with zipfile.ZipFile(archive,'x') as z:
        for p,data in files.items():
            zi=zipfile.ZipInfo(p,(2026,1,1,0,0,0));zi.create_system=3;zi.external_attr=0o100644<<16
            z.writestr(zi,data,compress_type=zipfile.ZIP_DEFLATED,compresslevel=7)
    with zipfile.ZipFile(archive) as z:
        assert z.testzip() is None and 'index.html' in z.namelist()
        z.extractall(game)
        if live:z.extractall(receipt/'game')
    for directory in {game,receipt/'game'}:
        for p,data in files.items():assert (directory/p).read_bytes()==data,p
    result=dict(archive=archive.name,sha256=digest(archive.read_bytes()),bytes=archive.stat().st_size,unpacked=sum(sizes.values()),
        count=len(files),longest=max(map(len,files)),largest=max(sizes.items(),key=lambda item:item[1]))
    print(json.dumps(result))
    result.update(differences=[],files={p:digest(f) for p,f in files.items()})
    (receipt/'install.json').write_text(json.dumps(result,indent=2))
if __name__=='__main__':build(Path(sys.argv[1] if len(sys.argv)>1 else 'dist'))
