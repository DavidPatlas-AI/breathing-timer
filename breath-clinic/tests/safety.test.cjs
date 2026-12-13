const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),path=require('path');const root=path.resolve(__dirname,'..');
test('every app page blocks network connections, external fonts and external scripts',()=>{
 for(const file of ['index.html','advanced/index.html','advanced/classic-5.2.html']){
  const text=fs.readFileSync(path.join(root,file),'utf8');assert.match(text,/Content-Security-Policy/);assert.match(text,/connect-src data: blob:/);assert.ok(!/<link[^>]*https?:/i.test(text));assert.ok(!/<script[^>]*src=["']https?:/i.test(text));
 }
});
test('application sources contain no recording or upload API',()=>{
 for(const file of ['app.js','pilot.js','pilot-model.js','media.js','advanced/index.html','advanced/classic-5.2.html','advanced/clinic-embed.js','advanced/intelligence.js','advanced/shazam-core.js']){
  const text=fs.readFileSync(path.join(root,file),'utf8');assert.ok(!/\bMediaRecorder\b|\bsendBeacon\s*\(|\bXMLHttpRequest\b|\bfetch\s*\(/.test(text),file);
 }
});
test('existing local glTF guard rejects external and nested URLs without changing stage 1',()=>{
 const text=fs.readFileSync(path.join(root,'advanced/lungs3d.js'),'utf8');const start=text.indexOf('/* local-gltf-guard:start */'),end=text.indexOf('/* local-gltf-guard:end */');assert.ok(start>=0&&end>start);
 const {assertEmbeddedGltf,localResourceURL}=new Function(text.slice(start,end)+';return {assertEmbeddedGltf,localResourceURL}')();
 for(const uri of ['https://example.test/a.bin','http://example.test/a.bin','//example.test/a.bin','/a.bin','buffers/a.bin']){
  assert.throws(()=>assertEmbeddedGltf({buffers:[{uri}]}));assert.throws(()=>assertEmbeddedGltf({extensions:{x:{images:[{uri}]}}}));assert.throws(()=>localResourceURL(uri));
 }
 assertEmbeddedGltf({buffers:[{uri:'data:application/octet-stream;base64,AAAA'}]});assert.equal(localResourceURL('blob:null/example'),'blob:null/example');assert.match(text,/setURLModifier\(localResourceURL\)/);
});
test('pilot has fixed codes, no free-text identity field, no demo storage or external dependency',()=>{
 const html=fs.readFileSync(path.join(root,'pilot.html'),'utf8'),js=fs.readFileSync(path.join(root,'pilot.js'),'utf8');
 assert.ok(!/<input[^>]*type=["'](?:text|email|tel)/.test(html));assert.match(html,/מצב הדגמה — נתונים לדוגמה/);assert.match(js,/Math\.min\(45/);assert.ok(!/localStorage.*(?:EXAMPLE|demoWeeks)/.test(js));
});
