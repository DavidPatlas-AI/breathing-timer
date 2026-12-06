"""Run a Playwright test script unchanged on Windows/macOS.
The ChatGPT-authored suites hard-code executable_path='/usr/bin/chromium' (Linux sandbox).
This wrapper swaps that for the installed Chrome channel, then executes the script in its own folder.
Usage: python tools/run_pw.py <path/to/test.py>
"""
import os, runpy, sys, pathlib
from playwright.sync_api._generated import BrowserType

_orig = BrowserType.launch
def _launch(self, *a, **kw):
    if kw.get("executable_path") == "/usr/bin/chromium":
        kw.pop("executable_path")
        kw.setdefault("channel", "chrome")
    return _orig(self, *a, **kw)
BrowserType.launch = _launch

script = pathlib.Path(sys.argv[1]).resolve()
os.chdir(script.parent)
sys.argv = [str(script)] + sys.argv[2:]
runpy.run_path(str(script), run_name="__main__")
