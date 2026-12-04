from pathlib import Path
from playwright.sync_api import sync_playwright
import json
root=Path(__file__).parent; checks={}; errors=[]
html=(root/'index.html').read_text().replace('<head>','<head><script>Object.defineProperty(window,"localStorage",{value:{getItem:()=>null,setItem:()=>{},removeItem:()=>{}}});</script>',1)
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage']); page=b.new_page(viewport={'width':1366,'height':900});page.on('pageerror',lambda e:errors.append(str(e)));page.set_content(html);page.click('#openShazam5');page.locator('#signalLab51 summary').click();page.click('#labRun51');checks['periodic_demo']='12 מחזורי שמע' in page.locator('#labResult51').inner_text();checks['no_session']=not page.evaluate('window.shazamControl5.status().guide');
 for k in ['flat','noise','drift','gap','overload']:
  page.select_option('#labKind51',k);page.click('#labRun51');checks['reject_'+k]='ללא הערכה' in page.locator('#labResult51').inner_text()
 page.select_option('#labKind51','periodic');page.click('#labRun51');page.screenshot(path=str(root/'signal-lab.png'));page.click('#szDemo');page.click('#szBegin');page.wait_for_timeout(350);checks['guide_active']=page.evaluate('window.shazamControl5.status().guide&&window.shazamFrame().rate>0');page.click('#stopAll5');checks['stop']=not page.evaluate('window.shazamControl5.status().guide');page.select_option('#insSource','demo');checks['demo_report_isolation']=page.locator('#insCount').inner_text()=='1';
 mobile=b.new_page(viewport={'width':393,'height':852},is_mobile=True,has_touch=True);mobile.on('pageerror',lambda e:errors.append(str(e)));mobile.set_content(html);mobile.locator('#signalLab51 summary').click();mobile.click('#labRun51');checks['mobile']=mobile.evaluate('document.documentElement.scrollWidth<=innerWidth');mobile.locator('#signalLab51').scroll_into_view_if_needed();mobile.screenshot(path=str(root/'signal-mobile.png'));b.close()
checks['no_js_errors']=not errors;result={'checks':checks,'passed':sum(checks.values()),'total':len(checks),'errors':errors,'scope':'Chromium with mocked storage; synthetic signal.'};(root/'LAB-TEST-RESULTS.json').write_text(json.dumps(result,indent=2));print(result);assert all(checks.values())
