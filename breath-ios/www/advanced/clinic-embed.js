/* Presentation and lifecycle adapter for the existing research engines. */
(()=>{
  if(window.parent===window||!new URLSearchParams(location.search).has('clinic'))return;
  const send=(action,extra={})=>parent.postMessage({type:'clinic-tool',action,...extra},location.protocol==='capacitor:'?'*':location.origin);
  const style=document.createElement('style');document.head.append(style);
  const theme=document.createElement('link');theme.rel='stylesheet';theme.href='clinic-theme.css';document.head.append(theme);
  const is53=!!window.__bos53;
  let resizePending=false;
  const contentRoot=document.querySelector(is53?'.ui':'main');
  const resize=()=>{if(resizePending)return;resizePending=true;requestAnimationFrame(()=>{resizePending=false;const extra=is53?[document.getElementById('gl'),document.getElementById('breath')].filter(x=>x&&getComputedStyle(x).position==='relative').reduce((sum,x)=>sum+x.getBoundingClientRect().height,0):0;send('height',{height:Math.ceil(contentRoot.scrollHeight+extra)})})};
  new ResizeObserver(resize).observe(contentRoot);
  function open(mode){
    if(is53){
      const api=window.__bos53;api.stopAll('navigation');
      document.getElementById('drawer').hidden=true;document.getElementById('frame').src='about:blank';
      api.setTab(mode==='sync'&&!api.S.profile?'listen':mode);api.resumeAll();
      style.textContent=`header,#tabs,.ver,.badge3d,.ui>.note,[data-open],.hrRow,#hrSrc{display:none!important}html,body{font-family:Arial,sans-serif} .ui{min-height:760px}.layout{padding:20px 20px 110px;grid-template-columns:minmax(270px,340px) 1fr minmax(220px,290px);gap:18px} .panel{padding:20px}.panel h2{font-size:26px}.panel .kicker{font-size:12px}.panel p,.hint,.note{font-size:14px}@media(max-width:900px){.layout{display:flex;flex-direction:column;padding:16px 16px 100px;gap:12px}.col{width:100%}.spacer{min-height:220px}#gl{position:fixed;top:100px}.ui{min-height:900px}}`;
      document.getElementById('status').textContent=api.S.profile?'הדפוס שנלמד זמין לתרגול':'מוכן ללימוד דפוס';
      if(mode==='sync'&&!api.S.profile)document.getElementById('status').textContent='לסנכרון אישי מתחילים בלימוד הדפוס כאן.';
      if(!document.getElementById('clinicUseProfile')){
        const b=document.createElement('button');b.id='clinicUseProfile';b.className='btn primary';b.textContent='העברת הדפוס לתרגול המונחה';b.style.marginTop='12px';document.getElementById('profileBox').append(b);
        b.onclick=()=>{const p=api.S.profile;if(p)send('profile',{profile:{rate:p.rate,ratio:p.ratio,source:p.source}})};
      }
      document.getElementById('toSync').onclick=()=>send('navigate',{view:'sync'});
      if(!document.getElementById('clinicSyncMark')){
        const box=document.createElement('div');box.id='clinicSyncMark';box.hidden=true;
        const text=document.createElement('p');text.textContent='המשיכו לסמן: החזיקו בשאיפה ושחררו בנשיפה. הסימון הוא מקור שלבי הנשימה.';
        const b=document.createElement('button');b.className='btn';b.textContent='החזיקו בשאיפה';b.style.touchAction='none';b.style.userSelect='none';b.setAttribute('aria-pressed','false');
        b.addEventListener('pointerdown',e=>{e.preventDefault();b.setPointerCapture(e.pointerId);api.markIn();b.setAttribute('aria-pressed','true');b.textContent='שאיפה מסומנת · שחררו בנשיפה'});
        const release=()=>{api.markOut();b.setAttribute('aria-pressed','false');b.textContent='החזיקו בשאיפה'};
        b.addEventListener('pointerup',release);b.addEventListener('pointercancel',release);b.addEventListener('lostpointercapture',release);
        box.append(text,b);document.getElementById('pSync').append(box);
        const refresh=()=>{box.hidden=!(api.S.mode==='guiding'&&api.S.src==='manual')};
        new MutationObserver(refresh).observe(document.getElementById('syncStart'),{attributes:true,attributeFilter:['hidden']});refresh();
      }
    }else{
      const target={guardian:'guardian',legacyReports:'guardian',privacy:'privacy5',insights:'insights'}[mode];
      style.textContent=`html,body{background:#080e1b!important;color:#eef5ff!important;font-family:Arial,sans-serif!important}main{max-width:1100px!important;padding:8px!important;margin:auto!important}header,nav,footer{display:none!important}button,input,select{font-family:inherit!important}button{border-radius:12px!important}small{font-size:13px!important}.guardian,.guardCard{background:#101a2b!important;color:#eef5ff!important;border:1px solid #dce4dc!important;border-radius:20px!important;box-shadow:none!important}.guardian p,.guardCard p{color:#52675c!important}input,select{background:#080e1b!important;color:#eef5ff!important}.guardCard button{background:#244e40!important;color:white!important} ${target?`main>section:not(#${target}),main>p,main>div,main>a{display:none!important}#${target}{margin:0!important}`:''} @media(max-width:700px){.guardGrid,.insightGrid{display:block!important}.guardCard{margin-bottom:14px!important;padding:16px!important}}`;
      if(mode==='legacyReports')document.querySelector('#guardian .guardGrid>.guardCard:first-child')?.style.setProperty('display','none');
      else document.querySelector('#guardian .guardGrid>.guardCard:first-child')?.style.removeProperty('display');
      scrollTo(0,0);
    }
    style.textContent+=' main>h1,.guardian>small,#stopAll5{display:none!important}';
    if(!is53&&mode==='studio')style.textContent+='main>section:not(#practice5),main>div:not(.worlds):not(.miniBar),main>p,main>a{display:none!important}';
    if(is53)style.textContent+='@media(max-width:900px){html,body{overflow-x:hidden}#gl{position:relative!important;inset:auto!important;height:300px!important;width:100%!important}.vignette,.aurora{display:none!important}.layout{padding:16px!important}.layout .spacer{display:none!important}.ui{min-height:0!important}.breath{position:relative!important;inset:auto!important;margin:12px auto!important;width:calc(100% - 32px)!important;transform:none!important}.panel{padding:18px!important}input[type=file]{max-width:100%}.col{min-width:0}button,input,select{max-width:100%}}';
    send('ready');resize();
  }
  window.ClinicEmbed={open};open(new URLSearchParams(location.search).get('clinic'));
})();
