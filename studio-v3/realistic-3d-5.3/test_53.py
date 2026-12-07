"""BREATH OS 5.3 browser checks (desktop, mobile, WebGL vs fallback).
Run: python test_53.py   (Python Playwright + installed Chrome; set PYTHONUTF8=1 on Windows)
Page time is accelerated 8x via an init script so guided sessions finish quickly.
WebGL runs on SwiftShader (software GPU) in headless mode: FPS here is NOT device performance.
"""
import base64, json, pathlib, struct, sys, time
from playwright.sync_api import sync_playwright

H = pathlib.Path(__file__).resolve().parent
URL = (H / "index.html").as_uri() + "?test"
SPEED = """(() => { const real = performance.now.bind(performance); const t0 = real();
  performance.now = () => t0 + (real() - t0) * 8; })();"""
GL_ARGS = ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]
checks, errors, notes = {}, [], {}
SH = H / "shots"; SH.mkdir(exist_ok=True)

def ok(name, cond, note=None):
    checks[name] = bool(cond)
    if note is not None: notes[name] = note
    print(("PASS " if cond else "FAIL ") + name + (f"  ({note})" if note is not None else ""))

def tiny_gltf(path):
    pos = struct.pack("<9f", 0, 0, 0, 1, 0, 0, 0, 1, 0)
    g = {"asset": {"version": "2.0"}, "scenes": [{"nodes": [0]}], "scene": 0, "nodes": [{"mesh": 0}],
         "meshes": [{"primitives": [{"attributes": {"POSITION": 0}}]}],
         "buffers": [{"byteLength": len(pos), "uri": "data:application/octet-stream;base64," + base64.b64encode(pos).decode()}],
         "bufferViews": [{"buffer": 0, "byteLength": len(pos)}],
         "accessors": [{"bufferView": 0, "componentType": 5126, "count": 3, "type": "VEC3", "min": [0, 0, 0], "max": [1, 1, 0]}]}
    path.write_text(json.dumps(g), encoding="utf-8")

with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome", args=GL_ARGS)
    ctx = b.new_context(viewport={"width": 1440, "height": 900})
    ctx.add_init_script(SPEED)
    pg = ctx.new_page()
    reqs = []
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.on("console", lambda m: m.type == "error" and errors.append("console: " + m.text))
    pg.on("request", lambda r: reqs.append(r.url))
    pg.goto(URL, wait_until="domcontentloaded", timeout=120000); pg.wait_for_timeout(3500)
    st = pg.evaluate("__bos53.lungs.stats()")
    A = st["anatomy"]
    ok("true_webgl", st["kind"] == "webgl" and "WebGL" in st["renderer"], st["renderer"])
    ok("gpu_geometry_rendered", st["triangles"] > 50000, f'{st["triangles"]} triangles/frame, {st["calls"]} draw calls')
    ok("lobes_right3_left2", A["lobes"][0] == [0, 1, 2] and A["lobes"][1] == [0, 2])
    ok("asymmetry_right_wider_left_taller", A["widths"][0] > A["widths"][1] and A["heights"][1] > A["heights"][0], f'w={A["widths"]} h={A["heights"]}')
    ok("airways_and_rings", A["bronchiTriangles"] > 2000 and A["cartilageRings"] >= 10, f'{A["bronchiTriangles"]} tris, {A["cartilageRings"]} rings')
    ok("separate_vessel_meshes", A["separateVesselMeshes"] == 4 and A["vesselTriangles"] > 2000 and A["capillarySegments"] > 500, f'{A["vesselTriangles"]} tris, {A["capillarySegments"]} capillary lines')
    ok("bloom_pipeline", st["bloom"])
    vendor = [u for u in reqs if "vendor/three" in u]
    remote = [u for u in reqs if u.startswith("http") and "fonts.g" not in u]
    ok("three_vendored_locally", len(vendor) >= 9 and all(u.startswith("file:") for u in vendor) and not remote, f"{len(vendor)} local vendor files, remote(non-font)={len(remote)}")
    pg.screenshot(path=str(SH / "01-desktop-holo.png"))

    # --- anatomy controls
    pg.click("[data-tab=anatomy]")
    for m in ["tissue", "xray", "thermal", "holo"]:
        pg.click(f"[data-mode={m}]"); pg.wait_for_timeout(500)
        if m != "holo": pg.screenshot(path=str(SH / f"02-mode-{m}.png"))
    ok("modes_switch", pg.evaluate("__bos53.lungs.stats().mode") == "holo")
    pg.uncheck("[data-layer=vessels]"); pg.wait_for_timeout(200)
    v = pg.evaluate("__bos53.lungs.stats().visible")
    ok("layer_toggle", v["vessels"] is False and v["bronchi"] is True)
    pg.check("[data-layer=vessels]"); pg.check("[data-layer=lobes]"); pg.wait_for_timeout(400)
    pg.screenshot(path=str(SH / "03-lobes.png")); pg.uncheck("[data-layer=lobes]")
    pg.click("[data-view=side]"); pg.wait_for_timeout(1500)
    cam = pg.evaluate("__bos53.lungs.stats().camera")
    ok("side_view", abs(cam["theta"] - 1.571) < .15, cam)
    pg.screenshot(path=str(SH / "04-side.png"))
    pg.click("[data-view=front]"); pg.wait_for_timeout(800)
    # drag orbit
    box = pg.locator("#gl canvas").bounding_box()
    pg.mouse.move(box["width"] / 2, box["height"] / 2); pg.mouse.down(); pg.mouse.move(box["width"] / 2 + 160, box["height"] / 2, steps=8); pg.mouse.up(); pg.wait_for_timeout(600)
    ok("orbit_drag", abs(pg.evaluate("__bos53.lungs.stats().camera.theta")) > .4)
    # local glTF import (never uploaded)
    g = H / "shots" / "_tiny.gltf"; tiny_gltf(g)
    before = len(reqs)
    pg.set_input_files("#glb", str(g)); pg.wait_for_timeout(800)
    ok("local_model_import", pg.evaluate("__bos53.lungs.stats().visible.model") and "_tiny.gltf" in pg.text_content("#modelSrc") and not [u for u in reqs[before:] if u.startswith("http")])
    pg.click("#clearModel"); ok("model_clear", not pg.evaluate("__bos53.lungs.stats().visible.model"))
    g.unlink()

    # --- manual listening via Space (2 s inhale / 3 s exhale page time)
    pg.click("[data-tab=listen]")
    pg.click("#lbtn")
    for i in range(3):
        pg.keyboard.down("Space"); pg.wait_for_timeout(250); pg.keyboard.up("Space"); pg.wait_for_timeout(375)
    pg.keyboard.down("Space"); pg.wait_for_timeout(60)
    pg.wait_for_selector("#profileBox:not([hidden])", timeout=30000)
    rate = float(pg.text_content("#prRate"))
    ok("manual_profile", 10 <= rate <= 14, rate)
    pg.keyboard.up("Space")
    # sync: same pace, check phase continuity of the guide expansion
    # one in-page roundtrip: with the x8 test clock under SwiftShader, separate clicks would outlive the manual marks ("marks went stale")
    pg.evaluate("document.getElementById('toSync').click(); document.querySelector('[data-goal=same]').click(); document.getElementById('syncStart').click()"); pg.wait_for_timeout(200)
    ok("guide_running", pg.evaluate("__bos53.S.mode") == "guiding")
    pg.screenshot(path=str(SH / "05-profile.png"))  # taken after the guide check: a slow screenshot under SwiftShader (x8 test clock) would make the manual marks look stale
    exps = pg.evaluate("""async () => { const out=[]; for (let i=0;i<60;i++){ await new Promise(r=>requestAnimationFrame(r)); out.push(__bos53.lungs.stats().expansion);} return out; }""")
    jump = max(abs(a - b) for a, b in zip(exps, exps[1:]))
    ok("phase_continuity", jump < .2 and max(exps) - min(exps) > .05, f"max frame jump {jump:.3f}")
    ok("lungs_deform_with_phase", pg.evaluate("__bos53.lungs.stats().lungScale") > 1.0)
    pg.wait_for_timeout(1500)
    pg.screenshot(path=str(SH / "06-guiding.png"))
    pg.click("#stopAll"); pg.wait_for_timeout(200)
    ok("stop_all", pg.evaluate("__bos53.S.mode") != "guiding" and pg.evaluate("__bos53.S.earOn") is False)

    # --- demo + edge coach (needs ongoing marks: demo breather supplies them)
    pg.click("[data-tab=listen]"); pg.select_option("#srcSel", "demo"); pg.click("#lbtn")
    pg.wait_for_selector("#profileBox:not([hidden])", timeout=20000)
    pg.click("#toSync"); pg.click("[data-goal=edge]"); pg.click("#syncStart")
    pg.wait_for_function("__bos53.S.coach && __bos53.S.coach.state().edge", timeout=90000)
    ok("edge_found_demo", pg.text_content("#sgEdge") != "—", pg.text_content("#sgEdge"))
    pg.click("#syncStop")

    # --- microphone without permission abstains, no profile invented
    pg.click("[data-tab=listen]"); pg.select_option("#srcSel", "mic"); pg.click("#lbtn"); pg.wait_for_timeout(1500)
    ok("mic_denied_abstains", pg.evaluate("__bos53.S.profile") is None or pg.evaluate("__bos53.S.profile.source") != "acoustic-periodicity")
    pg.click("#stopAll"); pg.select_option("#srcSel", "manual")

    # --- Ear: needs route confirmation; devicechange revokes
    pg.click("[data-tab=ear]"); pg.click("#earStart"); pg.wait_for_timeout(200)
    ok("ear_requires_route", pg.evaluate("__bos53.S.earOn") is False)
    pg.check("#route"); pg.click("#earStart"); pg.wait_for_timeout(600)
    ok("ear_starts_with_route", pg.evaluate("__bos53.S.earOn") is True)
    ok("bar_shows_illustrative_cycle", pg.text_content("#inSec") != "—")
    pg.evaluate("navigator.mediaDevices.dispatchEvent(new Event('devicechange'))"); pg.wait_for_timeout(200)
    ok("devicechange_revokes", pg.evaluate("__bos53.S.earOn") is False and not pg.is_checked("#route"))

    # --- full 5.2 accessible in drawer
    pg.click("[data-open=guardian]"); pg.wait_for_timeout(2500)
    fr = pg.frame_locator("#frame")
    ok("classic_52_guardian_available", fr.locator("#guardian").count() == 1 and fr.locator("#szListen").count() == 1)
    pg.screenshot(path=str(SH / "07-drawer-52.png"))
    pg.click("#drawerClose")

    # honesty: no fabricated physiological numbers
    txt = pg.text_content(".layout")
    ok("no_fake_metrics", "92%" not in txt and "bpm" not in txt and "לא נמדד" in txt, f"92%={'92%' in txt} bpm={'bpm' in txt} notmeasured={'לא נמדד' in txt}")

    # --- mobile
    m = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    m.add_init_script(SPEED)
    mp = m.new_page(); mp.on("pageerror", lambda e: errors.append("mobile: " + str(e)))
    mp.goto(URL, wait_until="domcontentloaded", timeout=120000); mp.wait_for_timeout(3000)
    ok("mobile_no_overflow", mp.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"))
    ok("mobile_webgl", mp.evaluate("__bos53.lungs.stats().kind") == "webgl")
    lb = mp.locator("#lbtn").bounding_box()
    ok("mobile_primary_action_reachable", lb and lb["width"] >= 140)
    mp.screenshot(path=str(SH / "08-mobile.png"))
    mp.screenshot(path=str(SH / "09-mobile-full.png"), full_page=True)
    m.close()

    # --- reduced motion
    r = b.new_context(viewport={"width": 1200, "height": 800}, reduced_motion="reduce")
    rp = r.new_page(); rp.on("pageerror", lambda e: errors.append("reduced: " + str(e)))
    rp.goto(URL, wait_until="domcontentloaded", timeout=120000); rp.wait_for_timeout(1500)
    c1 = rp.evaluate("__bos53.lungs.stats().camera.theta"); rp.wait_for_timeout(1500); c2 = rp.evaluate("__bos53.lungs.stats().camera.theta")
    ok("reduced_motion_no_sway", c1 == c2)
    r.close()
    b.close()

    # --- WebGL unavailable -> labelled 2D fallback
    b2 = p.chromium.launch(channel="chrome", args=["--disable-3d-apis", "--disable-webgl"])
    fp = b2.new_page(viewport={"width": 1200, "height": 800}); fp.on("pageerror", lambda e: errors.append("fallback: " + str(e)))
    fp.goto(URL, wait_until="domcontentloaded", timeout=120000); fp.wait_for_timeout(1500)
    ok("fallback_2d_labelled", fp.evaluate("__bos53.lungs.stats().kind") == "canvas2d" and "לא תלת־ממד" in fp.text_content("#badge3d"))
    fp.screenshot(path=str(SH / "10-fallback-2d.png"))
    b2.close()

ok("no_js_errors", not errors, errors[:3] if errors else None)
passed = sum(checks.values())
(H / "TEST-RESULTS-5.3.json").write_text(json.dumps({
    "date": time.strftime("%Y-%m-%d %H:%M"), "environment": "Windows 11, Chrome (channel) headless, SwiftShader WebGL2, Python Playwright",
    "checks": checks, "notes": notes, "passed": passed, "total": len(checks), "errors": errors,
    "limitations": "Software GPU (SwiftShader): FPS not representative. No real device GPU, microphone, headphone, haptics, iPhone or clinical testing. Procedural anatomy, not a validated mesh."
}, ensure_ascii=False, indent=1), encoding="utf-8")
print(f"{passed}/{len(checks)} passed")
sys.exit(0 if passed == len(checks) else 1)
