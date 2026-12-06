"""Serve the generated comparison examples and their source files."""

import argparse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from mimetypes import guess_type
from pathlib import Path
from urllib.parse import unquote, urlsplit


ROOT = Path(__file__).resolve().parent
ASTRO_OUTPUT = ROOT / "astro/dist"
EXAMPLES = {"document", "interactive"}
PREVIEW_POLICY = (
    "sandbox allow-scripts; default-src 'none'; "
    "script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; "
    "img-src 'self' data:; font-src 'self' data:; base-uri 'none'; "
    "form-action 'none'; frame-ancestors 'self'"
)


def resolve_file(path):
    if path == "/":
        return ROOT / "index.html", "gallery"
    if path in {f"/html/{example}.html" for example in EXAMPLES}:
        return ROOT / path.lstrip("/"), "preview"
    if path.startswith("/astro/"):
        relative = path.removeprefix("/astro/")
        candidate = (ASTRO_OUTPUT / relative).resolve()
        if candidate.is_relative_to(ASTRO_OUTPUT):
            if candidate.is_dir():
                candidate /= "index.html"
            return candidate, "preview" if candidate.suffix == ".html" else "asset"
    parts = path.removeprefix("/").split("/")
    if len(parts) == 3 and parts[0] == "source" and parts[2] in EXAMPLES:
        _, approach, example = parts
        if approach == "html":
            return ROOT / "html" / f"{example}.html", "source"
        if approach == "astro":
            pages = ROOT / "astro/src/pages"
            for extension in ("md", "astro", "mdx"):
                candidate = pages / f"{example}.{extension}"
                if candidate.is_file():
                    return candidate, "source"
    return None


class PreviewHandler(BaseHTTPRequestHandler):
    def do_GET(self):
        path = unquote(urlsplit(self.path).path)
        entry = resolve_file(path)
        if not entry or not entry[0].is_file():
            self.send_error(404)
            return
        source, kind = entry
        body = source.read_bytes()
        content_type = (
            "text/plain" if kind == "source" else guess_type(source)[0]
        ) or "application/octet-stream"
        self.send_response(200)
        if content_type.startswith("text/"):
            content_type += "; charset=utf-8"
        self.send_header("Content-Type", content_type)
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Content-Length", str(len(body)))
        if kind == "preview":
            self.send_header("Content-Security-Policy", PREVIEW_POLICY)
        if kind == "asset":
            self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        self.wfile.write(body)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=0)
    args = parser.parse_args()
    with ThreadingHTTPServer((args.host, args.port), PreviewHandler) as server:
        host, port = server.server_address
        print(f"http://{host}:{port}", flush=True)
        server.serve_forever()


if __name__ == "__main__":
    main()
