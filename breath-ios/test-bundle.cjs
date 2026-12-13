const fs=require('fs'),assert=require('assert');
const app=fs.readFileSync('www/app.js','utf8');
assert.ok(app.includes("location.protocol==='capacitor:'&&e.origin==='null'"));
assert.ok(app.includes("e.source!==$('toolFrame').contentWindow"));
assert.ok(app.includes("addEventListener('breath-native-inactive'"));
assert.ok(fs.readFileSync('www/media.js','utf8').includes('window.BreathNative.pulse(phase)'));
assert.ok(fs.readFileSync('www/advanced/clinic-embed.js','utf8').includes("location.protocol==='capacitor:'?'*':location.origin"));
function check(dir){for(const item of fs.readdirSync(dir,{withFileTypes:true})){
 const file=dir+'/'+item.name;if(item.isDirectory())check(file);
 else if(file.endsWith('.html'))assert.ok(!/<link\b[^>]*https:\/\/fonts\.(googleapis|gstatic)\.com/i.test(fs.readFileSync(file,'utf8')),file);
}}check('www');
assert.ok(fs.readFileSync('www/index.html','utf8').includes('native-layout.css'));
assert.ok(fs.readFileSync('www/native-layout.css','utf8').includes('safe-area-inset-bottom'));
assert.equal(fs.readFileSync('www/app.js','utf8'),fs.readFileSync('ios/App/App/public/app.js','utf8'));
console.log('PASS: native bridge guards, offline fonts, safe-area stylesheet, mirrored app');
