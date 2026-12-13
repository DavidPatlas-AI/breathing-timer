const fs=require('fs'),vm=require('vm'),assert=require('assert');
const ctx={};vm.createContext(ctx);vm.runInContext(fs.readFileSync('native-wake.mjs','utf8').replace('export function','function'),ctx);
(async()=>{
 let active=true,awake=false,resolve,delay=false,fail=false;
 const plugin={async keepAwake(){if(fail)throw Error('unavailable');if(delay)await new Promise(r=>resolve=r);awake=true},async allowSleep(){awake=false}};
 const nav=ctx.createNativeWakeNavigator(plugin,()=>active);
 const lock=await nav.wakeLock.request();assert.equal(awake,true);
 let released=0;lock.addEventListener('release',()=>released++);await lock.release();assert.equal(awake,false);assert.equal(released,1);
 await lock.release();assert.equal(released,1);
 delay=true;const pending=nav.wakeLock.request();await Promise.resolve();
 active=false;const cleanup=nav.releaseAll();resolve();await assert.rejects(pending);await cleanup;assert.equal(awake,false);
 active=true;delay=false;
 const old=await nav.wakeLock.request();const next=await nav.wakeLock.request();await old.release();assert.equal(awake,true);
 await next.release();assert.equal(awake,false);
 fail=true;await assert.rejects(nav.wakeLock.request());fail=false;
 const retry=await nav.wakeLock.request();assert.equal(awake,true);await retry.release();
 console.log('PASS: native screen-awake cancellation, background cleanup, stale releases, failure and retry (mocked)');
})().catch(e=>{console.error(e);process.exit(1)});
