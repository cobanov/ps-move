"""Check the built UI in an isolated Edge profile. No controller or camera IO."""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import struct
from threading import Thread

from playwright.sync_api import sync_playwright


class Static(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def check_drawing(page, project):
    hands = json.loads(project.read_bytes())["hands"]
    assert len(hands) == 2 and all(hand["strokes"] for hand in hands)
    page.get_by_text("Air Paint", exact=True).first.click()
    canvas = page.locator(".art canvas")
    canvas.wait_for()
    page.locator(".art input[type=file]").set_input_files(project)
    page.get_by_text("Çizim açıldı", exact=True).wait_for()
    page.evaluate("window.dispatchEvent(new Event('studio:hide'))")
    canvas.wait_for(state="detached")
    page.evaluate("window.dispatchEvent(new Event('studio:show'))")
    canvas.wait_for()
    page.get_by_text("Kontrol paneli", exact=True).click()
    page.locator("#rig").wait_for()
    page.get_by_text("Air Paint", exact=True).first.click()
    canvas.wait_for()
    downloads = []
    page.on("download", downloads.append)
    page.get_by_text("PNG + JSON", exact=False).click()
    for _ in range(60):
        if len(downloads) >= 2:
            break
        page.wait_for_timeout(100)
    files = {Path(d.suggested_filename).suffix: d.path().read_bytes() for d in downloads}
    assert json.loads(files[".json"])["hands"] == hands
    png = files[".png"]
    assert png.startswith(bytes.fromhex("89504e470d0a1a0a"))
    size = struct.unpack(">II", png[16:24])
    assert min(size) > 0
    print("Both hands preserved across suspension and navigation. PNG size", size)


def check(browser, url, project):
    errors = []
    page = browser.new_page(viewport={"width": 1320, "height": 910})
    page.set_default_timeout(8000)
    page.on("pageerror", lambda e: errors.append(str(e)[:180]))
    # Intercept before navigation, including the SDK's fixed localhost endpoint.
    page.route_web_socket("**/*", lambda socket: None)
    page.goto(url)
    page.get_by_role("dialog").get_by_role("button", name="Kol bağla", exact=True).click()
    if page.evaluate("navigator.platform.startsWith('Mac')"):
        page.get_by_text("USB bağlantısını ayarla", exact=False).wait_for()
    page.get_by_text("Şimdilik atla", exact=False).click()
    rig = page.locator("#rig")
    rig.wait_for()
    for width, height in [(1320, 910), (980, 720), (760, 560)]:
        page.set_viewport_size({"width": width, "height": height})
        page.locator(".stage canvas").nth(1).wait_for()
        page.locator(".graph canvas").nth(5).wait_for()
        assert page.locator(".stage canvas").count() == 2
        assert page.locator(".graph canvas").count() == 6
        assert rig.evaluate("e => e.scrollWidth <= e.clientWidth")
        print(width, height, "two controllers and six graphs")
    page.get_by_text("Ayarlar", exact=True).click()
    page.locator(".preferences").wait_for()
    page.get_by_text("Kapat", exact=True).click()
    if project:
        check_drawing(page, project)
    assert not errors, errors


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--drawing", type=Path, help="Optional private two-hand Air Paint JSON")
    parser.add_argument("--browser", choices=["edge", "webkit"], default="edge")
    args = parser.parse_args()
    folder = Path(__file__).resolve().parents[2] / "desktop/frontend/dist"
    if not (folder / "index.html").is_file():
        parser.error("Build the desktop frontend first")
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(Static, directory=folder)) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as playwright:
                if args.browser == "webkit":
                    browser = playwright.webkit.launch(headless=True)
                else:
                    browser = playwright.chromium.launch(
                        channel="msedge", headless=True,
                        args=["--use-angle=swiftshader", "--disable-gpu-compositing"],
                    )
                try:
                    check(browser, f"http://127.0.0.1:{server.server_port}/", args.drawing)
                finally:
                    browser.close()
        finally:
            server.shutdown()


if __name__ == "__main__":
    main()
