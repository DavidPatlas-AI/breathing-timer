const {test}=require('node:test'),assert=require('node:assert/strict'),M=require('../pilot-model.js');
function fixture(){let s=M.empty('2026-01-01');return M.addParticipant(s)}
test('exactly twenty generated codes; no names or duplicated codes accepted',()=>{
 let s=M.empty();for(let i=0;i<20;i++)s=M.addParticipant(s);assert.equal(s.participants[19],'P20');assert.throws(()=>M.addParticipant(s));
 assert.throws(()=>M.validate({...s,participants:['David']}));assert.throws(()=>M.validate({...s,participants:['P01','P01']}));
});
test('four calendar weeks include days 1–28, reject outside and invalid dates',()=>{
 assert.equal(M.week('2026-01-01','2026-01-07'),1);assert.equal(M.week('2026-01-01','2026-01-08'),2);assert.equal(M.week('2026-01-01','2026-01-28'),4);
 for(const d of ['2025-12-31','2026-01-29','2026-02-30','not a date'])assert.throws(()=>M.week('2026-01-01',d));
 assert.equal(M.week('2026-03-20','2026-03-29'),2);
});
test('weekly usage and subjective ratings retain provenance, omit unknown personal fields',()=>{
 let s=fixture();s=M.addEntry(s,{code:'P01',date:'2026-01-03',minutes:'3',before:'4',after:'6',name:'private',audio:'private'});
 s=M.addEntry(s,{code:'P01',date:'2026-01-10',minutes:5,before:'',after:''});
 assert.deepEqual(M.totals(s).map(x=>x.count),[1,1,0,0]);assert.equal(M.totals(s)[1].minutes,5);assert.equal(s.entries[1].before,null);
 assert.equal(JSON.stringify(s).includes('private'),false);assert.equal(s.entries[0].before,4);
});
test('invalid duration, ratings, unknown participants, duplicates and future records fail',()=>{
 const s=fixture(),entry={id:1,code:'P01',date:'2026-01-03',minutes:3,before:4,after:6};
 for(const override of [{minutes:0},{minutes:61},{minutes:1.5},{before:11},{after:-1},{code:'P21'}])assert.throws(()=>M.validate({...s,entries:[{...entry,...override}]}));
 assert.throws(()=>M.validate({...s,entries:[entry,entry]}));
 assert.throws(()=>M.addEntry(M.addParticipant(M.empty('2099-01-01')),{...entry,date:'2099-01-01'}));
 assert.throws(()=>M.validate({...s,participants:Array(21).fill('P01')}));
});
test('CSV is local UTF-8 with explicit blank weeks and manual self-report labels',()=>{
 let s=fixture();s=M.addEntry(s,{code:'P01',date:'2026-01-03',minutes:3,before:4,after:6});
 const csv=M.csv(s);assert.equal(csv.charCodeAt(0),0xfeff);assert.equal(csv.trim().split('\r\n').length,5);assert.match(csv,/"P01","1","2026-01-03","3","4","6","manual_self_report"/);assert.match(csv,/no_entry/);assert.ok(!csv.includes('EXAMPLE'));
 assert.equal(M.csv(M.empty()).trim().split('\r\n').length,1);
 let full=M.empty();for(let i=0;i<20;i++)full=M.addParticipant(full);assert.equal(M.csv(full).trim().split('\r\n').length,81);
});
