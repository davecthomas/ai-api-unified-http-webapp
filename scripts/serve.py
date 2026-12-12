"""Static server for the console: Python's http.server, with caching off.

The page is ES modules loaded from disk. Plain `python -m http.server` sends
Last-Modified and no Cache-Control, so a browser may keep serving yesterday's
module after an edit, and a page that mixes old and new modules fails in ways
that look like bugs in the code. `no-cache` makes the browser revalidate each
file on every load, which costs a 304 per module on localhost.

Usage: python3 scripts/serve.py PORT DIRECTORY
"""

import functools
import http.server
import sys


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self) -> None:
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()


def main() -> None:
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 3000
    directory = sys.argv[2] if len(sys.argv) > 2 else "src"
    handler = functools.partial(NoCacheHandler, directory=directory)
    with http.server.ThreadingHTTPServer(("", port), handler) as server:
        print(f"serving {directory} on http://localhost:{port}", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
