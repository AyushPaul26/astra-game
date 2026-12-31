"""Local QA candidate only. Keep it in tmp while the production gate is failing."""
from pathlib import Path
import sys
from zipfile import ZipFile,ZIP_DEFLATED
from install import install,root
def build(out):
    out.mkdir(parents=True)
    archive=out/'Astra-QA-19.zip'
    with ZipFile(root/'Astra-PC-Stage-18.zip') as source,ZipFile(archive,'x',compression=ZIP_DEFLATED) as z:
        for name in source.namelist():
            rel=name.removeprefix('ASTRA/')
            if rel=='Start here.txt':data=source.read(name)
            else:data=(root/rel).read_bytes()
            if rel=='engine/app.js':
                switch=b"const development=new URLSearchParams(location.search).get('dev')==='1';"
                assert data.count(switch)==1
                data=data.replace(switch,b"const development=false;")
            z.writestr(name,data)
    install(archive,out)
if __name__=='__main__':build(Path(sys.argv[1]))
