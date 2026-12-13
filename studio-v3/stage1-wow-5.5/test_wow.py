"""Stage 1 wow screen checks.

Run from this folder: python3 test_wow.py
Node suites run first. Playwright then opens index.html on desktop, 390×844, and 375×667.
"""
import json, pathlib, subprocess, sys
from playwright.sync_api import sync_playwright

HERE = pathlib.Path(__file__).parent
URL = (HERE / "index.html").resolve().as_uri() + "?test=1"
SHOTS = HERE / "shots"
SHOTS.mkdir(exist_ok=True)
checks, errors = {}, []

def ok(name, cond):
    checks[name] = bool(cond)
    print(("PASS " if cond else "FAIL ") + name)

def run_node(script):
    proc = subprocess.run(["node", script], cwd=HERE, text=True, capture_output=True)
    print(proc.stdout, end="")
    if proc.stderr:
        print(proc.stderr, end="", file=sys.stderr)
    ok("node_" + script.replace(".cjs", "").replace(".js", ""), proc.returncode == 0)

def contained():
    bad = []
    http_bad = []
    ours = []
    for p in HERE.rglob("*"):
        if not p.is_file():
            continue
        if p.suffix.lower() in {".png", ".glb", ".webp", ".jpg"}:
            continue
        rel = p.relative_to(HERE).as_posix()
        if rel.startswith("vendor/"):
            continue
        text = p.read_text(encoding="utf-8", errors="replace")
        parent = ".." + "/"
        if parent in text and p.name != "test_wow.py":
            bad.append(rel)
        ours.append(rel)
        # The guard names the schemes it refuses. Everything else must not.
        if p.name.startswith("glb-guard"):
            continue
        if p.suffix in {".html", ".js", ".cjs"} and ("https://" in text or "http://" in text):
            http_bad.append(rel)
    ok("no_parent_paths", bad == [])
    if bad:
        print("parent paths:", bad)
    ok("no_remote_urls_in_app", http_bad == [])
    if http_bad:
        print("remote urls:", http_bad)
    html = (HERE / "index.html").read_text(encoding="utf-8")
    missing = []
    for line in html.splitlines():
        line = line.strip()
        if line.startswith("<script src="):
            src = line.split('"', 2)[1]
            if not (HERE / src).is_file():
                missing.append(src)
    ok("script_sources_exist", missing == [])

def launch(p):
    args = ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]
    attempts = (
        {"executable_path": "/usr/bin/google-chrome"},
        {"executable_path": "/usr/bin/chromium"},
        {"channel": "chrome"},
        {},
    )
    last = None
    for extra in attempts:
        try:
            return p.chromium.launch(headless=True, args=args, **extra)
        except Exception as e:
            last = e
    raise last

def in_view(box, height, slack=2):
    return box is not None and box["height"] > 8 and box["y"] >= -1 and box["y"] + box["height"] <= height + slack

def settle(target):
    target.evaluate("""() => new Promise(resolve => {
      requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 60)));
    })""")

contained()
for script in (
    "breath-listen.test.cjs",
    "shazam-core.test.cjs",
    "glb-guard.test.cjs",
    "meeting-demo.test.cjs",
    "today.test.cjs",
):
    run_node(script)

with sync_playwright() as p:
    browser = launch(p)
    page = browser.new_page(viewport={"width": 1280, "height": 800})
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(URL, wait_until="domcontentloaded", timeout=60000)
    page.wait_for_function("() => document.body.dataset.lungs && document.body.dataset.splash === 'off'", timeout=20000)
    page.wait_for_function("() => document.body.dataset.glb === 'absent' || document.body.dataset.glb === 'loaded' || document.body.dataset.glb === 'refused'", timeout=8000)
    ok("headline", page.text_content("#headline").strip() == "קודם להקשיב, אחר כך להתכוונן")
    ok("subtitle", "מאטות בעדינות" in page.text_content("#lead"))
    ok("primary_cta", page.text_content("#start").strip() == "התחל להקשיב")
    ok("finger_option", page.text_content("#tap").strip() == "סימון באצבע")
    ok("meeting_demo_label", "הדגמה לפגישה" in page.text_content("#demo") and "45" in page.text_content("#demo"))
    ok("quiet_pill", page.text_content("#ambientLabel").strip() == "שקט — מוכן להקשבה")
    stop = page.locator("#stop").bounding_box()
    ok("stop_at_least_44px", stop and stop["height"] >= 44 and stop["width"] >= 44)
    ok("privacy_copy", "ללא הקלטה" in page.text_content("#privacy") and "אינו מכשיר רפואי" in page.text_content("#privacy"))
    ok("engines", page.evaluate("""() => typeof BreathListen.createBreathListener === 'function'
      && typeof ShazamCore.createCoach === 'function'
      && typeof Stage1.createStage1Session === 'function'
      && typeof GlbGuard.inspect === 'function'
      && typeof MeetingDemo.createMeetingDemo === 'function'"""))
    kind = page.evaluate("() => document.body.dataset.lungs")
    ok("lungs_mounted", kind in ("webgl", "canvas2d"))
    splash = page.evaluate("""() => {
      const loader = document.querySelector('#loader').getBoundingClientRect();
      const card = document.querySelector('#gl').getBoundingClientRect();
      const h = document.querySelector('#headline').getBoundingClientRect();
      const covers = loader.top <= h.top && loader.bottom >= h.bottom && loader.left <= h.left && loader.right >= h.right && loader.height > h.height;
      return {
        coversHeadline: covers,
        insideCard: loader.top >= card.top - 1 && loader.bottom <= card.bottom + 1,
        gone: document.body.dataset.splash === 'off'
      };
    }""")
    ok("splash_dismissed", splash["gone"])
    ok("splash_does_not_cover_the_headline", splash["coversHeadline"] is False and splash["insideCard"])
    touch = page.evaluate("""() => {
      const c = document.querySelector('#gl canvas');
      return c ? getComputedStyle(c).touchAction : '';
    }""")
    ok("lung_card_scrolls_vertically", touch == "pan-y")
    released = page.evaluate("""() => {
      const gl = document.querySelector('#gl');
      const fire = (type, id, x, y, el) => (el || gl).dispatchEvent(new PointerEvent(type, {
        pointerId: id, clientX: x, clientY: y, bubbles: true, cancelable: true, pointerType: 'touch'
      }));
      fire('pointerdown', 7, 180, 220);
      fire('pointerup', 7, 180, 760, document.body);
      const afterRelease = __wow.lungStats().pointers;
      fire('pointerdown', 8, 180, 220);
      const held = __wow.lungStats();
      fire('pointermove', 8, 260, 224);
      const turned = __wow.lungStats();
      fire('pointerup', 8, 260, 224, document.body);
      return {
        afterRelease,
        held: held.pointers,
        turned: Math.abs(turned.camera.targetTheta - held.camera.targetTheta) > 0.01
      };
    }""")
    ok("outside_release_does_not_stick", released["afterRelease"] == 0 and released["held"] == 1 and released["turned"])
    handoff = page.evaluate("""() => {
      const gl = document.querySelector('#gl');
      const canvas = gl.querySelector('canvas');
      const fire = (type, id, x, y, el) => (el || canvas).dispatchEvent(new PointerEvent(type, {
        pointerId: id, clientX: x, clientY: y, bubbles: true, cancelable: true, pointerType: 'touch'
      }));
      fire('pointerdown', 9, 180, 220, canvas);
      fire('pointermove', 9, 260, 224, canvas);
      const mid = __wow.lungStats();
      canvas.dispatchEvent(new PointerEvent('lostpointercapture', {
        pointerId: 9, bubbles: true, cancelable: true, pointerType: 'touch'
      }));
      const held = __wow.lungStats().pointers;
      fire('pointermove', 9, 340, 228, canvas);
      const later = __wow.lungStats();
      fire('pointerup', 9, 340, 228, document.body);
      return { held, stillTurning: Math.abs(later.camera.targetTheta - mid.camera.targetTheta) > 0.01 };
    }""")
    ok("capture_handoff_keeps_turning", handoff["held"] == 1 and handoff["stillTurning"])
    settle(page)
    page.screenshot(path=str(SHOTS / "01-idle-desktop.png"))

    spikes = page.evaluate("""() => {
      const frames = BreathListen.synthFrames('spikes', {seconds: 36});
      return __wow.feed(frames);
    }""")
    ok("spikes_do_not_guide", spikes["phase"] == "listen" and spikes["breaths"] == 0 and spikes["suggestTap"] is True and spikes["expansion"] < 0.45)
    ok("noise_pill", page.text_content("#ambientLabel").strip() == "יש רעש רקע — מומלץ סימון באצבע")
    settle(page)
    page.screenshot(path=str(SHOTS / "02-noise.png"))

    page.evaluate("() => __wow.stopAll('stopped')")
    ok("stop_idle", page.evaluate("() => __wow.state().phase") == "idle")

    quiet = page.evaluate("""() => {
      const frames = BreathListen.synthFrames('quiet', {seconds: 36});
      const st = __wow.feed(frames);
      return { ambient: st.ambient, suggest: st.suggestTap, pill: document.getElementById('ambientLabel').textContent };
    }""")
    ok("quiet_wait_is_not_called_noise", quiet["suggest"] is True and quiet["ambient"] == "quiet" and quiet["pill"].strip() == "שקט — מוכן להקשבה")
    page.evaluate("() => __wow.stopAll('stopped')")

    breath = page.evaluate("""() => {
      const frames = BreathListen.synthFrames('breath', {seconds: 36});
      return __wow.feed(frames);
    }""")
    ok("breath_reaches_coach", breath["phase"] == "guide" and breath["targetRate"] < 12)
    ok("guide_is_labelled_experimental", "ניסיוני" in page.text_content("#rateLine"))
    settle(page)
    page.screenshot(path=str(SHOTS / "03-guide.png"))

    page.evaluate("() => __wow.stopAll('stopped')")
    taps = page.evaluate("""() => {
      let st;
      for (let i = 0; i < 5; i++) st = __wow.tapAt(i * 5);
      return st;
    }""")
    ok("taps_reach_guide", taps["phase"] == "guide" and abs(taps["detectedRate"] - 12) < 0.3)

    page.evaluate("() => __wow.stopAll('stopped')")
    page.locator("#tap").focus()
    page.keyboard.press("Enter")
    for _ in range(4):
        page.wait_for_timeout(1000)
        page.keyboard.press("Enter")
    keyed = page.evaluate("() => __wow.state()")
    ok("keyboard_marks_taps", keyed["input"] == "tap" and keyed["breaths"] >= 3)

    capped = page.evaluate("""() => {
      __wow.stopAll('stopped');
      __wow.setTime(0);
      __wow.session.start('mic');
      const track = __wow.armMic();
      __wow.pump();
      __wow.setTime(601);
      const after = __wow.pump();
      return { phase: after.phase, stopReason: after.stopReason, mic: after.mic, stopped: track.stopped };
    }""")
    ok("ten_minute_cap_releases_mic", capped["phase"] == "idle" and capped["stopReason"] == "max-time" and capped["mic"] is False and capped["stopped"] is True)

    listen = page.evaluate("() => __wow.demoAt(6)")
    ok("demo_listen", listen["stage"] == "listen" and listen["label"] == "מקשיב לקצב שלך" and listen["rate"] == 16)
    ok("demo_badge", page.text_content("#badge").strip() == "מצב הדגמה (סימולציה)" and page.locator("#badge").is_visible())
    ok("demo_hides_live_pill", page.locator("#ambient").is_hidden() and page.locator("#start").is_hidden())
    settle(page)
    page.screenshot(path=str(SHOTS / "04-demo-listen.png"))
    together = page.evaluate("() => __wow.demoAt(16)")
    ok("demo_together", together["stage"] == "together" and together["label"] == "נושם איתך יחד" and together["rate"] == 16)
    settle(page)
    page.screenshot(path=str(SHOTS / "05-demo-together.png"))
    slow = page.evaluate("() => __wow.demoAt(30)")
    ok("demo_slow", slow["stage"] == "slow" and slow["label"] == "מאט איתך בהדרגה" and slow["rate"] < 16 and slow["coachRate"] == 11)
    settle(page)
    page.screenshot(path=str(SHOTS / "06-demo-slow.png"))
    done = page.evaluate("() => __wow.demoAt(45)")
    ok("demo_summary", done["done"] is True and done["summary"]["startRate"] == 16 and done["summary"]["endRate"] == 7)
    ok("summary_card", "חזרה לתרגול" in page.text_content("#sumBack") and "16" in page.text_content("#sumRates") and "7" in page.text_content("#sumRates"))
    settle(page)
    page.screenshot(path=str(SHOTS / "07-demo-summary.png"))
    page.locator("#sumBack").click()
    ok("summary_returns", page.evaluate("() => document.body.dataset.phase") == "idle" and page.locator("#start").is_visible())

    guard = page.evaluate("""() => {
      const bad = GlbGuard.inspect(JSON.stringify({asset:{version:'2.0'}, buffers:[{uri:'https://evil.example/a.bin'}]}));
      const good = GlbGuard.inspect(JSON.stringify({asset:{version:'2.0'}, buffers:[{byteLength:4}]}));
      return { bad: bad.ok, good: good.ok, reason: bad.reason };
    }""")
    ok("page_refuses_remote_glb", guard["bad"] is False and guard["reason"] == "external-url" and guard["good"] is True)

    labels = page.locator("#presetList .chip").all_text_contents()
    ok("presets_present", all(name in "".join(labels) for name in ("קוהרנטית 6/דקה", "הרגעה 4-7-8", "קופסה 4-4-4-4", "לפני שינה")))
    page.evaluate("""() => { localStorage.setItem('bos55-today-v1', JSON.stringify({date: new Date().toISOString().slice(0,10), seconds: 90})); }""")
    # date in the page uses local day, not UTC slice. Drive the ring through the button instead.
    stored = page.evaluate("""() => {
      const row = TodayRing.add(localStorage, 90, new Date());
      const before = document.getElementById('todayClock').textContent;
      document.getElementById('todayReset').click();
      const after = TodayRing.read(localStorage, new Date());
      return { added: row.seconds >= 90, reset: after.seconds === 0, before };
    }""")
    ok("today_ring_is_local_and_resets", stored["added"] and stored["reset"])

    def phone_check(width, height, shot):
        phone = browser.new_page(viewport={"width": width, "height": height}, device_scale_factor=2, is_mobile=True, has_touch=True)
        phone.on("pageerror", lambda e: errors.append(f"{width}:" + str(e)))
        phone.goto(URL, wait_until="domcontentloaded", timeout=60000)
        phone.wait_for_function("() => document.body.dataset.splash === 'off' && document.body.dataset.lungs", timeout=20000)
        settle(phone)
        phone.screenshot(path=str(SHOTS / shot))
        vis = phone.evaluate("""() => {
          const box = id => document.querySelector(id).getBoundingClientRect();
          const h = box('#headline'), s = box('#stop'), g = box('#gl'), a = box('#start'), t = box('#tap'), p = box('#ambient'), d = box('#demo'), more = box('#more');
          const inside = el => el.top >= -1 && el.bottom <= window.innerHeight + 2 && el.height > 8;
          return {
            headline: inside(h), stop: inside(s) && s.height >= 44, lungs: g.height >= 140,
            start: inside(a), tap: inside(t), pill: inside(p), demo: inside(d),
            extrasBelow: more.top >= window.innerHeight - 8,
            noX: document.documentElement.scrollWidth <= window.innerWidth + 1
          };
        }""")
        phone.close()
        return vis

    vis390 = phone_check(390, 844, "08-iphone-390.png")
    ok("iphone_390_first_screen", all(vis390[k] for k in ("headline", "stop", "lungs", "start", "tap", "pill", "demo", "extrasBelow", "noX")))
    if not all(vis390.values()):
        print("390", vis390)
    vis375 = phone_check(375, 667, "09-iphone-375.png")
    ok("iphone_375_first_screen", all(vis375[k] for k in ("headline", "stop", "lungs", "start", "tap", "pill", "demo", "extrasBelow", "noX")))
    if not all(vis375.values()):
        print("375", vis375)
    ok("no_page_errors", errors == [])
    if errors:
        print(errors)
    browser.close()

out = {"passed": sum(1 for v in checks.values() if v), "failed": sum(1 for v in checks.values() if not v), "total": len(checks), "errors": errors, "checks": checks}
(HERE / "WOW-TEST-RESULTS.json").write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
print(f"{out['passed']}/{out['total']}")
if out["failed"] or errors:
    raise SystemExit(1)
