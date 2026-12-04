from pathlib import Path
from playwright.sync_api import sync_playwright
import json
root=Path(__file__).parent
checks={};errors=[]
html=(root/'index.html').read_text().replace('<head>','<head><script>const storageMock=new Map();Object.defineProperty(window,"localStorage",{value:{getItem:k=>storageMock.get(k)??null,setItem:(k,v)=>storageMock.set(k,String(v)),removeItem:k=>storageMock.delete(k)}});</script>',1)
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--disable-dev-shm-usage'])
 page=b.new_page(viewport={'width':1366,'height':900});page.on('pageerror',lambda e:errors.append(str(e)))
 page.set_content(html);page.wait_for_timeout(400)
 checks['default_no_storage']=not page.locator('#insSave').is_checked()
 checks['existing_shazam_guardian']=page.locator('#szListen').is_visible() and page.locator('#guardian').is_visible()
 checks['weekly_math']=page.evaluate('''()=>{const a=insightSummary([{source:'acoustic',at:'2026-12-04T12:00:00',context:'work',result:'better'},{source:'demo',at:'2026-12-04T12:00:00'},{source:'acoustic',at:'2026-11-25T12:00:00'}],'acoustic','2026-12-04');return a.count===1&&a.better===1&&a.peakHours[0]===12&&a.days.length===7}''')
 checks['invalid_date']=page.evaluate("insightSummary([],'demo','2026-02-31')===null")
 checks['guardian_direction_gate']=page.evaluate('''()=>{const t=window.guardTest.tracker();let i=0;let results=[10,10,10,15,7,15].map(rate=>t.push({t:++i*30,rate,score:.9}));return !results.some(x=>x.state==='event')}''')
 page.click('#szDemo');page.click('#szBegin');page.wait_for_timeout(400);page.click('#szStop');page.select_option('#insSource','demo');page.wait_for_timeout(200)
 checks['demo_session_count']=page.locator('#insCount').inner_text()=='1'
 page.click('[data-sz-feel=better]');checks['feedback_upsert']=page.locator('#insCount').inner_text()=='1' and page.locator('#insBetter').inner_text()=='1'
 page.select_option('#insSource','acoustic');checks['demo_isolation']=page.locator('#insCount').inner_text()=='0'
 page.select_option('#insSource','demo');page.check('#insSave');checks['opt_in_storage']=page.evaluate("JSON.parse(localStorage.getItem('breath-insights-47')).length===1")
 page.uncheck('#insSave');checks['opt_out_removes_storage']=page.evaluate("localStorage.getItem('breath-insights-47')===null")
 page.locator('#insights').scroll_into_view_if_needed();page.screenshot(path=str(root/'insights.png'))
 page.click('#miniToggle');page.wait_for_timeout(300);checks['mini_visibility']=page.locator('#miniActions').is_visible() and not page.locator('#shazam').is_visible() and page.locator('#scene').is_visible()
 page.click('#miniManual');page.click('#miniIn');page.wait_for_timeout(700);checks['mini_manual_in']='שאיפה' in page.locator('#phase').inner_text();page.click('#miniOut');page.wait_for_timeout(700);checks['mini_manual_out']='נשיפה' in page.locator('#phase').inner_text()
 page.click('#miniStop');checks['mini_stop']='נעצר' in page.locator('#miniState').inner_text();page.screenshot(path=str(root/'mini.png'))
 page.click('#miniToggle');checks['restore_full']=page.locator('#shazam').is_visible();page.click('#insClear');checks['clear_shazam']=page.locator('#insCount').inner_text()=='0'
 page.click('#simChange');page.wait_for_timeout(1200);checks['guardian_retained']=page.locator('#insCount').inner_text()=='1';page.click('#dismissGuard')
 page.click('[data-anatomy=xray]');page.check('#anaVessels');page.check('#anaFissures');page.wait_for_timeout(400)
 checks['anatomy_layers']=page.locator('#scene').get_attribute('data-anatomy')=='xray' and page.locator('#scene').get_attribute('data-vessels')=='true' and page.locator('#scene').get_attribute('data-fissures')=='true'
 page.locator('#scene').scroll_into_view_if_needed();page.locator('#scene').screenshot(path=str(root/'xray.png'))
 page.click('[data-anatomy=thermal]');checks['thermal']=page.locator('#scene').get_attribute('data-anatomy')=='thermal';page.locator('#scene').screenshot(path=str(root/'thermal.png'))
 page.click('[data-anatomy=wire]');checks['wire']=page.locator('#scene').get_attribute('data-anatomy')=='wire';page.locator('#scene').screenshot(path=str(root/'wire.png'))
 page.fill('#anaZoom','125');checks['zoom']=page.locator('#scene').get_attribute('data-zoom')=='1.25'
 page.click('#anaSide');page.wait_for_timeout(900);checks['side_view']=float(page.locator('#scene').get_attribute('data-yaw'))>1.3
 page.click('#universeToggle');checks['webgl_gate']='אפס' in page.locator('#xrStatus').inner_text()
 page.set_input_files('#anaFile',str(root/'sample-geometry.obj'));page.wait_for_timeout(300);checks['obj_import']=page.locator('#scene').get_attribute('data-model')=='imported' and page.locator('#anaVessels').is_disabled()
 page.set_input_files('#anaFile',{'name':'bad.obj','mimeType':'text/plain','buffer':b'v 0 0 0\nf 1 2 3'});page.wait_for_timeout(300);checks['invalid_obj_retains']='לא נטען' in page.locator('#anaStatus').inner_text() and page.locator('#scene').get_attribute('data-model')=='imported'
 checks['obj_quad_negative']=page.evaluate("anatomyTest.parse('v 0 0 0\\nv 1 0 0\\nv 1 1 0\\nv 0 1 0\\nf -4 -3 -2 -1').length===2")
 page.click('#anaBuiltin');checks['restore_builtin']=page.locator('#scene').get_attribute('data-model')=='builtin' and page.locator('#scene').get_attribute('data-anatomy')=='classic' and page.locator('#scene').get_attribute('data-zoom')=='1'
 page.click('[data-mode=manual]');page.click('#in');page.wait_for_timeout(900);a=float(page.locator('#scene').get_attribute('data-expansion'));page.click('#out');page.wait_for_timeout(900);bexp=float(page.locator('#scene').get_attribute('data-expansion'));checks['animation_retained']=a>.8 and bexp<.2
 page.click('[data-anatomy=xray]');page.check('#anaVessels');page.locator('#anatomyStudio').screenshot(path=str(root/'studio.png'))
 mobile=b.new_page(viewport={'width':393,'height':852},is_mobile=True,has_touch=True);mobile.on('pageerror',lambda e:errors.append(str(e)));mobile.set_content(html);mobile.locator('#anatomyStudio').scroll_into_view_if_needed();checks['mobile_studio']=mobile.evaluate('document.documentElement.scrollWidth<=innerWidth');mobile.click('#miniToggle');mobile.wait_for_timeout(300);checks['mobile_mini_toggle']=mobile.locator('#miniActions').is_visible();checks['mobile_overflow']=mobile.evaluate('document.documentElement.scrollWidth<=innerWidth');mobile.screenshot(path=str(root/'mobile.png'));b.close()
checks['no_js_errors']=not errors
result={'checks':checks,'passed':sum(checks.values()),'total':len(checks),'errors':errors,'scope':'Chromium set_content; mocked storage; Canvas software projection, synthetic OBJ; no physical iPhone, widget, microphone, XR or physiological validation'}
(root/'TEST-RESULTS.json').write_text(json.dumps(result,indent=2));print(json.dumps(result,indent=2));assert all(checks.values())
