export type Sample={t:number,v:number};
export type Estimate={rate:number|null,score:number,reason:"collecting"|"weak"|"irregular"|"periodic",seconds:number};
export function estimatePeriodicity(samples:Sample[]):Estimate{
 const end=samples.at(-1)?.t??0, start=Math.max(samples[0]?.t??0,end-45),seconds=end-start;
 const result=(reason:Estimate["reason"],score=0,rate:number|null=null):Estimate=>({rate,score,reason,seconds});
 if(seconds<16||samples.length<120)return result("collecting");
 const a:number[]=[];let i=0;
 for(let t=start;t<=end-.01;t+=.1){while(i+1<samples.length&&samples[i+1].t<t)i++;const x=samples[i],y=samples[i+1];if(!x||!y||y.t-x.t>.4)return result("irregular");a.push(x.v+(y.v-x.v)*Math.max(0,Math.min(1,(t-x.t)/Math.max(.001,y.t-x.t))))}
 const avg=a.reduce((x,y)=>x+y,0)/a.length;
 const sd=Math.sqrt(a.reduce((x,y)=>x+(y-avg)**2,0)/a.length);
 if(avg<.002||sd<.001||sd/Math.max(avg,.001)<.08)return result("weak");
 const b=a.map((_,j)=>{let sum=0,n=0;for(let k=Math.max(0,j-2);k<=Math.min(a.length-1,j+2);k++){sum+=a[k];n++}return sum/n});
 const corr=(lag:number)=>{let sx=0,sy=0,sxx=0,syy=0,sxy=0,n=0;for(let j=0;j+lag<b.length;j++){const x=b[j],y=b[j+lag];sx+=x;sy+=y;sxx+=x*x;syy+=y*y;sxy+=x*y;n++}return (sxy-sx*sy/n)/Math.max(1e-12,Math.sqrt(Math.max(0,sxx-sx*sx/n)*Math.max(0,syy-sy*sy/n)))};
 const limit=Math.min(150,Math.floor(b.length/2.8)),c:number[]=[];for(let lag=19;lag<=limit+1;lag++)c[lag]=corr(lag);
 for(let lag=20;lag<=limit;lag++){if(c[lag]>=.78&&c[lag]>=c[lag-1]&&c[lag]>c[lag+1]){const delta=.5*(c[lag-1]-c[lag+1])/Math.min(-1e-8,c[lag-1]-2*c[lag]+c[lag+1]);const refined=lag+Math.max(-.5,Math.min(.5,delta));return result("periodic",Math.round(c[lag]*100)/100,Math.round(600/refined*10)/10)}}
 return result("irregular",Math.max(0,...c.filter(Number.isFinite)));
}
export function syntheticSamples(rate:number,kind:"periodic"|"noise"|"flat"|"tone"="periodic"):Sample[]{
 let seed=42;return Array.from({length:451},(_,i)=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;const r=seed/4294967296-.5;const t=i/10;return {t,v:kind==="flat"?.02:kind==="noise"?.025+r*.035:.025+.014*Math.sin(t*rate/60*2*Math.PI)+r*.003}})
}
export function runSignalChecks(){return [
 ...[4,6,8,12,18,24,30].map(rate=>({name:rate+" cycles/min",expected:rate,actual:estimatePeriodicity(syntheticSamples(rate)).rate})),
 ...(["flat","noise"] as const).map(kind=>({name:kind,expected:null,actual:estimatePeriodicity(syntheticSamples(12,kind)).rate})),
 {name:"Non-breath periodic envelope (known ambiguity)",expected:12,actual:estimatePeriodicity(syntheticSamples(12,"tone")).rate}
].map(x=>({...x,passed:x.expected===null?x.actual===null:x.actual!==null&&Math.abs(x.actual-x.expected)<=1}));}