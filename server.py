"""Loopback only. No permanent server-side storage or upload endpoints."""
import os
os.environ["OPENBLAS_NUM_THREADS"] = "1"
import json
import threading
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from optics import VERSION
from optics.config import DEFAULTS, FIELDS, CHOICES
from optics.engine import simulate
from optics.crossing import crossing
from optics.studies import study, measurements

ROOT = Path(__file__).parent
API = {"/simulate": simulate, "/study": study, "/measure": measurements, "/crossing": crossing}
LIMIT = threading.BoundedSemaphore(2)


class LocalServer(ThreadingHTTPServer):
    # Windows SO_REUSEADDR can create two listeners on the same port.
    allow_reuse_address = False


class Handler(BaseHTTPRequestHandler):
    def allowed(self):
        port = self.server.server_port
        host = self.headers.get("Host")
        return (host in (f"localhost:{port}", f"127.0.0.1:{port}")
                and self.headers.get("Origin", "http://"+host) == "http://"+host)

    def send(self, body, mime="application/json", status=200):
        if not isinstance(body, bytes):
            body = json.dumps(body,allow_nan=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", mime+"; charset=utf-8")
        self.send_header("Content-Length",str(len(body)))
        self.send_header("Cache-Control","no-store")
        self.send_header("Content-Security-Policy", "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if not self.allowed():
            return self.send_error(403)
        if self.path == "/schema":
            return self.send(dict(defaults=DEFAULTS,fields=FIELDS,choices=CHOICES,version=VERSION))
        name = "index.html" if self.path == "/" else self.path[1:]
        path = ROOT/"web"/name
        mime = {".html":"text/html",".css":"text/css",".js":"text/javascript",".svg":"image/svg+xml"}
        if name != path.name or path.suffix not in mime or not path.is_file():
            return self.send_error(404)
        self.send(path.read_bytes(), mime[path.suffix])

    def do_POST(self):
        stream = self.path == "/study-stream"
        if not self.allowed() or (not stream and self.path not in API) or self.headers.get_content_type()!="application/json":
            return self.send_error(403)
        started = False
        def line(obj):
            self.wfile.write((json.dumps(obj,allow_nan=False)+"\n").encode())
            self.wfile.flush()

        try:
            size = int(self.headers["Content-Length"])
            if not 1 <= size <= 512000:
                raise ValueError("Request size outside limits.")
            data = json.loads(self.rfile.read(size))
            with LIMIT:
                if stream:
                    self.send_response(200)
                    self.send_header("Content-Type","application/x-ndjson")
                    self.send_header("Cache-Control","no-store")
                    self.end_headers()
                    started = True
                    result = study(**data,progress=lambda n,total:line(dict(done=n,total=total)))
                    line(dict(result=result))
                    return
                result = API[self.path](**data)
            self.send(result)
        except ConnectionError:
            # Disconnecting the client interrupts the next progress write.
            return
        except (ValueError, ArithmeticError, KeyError, TypeError, RuntimeError, OverflowError) as error:
            if started:
                line({"error":str(error)})
            else:
                self.send({"error":str(error)},status=400)


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser()
    parser.add_argument("--port",type=int,default=8766)
    parser.add_argument("--no-browser",action="store_true")
    args = parser.parse_args()
    try:
        instance = LocalServer(("127.0.0.1",args.port), Handler)
    except OSError:
        from http.client import HTTPConnection
        conn = HTTPConnection("127.0.0.1",args.port,timeout=2)
        conn.request("GET","/schema")
        other = json.loads(conn.getresponse().read(64000))
        conn.close()
        if other.get("version") != VERSION or other.get("defaults") != DEFAULTS:
            raise
        print("Coupler Studio is already running.")
        if not args.no_browser:
            webbrowser.open(f"http://127.0.0.1:{args.port}/")
        raise SystemExit(0)
    with instance as server:
        url = f"http://127.0.0.1:{server.server_port}/"
        print("Coupler Studio",url,flush=True)
        if not args.no_browser:
            webbrowser.open(url)
        server.serve_forever()
