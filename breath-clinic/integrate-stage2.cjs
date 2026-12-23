// Reproducible static-page assembly. Only writes files inside breath-clinic.
const fs=require('fs'),path=require('path');process.chdir(__dirname);
let html=fs.readFileSync('index.html','utf8');
const pilot=fs.readFileSync('pilot.html','utf8').trimEnd();
if(html.includes('id="pilotTitle"'))html=html.replace(/<section id="pilot"[\s\S]*?<\/dialog>/,()=>pilot);
else html=html.replace('<section id="savedPractices"',pilot+'<section id="savedPractices"');
if(!html.includes('id="clinicDemoLaunch"'))html=html.replace('<div class="hero-tags">','<button id="clinicDemoLaunch" class="clinic-launch">הדגמה למטפל · 45 שניות</button><div class="hero-tags">');
if(!html.includes('<option value="pilot">'))html=html.replace('<option value="reports">','<option value="pilot">פיילוט 20 משתתפים</option><option value="reports">');
if(!html.includes('<button data-view="pilot">'))html=html.replace('</nav>','<button data-view="pilot"><span>פיילוט קליניקה</span></button></nav>');
if(!html.includes('href="pilot.css"'))html=html.replace('<link rel="stylesheet" href="style.css">','<link rel="stylesheet" href="style.css"><link rel="stylesheet" href="pilot.css"><link rel="icon" href="favicon.svg" type="image/svg+xml">');
if(!html.includes('src="pilot.js"'))html=html.replace('<script src="app.js"></script>','<script src="app.js"></script><script src="pilot-model.js"></script><script src="pilot.js"></script>');
fs.writeFileSync('index.html',html);
let app=fs.readFileSync('app.js','utf8');
app=app.replace("['setup','practice','summary','toolView','sensors','reports']","['setup','practice','summary','toolView','sensors','reports','pilot']");
app=app.replace("['setup','reports','sensors'].includes(id)","['setup','reports','sensors','pilot'].includes(id)");
app=app.replace("if(id==='reports')showHistory();return", "if(id==='reports')showHistory();if(id==='pilot')window.ClinicPilot?.render();return");
fs.writeFileSync('app.js',app);
const policy="default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src data: blob:; frame-src 'self' about:; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'none'";
for(const file of ['index.html','advanced/index.html','advanced/classic-5.2.html']){
 let text=fs.readFileSync(file,'utf8').replace(/<link\b[^>]*https:\/\/fonts\.(?:googleapis|gstatic)\.com[^>]*>/gi,'');
 if(!text.includes('http-equiv="Content-Security-Policy"'))text=text.replace(/<meta charset=["']?utf-8["']?\s*\/?\s*>/i,m=>m+'<meta http-equiv="Content-Security-Policy" content="'+policy+'">');
 if(!text.includes('http-equiv="Content-Security-Policy"'))throw Error('CSP insertion failed: '+file);
 fs.writeFileSync(file,text);
}
console.log('Stage 2 integrated; fonts local/system, remote connections disabled by page CSP.');
