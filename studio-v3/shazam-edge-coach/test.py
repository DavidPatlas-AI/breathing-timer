"""Browser checks for BREATH OS Shazam Edge Coach.
Run: python test.py   (needs `pip install playwright`; uses the installed Chrome channel)
Time is accelerated 8x inside the page so a full demo session completes in seconds.
"""
import json, pathlib, sys, time
from playwright.sync_api import sync_playwright

HERE = pathlib.Path(__file__).parent
URL = (HERE / "index.html").resolve().as_uri()
SPEED = """(() => { const real = performance.now.bind(performance); const t0 = real();
  performance.now = () => t0 + (real() - t0) * 8; })();"""
checks, errors = {}, []

def ok(name, cond):
    checks[name] = bool(cond)
    print(("PASS " if cond else "FAIL ") + name)

with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome", headless=True)
    ctx = b.new_context(viewport={"width": 1440, "height": 950})
    ctx.add_init_script(SPEED)
    pg = ctx.new_page()
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto(URL); pg.wait_for_timeout(800)
    ok("idle_state", pg.text_content("#status").strip() == "מוכן להקשיב")
    ok("core_loaded", pg.evaluate("typeof window.ShazamCore.createCoach") == "function")
    pg.screenshot(path=str(HERE / "shots/01-idle.png"))

    # --- demo: listen -> pattern
    pg.click("#bSound")  # mute for headless
    pg.click("#shazam")
    pg.wait_for_timeout(600)
    ok("listening_locks_sources", pg.is_disabled("#sources .chip[data-src=manual]"))
    pg.screenshot(path=str(HERE / "shots/02-listening.png"))
    pg.wait_for_selector("#ovPattern:not([hidden])", timeout=20000)
    rate = float(pg.text_content("#pRate"))
    ok("demo_pattern_rate_plausible", 11 <= rate <= 17)
    ok("pattern_has_inhale_exhale", pg.text_content("#pIn") != "—" and pg.text_content("#pOut") != "—")
    pg.screenshot(path=str(HERE / "shots/03-pattern.png"))

    # --- choose slower + calm profile -> session
    pg.click(".goal[data-goal=slower]")
    pg.click("#profiles .chip >> nth=0")  # ערב רגוע (6)
    pg.click("#bBegin")
    pg.wait_for_timeout(1500)
    ok("session_running", pg.evaluate("__shazam.S.mode") == "session")
    tgt = float(pg.text_content("#mTarget"))
    ok("target_capped_40pct", tgt >= rate * 0.6 - 0.11)
    ok("phase_word_visible", pg.is_visible("#phaseWord"))
    pg.screenshot(path=str(HERE / "shots/04-session.png"))

    # wait for the coach to step and find the demo's edge
    pg.wait_for_function("__shazam.S.coach && __shazam.S.coach.state().edge", timeout=60000)
    st = pg.evaluate("__shazam.S.coach.state()")
    ok("edge_found_in_demo", st["edge"] is not None and st["holding"])
    ok("stepped_before_edge", st["edge"]["rate"] < rate)
    pg.wait_for_timeout(1200)
    ok("ladder_shows_edge", pg.is_visible("#mkE"))
    pg.screenshot(path=str(HERE / "shots/05-edge.png"))

    # retry past edge, then hard button
    pg.click("#bRetry"); ok("retry_releases_hold", pg.evaluate("__shazam.S.coach.state().holding") is False)
    pg.click("#bHard"); ok("hard_holds", pg.evaluate("__shazam.S.coach.state().holding") is True)

    # stop -> summary
    pg.click("#bStop")
    pg.wait_for_selector("#ovSummary:not([hidden])")
    ok("summary_shows_edge", pg.text_content("#sEdge") != "—")
    pg.click("[data-feel=calmer]")
    pg.wait_for_timeout(300)
    pg.screenshot(path=str(HERE / "shots/06-summary.png"))

    # not saved without consent
    pg.click("#bSave")
    ok("no_save_without_consent", pg.evaluate("localStorage.getItem('breathos.shazam.edge')") is None)

    # --- second run saved with consent
    pg.click("#shazam"); pg.wait_for_selector("#ovPattern:not([hidden])", timeout=20000)
    pg.click(".goal[data-goal=stay]"); pg.click("#bBegin"); pg.wait_for_timeout(1500)
    pg.click("#bStop"); pg.wait_for_selector("#ovSummary:not([hidden])")
    pg.check("#consent"); pg.click("#bSave")
    saved = json.loads(pg.evaluate("localStorage.getItem('breathos.shazam.edge')") or "[]")
    ok("save_with_consent", len(saved) == 1 and saved[0]["v"] == "edge-1")
    ok("record_has_no_raw_marks", "marks" not in json.dumps(saved))
    ok("history_rendered", pg.locator("#history li").count() == 1)
    pg.click("#bWipe"); ok("wipe", pg.evaluate("localStorage.getItem('breathos.shazam.edge')") is None)

    # --- manual marking via Space key
    pg.click("#sources .chip[data-src=manual]")
    pg.click("#shazam")
    for i in range(5):
        pg.keyboard.down("Space"); pg.wait_for_timeout(250)   # ~2s page time
        pg.keyboard.up("Space"); pg.wait_for_timeout(375)     # ~3s page time
    pg.keyboard.down("Space"); pg.wait_for_timeout(100); pg.keyboard.up("Space")
    pg.wait_for_selector("#ovPattern:not([hidden])", timeout=8000)
    mr = float(pg.text_content("#pRate"))
    ok("manual_pattern_learned", 9 <= mr <= 15)
    pg.click("#bRelisten"); pg.wait_for_timeout(300)
    ok("relisten_returns_to_listening", pg.evaluate("__shazam.S.mode") == "listening")
    pg.keyboard.press("Escape")

    # --- mobile layout
    m = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    m.add_init_script(SPEED)
    mp = m.new_page(); mp.on("pageerror", lambda e: errors.append(str(e)))
    mp.goto(URL); mp.wait_for_timeout(600)
    ok("mobile_no_overflow", mp.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"))
    mp.click("#bSound"); mp.tap("#shazam"); mp.wait_for_selector("#ovPattern:not([hidden])", timeout=20000)
    mp.click("#bBegin"); mp.wait_for_timeout(1500)
    mp.screenshot(path=str(HERE / "shots/07-mobile-session.png"))
    b.close()

ok("no_js_errors", not errors)
passed = sum(checks.values())
(HERE / "TEST-RESULTS.json").write_text(json.dumps({
    "date": time.strftime("%Y-%m-%d"), "checks": checks, "passed": passed, "total": len(checks), "errors": errors,
    "limitations": "Demo breather and keyboard marks only. No real microphone, headphones, vibration hardware or clinical testing."
}, ensure_ascii=False, indent=1), encoding="utf-8")
print(f"{passed}/{len(checks)} passed")
sys.exit(0 if passed == len(checks) else 1)
