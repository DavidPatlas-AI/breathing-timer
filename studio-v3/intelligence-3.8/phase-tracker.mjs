/* Manual-anchor research prototype. No physiological measurement. */
export function createPhaseTracker(){
 let marks=[];
 const median=a=>{const s=[...a].sort((x,y)=>x-y),i=Math.floor(s.length/2);return s.length%2?s[i]:(s[i-1]+s[i])/2};
 function reset(){marks=[]}
 function mark(kind,t){if(!["in","out"].includes(kind)||!Number.isFinite(t)||t<0)return false;
 const last=marks.at(-1);if(last&&(t<=last.t||kind===last.kind||t-last.t<.35))return false;
 if(last&&t-last.t>15)marks=[];marks.push({kind,t});marks=marks.slice(-16);return true}
 function model(){const cycles=[];for(let i=0;i+2<marks.length;i++){const [a,b,c]=marks.slice(i,i+3);if(a.kind==="in"&&b.kind==="out"&&c.kind==="in")cycles.push({period:c.t-a.t,inhale:b.t-a.t})}
 const recent=cycles.slice(-3);if(recent.length<3)return null;
 if(recent.some(c=>c.period<3||c.period>15||c.inhale<.5||c.period-c.inhale<.5))return null;
 const period=median(recent.map(c=>c.period)),inhale=median(recent.map(c=>c.inhale));
 if(recent.some(c=>Math.abs(c.period-period)/period>.20||Math.abs(c.inhale-inhale)/inhale>.30))return null;
 return {period,inhale}}
 function estimate(now){const last=marks.at(-1);const base={state:"collecting",phase:null,expansion:null,period:null};if(!last||!Number.isFinite(now)||now<last.t)return base;
 const m=model();if(!m)return base;
 const age=now-last.t;if(age>=m.period)return {...base,state:"stale"};
 const elapsed=(age+(last.kind==="out"?m.inhale:0))%m.period;
 const inside=elapsed<m.inhale;
 const fraction=inside?elapsed/m.inhale:(elapsed-m.inhale)/(m.period-m.inhale);
 const easing=(1-Math.cos(Math.PI*fraction))/2;
 return {state:"predicted",phase:inside?"in":"out",expansion:inside?easing:1-easing,period:m.period,inhale:m.inhale,age}}
 return {mark,estimate,reset,count:()=>marks.length}
}
