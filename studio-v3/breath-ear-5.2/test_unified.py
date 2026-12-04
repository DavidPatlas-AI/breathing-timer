from pathlib import Path
from playwright.sync_api import sync_playwright
import json
root=Path(__file__).parent
checks={}; errors=[]
mock='''<script>Object.defineProperty(window,'isSecureContext',{value:true});const storageMock=new Map();Object.defineProperty(window,'localStorage',{value:{getItem:k=>storageMock.get(k)??null,setItem:(k,v)=>storageMock.set(k,String(v)),removeItem:k=>storageMock.delete(k)}});const md=new EventTarget();md.getUserMedia=()=>new Promise(r=>window.resolveMic=r);Object.defineProperty(navigator,'mediaDevices',{value:md,configurable:true});Object.defineProperty(navigator,'bluetooth',{value:{requestDevice:()=>new Promise(r=>window.resolveBLE=r)},configurable:true});</script>'''
html=(root/'index.html').read_text().replace('<head>','<head>'+mock,1)
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage']);page=b.new_page(viewport={'width':1366,'height':900});page.set_default_timeout(4000);page.on('pageerror',lambda e:errors.append(str(e)));page.set_content(html);page.wait_for_timeout(300)
 checks['default_idle']=page.locator('#systemState5').inner_text()=='ללא פעילות' and not page.locator('#saveGuard5').is_checked() and not page.locator('#saveInsights5').is_checked()
 checks['all_navigation_targets']=page.evaluate("Array.from(document.querySelectorAll('[data-jump]')).every(b=>!!document.getElementById(b.dataset.jump))")
 page.screenshot(path=str(root/'overview.png'))
 page.click('#openShazam5');checks['shazam_navigation']=page.evaluate("Math.abs(document.getElementById('shazam').getBoundingClientRect().top-112)<15")
 page.click('#szListen');page.wait_for_timeout(300);checks['pending_mic_visible']=page.evaluate('window.shazamControl5.status().listen');page.click('#stopAll5');page.evaluate("window.micStopped=false;resolveMic({getTracks:()=>[{stop:()=>{window.micStopped=true}}]})");page.wait_for_timeout(300);checks['cancel_late_shazam_mic']=page.evaluate('micStopped&&!window.shazamControl5.status().listen')
 page.click('#monitor');page.wait_for_timeout(100);page.click('#stopAll5');page.evaluate("window.micStopped=false;resolveMic({getTracks:()=>[{stop:()=>{window.micStopped=true}}]})");page.wait_for_timeout(200);checks['cancel_late_guard_mic']=page.evaluate('micStopped&&!window.guardControl5.status().mic')
 page.click('#bleConnect');page.wait_for_timeout(100);page.click('#stopAll5');page.evaluate("window.lateDeviceUsed=false;resolveBLE({gatt:{connect:()=>{window.lateDeviceUsed=true}}})");page.wait_for_timeout(200);checks['cancel_late_ble']=page.evaluate('!lateDeviceUsed&&!window.connectControl5.status().pending')
 page.click('#szDemo');page.click('#szBegin');page.wait_for_timeout(250);page.click('#stopAll5');checks['stop_shazam_keeps_summary']=page.locator('#szResult').is_visible() and not page.evaluate('window.shazamControl5.status().guide')
 page.select_option('#insSource','demo');checks['summary_retained']=page.locator('#insCount').inner_text()=='1'
 page.click('#simChange');page.wait_for_timeout(200);page.click('#stopAll5');checks['offer_dismissed']=page.locator('#guardOffer').is_hidden() and not page.evaluate('window.guardControl5.status().offer')
 page.click('#sound');page.wait_for_timeout(350);page.click('#stopAll5');checks['ambient_stopped']=page.locator('#sound').get_attribute('aria-pressed')=='false'
 page.click('#bleDemo');page.click('#stopAll5');checks['demo_sensor_cleared']=page.locator('#bleRate').inner_text()=='—'
 page.check('#headphoneConfirm');page.click('#touchEnable');page.click('#start');page.click('#stopAll5');checks['all_local_outputs_stopped']=not page.locator('#headphoneConfirm').is_checked() and page.locator('#touchEnable').get_attribute('aria-pressed')=='false' and page.locator('#start').inner_text()=='התחל מפגש'
 page.check('#saveGuard5');page.check('#saveInsights5');checks['central_storage_opt_in']=page.evaluate("localStorage.getItem('breath-guardian-45-v1')!==null&&localStorage.getItem('breath-insights-47')!==null")
 page.uncheck('#insSave');page.wait_for_timeout(550);checks['two_way_privacy_sync']=not page.locator('#saveInsights5').is_checked()
 page.check('#saveInsights5');page.on('dialog',lambda d:d.dismiss());page.click('#clearAll5');checks['delete_cancel_retains']=page.evaluate("JSON.parse(localStorage.getItem('breath-insights-47')).length===1")
 # use separate page with confirm override to exercise accepted deletion without affecting other dialogs
 page.evaluate('window.confirm=()=>true');page.click('#clearAll5');checks['delete_both']=page.evaluate("localStorage.getItem('breath-guardian-45-v1')===null&&localStorage.getItem('breath-insights-47')===null") and page.locator('#insCount').inner_text()=='0' and not page.locator('#saveGuard5').is_checked()
 page.locator('#privacy5').scroll_into_view_if_needed();page.screenshot(path=str(root/'privacy.png'))
 page.click('#miniToggle');checks['mini_stop_available']=page.locator('#stopAll5').is_visible() and page.locator('#privacy5').is_hidden();page.click('#miniToggle')
 page.click('#focus');checks['focus_stop_available']=page.locator('#focusStop').is_visible();page.click('#focusStop');page.click('#exit')
 mobile=b.new_page(viewport={'width':393,'height':852},is_mobile=True,has_touch=True);mobile.on('pageerror',lambda e:errors.append(str(e)));mobile.set_content(html);mobile.wait_for_timeout(250);checks['mobile_no_overflow']=mobile.evaluate('document.documentElement.scrollWidth<=innerWidth');mobile.screenshot(path=str(root/'unified-mobile.png'));b.close()
checks['no_js_errors']=not errors
result={'checks':checks,'passed':sum(checks.values()),'total':len(checks),'errors':errors,'scope':'Chromium set_content, synthetic BLE and microphone permission promises, mocked storage, no actual hardware, iOS or physiological validation'}
(root/'UNIFIED-TEST-RESULTS.json').write_text(json.dumps(result,indent=2));print(json.dumps(result,indent=2));assert all(checks.values())
