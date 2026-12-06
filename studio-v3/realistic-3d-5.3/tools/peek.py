import sys, pathlib
from playwright.sync_api import sync_playwright
H=pathlib.Path(__file__).resolve().parent.parent; U=(H/"index.html").as_uri()+"?test"
errs=[]
with sync_playwright() as p:
    b=p.chromium.launch(channel="chrome",args=["--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist"])
    pg=b.new_page(viewport={"width":1440,"height":900}); pg.on("pageerror",lambda e:errs.append(str(e))); pg.on("console",lambda m: m.type=="error" and errs.append(m.text))
    pg.goto(U); pg.wait_for_timeout(4000)
    print(pg.evaluate("JSON.stringify(__bos53.lungs.stats())"))
    pg.screenshot(path=str(H/"shots/peek-desktop.png"))
    for m in sys.argv[1:]:
        pg.evaluate(f"__bos53.lungs.setMode('{m}')"); pg.wait_for_timeout(800); pg.screenshot(path=str(H/f"shots/peek-{m}.png"))
    b.close()
print("errors:",errs)
