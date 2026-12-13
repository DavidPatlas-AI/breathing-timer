const fs=require('fs'),vm=require('vm'),assert=require('assert');const ctx={};
vm.createContext(ctx);vm.runInContext(fs.readFileSync('native-cache.mjs','utf8').replace('export async function','async function'),ctx);
(async()=>{
 const now=1800000000000,removed=[];
 const old=`breath-${now-86400001}-1-report.json`,recent=`breath-${now-1000}-2-report.json`;
 const future=`breath-${now+1000}-3-report.json`,failed=`breath-${now-90000000}-4-failed.json`;
 const plugin={readdir:async()=>({files:[{name:failed,type:'file'},{name:old,type:'file'},{name:recent,type:'file'},{name:future,type:'file'},{name:'other.json',type:'file'},{name:'../'+old,type:'file'},{name:old,type:'directory'}]}),
 deleteFile:async x=>{assert.equal(x.directory,'CACHE');if(x.path===failed)throw Error('busy');removed.push(x.path)}};
 await ctx.pruneNativeExports(plugin,'CACHE',now);assert.deepEqual(removed,[old]);
 await assert.rejects(ctx.pruneNativeExports({readdir:async()=>{throw Error('denied')}},'CACHE',now));
 console.log('PASS: stale export cleanup keeps recent, future, unrelated and directory entries; isolates delete failures');
})().catch(e=>{console.error(e);process.exit(1)});
