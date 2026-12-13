const fs=require('fs'),vm=require('vm'),assert=require('assert');
const html=fs.readFileSync('www/advanced/classic-5.2.html','utf8');
const nodes={},sharedReports=[],notice={textContent:''};
const host={BreathNative:{active:true,exportJSON:async(value,name)=>sharedReports.push({value,name})},document:{getElementById:()=>notice}};
const context={window:{parent:host},q:id=>nodes[id]??={},entries:[{type:'manual'}],result:{source:'demo'},get:()=>({count:3})};
vm.createContext(context);vm.runInContext(fs.readFileSync('native-exports.js','utf8'),context);
for(const id of ['exportGuard','szExport','insExport']){
 const body=html.match(new RegExp("q\\('"+id+"'\\)\\.onclick=\\(\\)=>\\{([\\s\\S]*?)\\};"));
 assert.ok(body,`Missing export handler ${id}`);vm.runInContext(`q('${id}').onclick=()=>{${body[1]}}`,context);
 nodes[id].onclick();
}
assert.deepEqual(sharedReports.map(x=>x.name),['breath-guardian-report.json','shazam-session.json','breath-week.json']);
assert.equal(sharedReports[0].value.events[0].type,'manual');assert.match(sharedReports[0].value.warning,/not medical/);
assert.equal(sharedReports[1].value.source,'demo');assert.equal(sharedReports[2].value.count,3);
host.BreathNative.active=false;assert.equal(context.window.ClinicNativeExport({},'x'),false);
host.BreathNative.active=true;host.BreathNative.exportJSON=async()=>{throw Error('cancel')};
context.window.ClinicNativeExport({},'x');
setImmediate(()=>{assert.ok(notice.textContent.includes('לא הושלמו'));console.log('PASS: all three legacy JSON reports use native share, retain provenance, recover after cancellation, browser fallback');});

