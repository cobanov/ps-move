"""Exercise an installed standard package on disposable GitHub hosts only."""
import ctypes
import http.client
import json
import os
from pathlib import Path
import socket
import subprocess
import sys
import time

HOST, PORT = "127.0.0.1", 8765
WINDOWS = sys.platform == "win32"


def request(path, method="GET"):
    conn = http.client.HTTPConnection(HOST, PORT, timeout=2)
    try:
        conn.request(method, path, headers={"Origin": f"http://{HOST}:{PORT}"})
        response = conn.getresponse()
        if response.status != 200:
            raise RuntimeError(f"{path} returned HTTP {response.status}")
        return response.read()
    finally:
        conn.close()


def wait_until(proc, check, action):
    deadline = time.monotonic() + 35
    while time.monotonic() < deadline:
        if proc.poll() is not None:
            raise RuntimeError(f"Studio exited during {action} ({proc.returncode})")
        try:
            value = check()
            if value:
                return value
        except (ConnectionError, TimeoutError):
            pass
        time.sleep(0.2)
    raise TimeoutError(action)


def visible_window(pid):
    from ctypes import wintypes as wt
    api = ctypes.windll.user32
    found = []
    callback = ctypes.WINFUNCTYPE(wt.BOOL, wt.HWND, wt.LPARAM)

    @callback
    def visit(hwnd, _):
        owner = wt.DWORD()
        handle = wt.HWND(hwnd)
        api.GetWindowThreadProcessId(handle, ctypes.byref(owner))
        if owner.value == pid and api.IsWindowVisible(handle):
            title = ctypes.create_unicode_buffer(128)
            api.GetWindowTextW(handle, title, len(title))
            if title.value == "Move Studio":
                found.append(handle)
        return True

    api.EnumWindows(visit, 0)
    return found[0] if found else None


def run(exe):
    if os.getenv("GITHUB_ACTIONS") != "true" or os.getenv("RUNNER_ENVIRONMENT") != "github-hosted":
        raise RuntimeError("Use an ephemeral GitHub-hosted runner")
    if sys.platform not in ("win32", "darwin") or exe.stem.lower() != "move-studio":
        raise ValueError("Expected a packaged Windows or Apple Silicon executable")
    with socket.socket() as sock:
        sock.bind((HOST, PORT))
    env = os.environ.copy()
    env["PATH"] = (os.environ["SystemRoot"] + r"\System32;" + os.environ["SystemRoot"]
                   if WINDOWS else "/usr/bin:/bin:/usr/sbin:/sbin")
    options = dict(cwd=exe.parent, env=env)
    proc = subprocess.Popen([exe], **options)
    try:
        wait_until(proc, lambda: b'Move Studio' in request("/"), "dashboard startup")
        state = json.loads(request("/state"))
        if state.get("devices") != []:
            raise RuntimeError("Expected an empty runner")
        if WINDOWS:
            hwnd = wait_until(proc, lambda: visible_window(proc.pid), "first window")
            window_class = ctypes.create_unicode_buffer(128)
            ctypes.windll.user32.GetClassNameW(hwnd, window_class, len(window_class))
            print("First window class", window_class.value, flush=True)
            if window_class.value == "#32770":
                raise RuntimeError("Received a dialog instead of the dashboard")
            if not ctypes.windll.user32.PostMessageW(hwnd, 0x0010, 0, 0):  # WM_CLOSE
                raise RuntimeError("Could not close the main window")
            wait_until(proc, lambda: not visible_window(proc.pid), "hide to tray")
            request("/state")
            print("The bridge is still responding while hidden.", flush=True)
        subprocess.run([exe], **options, timeout=25, check=True)
        if WINDOWS:
            wait_until(proc, lambda: visible_window(proc.pid), "restore on second launch")
        if proc.poll() is not None:
            raise RuntimeError("Original process did not survive second launch")
        request("/shutdown", "POST")
        if proc.wait(timeout=20) != 0:
            raise RuntimeError("Studio failed to exit cleanly")
        print("Installed startup, HTTP, second launch and shutdown passed.")
        if WINDOWS:
            print("Window close, background bridge and restore passed.")
    finally:
        if proc.poll() is None:
            proc.terminate()
            proc.wait(timeout=10)


if __name__ == "__main__":
    run(Path(sys.argv[1]).resolve(strict=True))
