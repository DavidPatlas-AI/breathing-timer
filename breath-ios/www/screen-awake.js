/* Optional screen wake lock. No automatic activation or persistence. */
(function(root){
function createScreenAwake(nav,notify=()=>{}){let lock=null,generation=0;
const supported=()=>!!nav.wakeLock?.request;
function release(){generation++;const old=lock;lock=null;if(old)Promise.resolve(old.release()).catch(()=>{});notify(false,'שמירת המסך אינה פעילה.');}
async function request(){if(!supported()){notify(false,'הדפדפן אינו תומך בהשארת המסך ער.');return false}if(lock&&!lock.released)return true;const token=++generation;try{const next=await nav.wakeLock.request('screen');if(token!==generation){await next.release();return false}lock=next;next.addEventListener('release',()=>{if(lock===next){lock=null;notify(false,'המערכת שחררה את שמירת המסך. אפשר להפעיל שוב.')}});notify(true,'המסך יישאר ער בזמן התרגול, כל עוד הדפדפן מאפשר זאת.');return true}catch{if(token===generation)notify(false,'לא ניתן להשאיר את המסך ער כעת. התרגול ממשיך כרגיל.');return false}}
return {supported,request,release};}
if(typeof module!=='undefined')module.exports={createScreenAwake};else root.createScreenAwake=createScreenAwake;
})(typeof window!=='undefined'?window:this);

