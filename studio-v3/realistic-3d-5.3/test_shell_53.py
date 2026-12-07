"""BREATH OS 5.3 shell checks: heart rate (ported 5.2 Connect), Guardian + consent in the 5.2 drawer, stopAll.
Run: python test_shell_53.py   (Python Playwright + installed Chrome; PYTHONUTF8=1 on Windows)
Web Bluetooth is replaced by an in-page fake (no real sensor). Page time runs 8x.
"""
import json, pathlib, sys, time
from playwright.sync_api import sync_playwright

H = pathlib.Path(__file__).resolve().parent
URL = (H / "index.html").as_uri() + "?test"
INIT = r"""(() => {
  const real = performance.now.bind(performance); const t0 = real(); performance.now = () => t0 + (real() - t0) * 8;
  // fake Web Bluetooth heart-rate sensor
  const T = () => { const m = new Map(); return { addEventListener: (k, f) => m.set(k, f), removeEventListener: (k, f) => { if (m.get(k) === f) m.delete(k); }, _fire: (k, e) => m.get(k) && m.get(k)(e), _has: k => m.has(k) }; };
  const ch = Object.assign(T(), { startNotifications: async () => {} });
  const dev = Object.assign(T(), { name: "Fake HR", gatt: { connected: false, disconnects: 0,
    async connect() { this.connected = true; return { getPrimaryService: async () => ({ getCharacteristic: async () => ch }) }; },
    disconnect() { this.connected = false; this.disconnects++; } } });
  window.__fakeHR = { ch, dev, requests: 0,
    beat(bpm) { const b = new DataView(new Uint8Array([0, bpm]).buffer); ch._fire("characteristicvaluechanged", { target: { value: b } }); } };
  Object.defineProperty(navigator, "bluetooth", { configurable: true, value: { requestDevice: async (o) => { window.__fakeHR.requests++; window.__fakeHR.filter = o; return dev; } } });
})();"""
GL_ARGS = ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]
checks, notes, errors = {}, {}, []
SH = H / "shots"; SH.mkdir(exist_ok=True)

def ok(name, cond, note=None):
    checks[name] = bool(cond)
    if note is not None: notes[name] = note
    print(("PASS " if cond else "FAIL ") + name + (f"  ({note})" if note is not None else ""))

with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome", args=GL_ARGS)
    ctx = b.new_context(viewport={"width": 1440, "height": 900})
    ctx.add_init_script(INIT)
    pg = ctx.new_page()
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto(URL, wait_until="domcontentloaded", timeout=120000); pg.wait_for_function("window.__bos53", timeout=120000); pg.wait_for_timeout(1500)
    ev = pg.evaluate
    hrtxt = lambda: pg.text_content("#hrV").strip()

    # --- honest idle state
    ok("hr_idle_not_connected", hrtxt() == "לא מחובר" and "לא מחובר" in pg.text_content("#hrSrc"))
    ok("hrv_not_measured", pg.text_content("#hrvV").strip() == "לא נמדד")
    ok("coherence_not_measured", "לא נמדד" in pg.text_content(".insBody"))
    ok("mic_marked_experimental", "ניסיוני" in pg.text_content("#srcSel option[value=mic]"))
    ok("secure_context_file", ev("isSecureContext"), "file:// counts as secure in Chrome")

    # --- demo is labelled simulation
    pg.click("#hrDemo"); pg.wait_for_timeout(200)
    ok("hr_demo_labelled", hrtxt() == "72 bpm" and "סימולציה בלבד" in pg.text_content("#hrSrc"), pg.text_content("#hrSrc"))
    pg.click("#hrStop"); pg.wait_for_timeout(150)
    ok("hr_demo_cleared", hrtxt() == "לא מחובר")

    # --- fake BLE sensor: real data path
    pg.click("#hrConnect"); pg.wait_for_function("__bos53.hr.status().connected && !__bos53.hr.status().pending", timeout=5000)
    ok("hr_requests_standard_service", ev("JSON.stringify(__fakeHR.filter)") == '{"filters":[{"services":["heart_rate"]}]}')
    ok("hr_waiting_before_first_value", hrtxt() == "ממתין לנתון")
    ev("__fakeHR.beat(61)"); pg.wait_for_timeout(150)
    ok("hr_sensor_value_with_source", hrtxt() == "61 bpm" and "חיישן BLE מחובר" in pg.text_content("#hrSrc"), pg.text_content("#hrSrc"))
    ev("__fakeHR.beat(0)"); pg.wait_for_timeout(100)
    ok("hr_invalid_sample_ignored", hrtxt() == "61 bpm")
    pg.screenshot(path=str(SH / "11-hr-sensor.png"))
    pg.wait_for_timeout(2600)   # > 15 s page time
    ok("hr_stale_hidden_after_15s", hrtxt() != "61 bpm" and "התיישן" in pg.text_content("#hrSrc"), pg.text_content("#hrSrc"))
    ev("__fakeHR.beat(66)"); pg.wait_for_timeout(150)
    ok("hrv_still_not_measured_with_sensor", pg.text_content("#hrvV").strip() == "לא נמדד")

    # --- stopAll: guide + ear + HR all stop
    pg.click("[data-tab=listen]"); pg.select_option("#srcSel", "demo"); pg.click("#lbtn")
    pg.wait_for_selector("#profileBox:not([hidden])", timeout=20000)
    pg.click("#toSync"); pg.click("[data-goal=same]"); pg.click("#syncStart"); pg.wait_for_timeout(300)
    pg.click("[data-tab=ear]"); pg.check("#route"); pg.click("#earStart"); pg.wait_for_timeout(400)
    running = ev("({guide: __bos53.S.mode === 'guiding', ear: __bos53.S.earOn, hr: __bos53.hr.status().connected})")
    ok("preconditions_running", all(running.values()), running)
    pg.click("#stopAll"); pg.wait_for_timeout(300)
    after = ev("({mode: __bos53.S.mode, ear: __bos53.S.earOn, audio: !!__bos53.S.audio, mic: !!__bos53.S.mic, hr: __bos53.hr.status().connected, gatt: __fakeHR.dev.gatt.connected, listener: __fakeHR.ch._has('characteristicvaluechanged')})")
    ok("stopall_guide_audio_mic", after["mode"] != "guiding" and not after["ear"] and not after["audio"] and not after["mic"], after)
    ok("stopall_disconnects_ble", not after["hr"] and not after["gatt"] and not after["listener"], after)
    ok("stopall_status_visible", hrtxt() == "לא מחובר" and "הכל נעצר" in pg.text_content("#hrSrc"))
    e1 = ev("__bos53.lungs.stats().expansion"); pg.wait_for_timeout(400); e2 = ev("__bos53.lungs.stats().expansion")
    ok("stopall_lungs_at_rest", e1 == e2 == 0, [e1, e2])
    ev("__bos53.resumeAll()")

    # --- page hidden stops sensor too
    pg.click("#hrConnect"); pg.wait_for_function("__bos53.hr.status().connected", timeout=5000)
    ev("Object.defineProperty(document,'hidden',{configurable:true,get:()=>true}); document.dispatchEvent(new Event('visibilitychange'))"); pg.wait_for_timeout(200)
    ok("hidden_disconnects_ble", not ev("__bos53.hr.status().connected") and "מוסתר" in pg.text_content("#hrSrc"))
    ev("Object.defineProperty(document,'hidden',{configurable:true,get:()=>false}); document.dispatchEvent(new Event('visibilitychange'))"); pg.wait_for_timeout(200)

    # --- opening the 5.2 drawer stops everything in the shell first
    pg.click("#hrConnect"); pg.wait_for_function("__bos53.hr.status().connected", timeout=5000)
    pg.click("[data-tab=ear]"); pg.check("#route"); pg.click("#earStart"); pg.wait_for_timeout(300)
    pg.click("[data-open=guardian]"); pg.wait_for_timeout(2500)
    ok("drawer_stops_shell_first", not ev("__bos53.S.earOn") and not ev("__bos53.hr.status().connected") and not ev("__fakeHR.dev.gatt.connected"))
    fr = pg.frame_locator("#frame")
    ok("guardian_present", fr.locator("#guardian").count() == 1)
    ok("consent_default_off", not fr.locator("#guardSave").is_checked() and not fr.locator("#insSave").is_checked() and not fr.locator("#saveGuard5").is_checked())
    ls = ev("Object.keys(localStorage)")
    ok("nothing_persisted_without_consent", "breath-guardian-45-v1" not in ls and "breath-insights-47" not in ls, ls)
    ok("drawer_has_own_stop_all", fr.locator("#stopAll5").count() == 1)
    fr.locator("#stopAll5").click(); pg.wait_for_timeout(300)
    ok("drawer_stop_all_runs", "נשלחו פקודות עצירה" in fr.locator("#privacyStatus5").text_content(), fr.locator("#privacyStatus5").text_content())
    ok("drawer_connect_separate_hr_honesty", "—" in fr.locator("#bleRate").text_content())
    pg.screenshot(path=str(SH / "12-drawer-guardian.png"))
    pg.click("#drawerClose"); pg.wait_for_timeout(400)
    ok("drawer_close_unloads_52", ev("document.getElementById('frame').getAttribute('src')") == "about:blank")
    ok("shell_resumes_after_drawer", ev("__bos53.lungs.stats().kind") == "webgl" and ev("!document.getElementById('drawer').hidden") is False)

    # 5.3 itself never writes storage
    ok("shell_writes_no_storage", ev("localStorage.length") == 0, ev("Object.keys(localStorage)"))
    b.close()

ok("no_js_errors", not errors, errors[:3] if errors else None)
passed = sum(checks.values())
(H / "SHELL-TEST-RESULTS-5.3.json").write_text(json.dumps({
    "date": time.strftime("%Y-%m-%d %H:%M"), "environment": "Windows 11, Chrome headless, SwiftShader, fake Web Bluetooth",
    "checks": checks, "notes": notes, "passed": passed, "total": len(checks), "errors": errors,
    "limitations": "Heart rate tested with a simulated GATT device only; no real chest strap or watch. HRV is not computed anywhere."
}, ensure_ascii=False, indent=1), encoding="utf-8")
print(f"{passed}/{len(checks)} passed")
sys.exit(0 if passed == len(checks) else 1)
