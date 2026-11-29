"""Optional local-only server for the downloaded builder. Requires Python 3."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from functools import partial

if __name__ == '__main__':
    handler = partial(SimpleHTTPRequestHandler, directory=str(Path(__file__).resolve().parent))
    print('Open http://localhost:8787/ in your browser. Keep this window open.')
    print('Press Ctrl+C to stop. This server only listens on this computer.')
    try:
        with ThreadingHTTPServer(('127.0.0.1', 8787), handler) as server:
            server.serve_forever()
    except KeyboardInterrupt:
        print('\nStopped.')
