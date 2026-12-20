"""Claude Duet v10 checks.

Run from this folder: python3 test_v10.py
Node suites first, then headless Chrome at 1440×900, iPhone 12 (390×844)
and iPhone SE (375×667). Console errors and failed network requests must be zero.
"""
import json, pathlib, subprocess, sys, threading
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright

HERE = pathlib.Path(__file__).parent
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
    bad, http_bad = [], []
    for p in HERE.rglob("*"):
        if not p.is_file() or p.suffix.lower() in {".png", ".glb", ".webp", ".jpg", ".ico"}:
            continue
        rel = p.relative_to(HERE).as_posix()
        if rel.startswith("vendor/") or p.name.startswith("glb-guard") or p.suffix == ".py":
            continue
        if p.suffix == ".cjs" and "test" in p.name:
            continue
        text = p.read_text(encoding="utf-8", errors="replace")
        if (".." + "/") in text:
            bad.append(rel)
        if p.suffix in {".html", ".js"} and ("https://" in text or "http://" in text):
            http_bad.append(rel)
    ok("no_parent_paths", bad == [])
    ok("no_remote_urls_in_app", http_bad == [])
    if bad:
        print("parent paths:", bad)
    if http_bad:
        print("remote urls:", http_bad)
    html = (HERE / "index.html").read_text(encoding="utf-8")
    lungs = (HERE / "lungs3d.js").read_text(encoding="utf-8")
    missing = []
    for line in html.splitlines():
        line = line.strip()
        if line.startswith("<script src="):
            src = line.split('"', 2)[1]
            if not (HERE / src).is_file():
                missing.append(src)
    ok("script_sources_exist", missing == [])
    ok("no_google_fonts", "fonts.googleapis" not in html and "fonts.gstatic" not in html)
    ok("no_blob_urls", "_blob" not in html and "_blob" not in lungs)
    ok("no_pointerleave_cutoff", "pointerleave" not in html and "pointerleave" not in lungs)
    ok("pixel_ratio_caps_at_2", "Math.min(window.devicePixelRatio || 1, 2)" in lungs and "1.25" not in lungs)
    ok("antialias_forced_on", "antialias: true" in lungs)
    ok("fov_does_not_jump", "camera.fov = 44" not in lungs and "FOV = 32" in lungs)
    man = json.loads((HERE / "lungs" / "manifest.json").read_text(encoding="utf-8"))
    ok("manifest_gates_glb", man.get("hasGlb") is False and man.get("file") == "lungs.glb")
    ok("set_pointer_capture", "setPointerCapture" in html)
    for phrase in (
        "שזם נשימות",
        "קודם להקשיב, אחר כך להתכוונן",
        "התחל להקשיב",
        "סימון באצבע",
        "הדגמה לפגישה",
        "מצב הדגמה (סימולציה)",
        "חזרה לתרגול",
        "עיבוד מקומי בלבד בדפדפן, ללא הקלטה או שליחת אודיו",
        "אורגני חם",
        "הולוגרמה רגועה",
        "עצור",
    ):
        ok("copy_" + phrase[:12], phrase in html)

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, fmt, *args):
        return

def serve():
    httpd = ThreadingHTTPServer(("127.0.0.1", 0), Quiet)
    thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    thread.start()
    return httpd

def launch(p):
    args = ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]
    attempts = (
        {"executable_path": "/usr/local/bin/google-chrome"},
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

def settle(target):
    target.evaluate("""() => new Promise(resolve => {
      requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 80)));
    })""")

def watch(page, bag):
    page.on("pageerror", lambda e: bag.append("page:" + str(e)))
    page.on("console", lambda m: bag.append("console:" + m.text) if m.type == "error" else None)
    page.on("response", lambda r: bag.append("http %s %s" % (r.status, r.url)) if r.status >= 400 else None)
    page.on("requestfailed", lambda r: bag.append("failed " + r.url))

contained()
for script in (
    "breath-listen.test.cjs",
    "shazam-core.test.cjs",
    "glb-guard.test.cjs",
    "meeting-demo.test.cjs",
    "duet-hold.test.cjs",
):
    run_node(script)

httpd = serve()
URL = "http://127.0.0.1:%d/index.html?test=1" % httpd.server_address[1]

with sync_playwright() as p:
    browser = launch(p)
    page = browser.new_page(viewport={"width": 1440, "height": 900})
    net = []
    watch(page, net)
    page.goto(URL, wait_until="domcontentloaded", timeout=60000)
    page.wait_for_function("() => document.body.dataset.lungs && document.body.dataset.splash === 'off'", timeout=20000)
    page.wait_for_function("() => document.body.dataset.glb === 'absent' || document.body.dataset.glb === 'loaded' || document.body.dataset.glb === 'refused'", timeout=8000)
    ok("headline", page.text_content("#headline").strip() == "קודם להקשיב, אחר כך להתכוונן")
    ok("primary_cta", page.text_content("#start").strip() == "התחל להקשיב")
    ok("finger_option", page.text_content("#tap").strip() == "סימון באצבע")
    ok("meeting_demo_label", "הדגמה לפגישה" in page.text_content("#demo") and "45" in page.text_content("#demo"))
    ok("quiet_pill", page.text_content("#ambientLabel").strip() == "שקט — מוכן להקשבה")
    stop = page.locator("#stop").bounding_box()
    ok("stop_at_least_44px", stop and stop["height"] >= 44 and stop["width"] >= 44)
    ok("privacy_copy", "עיבוד מקומי בלבד בדפדפן, ללא הקלטה או שליחת אודיו" in page.text_content("#privacy"))
    ok("engines", page.evaluate("""() => typeof BreathListen.createBreathListener === 'function'
      && typeof ShazamCore.createCoach === 'function'
      && typeof DuetSession.createDuetSession === 'function'
      && typeof GlbGuard.inspect === 'function'
      && typeof GlbGuard.allowLocalModelFile === 'function'
      && typeof MeetingDemo.createMeetingDemo === 'function'
      && typeof LivingLungs3D.createLungScene === 'function'"""))
    kind = page.evaluate("() => document.body.dataset.lungs")
    ok("lungs_mounted", kind == "webgl")
    sharp = page.evaluate("""() => {
      const s = __duet.lungStats();
      const urls = performance.getEntriesByType('resource').map(r => r.name);
      return {
        antialias: s.antialias, pixelRatio: s.pixelRatio, fov: s.fov,
        lobes: s.anatomy.lobeCount, right: s.anatomy.rightLobes, left: s.anatomy.leftLobes,
        notch: s.anatomy.cardiacNotch, rings: s.anatomy.tracheaRings,
        bronchi: s.anatomy.bronchiSegments, diaphragm: s.anatomy.hasDiaphragm,
        particles: s.anatomy.hasParticles, names: s.anatomy.names,
        centers: s.anatomy.centers,
        glbAsked: urls.some(u => u.includes('lungs.glb')),
        manifest: urls.some(u => u.includes('manifest.json')),
        kids: [...document.querySelector('#gl').children].map(el => el.tagName)
      };
    }""")
    ok("retina_settings", sharp["antialias"] is True and sharp["pixelRatio"] <= 2 and sharp["pixelRatio"] >= 1 and sharp["fov"] == 32)
    ok("five_distinct_lobes", sharp["lobes"] == 5 and sharp["right"] == 3 and sharp["left"] == 2 and sharp["names"] == ["RU", "RM", "RL", "LU", "LL"])
    ok("notch_rings_bronchi", sharp["notch"] is True and sharp["rings"] >= 12 and sharp["bronchi"] >= 8 and sharp["diaphragm"] is True and sharp["particles"] is True)
    by = {c["name"]: c for c in sharp["centers"]}
    ok("lobes_are_separated", by["RU"]["y"] > by["RL"]["y"] + 0.25 and by["RM"]["z"] > by["RL"]["z"] and by["LU"]["y"] > by["LL"]["y"] + 0.2)
    ok("no_text_over_the_lungs", sharp["kids"] == ["CANVAS"])
    ok("manifest_without_glb_fetch", sharp["manifest"] is True and sharp["glbAsked"] is False and page.evaluate("() => document.body.dataset.glb") == "absent")
    touch = page.evaluate("() => getComputedStyle(document.querySelector('#gl canvas')).touchAction")
    ok("lung_card_scrolls_vertically", touch == "pan-y")
    released = page.evaluate("""() => {
      const gl = document.querySelector('#gl');
      const fire = (type, id, x, y, el) => (el || gl).dispatchEvent(new PointerEvent(type, {
        pointerId: id, clientX: x, clientY: y, bubbles: true, cancelable: true, pointerType: 'touch'
      }));
      fire('pointerdown', 7, 200, 240);
      fire('pointerup', 7, 200, 700, document.body);
      const afterRelease = __duet.lungStats().pointers;
      fire('pointerdown', 8, 200, 240);
      const held = __duet.lungStats();
      fire('pointermove', 8, 320, 246);
      const turned = __duet.lungStats();
      fire('pointerup', 8, 320, 246, document.body);
      return { afterRelease, held: held.pointers, turned: Math.abs(turned.camera.targetTheta - held.camera.targetTheta) > 0.01 };
    }""")
    ok("outside_release_does_not_stick", released["afterRelease"] == 0 and released["held"] == 1 and released["turned"])
    settle(page)
    page.screenshot(path=str(SHOTS / "01-desktop-1440.png"))
    hold = page.evaluate("""() => {
      const btn = document.querySelector('#tap');
      let captured = 0;
      const orig = btn.setPointerCapture.bind(btn);
      btn.setPointerCapture = (id) => { captured++; try { orig(id); } catch (e) {} };
      const fire = (type) => btn.dispatchEvent(new PointerEvent(type, {
        pointerId: 4, bubbles: true, cancelable: true, pointerType: 'touch', clientX: 40, clientY: 40
      }));
      const before = __duet.state().expansion;
      fire('pointerdown');
      const down = __duet.state();
      fire('pointerleave');
      const still = __duet.state();
      fire('pointerup');
      const up = __duet.state();
      return {
        captured, before,
        down: down.fingerDown === true && down.expansion >= 0.7 && down.input === 'tap',
        still: still.fingerDown === true,
        up: up.fingerDown === false
      };
    }""")
    ok("hold_uses_pointer_capture", hold["captured"] >= 1 and hold["down"] and hold["still"] and hold["up"])
    page.evaluate("() => __duet.stopAll('stopped')")
    stopped = page.evaluate("""() => {
      const btn = document.querySelector('#tap');
      const fire = (type) => btn.dispatchEvent(new PointerEvent(type, {
        pointerId: 11, bubbles: true, cancelable: true, pointerType: 'touch', clientX: 40, clientY: 40
      }));
      fire('pointerdown');
      __duet.stopAll('stopped');
      return new Promise((resolve) => {
        setTimeout(() => {
          fire('pointerup');
          btn.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
          const st = __duet.state();
          resolve({ phase: st.phase, fingerDown: st.fingerDown });
        }, 800);
      });
    }""")
    ok("stop_does_not_restart_hold", stopped["phase"] == "idle" and stopped["fingerDown"] is False)
    reused = page.evaluate("""() => {
      const btn = document.querySelector('#tap');
      const fire = (type) => btn.dispatchEvent(new PointerEvent(type, {
        pointerId: 1, bubbles: true, cancelable: true, pointerType: 'mouse', button: 0, clientX: 40, clientY: 40
      }));
      fire('pointerdown');
      __duet.stopAll('stopped');
      fire('pointerdown');
      const again = __duet.state();
      fire('pointerup');
      const lifted = __duet.state();
      fire('pointerdown');
      const third = __duet.state();
      fire('pointerup');
      __duet.stopAll('stopped');
      return {
        again: again.fingerDown === true && again.expansion >= 0.7,
        lifted: lifted.fingerDown === false,
        third: third.fingerDown === true
      };
    }""")
    ok("reused_pointer_ends_the_next_hold", reused["again"] and reused["lifted"] and reused["third"])
    page.evaluate("() => __duet.stopAll('stopped')")

    spikes = page.evaluate("""() => __duet.feed(BreathListen.synthFrames('spikes', {seconds: 36}))""")
    ok("spikes_do_not_guide", spikes["phase"] == "listen" and spikes["breaths"] == 0 and spikes["suggestTap"] is True and spikes["expansion"] < 0.45)
    ok("noise_pill", page.text_content("#ambientLabel").strip() == "יש רעש רקע — מומלץ סימון באצבע")
    settle(page)
    page.screenshot(path=str(SHOTS / "02-noise.png"))
    page.evaluate("() => __duet.stopAll('stopped')")

    quiet = page.evaluate("""() => {
      const st = __duet.feed(BreathListen.synthFrames('quiet', {seconds: 36}));
      return { ambient: st.ambient, suggest: st.suggestTap, pill: document.getElementById('ambientLabel').textContent };
    }""")
    ok("quiet_wait_is_not_called_noise", quiet["suggest"] is True and quiet["ambient"] == "quiet" and quiet["pill"].strip() == "שקט — מוכן להקשבה")
    page.evaluate("() => __duet.stopAll('stopped')")

    breath = page.evaluate("""() => __duet.feed(BreathListen.synthFrames('breath', {seconds: 36}))""")
    ok("breath_reaches_coach", breath["phase"] == "guide" and breath["targetRate"] < 12)
    settle(page)
    page.screenshot(path=str(SHOTS / "03-guide.png"))
    page.evaluate("() => __duet.stopAll('stopped')")

    capped = page.evaluate("""() => {
      __duet.stopAll('stopped');
      __duet.setTime(0);
      __duet.session.start('mic');
      const track = __duet.armMic();
      __duet.pump();
      __duet.setTime(601);
      const after = __duet.pump();
      return { phase: after.phase, stopReason: after.stopReason, mic: after.mic, stopped: track.stopped };
    }""")
    ok("ten_minute_cap_releases_mic", capped["phase"] == "idle" and capped["stopReason"] == "max-time" and capped["mic"] is False and capped["stopped"] is True)

    hidden = page.evaluate("""() => {
      __duet.stopAll('stopped');
      __duet.session.start('tap');
      document.dispatchEvent(new Event('visibilitychange'));
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      document.dispatchEvent(new Event('visibilitychange'));
      return __duet.state().phase;
    }""")
    ok("hidden_tab_stops", hidden == "idle")

    listen = page.evaluate("() => __duet.demoAt(6)")
    ok("demo_listen", listen["stage"] == "listen" and listen["rate"] == 16 and listen["liveMic"] is False)
    ok("demo_badge", page.text_content("#badge").strip() == "מצב הדגמה (סימולציה)" and page.locator("#badge").is_visible())
    settle(page)
    page.screenshot(path=str(SHOTS / "04-demo.png"))
    slow = page.evaluate("() => __duet.demoAt(30)")
    ok("demo_slow", slow["stage"] == "slow" and slow["coachRate"] == 11 and page.locator("#badge").is_visible())
    done = page.evaluate("() => __duet.demoAt(45)")
    ok("demo_summary", done["done"] is True and done["summary"]["startRate"] == 16 and done["summary"]["endRate"] == 7)
    ok("summary_card", "חזרה לתרגול" in page.text_content("#sumBack") and "16" in page.text_content("#sumRates") and "7" in page.text_content("#sumRates"))
    ok("badge_through_summary", page.locator("#badge").is_visible() and page.text_content("#badge").strip() == "מצב הדגמה (סימולציה)")
    settle(page)
    page.screenshot(path=str(SHOTS / "05-summary.png"))
    page.locator("#sumBack").click()
    ok("summary_returns", page.evaluate("() => document.body.dataset.phase") == "idle" and page.locator("#start").is_visible())

    guard = page.evaluate("""() => {
      const bad = GlbGuard.inspect(JSON.stringify({asset:{version:'2.0'}, buffers:[{uri:'https://evil.example/a.bin'}]}));
      const proto = GlbGuard.inspect(JSON.stringify({asset:{version:'2.0'}, images:[{uri:'//cdn.example/a.png'}]}));
      const good = GlbGuard.inspect(JSON.stringify({asset:{version:'2.0'}, buffers:[{byteLength:4}]}));
      return {
        bad: bad.ok, proto: proto.ok, good: good.ok, reason: bad.reason,
        file: GlbGuard.allowLocalModelFile('lungs.glb'),
        remote: GlbGuard.allowLocalModelFile('https://evil.example/lungs.glb')
      };
    }""")
    ok("page_refuses_remote_glb", guard["bad"] is False and guard["proto"] is False and guard["reason"] == "external-url" and guard["good"] is True and guard["file"] is True and guard["remote"] is False)

    page.evaluate("() => __duet.setLook('holo')")
    ok("holo_look", page.evaluate("() => document.body.dataset.look") == "holo" and page.locator("#lookHolo").get_attribute("aria-pressed") == "true")
    settle(page)
    page.screenshot(path=str(SHOTS / "06-holo.png"))
    page.evaluate("() => __duet.setLook('organic')")

    def phone_check(width, height, shot):
        bag = []
        phone = browser.new_page(viewport={"width": width, "height": height}, device_scale_factor=2, is_mobile=True, has_touch=True)
        watch(phone, bag)
        phone.goto(URL, wait_until="networkidle", timeout=60000)
        phone.wait_for_function("() => document.body.dataset.splash === 'off' && document.body.dataset.glb === 'absent' && document.body.dataset.lungs === 'webgl'", timeout=20000)
        settle(phone)
        phone.screenshot(path=str(SHOTS / shot))
        vis = phone.evaluate("""() => {
          const box = id => document.querySelector(id).getBoundingClientRect();
          const h = box('#headline'), s = box('#stop'), g = box('#gl'), a = box('#start'), t = box('#tap'), p = box('#ambient'), d = box('#demo'), more = box('#more');
          const inside = el => el.top >= -1 && el.bottom <= window.innerHeight + 2 && el.height > 8;
          const stats = __duet.lungStats();
          const urls = performance.getEntriesByType('resource').map(r => r.name);
          return {
            headline: inside(h), stop: inside(s) && s.height >= 44, lungs: g.height >= 140,
            start: inside(a), tap: inside(t), pill: inside(p), demo: inside(d),
            extrasBelow: more.top >= window.innerHeight - 8,
            noX: document.documentElement.scrollWidth <= window.innerWidth + 1,
            pixelRatio: stats.pixelRatio, fov: stats.fov, antialias: stats.antialias,
            canvasOnly: [...document.querySelector('#gl').children].every(el => el.tagName === 'CANVAS'),
            glb: urls.some(u => u.includes('lungs.glb'))
          };
        }""")
        phone.close()
        net.extend(bag)
        return vis

    vis390 = phone_check(390, 844, "07-iphone-390.png")
    ok("iphone_390_first_screen", all(vis390[k] for k in ("headline", "stop", "lungs", "start", "tap", "pill", "demo", "extrasBelow", "noX", "canvasOnly")) and vis390["glb"] is False)
    ok("iphone_390_retina", vis390["pixelRatio"] == 2 and vis390["fov"] == 32 and vis390["antialias"] is True)
    if not all(vis390[k] for k in ("headline", "stop", "lungs", "start", "tap", "pill", "demo", "extrasBelow", "noX")):
        print("390", vis390)
    vis375 = phone_check(375, 667, "08-iphone-se.png")
    ok("iphone_se_first_screen", all(vis375[k] for k in ("headline", "stop", "lungs", "start", "tap", "pill", "demo", "extrasBelow", "noX", "canvasOnly")) and vis375["glb"] is False)
    ok("iphone_se_retina", vis375["pixelRatio"] == 2 and vis375["fov"] == 32 and vis375["antialias"] is True)
    if not all(vis375[k] for k in ("headline", "stop", "lungs", "start", "tap", "pill", "demo", "extrasBelow", "noX")):
        print("375", vis375)

    ok("zero_console_and_network_errors", net == [])
    if net:
        print("NETWORK/CONSOLE", net[:30])
    browser.close()

httpd.shutdown()
out = {"passed": sum(1 for v in checks.values() if v), "failed": sum(1 for v in checks.values() if not v), "total": len(checks), "problems": net, "checks": checks}
(HERE / "V10-TEST-RESULTS.json").write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
print("%d/%d" % (out["passed"], out["total"]))
if out["failed"] or net:
    raise SystemExit(1)
