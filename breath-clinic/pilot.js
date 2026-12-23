(function(){
  'use strict';const M=window.ClinicPilotModel,$=id=>document.getElementById(id),KEY='breath-clinic-pilot-v1';
  let state=M.empty(),demoTimer=null,demoStarted=0,demoElapsed=0,demoPaused=false,dirty=false,undoEntry=null,editingId=null,entryDraft=null;
  const text=(id,value)=>{if($(id).textContent!==String(value))$(id).textContent=value};
  const element=(tag,value,cls)=>{const n=document.createElement(tag);if(value!==undefined)n.textContent=value;if(cls)n.className=cls;return n};
  function message(fn){text('pilotStatus','');try{fn()}catch(e){text('pilotStatus',e.message||'הפעולה לא הושלמה.')}}
  function workStatus(value){text('pilotWorkStatus',value);$('pilotWorkStatus').dataset.dirty=String(dirty)}
  function changed(){dirty=true;workStatus('יש שינויים שלא נשמרו');text('pilotStorage','יש שינויים בזיכרון בלבד. לשמירה במכשיר נדרשת בחירה מפורשת ולחיצה על שמירה.');render()}
  function jump(id){$(id).scrollIntoView({block:'start',behavior:'instant'})}
  function yesterday(){
    const date=new Date();
    date.setDate(date.getDate()-1);
    return [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
  }
  const dateShortcuts={pilotDateToday:M.today,pilotDateYesterday:yesterday};
  function availableDate(value){
    return value>=$('pilotDate').min&&value<=$('pilotDate').max&&value<=M.today();
  }
  function updateEntryDate(){
    for(const [id,getDate] of Object.entries(dateShortcuts))$(id).disabled=!availableDate(getDate());
    const date=$('pilotDate').value;
    text('pilotDateWeek',availableDate(date)?'שבוע '+M.week(state.start,date)+' מתוך 4':'בחרו יום בתקופת הפיילוט שאינו בעתיד.');
  }
  for(const [id,getDate] of Object.entries(dateShortcuts))$(id).onclick=()=>{
    const date=getDate();
    if(!availableDate(date))return;
    $('pilotDate').value=date;
    updateEntryDate();
  };
  $('pilotDate').addEventListener('input',updateEntryDate);
  function render(){
    $('pilotStart').value=state.start;$('pilotStart').disabled=state.entries.length>0;
    $('pilotDate').min=state.start;const end=new Date((M.day(state.start)+27)*86400000).toISOString().slice(0,10);$('pilotDate').max=end<M.today()?end:M.today();
    if($('pilotDate').max<state.start)$('pilotDate').max=state.start;
    if(!$('pilotDate').value||$('pilotDate').value<state.start)$('pilotDate').value=state.start;
    if($('pilotDate').value>$('pilotDate').max)$('pilotDate').value=$('pilotDate').max;
    updateEntryDate();
    text('pilotCount',state.participants.length+' / 20 קודי משתתפים');$('pilotAdd').disabled=state.participants.length===20;
    const selected=$('pilotCode').value;$('pilotCode').replaceChildren();
    for(const code of state.participants){const option=element('option',code);option.value=code;$('pilotCode').append(option)}
    if(state.participants.includes(selected))$('pilotCode').value=selected;
    const filter=$('pilotFilter').value,all=element('option','כל המשתתפים');all.value='';$('pilotFilter').replaceChildren(all);
    for(const code of state.participants){const option=element('option',code);option.value=code;$('pilotFilter').append(option)}
    $('pilotFilter').value=state.participants.includes(filter)?filter:'';const code=$('pilotFilter').value;
    $('pilotRecordFiltered').hidden=!code;
    text('pilotRecordFiltered',code?'רישום תרגול ל־'+code:'');
    text('pilotFilterStatus',code?'מוצגים רישומי '+code+' בלבד · הייצוא עדיין כולל את כל הפיילוט':'מוצג כל הפיילוט · אפשר לבחור קוד למעקב ממוקד');
    const hasParticipants=state.participants.length>0;
    $('pilotFirstCode').hidden=hasParticipants;
    $('pilotEntryFields').hidden=!hasParticipants;
    $('pilotEntryFields').disabled=!hasParticipants;
    $('pilotExport').disabled=!state.participants.length;
    $('pilotSaveFromEntry').hidden=!hasParticipants||!dirty;
    $('pilotReviewEntry').hidden=!hasParticipants;
    const visibleEntries=state.entries.filter(e=>!code||e.code===code),active=new Set(visibleEntries.map(e=>e.code)).size;
    text('pilotOverviewSummary',code?code+' · '+visibleEntries.length+' תרגולים · '+visibleEntries.reduce((n,e)=>n+e.minutes,0)+' דקות מדווחות':active+' מתוך '+state.participants.length+' קודים עם רישום · '+state.entries.length+' תרגולים · '+state.entries.reduce((n,e)=>n+e.minutes,0)+' דקות מדווחות');
    const weeks=$('pilotWeeks');weeks.replaceChildren();for(const w of M.totals(state,code||undefined)){const card=element('article',undefined,'pilot-week');card.append(element('h3','שבוע '+w.week),element('strong',w.count+' תרגולים'),element('p',w.minutes+' דקות מדווחות · '+w.days+' ימים עם רישום'));weeks.append(card)}
    const people=$('pilotParticipants');people.replaceChildren();
    for(const participant of state.participants.filter(p=>!code||p===code)){const row=element('article',undefined,'pilot-person');row.append(element('strong',participant));for(const w of M.totals(state,participant))row.append(element('span','שבוע '+w.week+': '+w.count+' תרגולים'));const record=element('button','רישום ל־'+participant);record.type='button';record.onclick=()=>{finishEdit();$('pilotCode').value=participant;jump('pilotForm');$('pilotCode').focus({preventScroll:true})};row.append(record);people.append(row)}
    if(!state.participants.length)people.append(element('p','אין עדיין משתתפים. אפשר ליצור קוד ראשון או לפתוח הדגמה.'));
    const entries=$('pilotEntries');entries.replaceChildren();
    for(const e of state.entries.filter(e=>!code||e.code===code).slice(-30).reverse()){
      const row=element('article',undefined,'pilot-entry');const rating=n=>n===null?'ללא דירוג':n+'/10';
      row.append(element('p',e.code+' · '+e.date+' · שבוע '+M.week(state.start,e.date)+' · '+e.minutes+' דקות'),element('p','דיווח עצמי · לפני: '+rating(e.before)+' · אחרי: '+rating(e.after)));
      const editButton=element('button','עריכת רישום '+e.code+' מ־'+e.date);
      editButton.type='button';editButton.onclick=()=>editEntry(e);
      const remove=element('button','מחיקת רישום '+e.code+' מ־'+e.date);remove.type='button';remove.onclick=()=>{if(editingId===e.id)finishEdit();undoEntry=e;state={...state,entries:state.entries.filter(x=>x.id!==e.id)};changed();$('pilotUndo').hidden=false;text('pilotStatus','הרישום הוסר מהטיוטה. אפשר לבטל את המחיקה.');$('pilotUndo').focus()};const actions=element('div',undefined,'pilot-entry-actions');actions.append(editButton,remove);row.append(actions);entries.append(row);
    }
    if(!state.entries.some(e=>!code||e.code===code))entries.append(element('p',code?'אין עדיין רישומים לקוד '+code+'.':'אין רישומי תרגול. הנתונים אינם נוצרים אוטומטית.'));
  }
  for(const id of ['pilotBefore','pilotAfter']){const blank=element('option','ללא דירוג');blank.value='';$(id).append(blank);for(let i=1;i<=10;i++){const o=element('option',String(i));o.value=String(i);$(id).append(o)}}
  $('pilotDate').value=M.today();
  try{const raw=localStorage.getItem(KEY);if(raw){state=M.validate(JSON.parse(raw));workStatus('נטען העותק השמור במכשיר');text('pilotStorage','נטען פיילוט שנשמר קודם במכשיר. שינויים נוספים לא יישמרו בלי לחיצה מפורשת.')}}catch{text('pilotStorage','לא ניתן לטעון את הפיילוט המקומי. נתונים קיימים לא נדרסו. אפשר לעבוד בזיכרון בלבד.')}
  $('pilotAdd').onclick=()=>message(()=>{state=M.addParticipant(state);changed();if(editingId===null)$('pilotCode').value=state.participants.at(-1);text('pilotStatus','נוצר קוד '+state.participants.at(-1)+'.')});
  $('pilotStart').onchange=()=>message(()=>{if(state.entries.length)throw Error('לא משנים התחלה לאחר רישום תרגולים.');state=M.validate({...state,start:$('pilotStart').value});changed()});
  const minuteButtons=Array.from($('pilotMinutePresets').querySelectorAll('button'));
  function updateMinutePresets(){
    for(const button of minuteButtons)button.setAttribute('aria-pressed',String(button.value===$('pilotMinutes').value));
  }
  $('pilotMinutes').addEventListener('input',updateMinutePresets);
  for(const button of minuteButtons)button.addEventListener('click',()=>{
    $('pilotMinutes').value=button.value;
    updateMinutePresets();
  });
  updateMinutePresets();
  function updateRatingSummary(){
    const before=$('pilotBefore').value,after=$('pilotAfter').value;
    text('pilotRatingSummary','לפני: '+(before?before+' מתוך 10':'ללא דירוג')+' · אחרי: '+(after?after+' מתוך 10':'ללא דירוג'));
  }
  $('pilotBefore').addEventListener('change',updateRatingSummary);
  $('pilotAfter').addEventListener('change',updateRatingSummary);
  updateRatingSummary();
  const entryFields={code:'pilotCode',date:'pilotDate',minutes:'pilotMinutes',before:'pilotBefore',after:'pilotAfter'};
  function readEntry(){
    return Object.fromEntries(Object.entries(entryFields).map(([key,id])=>[key,$(id).value]));
  }
  function fillEntry(entry){
    for(const [key,id] of Object.entries(entryFields))$(id).value=entry[key]??'';
    updateMinutePresets();
    updateEntryDate();
    updateRatingSummary();
  }
  function setEditMode(id){
    editingId=id;
    text('pilotFormTitle',id===null?'רישום תרגול ידני':'עריכת רישום תרגול');
    text('pilotSubmit',id===null?'הוספת תרגול למעקב':'עדכון הרישום');
    $('pilotCancelEdit').hidden=id===null;
  }
  function finishEdit(){
    if(editingId===null)return;
    fillEntry(entryDraft);
    entryDraft=null;
    setEditMode(null);
    text('pilotFormStatus','');
  }
  function editEntry(entry){
    if(editingId===null)entryDraft=readEntry();
    setEditMode(entry.id);
    fillEntry(entry);
    text('pilotFormStatus','');
    focusEntry();
  }
  $('pilotCancelEdit').onclick=()=>{
    finishEdit();
    focusEntry();
  };
  $('pilotForm').onsubmit=event=>{
    event.preventDefault();
    const input=readEntry();
    const editing=editingId!==null;
    try{
      if(editing){
        const entries=state.entries.map(entry=>entry.id===editingId?{...input,id:entry.id,minutes:Number(input.minutes)}:entry);
        state=M.validate({...state,entries});
        finishEdit();
      }else{
        state=M.addEntry(state,input);
        undoEntry=null;
        $('pilotUndo').hidden=true;
        $('pilotBefore').value='';
        $('pilotAfter').value='';
        updateRatingSummary();
      }
      changed();
      text('pilotFormStatus',(editing?'עודכן':'נוסף')+' רישום ל־'+input.code+' · '+input.date+' · '+input.minutes+' דקות.');
    }catch(error){
      text('pilotFormStatus',error.message||'הפעולה לא הושלמה.');
    }
  };
  $('pilotSave').onclick=()=>message(()=>{if(!$('pilotConsent').checked)throw Error('לשמירה מקומית יש לסמן את הבחירה בשמירה.');const value=JSON.stringify(M.validate(state));try{localStorage.setItem(KEY,value)}catch{throw Error('לא ניתן לשמור במכשיר כעת. הנתונים עדיין בזיכרון; אפשר לייצא CSV מקומי.')}dirty=false;$('pilotSaveFromEntry').hidden=true;workStatus('כל השינויים נשמרו במכשיר');text('pilotStorage','הפיילוט נשמר במכשיר הזה בלבד. ניתן לייצא CSV ולמחוק את העותק המקומי.')});
  $('pilotClear').onclick=()=>{if(!confirm('למחוק את כל קודי ורישומי הפיילוט במכשיר ובזיכרון? הפעולה אינה מוחקת קובצי CSV שכבר ייצאתם.'))return;message(()=>{localStorage.removeItem(KEY);finishEdit();state=M.empty();dirty=false;undoEntry=null;$('pilotUndo').hidden=true;$('pilotConsent').checked=false;render();workStatus('עבודה בזיכרון בלבד');text('pilotStorage','הפיילוט נמחק. אין שמירה אוטומטית.');text('pilotFormStatus','');$('pilotStart').focus()})};
  $('pilotFilter').onchange=render;
  $('pilotRecordFiltered').onclick=()=>{
    const code=$('pilotFilter').value;
    if(!state.participants.includes(code))return;
    finishEdit();
    $('pilotCode').value=code;
    focusEntry();
  };
  $('pilotReviewEntry').onclick=()=>{
    $('pilotFilter').value=$('pilotCode').value;
    render();
    jump('pilotOverview');
    $('pilotFilter').focus({preventScroll:true});
  };
  $('pilotUndo').onclick=()=>message(()=>{if(!undoEntry)return;state=M.validate({...state,entries:[...state.entries,undoEntry].sort((a,b)=>a.id-b.id)});undoEntry=null;$('pilotUndo').hidden=true;changed();text('pilotStatus','הרישום הוחזר לטיוטה. לשמירה במכשיר לחצו על שמירה.')});
  function focusEntry(){
    jump('pilotForm');
    $(state.participants.length?'pilotCode':'pilotAddFromForm').focus({preventScroll:true});
  }
  $('pilotAddFromForm').onclick=()=>{
    $('pilotAdd').click();
    if(state.participants.length)focusEntry();
  };
  $('pilotJumpEntry').onclick=focusEntry;$('pilotJumpOverview').onclick=()=>jump('pilotOverview');
  function saveFromShortcut(){
    if(!$('pilotConsent').checked){
      jump('pilotConsent');
      $('pilotConsent').focus({preventScroll:true});
      text('pilotStatus','סמנו את הבחירה בשמירה לפני שמירה במכשיר.');
      return;
    }
    $('pilotSave').click();
    text('pilotFormStatus',dirty?'השמירה לא הושלמה. הרישומים עדיין בזיכרון.':'כל הרישומים נשמרו במכשיר.');
  }
  $('pilotQuickSave').onclick=saveFromShortcut;
  $('pilotSaveFromEntry').onclick=saveFromShortcut;
  $('pilotExport').onclick=()=>message(()=>{const blob=new Blob([M.csv(state)],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=element('a');a.href=url;a.download='breath-clinic-pilot-'+state.start+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);text('pilotStatus','סיכום CSV הוכן מקומית. ההדגמה אינה נכללת בו.')});
  $('pilotStop').onclick=()=>$('globalStop').click();
  function stopDemo(){if(demoTimer!==null)clearInterval(demoTimer);demoTimer=null;if($('clinicDemo').open)$('clinicDemo').close()}
  function updateDemo(){
    const elapsed=Math.min(45,Math.floor((demoPaused?demoElapsed:performance.now()-demoStarted)/1000));
    $('demoProgress').value=elapsed;
    $('demoSelfReport').classList.toggle('demo-report-active',elapsed>=30&&elapsed<45);
    text('demoTimer',(demoPaused?'ההדגמה מושהית · ':'')+(45-elapsed)+' שניות נותרו');
    $('demoPause').disabled=elapsed===45;text('demoPause',demoPaused?'המשך הדגמה':'השהיה');
    demoStepButtons.forEach((button,i)=>{if(i===Math.min(2,Math.floor(elapsed/15)))button.setAttribute('aria-current','step');else button.removeAttribute('aria-current')});
    text('demoNarrative',elapsed<15?'נתונים לדוגמה: המטפל רואה ארבעה שבועות של רישומי תרגול בין פגישות.':elapsed<30?'נתונים לדוגמה: ספירת תרגולים וימי רישום עוזרת לפתוח שיחה על התמדה, בלי להסיק תוצאה רפואית.':elapsed<45?'נתונים לדוגמה: המשתתף מדרג רגיעה בעצמו. אפשר לייצא CSV מקומי לפגישת הסיכום.':'ההדגמה הסתיימה. כל הנתונים נשארים לדוגמה בלבד; לא נשמר דבר.');
    if(elapsed===45){clearInterval(demoTimer);demoTimer=null;text('demoTimer','45 שניות · ההדגמה הסתיימה')}
  }
  function startDemo(){
    if(!$('practice').hidden)return;if(demoTimer!==null)clearInterval(demoTimer);demoTimer=null;
    const weeks=$('demoWeeks');weeks.replaceChildren();[1,3,4,5].forEach((count,i)=>{const card=element('article',undefined,'pilot-week');const bar=element('div',undefined,'demo-bar');bar.style.setProperty('--demo-count',count);card.append(element('h3','שבוע '+(i+1)),element('strong',String(count)),element('p','תרגולים לדוגמה'),bar);weeks.append(card)});
    demoPaused=false;demoElapsed=0;demoStarted=performance.now();if(!$('clinicDemo').open)$('clinicDemo').showModal();$('clinicDemo').scrollTop=0;updateDemo();demoTimer=setInterval(updateDemo,250);$('demoStop').focus({preventScroll:true});
  }
  $('clinicDemo').addEventListener('close',()=>{if(!$('clinicDemo').open){if(demoTimer!==null)clearInterval(demoTimer);demoTimer=null}});
  $('clinicDemo').addEventListener('cancel',stopDemo);
  $('demoPause').onclick=()=>{if(demoPaused){demoPaused=false;demoStarted=performance.now()-demoElapsed;demoTimer=setInterval(updateDemo,250)}else{demoElapsed=performance.now()-demoStarted;demoPaused=true;clearInterval(demoTimer);demoTimer=null}updateDemo()};
  const demoStepButtons=Array.from($('demoSteps').querySelectorAll('button'));
  demoStepButtons.forEach((button,index)=>button.addEventListener('click',()=>{
    demoElapsed=index*15000;
    demoStarted=performance.now()-demoElapsed;
    if(!demoPaused&&demoTimer===null)demoTimer=setInterval(updateDemo,250);
    updateDemo();
    if(index===2)$('demoSelfReport').scrollIntoView({block:'nearest'});
    else if(index===0)$('clinicDemo').scrollTop=0;
    else $('demoNarrative').scrollIntoView({block:'nearest'});
  }));
  $('demoToPilot').onclick=()=>{stopDemo();document.querySelector('[data-view="pilot"]').click()};
  $('demoStop').onclick=stopDemo;$('demoAgain').onclick=startDemo;$('pilotDemo').onclick=startDemo;$('clinicDemoLaunch').onclick=startDemo;
  $('globalStop').addEventListener('click',stopDemo);
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden&&$('clinicDemo').open&&!demoPaused&&demoTimer!==null)$('demoPause').click();
  });
  window.addEventListener('pagehide',stopDemo);
  window.ClinicPilot={render,stopDemo};render();
})();
