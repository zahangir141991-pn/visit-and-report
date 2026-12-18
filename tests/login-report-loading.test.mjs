import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';

test('dashboard keeps visit updates without downloading full Excel rows; report navigation activates both datasets',async()=>{
 const requests=[],timers=new Map();let page='view-dashboard',nextTimer=0;
 const context=vm.createContext({document:{hidden:false,querySelector:()=>({id:page})},navigator:{onLine:true},setTimeout(fn){const id=++nextTimer;timers.set(id,fn);return id;},clearTimeout(id){timers.delete(id);}});
 vm.runInContext(fs.readFileSync(new URL('../assets/secure-data.js',import.meta.url),'utf8'),context);
 const native={ref:()=>({})};
 const db=context.DmsSecureData.database(native,async path=>{requests.push(path);return {};});
 for(const path of ['visit_reports_index','morning_report_current','afternoon_report_current','new_uddokta_kyc'])db.ref(path).on('value',()=>{});
 await new Promise(r=>setImmediate(r));
 assert.deepEqual(requests,['visit_reports_index']);
 db.refreshScopedReads('morning');db.refreshScopedReads('afternoon');
 assert.deepEqual(requests,['visit_reports_index']);
 page='view-afternoon-report';db.refreshVisibleScopedReads();
 const queued=[...timers.values()];timers.clear();for(const fn of queued)fn();
 await new Promise(r=>setImmediate(r));
 assert.deepEqual(requests,['visit_reports_index','morning_report_current','afternoon_report_current']);
 db.stopScopedReads();
});
