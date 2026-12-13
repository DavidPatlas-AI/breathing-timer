const fs=require('fs'),vm=require('vm'),assert=require('assert');
const calls=[],timers=[],events=[],listeners={};let listener,writeFailure=false,shareFailure=false,shareBlock;
const context={window:{dispatchEvent:e=>events.push(e.type)},Event:class{constructor(type){this.type=type}},
 document:{getElementById:()=>null},
 KeepAwake:{keepAwake:async()=>{},allowSleep:async()=>{}},
 Capacitor:{isNativePlatform:()=>true},App:{addListener:async(name,f)=>{listeners[name]=f;if(name==='appStateChange')listener=f}},
 Haptics:{impact:async x=>calls.push({impact:x.style})},ImpactStyle:{Light:'LIGHT',Medium:'MEDIUM'},
 Filesystem:{writeFile:async x=>{if(writeFailure)throw Error('disk');calls.push(x);return{uri:'file:///cache/test.json'}},deleteFile:async x=>calls.push({deleted:x.path})},
 Directory:{Cache:'CACHE'},Encoding:{UTF8:'UTF8'},Share:{share:async x=>{calls.push(x);if(shareFailure)throw Error('cancel');if(shareBlock)await shareBlock}},setTimeout:f=>timers.push(f)};
vm.createContext(context);vm.runInContext(fs.readFileSync('native-info.mjs','utf8').replace('export async function','async function'),context);vm.runInContext(fs.readFileSync('native-cache.mjs','utf8').replace('export async function','async function'),context);vm.runInContext(fs.readFileSync('native-wake.mjs','utf8').replace('export function','function'),context);vm.runInContext(fs.readFileSync('native-entry.mjs','utf8').replace(/^import .*;$/gm,''),context);
(async()=>{
 const api=context.window.BreathNative;
 api.pulse('in');api.pulse('out');assert.deepEqual(calls.splice(0),[{impact:'LIGHT'},{impact:'MEDIUM'}]);
 listener({isActive:false});api.pulse('in');assert.equal(calls.length,0);assert.deepEqual(events,['breath-native-inactive']);
 await assert.rejects(api.exportJSON({},'background.json'));assert.equal(calls.length,0);
 listener({isActive:true});assert.equal(events.length,1);
 assert.equal(await api.exportJSON({test:1},'../test.json'),true);
 assert.match(calls[0].path,/^breath-\d+-\d+-\.\._test.json$/);assert.equal(calls[0].directory,'CACHE');
 assert.equal(JSON.parse(calls[0].data).test,1);assert.equal(calls[1].url,'file:///cache/test.json');
 await timers[0]();assert.equal(calls[2].deleted,calls[0].path);
 writeFailure=true;await assert.rejects(api.exportJSON({},'fail.json'));writeFailure=false;
 shareFailure=true;await assert.rejects(api.exportJSON({},'cancel.json'));shareFailure=false;
 let release;shareBlock=new Promise(r=>release=r);const pending=api.exportJSON({},'one.json');
 assert.equal(await api.exportJSON({},'two.json'),false);release();await pending;shareBlock=null;
 assert.equal(await api.exportJSON({},'retry.json'),true);
 const write=context.Filesystem.writeFile;let resolveWrite;
 context.Filesystem.writeFile=()=>new Promise(r=>resolveWrite=r);
 const delayed=api.exportJSON({},'delayed.json');const sharesBefore=calls.filter(x=>x.url).length;
 listener({isActive:false});resolveWrite({uri:'file:///cache/delayed.json'});
 await assert.rejects(delayed);assert.equal(calls.filter(x=>x.url).length,sharesBefore);
 listener({isActive:true});context.Filesystem.writeFile=write;
 assert.equal(await api.exportJSON({},'after-background.json'),true);
 listeners.pause();assert.equal(events.at(-1),'breath-native-background');
 const count=events.length;listener({isActive:true});assert.equal(events.length,count);
 context.Capacitor.isNativePlatform=()=>false;assert.equal(await api.exportJSON({},'x.json'),false);
 console.log('PASS: native lifecycle, foreground-only haptics, share failure recovery, concurrent share guard, cleanup (mocked); iOS runtime untested');
})().catch(e=>{console.error(e);process.exit(1)});
