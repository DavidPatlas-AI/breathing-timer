/* Breath Ear 5.2. Original procedural noise, not a recording or medical guidance. */
const EAR_PRESETS={soft:{inHz:680,outHz:420,bedHz:160,bed:0},ocean:{inHz:560,outHz:340,bedHz:260,bed:.28},forest:{inHz:980,outHz:570,bedHz:440,bed:.22}};
function earMix(phase,ratio,level,preset='soft'){
  if(!Number.isFinite(phase)||!Number.isFinite(ratio)||ratio<=0||ratio>=1||!Number.isFinite(level)||!Object.hasOwn(EAR_PRESETS,preset))return {in:0,out:0,bed:0};
  const p=((phase%1)+1)%1, f=p<ratio?p/ratio:(p-ratio)/(1-ratio), e=Math.sin(Math.PI*f)**2, v=Math.max(0,Math.min(1,level))*.16, b=EAR_PRESETS[preset].bed;
  return {in:p<ratio?e*v*(1-b):0,out:p>=ratio?e*v*(1-b):0,bed:b*v};
}
function createEarGraph(ctx){
  const nodes=[],sources=[],gains=[],filters=[];let closed=false;
  try{
    for(let k=0;k<3;k++){
      const buffer=ctx.createBuffer(1,Math.floor(ctx.sampleRate*4),ctx.sampleRate),v=buffer.getChannelData(0);let x=0;
      for(let i=0;i<v.length;i++){x=.91*x+.09*(Math.random()*2-1);v[i]=x*Math.min(1,i/128,(v.length-1-i)/128)}
      const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();nodes.push(source,filter,gain);sources.push(source);filters.push(filter);gains.push(gain);source.buffer=buffer;source.loop=true;filter.type=k===2?'lowpass':'bandpass';filter.Q.value=.55;gain.gain.value=0;source.connect(filter).connect(gain).connect(ctx.destination);source.start();
    }
  }catch(e){for(const s of sources)try{s.stop()}catch{}for(const n of nodes)try{n.disconnect()}catch{}throw e}
  return {update(phase,ratio,level,preset){if(closed)return;const p=EAR_PRESETS[preset]||EAR_PRESETS.soft,m=earMix(phase,ratio,level,preset),t=ctx.currentTime;[p.inHz,p.outHz,p.bedHz].forEach((v,i)=>filters[i].frequency.setTargetAtTime(v,t,.12));[m.in,m.out,m.bed].forEach((v,i)=>gains[i].gain.setTargetAtTime(v,t,.06));return m},stop(){if(closed)return;closed=true;for(const s of sources)try{s.stop()}catch{}for(const n of nodes)try{n.disconnect()}catch{}},get closed(){return closed}};
}
if(typeof module!=='undefined')module.exports={earMix,createEarGraph,EAR_PRESETS};
