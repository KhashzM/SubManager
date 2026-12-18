#!/usr/bin/env python3
"""
SubHub VPS 轻量拉取代理（Python 3 标准库零依赖，无需 pip install）
启动示例：
  RELAY_KEY="你的随机密钥" PORT=8080 python3 relay.py
"""

import hmac
import ipaddress
import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PORT = int(os.environ.get("PORT", "8080"))
HOST = os.environ.get("HOST", "0.0.0.0")
RELAY_KEY = os.environ.get("RELAY_KEY", "").strip()

if not RELAY_KEY:
    print("[ERROR] 请设置环境变量 RELAY_KEY，避免成为公开代理！", file=sys.stderr)
    print('示例: RELAY_KEY="MySecretKey123" PORT=8080 python3 relay.py', file=sys.stderr)
    sys.exit(1)

FORWARD_HEADERS = (
    "content-type",
    "subscription-userinfo",
    "content-disposition",
    "profile-update-interval",
    "profile-web-page-url",
)


def is_blocked_host(hostname: str) -> bool:
    h = (hostname or "").lower()
    if not h or h in ("localhost", "::1"):
        return True
    try:
        ip = ipaddress.ip_address(h)
        return ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved
    except ValueError:
        return False


class RelayHandler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        print(f"[relay] {self.address_string()} - {fmt % args}", flush=True)

    def _send_text(self, status: int, text: str):
        data = text.encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "text/plain; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def _handle_fetch(self, target_url: str, target_ua: str):
        key = (self.headers.get("X-Relay-Key") or "").strip()
        if not hmac.compare_digest(key, RELAY_KEY):
            self._send_text(403, "Forbidden: invalid relay key")
            return

        parsed = urllib.parse.urlparse(target_url)
        if parsed.scheme not in ("http", "https") or is_blocked_host(parsed.hostname or ""):
            self._send_text(400, "Invalid or blocked target url")
            return

        req = urllib.request.Request(
            target_url,
            headers={"User-Agent": target_ua or "clash-verge/v2.0.3", "Accept": "*/*"},
            method="GET",
        )
        try:
            with urllib.request.urlopen(req, timeout=20) as resp:
                body = resp.read()
                self.send_response(resp.status)
                self.send_header("Cache-Control", "no-store")
                for h in FORWARD_HEADERS:
                    val = resp.headers.get(h)
                    if val:
                        self.send_header(h, val)
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
        except urllib.error.HTTPError as e:
            body = e.read()
            self.send_response(e.code)
            self.send_header("Content-Type", e.headers.get("Content-Type", "text/plain; charset=utf-8"))
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        except Exception as e:
            self._send_text(502, f"Upstream fetch failed: {e}")

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path == "/health":
            self._send_text(200, '{"ok":true}')
            return
        if parsed.path != "/fetch":
            self._send_text(404, "Not Found")
            return
        qs = urllib.parse.parse_qs(parsed.query)
        target_url = (qs.get("url") or [""])[0]
        target_ua = self.headers.get("X-Target-UA") or "clash-verge/v2.0.3"
        self._handle_fetch(target_url, target_ua)

    def do_POST(self):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path != "/fetch":
            self._send_text(404, "Not Found")
            return
        length = int(self.headers.get("Content-Length", "0"))
        raw = self.rfile.read(length)
        try:
            payload = json.loads(raw.decode("utf-8"))
        except Exception:
            self._send_text(400, "Invalid JSON body")
            return
        self._handle_fetch(
            str(payload.get("url") or ""),
            str(payload.get("userAgent") or self.headers.get("X-Target-UA") or "clash-verge/v2.0.3"),
        )


if __name__ == "__main__":
    print(f"SubHub VPS Relay listening on http://{HOST}:{PORT}/fetch", flush=True)
    ThreadingHTTPServer((HOST, PORT), RelayHandler).serve_forever()
