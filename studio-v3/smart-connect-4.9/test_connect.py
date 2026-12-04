from pathlib import Path
from playwright.sync_api import sync_playwright
import json
root=Path(__file__).parent
checks={};errors=[]
mock='''()=>{const dv=(arr)=>new DataView(Uint8Array.from(arr).buffer);const ch=new EventTarget();ch.startNotifications=async()=>ch;const device=new EventTarget();device.gatt={connected:false,connect:async()=>{device.gatt.connected=true;return device.gatt},disconnect:()=>{device.gatt.connected=false;device.dispatchEvent(new Event('gattserverdisconnected'))},getPrimaryService:async()=>({getCharacteristic:async()=>ch})};window.mockBLE={device,ch,send:arr=>{ch.value=dv(arr);ch.dispatchEvent(new Event('characteristicvaluechanged'))}};Object.defineProperty(navigator,'bluetooth',{configurable:true,value:{requestDevice:async()=>device}})}'''
try:
 with sync_playwright() as p:
  b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage']);page=b.new_page(viewport={'width':1366,'height':900});page.set_default_timeout(3500);page.on('pageerror',lambda e:errors.append(str(e)))
  html=(root/'index.html').read_text().replace('<head>','<head><script>Object.defineProperty(window,"isSecureContext",{value:true});const storageMock=new Map();Object.defineProperty(window,"localStorage",{value:{getItem:k=>storageMock.get(k)??null,setItem:(k,v)=>storageMock.set(k,String(v)),removeItem:k=>storageMock.delete(k)}});if(!navigator.mediaDevices)Object.defineProperty(navigator,"mediaDevices",{value:new EventTarget()});('+mock+')();</script>',1);page.set_content(html);page.wait_for_timeout(300)
  checks['default_no_data']=page.locator('#bleRate').inner_text()=='—' and page.locator('#bleStop').is_disabled() and not page.locator('#headphoneConfirm').is_checked()
  checks['decode_8_16_bit']=page.evaluate('''()=>{const p=window.connectTest.parseHeartRate,d=a=>new DataView(Uint8Array.from(a).buffer);return p(d([0,75]))===75&&p(d([1,4,1]))===260}''')
  checks['invalid_packets']=page.evaluate('''()=>{const p=window.connectTest.parseHeartRate,d=a=>new DataView(Uint8Array.from(a).buffer);return [[0],[1,2],[0,0],[1,255,255]].every(a=>p(d(a))===null)}''')
  page.click('#bleDemo');checks['demo_labeled']=page.locator('#bleSource').inner_text()=='סימולציה בלבד' and page.locator('#bleRate').inner_text()=='72 bpm'
  checks['demo_no_session']=page.locator('#guardOffer').is_hidden() and page.locator('#sessionBox').is_hidden()
  page.click('#bleConnect');page.wait_for_timeout(200);page.evaluate('mockBLE.send([0,81])');checks['mock_sensor']=page.locator('#bleRate').inner_text()=='81 bpm' and 'החיישן' in page.locator('#bleSource').inner_text()
  page.locator('#connectPanel').screenshot(path=str(root/'connect.png'))
  page.evaluate('mockBLE.send([1,0])');checks['invalid_preserves_last']=page.locator('#bleRate').inner_text()=='81 bpm'
  page.evaluate('mockBLE.device.gatt.disconnect()');checks['disconnect_clears']=page.locator('#bleRate').inner_text()=='—' and page.locator('#bleStop').is_disabled()
  page.evaluate('void(navigator.bluetooth.requestDevice=()=>new Promise(r=>window.resolveBLE=r))');page.click('#bleConnect');page.click('#bleStop');page.evaluate('resolveBLE(mockBLE.device)');page.wait_for_timeout(200);checks['cancel_pending']=page.locator('#bleStop').is_disabled() and page.evaluate('!mockBLE.device.gatt.connected')
  page.evaluate('void(navigator.bluetooth.requestDevice=()=>Promise.reject(new Error("denied")))');page.click('#bleConnect');page.wait_for_timeout(200);checks['permission_denial']='לא הושלם' in page.locator('#bleStatus').inner_text() and page.locator('#bleStop').is_disabled()
  page.click('#bleDemo');page.evaluate('''()=>{const n=performance.now.bind(performance);Object.defineProperty(performance,'now',{value:()=>n()+16000,configurable:true})}''');page.wait_for_timeout(1100);checks['stale_clears']=page.locator('#bleRate').inner_text()=='—' and 'התיישן' in page.locator('#bleAge').inner_text();page.evaluate('delete performance.now');page.click('#bleStop')
  page.check('#headphoneConfirm');checks['route_manual_only']='ידני בלבד' in page.locator('#routeStatus').inner_text();page.click('#sound');page.wait_for_timeout(300);page.click('#connectMute');checks['stop_audio']=page.locator('#sound').get_attribute('aria-pressed')=='false' and not page.locator('#headphoneConfirm').is_checked()
  page.check('#headphoneConfirm');page.evaluate("navigator.mediaDevices.dispatchEvent(new Event('devicechange'))");checks['devicechange_revokes']=not page.locator('#headphoneConfirm').is_checked()
  page.click('#bleDemo');page.evaluate("window.dispatchEvent(new Event('pagehide'))");checks['pagehide_disconnect']=page.locator('#bleRate').inner_text()=='—'
  page.click('#miniToggle');checks['mini_hides_connect']=page.locator('#connectPanel').is_hidden();page.click('#miniToggle')
  # Mock storage for the old insights integration; localhost blocked.
  page.click('#szDemo');page.click('#szBegin');page.wait_for_timeout(400);page.click('#szStop');page.select_option('#insSource','demo');page.check('#insSave');checks['mocked_local_storage']=page.evaluate("JSON.parse(localStorage.getItem('breath-insights-47')).length===1");page.uncheck('#insSave');checks['mocked_storage_delete']=page.evaluate("localStorage.getItem('breath-insights-47')===null")
  mobile=b.new_page(viewport={'width':393,'height':852},is_mobile=True,has_touch=True);mobile.set_default_timeout(3500);mobile.on('pageerror',lambda e:errors.append(str(e)));mobile.set_content(html);mobile.locator('#connectPanel').scroll_into_view_if_needed();checks['mobile_layout']=mobile.evaluate('document.documentElement.scrollWidth<=innerWidth');mobile.locator('#connectPanel').screenshot(path=str(root/'connect-mobile.png'));b.close()
finally:
 pass
checks['no_js_errors']=not errors
result={'checks':checks,'passed':sum(checks.values()),'total':len(checks),'errors':errors,'scope':'Chromium set_content; mocked secure context, BLE and storage; no physical sensor, headset, or native Apple frameworks tested'}
(root/'CONNECT-TEST-RESULTS.json').write_text(json.dumps(result,indent=2));print(json.dumps(result,indent=2));assert all(checks.values())
