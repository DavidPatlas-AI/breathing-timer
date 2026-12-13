const fs=require('fs'),vm=require('vm'),assert=require('assert');
let now=0;const nodes={},saved=new Map(),events={};
function node(id){return nodes[id]??=( {value:({inhale:'4',exhale:'4',duration:'180',visual:'orb',soundStyle:'off',volume:'18'})[id]||'',checked:false,hidden:false,style:{},dataset:{},children:[],textContent:'',addEventListener(){},setAttribute(){},removeAttribute(){},replaceChildren(){this.children=[]},append(...x){this.children.push(...x)},focus(){},querySelector(){return node('heading')},click(){}} )}
const document={getElementById:node,querySelectorAll:()=>[],addEventListener:(k,f)=>events[k]=f,createElement:()=>({...node('element'),children:[]})};
const media={stop(){},tick(){},startSound:async()=>{},loadLungs:async()=>{}};
const context={createScreenAwake:()=>({supported:()=>false,release(){},request:async()=>false}),document,navigator:{},location:{origin:'https://example.test'},matchMedia:()=>({matches:false}),ConnectHR:{createHeartRateLink:()=>({disconnect(){},status:()=>({available:false}),connect(){}})},localStorage:{getItem:k=>saved.get(k)||null,setItem:(k,v)=>saved.set(k,v),removeItem:k=>saved.delete(k)},performance:{now:()=>now},requestAnimationFrame:()=>1,cancelAnimationFrame(){},window:{ClinicMedia:media,addEventListener:(k,f)=>events[k]=f},setTimeout:()=>0,clearTimeout(){},setInterval(){},Blob,URL,Date,console};
document.body={dataset:{},classList:{remove(){},contains(){return false},toggle(){return true}}};vm.createContext(context);vm.runInContext(fs.readFileSync('www/app.js','utf8'),context);

node('start').onclick();now=7000;events['breath-native-inactive']();
assert.equal(node('phase').textContent,'התרגול מושהה');
now=30000;node('stop').onclick();assert.equal(node('totalTime').textContent,'0:07');
node('again').onclick();vm.runInContext("navigate('listen')",context);
let stops=0;node('toolFrame').contentWindow={__bos53:{stopAll(){stops++}},document:{getElementById:()=>null}};
const toolURL=node('toolFrame').src;
events['breath-native-inactive']();assert.equal(node('toolFrame').src,toolURL);assert.equal(stops,1);
events['breath-native-background']();assert.equal(node('toolFrame').src,'about:blank');
assert.equal(node('retryTool').hidden,false);
context.window.BreathNative={active:true};context.location.protocol='capacitor:';
node('toolFrame').contentWindow={};
events.message({origin:'null',source:{},data:{type:'clinic-tool',action:'ready'}});
assert.equal(node('toolFrame').hidden,true);
console.log('PASS: system interruption stops media and preserves frame; background unloads; paused time excluded; wrong message source rejected');
