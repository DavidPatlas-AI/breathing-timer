const fs=require('fs'),vm=require('vm'),assert=require('assert'),ctx={};
vm.createContext(ctx);vm.runInContext(fs.readFileSync('native-info.mjs','utf8').replace('export async function','async function'),ctx);
function element(){return{children:[],append(...nodes){this.children.push(...nodes)},setAttribute(){}}}
const reports=element(),doc={createElement:element,getElementById:id=>id==='reports'?reports:reports.children.find(x=>x.id===id)};
(async()=>{
 let value='',fail=false,resolve;
 const info=async()=>({version:'0.1.0',build:'7',id:'com.test.app',privateRecord:'DO NOT SHARE'});
 const share=async text=>{value=text;if(fail)throw Error('cancel');if(resolve===null)await new Promise(r=>resolve=r)};
 assert.equal(await ctx.mountNativeInfo(doc,info,share),true);
 assert.equal(await ctx.mountNativeInfo(doc,info,share),false);assert.equal(reports.children.length,1);
 const [title,version,help,button,status]=reports.children[0].children;
 assert.ok(version.textContent.includes('7'));
 await button.onclick();assert.match(value,/Build: 7/);assert.ok(!value.includes('DO NOT SHARE'));
 fail=true;await button.onclick();assert.equal(button.disabled,false);assert.ok(status.textContent.includes('לא הושלם'));
 fail=false;resolve=null;const pending=button.onclick();assert.equal(button.disabled,true);await button.onclick();resolve();await pending;
 assert.equal(button.disabled,false);assert.equal(status.textContent,'');
 assert.equal(await ctx.mountNativeInfo({getElementById:()=>null},info,share),false);
 const empty={...doc,getElementById:id=>id==='reports'?element():null};
 assert.equal(await ctx.mountNativeInfo(empty,async()=>{throw Error('unavailable')},share),false);
 console.log('PASS: actual build metadata, one support card, metadata-only sharing, cancellation/retry and concurrent-tap guard');
})().catch(e=>{console.error(e);process.exit(1)});
