"""Serves the app on 127.0.0.1:8766 and runs the Python simulation engine for it (POST /api/simulate)."""
import http.server, json, os, sys

ROOT = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ROOT)
from hvacdesign.api import BadRequest, handle   # noqa: E402

MAX_BODY = 2 * 1024 * 1024
os.chdir(os.path.join(ROOT, 'app'))


class H(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def _json(self, code, obj):
        body = json.dumps(obj, allow_nan=False, separators=(',', ':')).encode()
        self.send_response(code)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        if self.path.split('?')[0] != '/api/simulate':
            return self._json(404, {'error': 'not found'})
        try:
            n = int(self.headers.get('Content-Length', '0'))
        except ValueError:
            return self._json(400, {'error': 'bad Content-Length'})
        if n <= 0 or n > MAX_BODY:
            return self._json(413 if n > MAX_BODY else 400, {'error': 'request body missing or too large'})
        try:
            payload = json.loads(self.rfile.read(n))
            return self._json(200, handle(payload))
        except (BadRequest, json.JSONDecodeError, UnicodeDecodeError) as e:
            return self._json(400, {'error': str(e)})
        except Exception as e:                      # a bug in the engine: tell the page so it can fall back
            return self._json(500, {'error': f'{type(e).__name__}: {e}'})


if __name__ == '__main__':
    http.server.ThreadingHTTPServer(('127.0.0.1', 8766), H).serve_forever()
