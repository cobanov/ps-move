"""Load the compiled game under its website policy without opening a HID handle."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright

PUBLIC = Path(__file__).resolve().parents[2] / "website/public"
POLICY = next(line.split(":", 1)[1].strip() for line in (PUBLIC / "_headers").read_text().splitlines()
              if line.strip().startswith("Content-Security-Policy:"))


class Static(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Content-Security-Policy", POLICY)
        super().end_headers()

    def log_message(self, *args):
        pass


def check(browser, url, requested, missing):
    page = browser.new_page()
    errors, modules = [], []
    page.on("pageerror", lambda err: errors.append(str(err)))

    def intercept(route):
        if not route.request.url.startswith(url):
            route.abort()
            return
        if route.request.url.endswith("/motion-v1.js"):
            modules.append(route.request.url)
            if missing:
                route.abort()
                return
        route.continue_()

    page.route("**/*", intercept)
    page.goto(url + "play/" + ("?motion=wasm" if requested else ""))
    page.locator("#motionEngine").wait_for(timeout=15000)
    if requested:
        expected = "JS etkin" if missing else "WASM beta hazır"
        page.locator("#activeEngine").filter(has_text=expected).wait_for(timeout=15000)
    assert len(modules) == int(requested), modules
    assert not errors, errors
    page.close()


if __name__ == "__main__":
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(Static, directory=PUBLIC)) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as playwright:
                browser = playwright.chromium.launch(channel="msedge", headless=True,
                    args=["--use-angle=swiftshader", "--disable-gpu-compositing"])
                for requested, missing in [(False, False), (True, False), (True, True)]:
                    check(browser, f"http://127.0.0.1:{server.server_port}/", requested, missing)
                browser.close()
                print("Edge loaded the default, WASM beta and module failure fallback under the site CSP.")
        finally:
            server.shutdown()
