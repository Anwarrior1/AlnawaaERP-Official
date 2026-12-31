#!/usr/bin/env python3
"""Verify a fresh native Safari automation session on a synthetic loopback page.

Never enables automation, changes preferences, or attaches to existing sessions.
"""
import argparse
import http.client
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import secrets
import socket
import subprocess
import tempfile
import threading
import time


def main(evidence):
    os.umask(0o077)
    evidence.mkdir(mode=0o700)
    result = {"verdict": "BLOCKED", "erpTestsExecuted": 0, "settingsChanged": False,
              "normalSafariSessionsAccessed": False, "checks": []}
    token = secrets.token_hex(12)

    class Page(BaseHTTPRequestHandler):
        def do_GET(self):
            if self.path != "/" + token:
                self.send_error(404)
                return
            body = (f'<!doctype html><meta charset="utf-8"><title>{token}</title>'
                    f'<button id="check" onclick="this.textContent=\'clicked\'">{token}</button>').encode()
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Content-Security-Policy", "default-src 'none'; script-src 'unsafe-inline'; connect-src 'none'")
            self.end_headers()
            self.wfile.write(body)

        def log_message(self, *_args):
            pass

    driver = server = None
    session = None
    port = None
    with tempfile.TemporaryDirectory(prefix="alnawaa-safari-", dir="/private/tmp") as scratch:
        def request(method, route, body=None):
            connection = http.client.HTTPConnection("127.0.0.1", port, timeout=15)
            try:
                connection.request(method, route, None if body is None else json.dumps(body),
                                   {"Content-Type": "application/json"})
                response = connection.getresponse()
                value = json.loads(response.read())
                if response.status >= 400:
                    result["webdriverError"] = value.get("value", {})
                    raise RuntimeError(f"Safari WebDriver HTTP {response.status}")
                return value["value"]
            finally:
                connection.close()

        try:
            result["version"] = subprocess.check_output(["/usr/bin/safaridriver", "--version"], text=True).strip()
            server = ThreadingHTTPServer(("127.0.0.1", 0), Page)
            threading.Thread(target=server.serve_forever, daemon=True).start()
            with socket.socket() as probe:
                probe.bind(("127.0.0.1", 0))
                port = probe.getsockname()[1]
            with (evidence / "driver.log").open("w") as log:
                driver = subprocess.Popen(["/usr/bin/safaridriver", "--port", str(port)],
                    env={"PATH": os.environ["PATH"], "HOME": os.environ["HOME"], "TMPDIR": scratch},
                    stdout=log, stderr=subprocess.STDOUT)
                for _ in range(100):
                    if driver.poll() is not None:
                        raise RuntimeError(f"safaridriver exited {driver.returncode} before readiness")
                    listeners = subprocess.run(["/usr/sbin/lsof", "-nP", "-a", "-p", str(driver.pid),
                        f"-iTCP:{port}", "-sTCP:LISTEN", "-Fn"], text=True, capture_output=True).stdout
                    addresses = [row[1:] for row in listeners.splitlines() if row.startswith("n")]
                    if addresses:
                        if not all(address in (f"127.0.0.1:{port}", f"[::1]:{port}") for address in addresses):
                            raise RuntimeError("Safari driver listener is not confined to loopback")
                        break
                    time.sleep(0.1)
                else:
                    raise RuntimeError("Safari driver did not publish a verified loopback listener")
                result.update(driverPid=driver.pid, driverListeners=addresses,
                              pageEndpoint=f"127.0.0.1:{server.server_port}")
                result["checks"].append("driver process and loopback listener verified")
                created = request("POST", "/session", {"capabilities": {"alwaysMatch": {
                    "browserName": "Safari", "platformName": "mac", "acceptInsecureCerts": False}}})
                session = created["sessionId"]
                result["capabilities"] = created.get("capabilities", {})
                base = "/session/" + session
                request("POST", base + "/timeouts", {"implicit": 0, "pageLoad": 10000, "script": 10000})
                request("POST", base + "/url", {"url": f"http://127.0.0.1:{server.server_port}/{token}"})
                assert request("GET", base + "/title") == token
                element = request("POST", base + "/element", {"using": "css selector", "value": "#check"})
                element_id = element["element-6066-11e4-a52e-4f735466cecf"]
                request("POST", base + "/element/" + element_id + "/click", {})
                assert request("POST", base + "/execute/sync", {
                    "script": "return document.getElementById('check').textContent", "args": []}) == "clicked"
                result["checks"].extend(["synthetic page navigation", "native WebDriver click", "DOM assertion"])
                result["verdict"] = "PASS"
        except Exception as error:
            result["error"] = str(error)
        finally:
            if session:
                try:
                    request("DELETE", "/session/" + session)
                    result["automationSessionDeleted"] = True
                except Exception as error:
                    result.update(verdict="BLOCKED", sessionCleanupError=str(error))
            if driver and driver.poll() is None:
                driver.terminate()
                try:
                    driver.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    driver.kill()
                    driver.wait(timeout=5)
            if server:
                server.shutdown()
                server.server_close()
            result["ownedDriverStopped"] = driver is None or driver.poll() is not None
            result["syntheticServerClosed"] = server is None or server.fileno() == -1
            (evidence / "result.json").write_text(json.dumps(result, indent=2) + "\n")
            print(json.dumps(result, indent=2))
    return 0 if result["verdict"] == "PASS" else 1


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--evidence", type=Path, required=True)
    raise SystemExit(main(parser.parse_args().evidence.resolve()))
