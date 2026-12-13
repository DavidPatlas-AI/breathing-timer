const fs=require('fs'),vm=require('vm'),assert=require('assert');
let now=0;const nodes={},saved=new Map(),events={};
function node(id){return nodes[id]??=( {value:({inhale:'4',exhale:'4',duration:'180',visual:'orb',soundStyle:'off',volume:'18'})[id]||'',checked:false,hidden:false,style:{},dataset:{},children:[],textContent:'',addEventListener(){},setAttribute(){},removeAttribute(){},replaceChildren(){this.children=[]},append(...x){this.children.push(...x)},focus(){},querySelector(){return node('heading')},click(){}} )}
const document={getElementById:node,querySelectorAll:()=>[],addEventListener:(k,f)=>events[k]=f,createElement:()=>({...node('element'),children:[]})};
const media={stop(){},tick(){},startSound:async()=>{},loadLungs:async()=>{}};
const context={createScreenAwake:()=>({supported:()=>false,release(){},request:async()=>false}),document,navigator:{},location:{origin:'https://example.test'},matchMedia:()=>({matches:false}),ConnectHR:{createHeartRateLink:()=>({disconnect(){},status:()=>({available:false}),connect(){}})},localStorage:{getItem:k=>saved.get(k)||null,setItem:(k,v)=>saved.set(k,v),removeItem:k=>saved.delete(k)},performance:{now:()=>now},requestAnimationFrame:()=>1,cancelAnimationFrame(){},window:{ClinicMedia:media,addEventListener:(k,f)=>events[k]=f},setTimeout:()=>0,clearTimeout(){},setInterval(){},Blob,URL,Date,console};
document.body={dataset:{},classList:{remove(){},contains(){return false},toggle(){return true}}};vm.createContext(context);vm.runInContext(fs.readFileSync('www/app.js','utf8'),context);
const originalCount=saved.size;node('save').checked=true;
assert.equal(vm.runInContext("applyStarter('evening')",context),true);
assert.equal(node('duration').value,'300');assert.equal(node('inhale').value,'4');assert.equal(node('exhale').value,'6');
assert.equal(node('soundStyle').value,'off');assert.equal(node('save').checked,true);assert.equal(saved.size,originalCount);
assert.equal(vm.runInContext('session',context),null);
node('start').onclick();assert.equal(vm.runInContext("applyStarter('short')",context),false);assert.equal(node('duration').value,'300');
node('stop').onclick();node('again').onclick();
const at=new Date(2026,11,13,12),rows=[];
function row(day,seconds=60,source='manual-settings'){return{startedAt:new Date(2026,11,day,10).toISOString(),actualSeconds:seconds,source}}
rows.push(row(13),row(13,30),row(12),row(11),row(9),row(10,0),row(10,60,'demo'),row(14),{startedAt:'invalid',actualSeconds:60,source:'manual-settings'});
context.habitRows=rows;context.habitNow=at;
let result=vm.runInContext('habitSummary(habitRows,habitNow)',context);
assert.equal(result.seconds,90);assert.equal(result.streak,3);assert.equal(result.today,true);
context.habitRows=rows.filter(r=>r.startedAt!==row(13).startedAt);
result=vm.runInContext('habitSummary(habitRows,habitNow)',context);assert.equal(result.streak,2);assert.equal(result.today,false);assert.equal(result.seconds,0);
context.habitRows=[row(11)];assert.equal(vm.runInContext('habitSummary(habitRows,habitNow).streak',context),0);
context.habitRows=[{startedAt:new Date(2026,0,1,10).toISOString(),actualSeconds:1,source:'manual'},{startedAt:new Date(2025,11,31,10).toISOString(),actualSeconds:1,source:'manual'}];
context.habitNow=new Date(2026,0,1,12);assert.equal(vm.runInContext('habitSummary(habitRows,habitNow).streak',context),2);
console.log('PASS: starter preview never auto-starts or saves, active-session guard; streak deduplicates local days and excludes demo/zero/future records across year boundary');const savedText=JSON.stringify([{startedAt:new Date().toISOString(),actualSeconds:120,completedCycles:15,source:'manual-settings'}]);saved.set('breath-clinic-sessions-v1',savedText);
node('dailyGoal').value='60';vm.runInContext('renderHabit()',context);assert.equal(node('habitProgress').value,100);assert.equal(saved.get('breath-clinic-sessions-v1'),savedText);
node('dailyGoal').value='666';vm.runInContext('renderHabit()',context);assert.equal(node('habitProgress').hidden,true);
console.log('PASS: daily goal clamps progress, rejects unknown goals and never persists goal selection');

