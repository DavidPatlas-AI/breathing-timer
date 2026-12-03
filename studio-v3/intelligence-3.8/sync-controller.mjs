/* Experimental coordination; audio agreement never establishes breath phase. */
export function reconcilePhase(anchor,audio,now,requireAudio=false){
 const result=(state,reason)=>({state,reason,expansion:null,phase:null,source:"none"});
 if(anchor?.state!=="predicted"||!Number.isFinite(anchor.period)||anchor.period<3||anchor.period>15||!Number.isFinite(anchor.expansion)||anchor.expansion<0||anchor.expansion>1||!["in","out"].includes(anchor.phase))return result("waiting","manual-anchor-required");
 const fresh=audio&&Number.isFinite(audio.at)&&Number.isFinite(now)&&now>=audio.at&&now-audio.at<=2.5;
 const valid=fresh&&audio.reason==="periodic"&&Number.isFinite(audio.rate)&&audio.rate>=4&&audio.rate<=30&&audio.score>=.78&&audio.score<=1;
 if(valid&&Math.abs(audio.rate-60/anchor.period)/(60/anchor.period)>.20)return result("paused","rate-mismatch");
 if(requireAudio&&!valid)return result("paused","audio-unavailable");
 return {state:"forecast",reason:valid?"rate-agreement-only":"manual-only",expansion:anchor.expansion,phase:anchor.phase,source:"manual-prediction"};
}
export function estimateEnvelope(samples,now){
 const fail=reason=>({reason,rate:null,score:0,at:now});
 if(!Number.isFinite(now)||samples.length<120)return fail("collecting");
 const end=samples.at(-1).t,start=Math.max(samples[0].t,end-45);
 if(end-start<16)return fail("collecting");
 const a=[];let i=0;
 for(let t=start;t<end-.01;t+=.1){while(i+1<samples.length&&samples[i+1].t<t)i++;const x=samples[i],y=samples[i+1];if(!x||!y||!Number.isFinite(x.v)||!Number.isFinite(y.v)||y.t<=x.t||y.t-x.t>.4)return fail("irregular");a.push(x.v+(y.v-x.v)*(t-x.t)/(y.t-x.t))}
 const avg=a.reduce((x,y)=>x+y,0)/a.length,sd=Math.sqrt(a.reduce((x,y)=>x+(y-avg)**2,0)/a.length);
 if(avg<.002||sd<.001||sd/avg<.08)return fail("weak");
 const b=a.map((_,j)=>{const v=a.slice(Math.max(0,j-2),j+3);return v.reduce((x,y)=>x+y,0)/v.length});
 const corr=lag=>{let sx=0,sy=0,sxx=0,syy=0,sxy=0,n=b.length-lag;for(let j=0;j<n;j++){const x=b[j],y=b[j+lag];sx+=x;sy+=y;sxx+=x*x;syy+=y*y;sxy+=x*y}return(sxy-sx*sy/n)/Math.max(1e-12,Math.sqrt(Math.max(0,sxx-sx*sx/n)*Math.max(0,syy-sy*sy/n)))};
 const max=Math.min(150,Math.floor(b.length/2.8)),c=[];for(let k=19;k<=max+1;k++)c[k]=corr(k);
 for(let k=20;k<=max;k++)if(c[k]>=.78&&c[k]>=c[k-1]&&c[k]>c[k+1])return {reason:"periodic",rate:Math.round(600/k*10)/10,score:Math.min(1,c[k]),at:now};
 return fail("irregular")
}
