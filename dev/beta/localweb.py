"""Loopback only, exact case on Windows too. Exercise root and hosted iframe."""
from pathlib import Path
import contextlib,threading,hashlib,urllib.request,json
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from urllib.parse import urlsplit,unquote
def isolated(ctx,base,noise):
    """Log machine-inserted HTTP requests separately. No external script is needed in this test."""
    def route(r):
        url=r.request.url
        if url.startswith(base) or not url.startswith(('http:','https:')):return r.continue_()
        noise.append(urlsplit(url).hostname)
        r.abort()
    ctx.route('**/*',route)
def ambient(url):
    return urlsplit(url).hostname in ('gc.kis.v2.scr.kaspersky-labs.com','me.kis.v2.scr.kaspersky-labs.com')
def console_error(m):
    return m.type=='error' and not ambient(m.location.get('url',''))
prefix='/releases/astra/'
@contextlib.contextmanager
def serve(game):
    files={f.relative_to(game).as_posix():f for f in game.rglob('*') if f.is_file()}
    errors=[]
    class LocalServer(ThreadingHTTPServer):
        request_queue_size=128
    class Handler(SimpleHTTPRequestHandler):
        protocol_version='HTTP/1.1'
        def log_message(self,*a):pass
        def do_GET(self):
            raw=unquote(urlsplit(self.path).path)
            path=raw[len(prefix):] if raw.startswith(prefix) else raw[1:]
            path=path or 'index.html'
            if path=='frame.html':
                content=b'<html><head><link rel="icon" href="data:,"></head><body style="margin:0"><iframe width="100%" height="100%" frameborder="0" allowfullscreen src="/releases/astra/"></iframe></body></html>'
                mime='text/html'
            elif path in files:
                content=files[path].read_bytes()
                mime={'.js':'text/javascript','.webp':'image/webp','.css':'text/css','.pdf':'application/pdf','.txt':'text/plain','.html':'text/html'}[files[path].suffix]
            else:
                errors.append(raw);self.send_error(404);return
            self.send_response(200)
            self.send_header('Content-Type',mime)
            self.send_header('Content-Length',str(len(content)))
            self.send_header('X-Content-Type-Options','nosniff')
            self.end_headers()
            try:self.wfile.write(content)
            except (BrokenPipeError,ConnectionResetError,ConnectionAbortedError):pass
    http=LocalServer(('127.0.0.1',0),Handler)
    thread=threading.Thread(target=http.serve_forever,daemon=True);thread.start()
    try:yield 'http://127.0.0.1:%d/'%http.server_port,errors
    finally:http.shutdown();http.server_close();thread.join()

def check(game,origin,receipt):
    manifest=json.loads(receipt.read_bytes())
    assert {p.relative_to(game).as_posix() for p in game.rglob('*') if p.is_file()}==set(manifest['files'])
    types={}
    for path,digest in manifest['files'].items():
        for base in (origin,origin+prefix[1:]):
            with urllib.request.urlopen(base+path) as response:
                assert response.status==200 and hashlib.sha256(response.read()).hexdigest()==digest,path
                types[path]=response.headers['Content-Type']
    return dict(package=manifest['sha256'],files=types,requests=len(types)*2)
