import test from 'node:test';
import assert from 'node:assert/strict';
import '../performance/targets.js';
import {scopedTargets} from '../server/dms-login-worker.mjs';
const {parse,snapshot,summarize}=globalThis.DmsTargets;
test('validates and normalizes target Excel and sums Morning MTD rows',()=>{
 assert.deepEqual(parse([['DSO Wallet','Monthly Target'],['01332517801','1,000'],[846,500]]),{801:1000,846:500});
 assert.throws(()=>parse([['DSO','Target'],[801,100],[801,200]]),/duplicate/);
 assert.deepEqual(snapshot({rows:[[801,'150'],['01332517801','200'],[846,'25']]},{dso:0,mtdTxn:1}),{801:350,846:25});
});
test('uses cumulative snapshots once, ignores incomplete and future snapshots',()=>{
 const s=summarize({targets:{801:1000,802:1000},history:{'2026-11-02':{801:100,802:200},'2026-11-03':{801:300,802:400},'2026-11-04':{801:500},'2026-11-06':{801:1000,802:1000}}},'2026-11','2026-11-05');
 assert.equal(s.latest.amount,700);assert.equal(s.pct,35);assert.equal(s.left,26);assert.equal(s.daily,50);assert.equal(s.points.length,2);
});
test('scopes targets and history to DSO, DSS and management roles',()=>{
 const data={targets:{801:1000,802:2000},history:{'2026-11-01':{801:200,802:400}}};
 const assignments={a:{dso:'801',dss:'SOHAG'},b:{dso:'802',dss:'RUBEL'}};
 assert.deepEqual(scopedTargets('01332517802',data,assignments).targets,{802:2000});
 assert.deepEqual(scopedTargets('sohag',data,assignments).history['2026-11-01'],{801:200});
 assert.deepEqual(scopedTargets('zahangir',data,assignments).targets,data.targets);
});
test('finds the target sheet and headers after title rows and skips totals',()=>{
 assert.deepEqual(globalThis.DmsTargets.parseSheets([{rows:[['Cover']]},{rows:[['November'],[],['DSO Number','Target Amount'],[801,1500],['Grand Total',1500]]}]),{801:1500});
 assert.throws(()=>globalThis.DmsTargets.parseSheets([{rows:[['DSO','Target'],[801,1]]},{rows:[['DSO','Target'],[802,1]]}]),/একাধিক/);
});
test('sums phase amounts by DSO, prefers explicit monthly total, and rejects percentages',()=>{
 const parse=globalThis.DmsTargets.parse;
 assert.deepEqual(parse([['DSO','Phase 1 Target','Phase 2 Target','Phase 3 Target'],[801,320,340,320]]),{801:980});
 assert.deepEqual(parse([['DSO','Monthly Target','Phase 1 Target','Phase 2 Target'],[801,1000,320,340]]),{801:1000});
 assert.deepEqual(parse([['DSO','Phase','Target Amount'],[801,'Phase 1',320],[801,'Phase 2',340]]),{801:660});
 assert.throws(()=>parse([['DSO','Phase 1','Phase 2'],[801,'32%','34%']]),/Invalid/);
});
test('projects month-end amount and target percentage from report date',()=>{
 const s=globalThis.DmsTargets.summarize({targets:{801:1000},history:{'2026-11-10':{801:400}}},'2026-11','2026-11-12');
 assert.equal(s.trend,1200);assert.equal(s.trendPct,120);assert.equal(s.pct,40);
});
test('Morning Report uses previous completed day and corrects across month boundaries',()=>{
 assert.equal(DmsTargets.morningAsOf('2026-11-07'),'2026-11-06');
 assert.equal(DmsTargets.morningAsOf('2026-11-01'),'2026-10-31');
 assert.throws(()=>DmsTargets.morningAsOf('2026-11-31'));
 const patch=DmsTargets.historyUpdates('2026-11-07',{801:100},{ci:{801:60}},true);
 assert.equal(patch['dms_target_tracking/2026-11/history/2026-11-07'],null);
 assert.deepEqual(patch['dms_target_tracking/2026-11/history/2026-11-06'],{801:100});
 const summary=DmsTargets.summarize({targets:{801:130696735},history:{'2026-11-06':{801:23737207.64}}},'2026-11','2026-11-07');
 assert.equal(summary.trendPct.toFixed(2),'90.81');
});
test('temporary target failure retries and later refresh failure preserves same-session cards',async()=>{
 const {readFileSync}=await import('node:fs'),vm=await import('node:vm');
 const nodes=new Map(),el=id=>{if(!nodes.has(id))nodes.set(id,{value:id==='target-month'?'2026-11':id==='target-metric'?'cico':'',textContent:'',replaceChildren(){},append(){}});return nodes.get(id)};
 let calls=0,fail=false;
 const context={document:{getElementById:el,createElementNS:()=>({setAttribute(){},append(){}})},currentUser:'admin',appSessionGeneration:1,revision:0,firebase:{auth:()=>({currentUser:{getIdToken:async()=> 'token'}})},getDhakaToday:()=> '2026-11-07',authServerRequest:async()=>{calls++;if(fail||calls===1)throw new TypeError('Failed to fetch');return {targets:{801:1000},history:{'2026-11-06':{801:100}}}},setTimeout:fn=>fn(),clearInterval(){},setInterval(){},console};
 vm.createContext(context);vm.runInContext(readFileSync(new URL('../performance/targets.js',import.meta.url),'utf8'),context);
 await context.DmsTargets.load();assert.equal(calls,2);assert.equal(el('target-actual').textContent,'100');
 fail=true;await context.DmsTargets.load();assert.equal(el('target-actual').textContent,'100');assert.match(el('target-status').textContent,/previous data/);
});
test('Admin DSS/DSO selection filters target, trend history and totals consistently',()=>{
 const data={targets:{801:1000,802:2000},history:{'2026-11-06':{801:200,802:600}}},index=new Map([['DSS A',new Set(['801'])],['DSS B',new Set(['802'])]]);
 const scoped=DmsTargets.selectScope(data,'DSS A','',index);
 assert.deepEqual(scoped.targets,{801:1000});
 assert.deepEqual(scoped.history['2026-11-06'],{801:200});
 assert.deepEqual(DmsTargets.selectScope(data,'DSS A','802',index).targets,{});
 assert.deepEqual(DmsTargets.selectScope(data,'','802',index).targets,{802:2000});
});

test('January 2027 target imports 47 DSOs including 847 and 5 Lac with restricted DSO access',async()=>{
 const rows=[['DSO','CICO','Cash In','Islamic CICO','5 Lac','20K B2B'],...Array.from({length:47},(_,i)=>['01332517'+(801+i),1000.25,500,100,10,5])];
 const data=DmsTargets.importWorkbook([{rows}]);
 assert.equal(Object.keys(data.targets).length,47);
 assert.equal(data.targets['847'],1000.25);
 assert.equal(data.metrics.five['847'],10);
 assert.equal(data.metrics.islamic['847'],100);
 assert.deepEqual(DmsTargets.parse([['DSO','CICO'],[848,1000]]),{848:1000});
 assert.throws(()=>DmsTargets.parse([['DSO','CICO'],[900,1000]]),/Invalid/);
 const assignments={a:{dso:'847',dss:'SOHAG'},b:{dso:'801',dss:'RUBEL'}};
 assert.equal(scopedTargets('admin',data,assignments).targets['847'],1000.25);
 assert.deepEqual(scopedTargets('sohag',data,assignments).targets,{847:1000.25});
 assert.equal(scopedTargets('rubel',data,assignments).targets['847'],undefined);
 assert.equal(scopedTargets('01332517801',data,assignments).targets['847'],undefined);
 const {approvedUser}=await import('../server/dms-login-worker.mjs');
 assert.equal(approvedUser('01332517847'),true);
 assert.equal(approvedUser('01332517848'),false);
 assert.equal(data.metrics.b2b20['847'],5);
 assert.deepEqual(scopedTargets('01332517847',data,assignments).targets,{847:1000.25});
});

test('20K B2B is Last Day unique active Uddokta count and includes the exact threshold',()=>{
 const rows=[['847','a','ACTIVE',10000,10000],['847','a','ACTIVE',10000,10000],['847','b','ACTIVE',19999,0,90000,90000],['847','c','INACTIVE',30000,0],['801','d','ACTIVE',0,20001]];
 const map={dso:0,agent:1,status:2,lastDayB2bs:3,lastDayB2br:4,mtdB2bs:5,mtdB2br:6};
 assert.deepEqual(DmsTargets.achievementMetrics({rows},map).b2b20,{847:1,801:1});
 assert.equal(DmsTargets.achievementMetrics({rows},{...map,lastDayB2br:-1}).b2b20,undefined);
 assert.equal(DmsTargets.historyUpdates('2027-01-02',{}, {b2b20:{847:1}},true)['dms_target_tracking/2027-01/metrics/b2b20/history/2027-01-01']['847'],1);
 assert.throws(()=>DmsTargets.importWorkbook([{rows:[['DSO','CICO','20K B2B'],[847,1000,2.5]]}]),/Invalid/);
});

test('20K daily count uses latest date, a daily gap and no monthly projection',()=>{
 const s=summarize({targets:{847:10},history:{'2027-01-01':{847:7},'2027-01-02':{847:3}}},'2027-01','2027-01-03',false,true);
 assert.equal(s.latest.amount,3);assert.equal(s.pct,30);assert.equal(s.daily,7);assert.equal(s.trend,null);assert.equal(s.trendPct,null);
});

const {mergeMorningSnapshot,needsMorningSnapshot}=DmsTargets;
const map={dso:0,agent:1,status:2,lastDayB2bs:3,lastDayB2br:4,mtdTxn:5,mtdCashIn:6,islamicCico:7};
const date='2027-01-01',today='2027-01-02',month='2027-01';
const report={asOf:date,reportDate:today,headers:['DSO','AGENT','STATUS','LAST_DAY_B2BS','LAST_DAY_B2BR','MTD_TXN','MTD_CASH_IN','MTD Islamic CICO'],rows:[[801,'a','ACTIVE',10000,10000,600000,200,50],[847,'b','ACTIVE',18000,2000,500000,300,30],[847,'b','ACTIVE',18000,2000,0,0,0],[847,'c','INACTIVE',30000,0,100,0,0]],rowCount:4};
const data={cico:{targets:{801:1000,847:1000},history:{[date]:{801:123}}},b2b20:{targets:{801:10,847:10},history:{}}};
test('missing target history recovers from exact-day scoped report without overriding existing history',()=>{
 assert.equal(needsMorningSnapshot(data,date),true);const result=mergeMorningSnapshot(data,report,month,today,map);
 assert.deepEqual(result.cico.history[date],{801:123,847:500100});
 assert.deepEqual(result.b2b20.history[date],{801:1,847:1});
 assert.deepEqual(data.cico.history[date],{801:123});assert.deepEqual(data.b2b20.history,{});
 assert.equal(summarize(result.cico,month,today,true).latest.reported,2);
 assert.equal(summarize(result.b2b20,month,today,true,true).pct,10);
});
test('rejects stale or incomplete report and preserves scope',()=>{
 assert.equal(mergeMorningSnapshot(data,{...report,asOf:'2026-12-31'},month,today,map),data);
 assert.equal(mergeMorningSnapshot(data,{...report,rowCount:5},month,today,map),data);
 const scoped={b2b20:{targets:{801:10},history:{}}};
 assert.deepEqual(mergeMorningSnapshot(scoped,report,month,today,map).b2b20.history[date],{801:1});
 assert.deepEqual(mergeMorningSnapshot(data,report,month,today,{...map,lastDayB2br:-1}).b2b20.history,{});
});
test('partial monthly trend is available without fabricating missing DSO achievement',()=>{
 const s=summarize(data.cico,month,today,true);
 assert.equal(s.latest.reported,1);assert.equal(s.latest.targeted,2);assert.equal(s.trend,123*31);
 assert.equal(s.trendPct,123*31/2000*100);
 assert.equal(summarize({targets:{801:5},history:{[date]:{801:2}}},month,today,true,true).trend,null);
});

