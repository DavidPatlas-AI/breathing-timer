from pathlib import Path
from playwright.sync_api import sync_playwright
import json
root=Path(__file__).parent
html=(root/'index.html').read_text().replace('<head>','<head><script>Object.defineProperty(window,"localStorage",{value:{getItem:()=>null,setItem:()=>{},removeItem:()=>{}}});const md=new EventTarget();Object.defineProperty(navigator,"mediaDevices",{value:md,configurable:true});</script>',1)
checks={};errors=[]
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage','--autoplay-policy=no-user-gesture-required']);page=b.new_page(viewport={'width':1366,'height':900});page.set_default_timeout(5000);page.on('pageerror',lambda e:errors.append(str(e)));page.set_content(html)
 checks['default_off']=page.locator('#earPulse').get_attribute('data-source')=='off' and not page.locator('#headphoneConfirm').is_checked()
 page.click('#earDemo');page.click('#szBegin');page.wait_for_timeout(200);checks['unconfirmed_no_audio']=page.locator('#earPulse').get_attribute('data-source')=='off' and not page.locator('#szAudio').is_checked();page.click('#szStop')
 page.check('#headphoneConfirm');page.click('#earDemo');page.click('#szBegin');page.wait_for_timeout(1000)
 checks['shazam_audio_active']='Shazam' in page.locator('#earPulse').get_attribute('data-source')
 checks['no_live_claim']=page.evaluate('window.shazamControl5.status().guide&&window.shazamFrame().rate===12')
 page.select_option('#earPreset','ocean');page.fill('#earVolume','40');page.check('#earMuted');page.wait_for_timeout(200);checks['mute_visual']='מושתק' in page.locator('#earStatus').inner_text() and page.locator('#earIn').evaluate('(n)=>n.style.height')=='3px' and page.locator('#earOut').evaluate('(n)=>n.style.height')=='3px'
 page.uncheck('#earMuted');page.locator('#ear52').scroll_into_view_if_needed();page.locator('#ear52').screenshot(path=str(root/'ear.png'))
 page.evaluate("navigator.mediaDevices.dispatchEvent(new Event('devicechange'))");page.wait_for_timeout(200);checks['route_revocation']=page.locator('#earPulse').get_attribute('data-source')=='off' and not page.evaluate('window.shazamControl5.status().guide') and not page.locator('#headphoneConfirm').is_checked()
 page.click('#joinGuard');checks['guard_unconfirmed']=page.locator('#sessionBox').is_hidden();page.check('#headphoneConfirm');page.select_option('#guardPace52','6');page.click('#joinGuard');page.wait_for_timeout(500);checks['guard_audio']='Guardian' in page.locator('#earPulse').get_attribute('data-source') and page.locator('#sessionBox').is_visible()
 page.click('#earStop');checks['central_stop']=page.locator('#earPulse').get_attribute('data-source')=='off' and not page.evaluate('window.guardControl5.status().session||window.guardControl5.status().audio')
 checks['offline_audio_render']=page.evaluate('''async()=>{const c=new OfflineAudioContext(1,16000,8000),g=createEarGraph(c);g.update(.2,.4,1,'soft');const b=await c.startRendering(),a=b.getChannelData(0);return a.every(Number.isFinite)&&Math.sqrt(a.reduce((s,x)=>s+x*x,0)/a.length)>.0001&&Math.max(...a.map(Math.abs))<.2}''')
 checks['offline_mute']=page.evaluate('''async()=>{const c=new OfflineAudioContext(1,8000,8000),g=createEarGraph(c);g.update(.2,.4,0,'ocean');const b=await c.startRendering();return b.getChannelData(0).every(x=>x===0)}''')
 mobile=b.new_page(viewport={'width':393,'height':852},is_mobile=True,has_touch=True);mobile.on('pageerror',lambda e:errors.append(str(e)));mobile.set_content(html);mobile.locator('#ear52').scroll_into_view_if_needed();mobile.locator('#ear52').screenshot(path=str(root/'ear-mobile.png'));checks['mobile_no_overflow']=mobile.evaluate('document.documentElement.scrollWidth<=innerWidth');mobile.click('#miniToggle');checks['mini_hides_ear']=mobile.locator('#ear52').is_hidden();b.close()
checks['no_js_errors']=not errors
r={'checks':checks,'passed':sum(checks.values()),'total':len(checks),'errors':errors,'scope':'Headless Chromium Web Audio and OfflineAudioContext rendering; mock storage and devicechange; no physical headset, audible quality, dB SPL, live breath phase or clinical testing'}
(root/'EAR-BROWSER-RESULTS.json').write_text(json.dumps(r,indent=2));print(r);assert all(checks.values())
