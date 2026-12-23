const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),resultDir=path.join(root,'test-results');fs.mkdirSync(resultDir,{recursive:true});
const server=http.createServer((req,res)=>{let file;try{const p=decodeURIComponent(new URL(req.url,'http://localhost').pathname);file=path.resolve(root,'.'+(p==='/'?'/index.html':p));if(!file.startsWith(root+path.sep))throw Error()}catch{res.writeHead(403).end();return}const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.json':'application/json'};const data=fs.readFileSync(file,{flag:'r'});res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');res.end(data)});
const results=[];let browser;
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const executable=process.env.CHROME_PATH||(process.platform==='win32'?'C:/Program Files/Google/Chrome/Application/chrome.exe':undefined);
 browser=await chromium.launch({headless:true,...(executable?{executablePath:executable}:{channel:'chrome'}),args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 for(const viewport of [{width:1440,height:1000},{width:390,height:844}]){
  const context=await browser.newContext({viewport,acceptDownloads:true}),page=await context.newPage(),consoleErrors=[],pageErrors=[],failedRequests=[],badResponses=[],external=[];
  page.setDefaultTimeout(45000);page.setDefaultNavigationTimeout(60000);
  const phase=value=>{console.log(viewport.width+': '+value);fs.writeFileSync(path.join(resultDir,'browser-progress.json'),JSON.stringify({viewport,phase:value,consoleErrors,pageErrors,failedRequests,badResponses,external},null,2))};
  phase('loading app');
  page.on('console',m=>{if(m.type()==='error')consoleErrors.push(m.text())});page.on('pageerror',e=>pageErrors.push(e.message));page.on('requestfailed',r=>failedRequests.push({url:r.url(),error:r.failure()?.errorText}));page.on('response',r=>{if(r.status()>=400)badResponses.push({url:r.url(),status:r.status()})});page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))external.push(r.url())});
  const navigate=async id=>{if(viewport.width<700)await page.locator('#mobileNav').selectOption(id);else await page.locator(`[data-view="${id}"]`).first().click()};
  await page.goto(origin+'/',{waitUntil:'networkidle'});
  const initialStorage=await page.evaluate(()=>JSON.stringify(localStorage));
  await page.locator('#clinicDemoLaunch').click();await page.locator('#clinicDemo').waitFor({state:'visible'});
  assert.ok(await page.locator('.demo-badge').isVisible());assert.equal(await page.locator('#demoWeeks .pilot-week').count(),4);
  if(viewport.width<700)assert.equal(await page.locator('#demoWeeks').evaluate(el=>el.getBoundingClientRect().bottom<=document.getElementById('clinicDemo').getBoundingClientRect().bottom-12),true,'All four demo weeks fit in the first phone viewport');
  await page.locator('#demoPause').click();const pausedText=await page.locator('#demoTimer').innerText();assert.match(pausedText,/מושהית/);
  await page.screenshot({timeout:60000,path:path.join(resultDir,`demo-${viewport.width}.png`)});
  await page.evaluate(()=>{const now=performance.now.bind(performance);performance.now=()=>now()+10000});
  assert.equal(await page.locator('#demoTimer').innerText(),pausedText);assert.match(await page.locator('#demoPause').innerText(),/המשך/);
  await page.locator('#demoPause').click();assert.ok(!(await page.locator('#demoTimer').innerText()).includes('מושהית'));
  // Accelerate the monotonic clock only for the deterministic demo duration check.
  await page.evaluate(()=>{const now=performance.now.bind(performance);performance.now=()=>now()+46000});
  await page.waitForFunction(()=>document.getElementById('demoTimer').textContent.includes('הסתיימה'));
  assert.ok(await page.locator('.demo-badge').isVisible());await page.locator('#demoAgain').click();assert.equal(await page.locator('#clinicDemo').evaluate(el=>el.scrollTop),0);assert.ok(Number(await page.locator('#demoProgress').getAttribute('value'))<15);
  assert.equal(await page.locator('#demoSteps [aria-current=step]').count(),1);
  await page.evaluate(()=>{
    Object.defineProperty(document,'hidden',{configurable:true,value:true});
    document.dispatchEvent(new Event('visibilitychange'));
    delete document.hidden;
  });
  assert.ok(await page.locator('#clinicDemo').isVisible());
  assert.match(await page.locator('#demoTimer').innerText(),/מושהית/);
  await page.locator('#demoSteps button').nth(2).click();
  assert.equal(await page.locator('#demoProgress').getAttribute('value'),'30');
  assert.equal(await page.locator('#demoSteps button').nth(2).getAttribute('aria-current'),'step');
  assert.match(await page.locator('#demoTimer').innerText(),/מושהית/);
  await page.locator('#demoSteps button').first().click();
  assert.equal(await page.locator('#clinicDemo').evaluate(el=>el.scrollTop),0);
  await page.locator('#demoToPilot').click();assert.ok(await page.locator('#pilot').isVisible());assert.equal(await page.evaluate(()=>JSON.stringify(localStorage)),initialStorage);
  phase('first entry from empty pilot');await navigate('pilot');
  assert.equal(await page.locator('#pilotEntryFields').isVisible(),false);
  if(viewport.width<700){
    await page.locator('#pilotJumpEntry').click();
    assert.equal(await page.locator('#pilotAddFromForm').evaluate(el=>el===document.activeElement),true);
  }
  await page.locator('#pilotAddFromForm').click();
  assert.equal(await page.locator('#pilotEntryFields').isVisible(),true);
  assert.equal(await page.locator('#pilotCode').evaluate(el=>el===document.activeElement),true);
  assert.equal(await page.locator('#pilotCode').inputValue(),'P01');
  assert.equal(await page.locator('#pilotWorkStatus').getAttribute('data-dirty'),'true');
  if(viewport.width<700){await page.locator('#pilotJumpEntry').click();assert.equal(await page.locator('#pilotCode').evaluate(el=>el===document.activeElement),true);await page.locator('#pilotQuickSave').click();assert.equal(await page.locator('#pilotConsent').isChecked(),false);assert.equal(await page.evaluate(()=>localStorage.getItem('breath-clinic-pilot-v1')),null)}
  assert.equal(await page.locator('#pilotDateYesterday').isDisabled(),true);
  await page.locator('#pilotDateToday').click();
  assert.match(await page.locator('#pilotDateWeek').innerText(),/שבוע 1/);
  await page.locator('#pilotBefore').selectOption('4');await page.locator('#pilotAfter').selectOption('6');assert.match(await page.locator('#pilotRatingSummary').innerText(),/4 מתוך 10.*6 מתוך 10/);await page.locator('#pilotForm button[type=submit]').click();
  await page.waitForFunction(()=>document.getElementById('pilotEntries').textContent.includes('P01'));
  assert.equal(await page.locator('#pilotBefore').inputValue(),'');
  assert.equal(await page.locator('#pilotAfter').inputValue(),'');
  assert.match(await page.locator('#pilotRatingSummary').innerText(),/לפני: ללא דירוג.*אחרי: ללא דירוג/);
  assert.equal(await page.evaluate(()=>localStorage.getItem('breath-clinic-pilot-v1')),null);
  assert.match(await page.locator('#pilotFormStatus').innerText(),/P01/);assert.match(await page.locator('#pilotOverviewSummary').innerText(),/1 מתוך 1/);
  await page.locator('#pilotSave').click();assert.ok((await page.locator('#pilotStatus').innerText()).includes('לסמן'));
  await page.locator('#pilotSaveFromEntry').click();
  assert.equal(await page.locator('#pilotConsent').evaluate(el=>el===document.activeElement),true);
  assert.equal(await page.locator('#pilotConsent').isChecked(),false);
  await page.locator('#pilotConsent').check();await page.locator('#pilotSaveFromEntry').click();
  assert.match(await page.locator('#pilotFormStatus').innerText(),/נשמרו במכשיר/);
  const stored=await page.evaluate(()=>JSON.parse(localStorage.getItem('breath-clinic-pilot-v1')));assert.equal(stored.entries[0].before,4);assert.equal(stored.entries[0].after,6);assert.deepEqual(stored.participants,['P01']);
  assert.equal(await page.locator('#pilotWorkStatus').getAttribute('data-dirty'),'false');
  phase('filter, undo and storage recovery');
  await page.locator('#pilotAdd').click();assert.equal(await page.locator('#pilotCode').inputValue(),'P02');await page.locator('#pilotMinutePresets button[value="5"]').click();assert.equal(await page.locator('#pilotMinutes').inputValue(),'5');assert.equal(await page.locator('#pilotMinutePresets button[value="5"]').getAttribute('aria-pressed'),'true');await page.locator('#pilotForm button[type=submit]').click();
  await page.locator('#pilotFilter').selectOption('P01');assert.equal(await page.locator('#pilotParticipants .pilot-person').count(),1);assert.ok(!(await page.locator('#pilotEntries').innerText()).includes('P02'));
  await page.locator('#pilotReviewEntry').click();
  assert.equal(await page.locator('#pilotFilter').inputValue(),'P02');
  await page.locator('#pilotRecordFiltered').click();
  assert.equal(await page.locator('#pilotCode').inputValue(),'P02');
  await page.locator('#pilotReviewEntry').click();
  assert.equal(await page.locator('#pilotFilter').evaluate(el=>el===document.activeElement),true);assert.ok(!(await page.locator('#pilotEntries').innerText()).includes('P01'));
  await page.locator('#pilotEntries button').filter({hasText:'עריכת'}).click();
  await page.locator('#pilotMinutes').fill('8');
  await page.locator('#pilotCancelEdit').click();
  assert.match(await page.locator('#pilotEntries').innerText(),/5 דקות/);
  await page.locator('#pilotEntries button').filter({hasText:'עריכת'}).click();
  await page.locator('#pilotMinutes').fill('8');
  await page.locator('#pilotSubmit').click();
  assert.match(await page.locator('#pilotEntries').innerText(),/8 דקות/);
  assert.equal(await page.locator('#pilotEntries article').count(),1);
  await page.locator('#pilotEntries button').filter({hasText:'מחיקת'}).click();assert.ok(await page.locator('#pilotUndo').isVisible());assert.ok((await page.locator('#pilotEntries').innerText()).includes('אין עדיין'));
  await page.locator('#pilotUndo').click();assert.ok((await page.locator('#pilotEntries').innerText()).includes('P02'));assert.equal(await page.locator('#pilotUndo').isVisible(),false);
  await page.evaluate(()=>{window.__pilotSetItem=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){if(key==='breath-clinic-pilot-v1')throw new DOMException('Full','QuotaExceededError');return window.__pilotSetItem.call(this,key,value)}});
  await page.locator('#pilotSave').click();assert.match(await page.locator('#pilotStatus').innerText(),/הנתונים עדיין בזיכרון/);assert.equal(await page.locator('#pilotWorkStatus').getAttribute('data-dirty'),'true');
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('breath-clinic-pilot-v1')).participants.length),1);
  await page.evaluate(()=>{Storage.prototype.setItem=window.__pilotSetItem;delete window.__pilotSetItem});
  if(viewport.width<700){await page.locator('#pilotJumpOverview').click();assert.ok(await page.locator('#pilotFilter').isVisible());await page.locator('#pilotQuickSave').click()}else await page.locator('#pilotSave').click();
  assert.equal(await page.locator('#pilotWorkStatus').getAttribute('data-dirty'),'false');
  const download=page.waitForEvent('download');await page.locator('#pilotExport').click();const file=await download,stream=await file.createReadStream(),chunks=[];for await(const chunk of stream)chunks.push(chunk);const csv=Buffer.concat(chunks).toString('utf8');assert.match(csv,/manual_self_report/);assert.ok(!csv.includes('EXAMPLE'));assert.match(csv,/no_entry/);assert.match(csv,/P01/);assert.match(csv,/P02/);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await page.evaluate(()=>scrollTo(0,0));await page.screenshot({timeout:60000,path:path.join(resultDir,`pilot-${viewport.width}.png`),fullPage:true});
  phase('reload and participant cap');await page.reload({waitUntil:'networkidle'});await navigate('pilot');assert.ok((await page.locator('#pilotEntries').innerText()).includes('P01'));assert.equal(await page.locator('#pilotConsent').isChecked(),false);
  assert.equal(await page.locator('#pilotFilter').inputValue(),'');
  for(let i=2;i<20;i++)await page.locator('#pilotAdd').click();assert.equal(await page.locator('#pilotAdd').isDisabled(),true);assert.equal(await page.locator('#pilotParticipants .pilot-person').count(),20);
  phase('clear cancelled');page.once('dialog',d=>d.dismiss());await page.locator('#pilotClear').click();assert.equal(await page.locator('#pilotParticipants .pilot-person').count(),20);
  phase('clear confirmed');page.once('dialog',d=>d.accept());await page.locator('#pilotClear').click();assert.equal(await page.locator('#pilotParticipants .pilot-person').count(),0);assert.equal(await page.evaluate(()=>localStorage.getItem('breath-clinic-pilot-v1')),null);
  phase('completed pilot date defaults');await page.locator('#pilotAdd').click();
  const oldStart=await page.evaluate(()=>{const d=new Date();d.setDate(d.getDate()-35);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')});
  await page.locator('#pilotStart').fill(oldStart);await page.locator('#pilotStart').dispatchEvent('change');
  assert.equal(await page.locator('#pilotDate').inputValue(),await page.locator('#pilotDate').getAttribute('max'));
  await page.locator('#pilotForm button[type=submit]').click();assert.match(await page.locator('#pilotFormStatus').innerText(),/P01/);
  page.once('dialog',d=>d.accept());await page.locator('#pilotClear').click();assert.equal(await page.locator('#pilotFormStatus').innerText(),'');
  await page.locator('#pilotDemo').click();await page.locator('#demoStop').click();await page.locator('#pilotStop').click();assert.ok(await page.locator('#setup').isVisible());
  // Exercise the existing guided flow and locally bundled advanced screens too.
  phase('guided global stop');await page.locator('#quickStart').click();await page.locator('#globalStop').click();assert.ok(await page.locator('#summary').isVisible());
  await page.locator('#again').click();
  for(const mode of ['listen','sync','ear','anatomy','guardian','studio']){
    phase('advanced '+mode);
    await navigate(mode);await page.locator('#toolFrame').waitFor({state:'visible',timeout:60000});
    await page.frameLocator('#toolFrame').locator('body').waitFor({state:'visible'});
    // Animated WebGL screens use their explicit ready bridge, not networkidle.
    const toolFrame=page.frames().find(f=>f.url().includes('/advanced/'));
    await toolFrame.waitForFunction(()=>window.ClinicEmbed&&Array.from(document.querySelectorAll('link[rel=stylesheet]')).every(l=>l.sheet),{},{timeout:60000});
    if(mode==='anatomy'){
      await toolFrame.locator('#glb').setInputFiles({name:'blocked-external.gltf',mimeType:'model/gltf+json',buffer:Buffer.from(JSON.stringify({asset:{version:'2.0'},buffers:[{uri:'https://example.test/external.bin',byteLength:4}]}))});
      await toolFrame.locator('#modelSrc').filter({hasText:'מפנה לקובץ חיצוני'}).waitFor();
    }
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  }
  await page.locator('#globalStop').click();
  results.push({viewport,consoleErrors,pageErrors,failedRequests,badResponses,externalRequests:external,checks:['45-second labelled demo','pause/resume with elapsed time preserved','demo-to-pilot transition','restart/stop','manual demo stage navigation while paused','duration presets','entry date shortcuts and week label','demo pauses when hidden','demo storage isolation','first participant from empty entry form','participant codes and cap','participant filter from entry form without narrowing CSV','edit and cancel without duplicate entries','undo entry deletion','dirty and saved states','storage failure recovery','mobile shortcuts preserve consent','completed pilot date defaults','inline entry confirmation','cohort overview and recorded days','weekly manual entries','subjective ratings','explicit local save from entry form','reload with existing schema','CSV with missing-week rows','clear confirmation','responsive layout','guided global stop','six advanced modes','external glTF blocked before network']});
  phase('closing context');await context.close();
 }
 fs.writeFileSync(path.join(resultDir,'browser-results.json'),JSON.stringify({browser:await browser.version(),results},null,2)+'\n');
 for(const r of results)for(const key of ['consoleErrors','pageErrors','failedRequests','badResponses','externalRequests'])assert.equal(r[key].length,0,`${r.viewport.width} ${key}: ${JSON.stringify(r[key])}`);
 console.log('PASS: headless Chrome desktop + 390x844; zero console errors, page errors, failed requests, HTTP errors or external requests.');
})().catch(e=>{fs.writeFileSync(path.join(resultDir,'browser-failure.json'),JSON.stringify({error:e.stack,results},null,2));console.error(e);process.exitCode=1}).finally(async()=>{if(browser)await browser.close();server.close()});
