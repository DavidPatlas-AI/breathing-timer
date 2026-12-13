/* Anonymous-code usability pilot. No microphone, networking or persistence here. */
(function(root){
  'use strict';
  const CODES=Array.from({length:20},(_,i)=>'P'+String(i+1).padStart(2,'0'));
  function day(value){
    if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))throw Error('בחרו תאריך תקין.');
    const t=Date.parse(value+'T00:00:00Z');
    if(!Number.isFinite(t)||new Date(t).toISOString().slice(0,10)!==value)throw Error('בחרו תאריך תקין.');
    return t/86400000;
  }
  const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
  const empty=(start=today())=>({version:1,start,participants:[],entries:[]});
  function week(start,date){const offset=day(date)-day(start);if(offset<0||offset>=28)throw Error('התאריך חייב להיות בתוך ארבעת שבועות הפיילוט.');return Math.floor(offset/7)+1;}
  function rating(value){if(value===null||value===''||value===undefined)return null;const n=Number(value);if(!Number.isInteger(n)||n<1||n>10)throw Error('הדירוג העצמי צריך להיות 1–10 או ללא דירוג.');return n;}
  function validate(raw){
    if(!raw||raw.version!==1||!Array.isArray(raw.participants)||!Array.isArray(raw.entries)||raw.participants.length>20||raw.entries.length>2000)throw Error('נתוני פיילוט לא תקינים.');
    day(raw.start);const participants=[...raw.participants];
    if(new Set(participants).size!==participants.length||participants.some(p=>!CODES.includes(p)))throw Error('יש להשתמש בקודים שנוצרו באפליקציה בלבד.');
    const ids=new Set();const entries=raw.entries.map(e=>{
      if(!e||!participants.includes(e.code)||!Number.isSafeInteger(e.id)||e.id<1||ids.has(e.id))throw Error('רשומת תרגול לא תקינה.');ids.add(e.id);
      week(raw.start,e.date);if(day(e.date)>day(today()))throw Error('לא ניתן לרשום תרגול עתידי.');
      if(!Number.isInteger(e.minutes)||e.minutes<1||e.minutes>60)throw Error('משך התרגול צריך להיות 1–60 דקות.');
      return{id:e.id,code:e.code,date:e.date,minutes:e.minutes,before:rating(e.before),after:rating(e.after)};
    });return{version:1,start:raw.start,participants,entries};
  }
  function addParticipant(state){if(state.participants.length>=20)throw Error('הפיילוט מוגבל ל־20 קודי משתתפים.');const code=CODES.find(p=>!state.participants.includes(p));return validate({...state,participants:[...state.participants,code]});}
  function addEntry(state,input){const id=Math.max(0,...state.entries.map(e=>e.id))+1;return validate({...state,entries:[...state.entries,{id,code:input.code,date:input.date,minutes:Number(input.minutes),before:input.before,after:input.after}]});}
  function totals(state,code){return Array.from({length:4},(_,i)=>{const entries=state.entries.filter(e=>(!code||e.code===code)&&week(state.start,e.date)===i+1);return{week:i+1,count:entries.length,minutes:entries.reduce((s,e)=>s+e.minutes,0),days:new Set(entries.map(e=>e.date)).size}});}
  function csv(state){
    const valid=validate(state),rows=[['participant_code','pilot_week','practice_date','minutes_reported','calm_before_self_report_1_10','calm_after_self_report_1_10','source']];
    for(const code of valid.participants)for(let w=1;w<=4;w++){
      const records=valid.entries.filter(e=>e.code===code&&week(valid.start,e.date)===w);
      if(!records.length)rows.push([code,w,'','','','','no_entry']);
      for(const e of records)rows.push([code,w,e.date,e.minutes,e.before??'',e.after??'','manual_self_report']);
    }
    const cell=v=>'"'+String(v).replace(/"/g,'""')+'"';return '\uFEFF'+rows.map(r=>r.map(cell).join(',')).join('\r\n')+'\r\n';
  }
  const api={CODES,today,day,empty,week,validate,addParticipant,addEntry,totals,csv};
  if(typeof module!=='undefined')module.exports=api;else root.ClinicPilotModel=api;
})(typeof window!=='undefined'?window:this);
