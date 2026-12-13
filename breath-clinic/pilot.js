(function(){
  'use strict';const M=window.ClinicPilotModel,$=id=>document.getElementById(id),KEY='breath-clinic-pilot-v1';
  let state=M.empty(),demoTimer=null,demoStarted=0;
  const text=(id,value)=>$(id).textContent=value;
  const element=(tag,value,cls)=>{const n=document.createElement(tag);if(value!==undefined)n.textContent=value;if(cls)n.className=cls;return n};
  function message(fn){try{fn();text('pilotStatus','')}catch(e){text('pilotStatus',e.message||'הפעולה לא הושלמה.')}}
  function changed(){text('pilotStorage','יש שינויים בזיכרון בלבד. לשמירה במכשיר נדרשת בחירה מפורשת ולחיצה על שמירה.');render()}
  function render(){
    $('pilotStart').value=state.start;$('pilotStart').disabled=state.entries.length>0;
    $('pilotDate').min=state.start;const end=new Date((M.day(state.start)+27)*86400000).toISOString().slice(0,10);$('pilotDate').max=end<M.today()?end:M.today();
    text('pilotCount',state.participants.length+' / 20 קודי משתתפים');$('pilotAdd').disabled=state.participants.length===20;
    const selected=$('pilotCode').value;$('pilotCode').replaceChildren();
    for(const code of state.participants){const option=element('option',code);option.value=code;$('pilotCode').append(option)}
    if(state.participants.includes(selected))$('pilotCode').value=selected;
    $('pilotForm').querySelector('button[type=submit]').disabled=!state.participants.length;
    $('pilotExport').disabled=!state.participants.length;
    const weeks=$('pilotWeeks');weeks.replaceChildren();for(const w of M.totals(state)){const card=element('article',undefined,'pilot-week');card.append(element('h3','שבוע '+w.week),element('strong',w.count+' תרגולים'),element('p',w.minutes+' דקות מדווחות'));weeks.append(card)}
    const people=$('pilotParticipants');people.replaceChildren();
    for(const code of state.participants){const row=element('article',undefined,'pilot-person');row.append(element('strong',code));for(const w of M.totals(state,code))row.append(element('span','שבוע '+w.week+': '+w.count+' תרגולים'));people.append(row)}
    if(!state.participants.length)people.append(element('p','אין עדיין משתתפים. אפשר ליצור קוד ראשון או לפתוח הדגמה.'));
    const entries=$('pilotEntries');entries.replaceChildren();
    for(const e of state.entries.slice(-30).reverse()){
      const row=element('article',undefined,'pilot-entry');const rating=n=>n===null?'ללא דירוג':n+'/10';
      row.append(element('p',e.code+' · '+e.date+' · שבוע '+M.week(state.start,e.date)+' · '+e.minutes+' דקות'),element('p','דיווח עצמי · לפני: '+rating(e.before)+' · אחרי: '+rating(e.after)));
      const remove=element('button','מחיקת רישום '+e.code+' מ־'+e.date);remove.type='button';remove.onclick=()=>{state={...state,entries:state.entries.filter(x=>x.id!==e.id)};changed()};row.append(remove);entries.append(row);
    }
    if(!state.entries.length)entries.append(element('p','אין רישומי תרגול. הנתונים אינם נוצרים אוטומטית.'));
  }
  for(const id of ['pilotBefore','pilotAfter']){const blank=element('option','ללא דירוג');blank.value='';$(id).append(blank);for(let i=1;i<=10;i++){const o=element('option',String(i));o.value=String(i);$(id).append(o)}}
  $('pilotDate').value=M.today();
  try{const raw=localStorage.getItem(KEY);if(raw){state=M.validate(JSON.parse(raw));text('pilotStorage','נטען פיילוט שנשמר קודם במכשיר. שינויים נוספים לא יישמרו בלי לחיצה מפורשת.')}}catch{text('pilotStorage','לא ניתן לטעון את הפיילוט המקומי. נתונים קיימים לא נדרסו. אפשר לעבוד בזיכרון בלבד.')}
  $('pilotAdd').onclick=()=>message(()=>{state=M.addParticipant(state);changed()});
  $('pilotStart').onchange=()=>message(()=>{if(state.entries.length)throw Error('לא משנים התחלה לאחר רישום תרגולים.');state=M.validate({...state,start:$('pilotStart').value});changed()});
  $('pilotForm').onsubmit=e=>{e.preventDefault();message(()=>{state=M.addEntry(state,{code:$('pilotCode').value,date:$('pilotDate').value,minutes:$('pilotMinutes').value,before:$('pilotBefore').value,after:$('pilotAfter').value});$('pilotBefore').value='';$('pilotAfter').value='';changed();text('pilotStatus','התרגול נוסף למעקב המקומי בזיכרון.')})};
  $('pilotSave').onclick=()=>message(()=>{if(!$('pilotConsent').checked)throw Error('לשמירה מקומית יש לסמן את הבחירה בשמירה.');localStorage.setItem(KEY,JSON.stringify(M.validate(state)));text('pilotStorage','הפיילוט נשמר במכשיר הזה בלבד. ניתן לייצא CSV ולמחוק את העותק המקומי.')});
  $('pilotClear').onclick=()=>{if(!confirm('למחוק את כל קודי ורישומי הפיילוט במכשיר ובזיכרון? הפעולה אינה מוחקת קובצי CSV שכבר ייצאתם.'))return;message(()=>{localStorage.removeItem(KEY);state=M.empty();$('pilotConsent').checked=false;render();text('pilotStorage','הפיילוט נמחק. אין שמירה אוטומטית.');$('pilotStart').focus()})};
  $('pilotExport').onclick=()=>message(()=>{const blob=new Blob([M.csv(state)],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=element('a');a.href=url;a.download='breath-clinic-pilot-'+state.start+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);text('pilotStatus','סיכום CSV הוכן מקומית. ההדגמה אינה נכללת בו.')});
  $('pilotStop').onclick=()=>$('globalStop').click();
  function stopDemo(){if(demoTimer!==null)clearInterval(demoTimer);demoTimer=null;if($('clinicDemo').open)$('clinicDemo').close()}
  function updateDemo(){
    const elapsed=Math.min(45,Math.floor((performance.now()-demoStarted)/1000));
    text('demoTimer',(45-elapsed)+' שניות נותרו');
    text('demoNarrative',elapsed<15?'נתונים לדוגמה: המטפל רואה ארבעה שבועות של רישומי תרגול בין פגישות.':elapsed<30?'נתונים לדוגמה: ספירת תרגולים וימי רישום עוזרת לפתוח שיחה על התמדה, בלי להסיק תוצאה רפואית.':elapsed<45?'נתונים לדוגמה: המשתתף מדרג רגיעה בעצמו. אפשר לייצא CSV מקומי לפגישת הסיכום.':'ההדגמה הסתיימה. כל הנתונים נשארים לדוגמה בלבד; לא נשמר דבר.');
    if(elapsed===45){clearInterval(demoTimer);demoTimer=null;text('demoTimer','45 שניות · ההדגמה הסתיימה')}
  }
  function startDemo(){
    if(!$('practice').hidden)return;if(demoTimer!==null)clearInterval(demoTimer);demoTimer=null;
    const weeks=$('demoWeeks');weeks.replaceChildren();[1,3,4,5].forEach((count,i)=>{const card=element('article',undefined,'pilot-week');const bar=element('div',undefined,'demo-bar');bar.style.height=(count*15)+'px';card.append(element('h3','שבוע '+(i+1)),element('strong',count+' תרגולים לדוגמה'),bar);weeks.append(card)});
    demoStarted=performance.now();if(!$('clinicDemo').open)$('clinicDemo').showModal();updateDemo();demoTimer=setInterval(updateDemo,250);$('demoStop').focus();
  }
  $('clinicDemo').addEventListener('close',()=>{if(!$('clinicDemo').open){if(demoTimer!==null)clearInterval(demoTimer);demoTimer=null}});
  $('clinicDemo').addEventListener('cancel',stopDemo);
  $('demoStop').onclick=stopDemo;$('demoAgain').onclick=startDemo;$('pilotDemo').onclick=startDemo;$('clinicDemoLaunch').onclick=startDemo;
  $('globalStop').addEventListener('click',stopDemo);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stopDemo()});window.addEventListener('pagehide',stopDemo);
  window.ClinicPilot={render,stopDemo};render();
})();
