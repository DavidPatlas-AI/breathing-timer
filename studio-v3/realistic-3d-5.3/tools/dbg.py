import pathlib
from playwright.sync_api import sync_playwright
H=pathlib.Path(__file__).resolve().parent.parent;U=(H/"index.html").as_uri()+"?test"
SPEED="""(() => { const real = performance.now.bind(performance); const t0 = real(); performance.now = () => t0 + (real() - t0) * 8; })();"""
with sync_playwright() as p:
    b=p.chromium.launch(channel="chrome",args=["--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist"]);c=b.new_context(viewport={"width":1440,"height":900});c.add_init_script(SPEED);pg=c.new_page()
    pg.on("console",lambda m:print("console",m.text))
    pg.goto(U);pg.wait_for_timeout(3000)
    pg.click("#lbtn")
    for i in range(5):
        pg.keyboard.down("Space");pg.wait_for_timeout(250);pg.keyboard.up("Space");pg.wait_for_timeout(375)
    print(pg.evaluate("JSON.stringify({mode:__bos53.S.mode,marks:__bos53.S.learner.marks(),pat:__bos53.S.learner.pattern(),fps:__bos53.lungs.stats().fps, active:document.activeElement.id})"))
    b.close()
