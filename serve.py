import http.server, os, sys
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'app'))
class H(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control','no-store')
        super().end_headers()
http.server.ThreadingHTTPServer(('127.0.0.1',8766),H).serve_forever()
