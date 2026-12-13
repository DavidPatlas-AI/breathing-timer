/* Shared 5.3 engines, driven by the guided session's single phase clock. */
window.ClinicMedia=(()=>{
  let scene=null,loader=null,audio=null,ear=null,generation=0,lastPhase=null;
  const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
  const scripts=new Map();
  function script(src){if(scripts.has(src))return scripts.get(src);const pending=new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=src;s.onload=resolve;s.onerror=()=>{scripts.delete(src);s.remove();reject(Error('לא ניתן לטעון את מנוע ההמחשה'))};document.head.append(s)});scripts.set(src,pending);return pending}
  async function loadLungs(){
    if(scene)return scene;
    if(!loader)loader=(async()=>{
      for(const name of ['three.min','RoomEnvironment','GLTFLoader','CopyShader','LuminosityHighPassShader','EffectComposer','RenderPass','ShaderPass','UnrealBloomPass'])await script(`advanced/vendor/three/${name}.js`);
      await script('advanced/lungs3d.js');
      scene=LivingLungs3D.createLungScene(document.getElementById('practiceLungs'),{reducedMotion:reduced()});scene.pause();return scene;
    })().catch(e=>{loader=null;throw e});
    return loader;
  }
  function stop(){generation++;lastPhase=null;if(ear)ear.stop();ear=null;if(audio){audio.close().catch(()=>{});audio=null}scene?.pause();if(navigator.vibrate)navigator.vibrate(0)}
  async function startSound(){
    const token=generation;const AC=window.AudioContext||window.webkitAudioContext;
    if(!AC)throw Error('צליל אינו נתמך בדפדפן הזה');
    const ctx=new AC();audio=ctx;
    try{await ctx.resume();if(token!==generation){ctx.close().catch(()=>{});return}ear=createEarGraph(ctx)}catch(e){if(audio===ctx){audio=null;ctx.close().catch(()=>{})}throw e}
  }
  function tick(s,position,inhale,exhale){
    const period=inhale+exhale,phase=position<inhale?'in':'out';
    const p=phase==='in'?position/inhale:(position-inhale)/exhale;
    const e=(1-Math.cos(Math.PI*p))/2;
    if(scene&&s.visual==='lungs'){scene.resume();scene.setExpansion(phase==='in'?e:1-e,phase==='in'?1:-1)}
    if(ear)ear.update(position/period,inhale/period,s.muted?0:s.volume,s.soundStyle);
    if(lastPhase!==phase){lastPhase=phase;if(s.vibrate){if(window.BreathNative?.active)window.BreathNative.pulse(phase);else if(navigator.vibrate)navigator.vibrate(phase==='in'?80:[60,80,60])}}
  }
  return {pauseVisual(){scene?.pause()},muteNow(value){if(value&&ear)ear.update(0,.5,0,"soft")},loadLungs,startSound,tick,stop,get kind(){return scene?.kind},get soundActive(){return !!ear}};
})();
