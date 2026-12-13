/* BREATH OS 5.1: deterministic experimental acoustic periodicity, not breath classification. */
function signalWindow51(samples){
 const fail=reason=>({ok:false,reason});
 if(!Array.isArray(samples)||samples.length<280)return fail('short');
 if(samples.some((s,i)=>!s||!Number.isFinite(s.t)||!Number.isFinite(s.v)||s.v<0||s.v>1||(i&&s.t<=samples[i-1].t)))return fail('invalid');
 const end=samples.at(-1).t,start=end-30;if(samples[0].t>start+.2)return fail('short');
 let i=0;const a=[];for(let n=0;n<300;n++){const t=start+n*.1;while(i+1<samples.length&&samples[i+1].t<t)i++;const x=samples[i],y=samples[i+1];if(!y||y.t-x.t>.45||t<x.t-.2)return fail('gap');a.push(x.v+(y.v-x.v)*Math.max(0,Math.min(1,(t-x.t)/(y.t-x.t))))}
 if(a.some(v=>v>.9))return fail('overload');
 function estimate(v){const m=v.reduce((s,x)=>s+x,0)/v.length,sd=Math.sqrt(v.reduce((s,x)=>s+(x-m)**2,0)/v.length);if(m<.002||sd<.001||sd/m<.08)return null;
  const corr=k=>{let sx=0,sy=0,xx=0,yy=0,xy=0,n=v.length-k;for(let j=0;j<n;j++){const x=v[j],y=v[j+k];sx+=x;sy+=y;xx+=x*x;yy+=y*y;xy+=x*y}return(xy-sx*sy/n)/Math.max(1e-12,Math.sqrt(Math.max(0,xx-sx*sx/n)*Math.max(0,yy-sy*sy/n)))};
  const c=Array.from({length:102},(_,k)=>k<19?0:corr(k));for(let k=20;k<=100;k++){if(c[k]>=.78&&c[k]>=c[k-1]&&c[k]>c[k+1])return {rate:600/k,score:Math.min(1,c[k])}}return null;
 }
 const all=estimate(a),early=estimate(a.slice(0,200)),late=estimate(a.slice(100));if(!all||!early||!late)return fail('weak');
 if(Math.max(Math.abs(early.rate-all.rate),Math.abs(late.rate-all.rate))/all.rate>.15)return fail('inconsistent');
 return {ok:true,rate:Math.round(all.rate*10)/10,score:Math.min(all.score,early.score,late.score),early:Math.round(early.rate*10)/10,late:Math.round(late.rate*10)/10,source:'acoustic-periodicity',phase:null};
}
function guideCycles51(base,target,seconds){const t=Math.max(0,seconds),r=Math.min(t,45);return (base*r+(target-base)*r*r/90+target*Math.max(0,t-45))/60}
function phase51(initial,base,target,seconds){return ((initial+guideCycles51(base,target,seconds))%1+1)%1}
function synthetic51(kind,rate=12){let seed=193;const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};return Array.from({length:321},(_,i)=>{const t=i/10;let v=.025+.012*Math.sin(2*Math.PI*t*rate/60);if(kind==='flat')v=.025;if(kind==='noise')v=.006+.038*rand();if(kind==='drift')v=.025+.012*Math.sin(2*Math.PI*(t*8/60+t*t*12/(2*32*60)));if(kind==='gap'&&i>150)return {t:t+1,v};if(kind==='overload'&&i===200)v=.99;return {t,v}})}
if(typeof module!=='undefined')module.exports={signalWindow51,guideCycles51,phase51,synthetic51};
