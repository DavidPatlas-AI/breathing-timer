"""Stage 1 screen checks for BREATH OS 5.4.

Run from this folder: python3 test_stage1.py
Uses Playwright. Prefers the Chrome channel, then common Linux Chromium paths.
WebGL, when it comes up, uses SwiftShader. A missing GPU is recorded, not invented.
"""
import json, pathlib
from playwright.sync_api import sync_playwright

HERE = pathlib.Path(__file__).parent
URL = (HERE / "index.html").resolve().as_uri() + "?test=1"
SHOTS = HERE / "shots"
SHOTS.mkdir(exist_ok=True)
checks, errors = {}, []

def ok(name, cond):
    checks[name] = bool(cond)
    print(("PASS " if cond else "FAIL ") + name)

def launch(p):
    args = ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]
    attempts = (
        {"channel": "chrome"},
        {"executable_path": "/usr/bin/chromium"},
        {"executable_path": "/usr/bin/google-chrome"},
        {},
    )
    last = None
    for extra in attempts:
        try:
            return p.chromium.launch(headless=True, args=args, **extra)
        except Exception as e:
            last = e
    raise last

BANNED = ("HRV", "שומר", "קליניקה", "קוהרנטיות", "מטפל", "דופק")

with sync_playwright() as p:
    browser = launch(p)
    page = browser.new_page(viewport={"width": 1280, "height": 800})
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(URL, wait_until="domcontentloaded", timeout=60000)
    page.wait_for_function("() => document.body.dataset.lungs", timeout=60000)
    ok("headline_hebrew", "קודם להקשיב, אחר כך להתכוונן" in page.text_content("#headline"))
    ok("lead_mentions_listening_then_easing", "מאטות בעדינות" in page.text_content("#lead"))
    ok("privacy_local_and_not_medical", "אין שמירת הקלטה" in page.text_content("#privacy") and "לא מכשיר רפואי" in page.text_content("#privacy"))
    ok("preview_is_not_claimed_as_your_breath", "עדיין לא הנשימה שלך" in page.text_content("#lungNote"))
    box = page.locator("#stop").bounding_box()
    ok("stop_visible_and_at_least_44px", box is not None and box["height"] >= 44 and box["width"] >= 44)
    body = page.inner_text("body")
    ok("no_clinic_or_admin_menus", all(word not in body for word in BANNED))
    ok("engines_present", page.evaluate("() => typeof BreathListen.createBreathListener === 'function' && typeof ShazamCore.createCoach === 'function' && typeof Stage1.createStage1Session === 'function'"))
    kind = page.evaluate("() => document.body.dataset.lungs")
    ok("lungs_mounted", kind in ("webgl", "canvas2d"))
    page.screenshot(path=str(SHOTS / "01-idle-desktop.png"))

    spikes = page.evaluate("""() => {
      const frames = BreathListen.synthFrames('spikes', {seconds: 36});
      return __bos54.feed(frames);
    }""")
    ok("spikes_do_not_start_guidance", spikes["phase"] == "listen" and spikes["breaths"] == 0 and spikes["suggestTap"] is True)
    ok("spikes_keep_lungs_at_rest", spikes["expansion"] < 0.45)
    ok("spike_status_offers_tap", "סמנו" in page.text_content("#status"))
    page.screenshot(path=str(SHOTS / "02-spikes.png"))

    page.evaluate("() => __bos54.stopAll('stopped')")
    ok("stop_returns_to_idle", page.evaluate("() => __bos54.state().phase") == "idle")
    ok("stop_copy", page.text_content("#status").strip() == "נעצר.")

    breath = page.evaluate("""() => {
      const frames = BreathListen.synthFrames('breath', {seconds: 36});
      return __bos54.feed(frames);
    }""")
    ok("periodic_breath_reaches_guide", breath["phase"] == "guide" and breath["targetRate"] < 12)
    ok("guided_rate_is_labelled_experimental", "ניסיוני" in page.text_content("#rateLine"))
    page.screenshot(path=str(SHOTS / "03-guide.png"))

    page.evaluate("() => __bos54.stopAll('stopped')")
    taps = page.evaluate("""() => {
      let st;
      for (let i = 0; i < 5; i++) st = __bos54.tapAt(i * 5);
      return st;
    }""")
    ok("taps_reach_guide_near_12", taps["phase"] == "guide" and abs(taps["detectedRate"] - 12) < 0.3)

    page.evaluate("() => __bos54.stopAll('stopped')")
    page.locator("#tap").focus()
    page.keyboard.press("Enter")
    for _ in range(4):
        page.wait_for_timeout(1000)
        page.keyboard.press("Enter")
    keyed = page.evaluate("() => __bos54.state()")
    ok("keyboard_can_mark_tap_breaths", keyed["input"] == "tap" and keyed["breaths"] >= 3)

    page.evaluate("() => __bos54.stopAll('stopped')")
    page.locator("#tap").click()
    released = page.evaluate("""() => {
      __bos54.setTime(5);
      const el = document.getElementById('tap');
      const r = el.getBoundingClientRect();
      el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, clientX: r.left + 12, clientY: r.top + 12, pointerId: 1, pointerType: 'touch', button: 0, buttons: 1 }));
      el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, clientX: 2, clientY: 2, pointerId: 1, pointerType: 'touch', button: 0, buttons: 0 }));
      __bos54.setTime(8);
      el.click();
      return __bos54.state();
    }""")
    ok("cancelled_press_does_not_drop_the_next_mark", released["input"] == "tap" and released["breaths"] >= 1)

    capped = page.evaluate("""() => {
      __bos54.stopAll('stopped');
      __bos54.setTime(0);
      __bos54.session.start('mic');
      const track = __bos54.armMic();
      __bos54.pump();
      __bos54.setTime(601);
      const after = __bos54.pump();
      return { phase: after.phase, stopReason: after.stopReason, mic: after.mic, stopped: track.stopped };
    }""")
    ok("time_cap_releases_the_microphone", capped["phase"] == "idle" and capped["stopReason"] == "max-time" and capped["mic"] is False and capped["stopped"] is True)
    ok("mic_denial_is_not_retried", page.evaluate("""() => __bos54.micRetryable({name:'NotAllowedError'}) === false && __bos54.micRetryable({name:'SecurityError'}) === false && __bos54.micRetryable({name:'OverconstrainedError'}) === true"""))

    phone = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    phone.on("pageerror", lambda e: errors.append("phone:" + str(e)))
    phone.goto(URL, wait_until="domcontentloaded", timeout=60000)
    phone.wait_for_function("() => document.body.dataset.lungs", timeout=60000)
    phone.screenshot(path=str(SHOTS / "04-phone.png"))
    vis = phone.evaluate("""() => {
      const h = document.querySelector('#headline').getBoundingClientRect();
      const s = document.querySelector('#stop').getBoundingClientRect();
      const g = document.querySelector('#gl').getBoundingClientRect();
      return {
        headlineInView: h.top >= 0 && h.bottom <= window.innerHeight && h.height > 20,
        stopInView: s.top >= 0 && s.bottom <= window.innerHeight && s.height >= 44,
        lungsVisible: g.height >= 120,
        privacyInView: document.querySelector('#privacy').getBoundingClientRect().bottom <= window.innerHeight + 1,
        noPageScroll: document.documentElement.scrollHeight <= window.innerHeight + 2
      };
    }""")
    ok("phone_headline_in_first_screen", vis["headlineInView"])
    ok("phone_stop_in_first_screen", vis["stopInView"])
    ok("phone_lungs_visible", vis["lungsVisible"])
    ok("phone_privacy_in_first_screen", vis["privacyInView"])
    ok("phone_no_scroll_needed", vis["noPageScroll"])
    phone.set_viewport_size({"width": 375, "height": 667})
    phone.wait_for_timeout(250)
    small = phone.evaluate("""() => {
      const g = document.querySelector('#gl').getBoundingClientRect();
      const p = document.querySelector('#privacy').getBoundingClientRect();
      const h = document.querySelector('#headline').getBoundingClientRect();
      return g.height >= 120 && h.top >= 0 && h.bottom <= innerHeight && p.bottom <= innerHeight + 1;
    }""")
    ok("small_phone_still_shows_lungs_headline_and_privacy", small)
    ok("no_page_errors", errors == [])

    browser.close()

out = {"passed": sum(1 for v in checks.values() if v), "failed": sum(1 for v in checks.values() if not v), "total": len(checks), "errors": errors, "checks": checks}
(HERE / "STAGE1-TEST-RESULTS.json").write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
print(f"{out['passed']}/{out['total']}")
if out["failed"] or errors:
    raise SystemExit(1)
