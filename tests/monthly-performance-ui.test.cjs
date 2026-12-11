const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const A=require('../performance/analytics.js'),source=fs.readFileSync(require.resolve('../performance/app.js'),'utf8');
function workspace(role='Admin'){
 class Element{constructor(){this._value='';this._html='';this.disabled=false;this.hidden=false;this.textContent='';}get value(){return this._value}set value(v){this._value=v}get innerHTML(){return this._html}set innerHTML(v){this._html=v;if(v.includes('<option')){const first=/value="([^"]*)"/.exec(v);this._value=first?first[1]:'';}}}
 const nodes={},get=id=>nodes[id]||(nodes[id]=new Element());get('perf-group').value='dso';get('perf-metric').value='txn';let listener,signal,writes=[];const context={window:{PerformanceAnalytics:A},document:{getElementById:get},currentUser:role==='Admin'?'admin':'zahangir',appSessionGeneration:1,role,uddoktaDB:[['801','01700000001','Agent One','DSS ONE'],['802','01700000002','Agent Two','DSS TWO']],dssDsoAssignmentIndex:new Map([['DSS ONE',new Set(['801'])],['DSS TWO',new Set(['802'])]]),getRoleInfo:()=>({role:context.role}),normalizeScopeWallet:v=>v,getAssignedDsoWalletsForDss:()=>new Set(),firebaseConfig:{databaseURL:'https://example.firebaseio.com'},fetch:async()=>({status:401}),AbortController,firebaseRestReadFresh:()=>new Promise(()=>{}),crypto:require('node:crypto').webcrypto,firebaseRestWrite:async(path,body,method)=>{assert.equal(path,'');assert.equal(method,'PATCH');writes.push(JSON.parse(body));},db:{ref:path=>({off(){},on(event,fn){if(path==='dms_live_update_signal')signal=fn;else listener=fn;},async update(value){writes.push(value);}})},alert:msg=>{throw Error(msg)},confirm:()=>true,console,setTimeout:()=>0,clearTimeout:()=>{}};
 vm.createContext(context);vm.runInContext(source,context);
 return {context,nodes,get,writes,run:js=>vm.runInContext(js,context),snapshot:months=>listener({val:()=>months}),signal:value=>signal({val:()=>value})};
}
const group=(dso,txn)=>({dso,txn,ci:txn*.6,co:txn*.4,islamic:txn*.1,agents:10,active:8,under5:7,atleast5:3});
test('monthly screen renders and filters DSO/DSS totals and preceding calendar month growth',async()=>{const w=workspace();await w.context.window.openPerformanceReport();w.snapshot({'2026-08':{asOf:'2026-08-31',groups:{801:group('801',10000000),802:group('802',20000000)}},'2026-09':{asOf:'2026-09-30',groups:{801:group('801',20000000),802:group('802',40000000)}}});assert.equal(w.get('perf-month').value,'2026-09');assert.match(w.get('perf-cards').innerHTML,/6.00 Cr/);assert.match(w.get('perf-cards').innerHTML,/100.00%/);assert.match(w.get('perf-chart').innerHTML,/<svg/);w.get('perf-dss').value='DSS ONE';w.context.window.renderPerformance();assert.match(w.get('perf-cards').innerHTML,/2.00 Cr/);assert(!w.get('perf-table-body').innerHTML.includes('>802</th>'));w.get('perf-group').value='dss';w.context.window.renderPerformance();assert.match(w.get('perf-table-body').innerHTML,/DSS ONE/);w.get('perf-month').value='2026-08';w.context.window.renderPerformance();assert.match(w.get('perf-cards').innerHTML,/Previous: —/);});
test('DM is read only',async()=>{const dm=workspace('DM');await dm.context.window.openPerformanceReport();assert.equal(dm.get('perf-upload-wrap').hidden,true);await dm.context.window.savePerformance();assert.equal(dm.writes.length,0);});
test('logout clears monthly screen subscription and stale snapshot cannot restore report',async()=>{const w=workspace();await w.context.window.openPerformanceReport();w.context.window.closePerformance();w.context.currentUser=null;w.snapshot({'2026-09':{groups:{801:group('801',90000000)}}});assert(!w.get('perf-cards').innerHTML.includes('9.00 Cr'));});
test('upload writes only its chosen month and prevents a double submission',async()=>{const w=workspace();await w.context.window.openPerformanceReport();w.snapshot({'2026-09':{groups:{801:group('801',1000)}}});const rows=[[],[],['DSO Wallet','Uddokta Wallet','CI AMT MTD','CO AMT MTD','Trx MTD (CI & CO)','Uddokta Account Status'],['801','01700000001',100,200,300,'ACTIVE']];w.context.ensureXlsxSdk=async()=>{};w.context.XLSX={read:()=>({SheetNames:['Uddokta'],Sheets:{Uddokta:{}}}),utils:{sheet_to_json:()=>rows}};await w.context.window.previewPerformance({files:[{arrayBuffer:async()=>new ArrayBuffer(0)}]});w.get('perf-upload-month').value='2026-10';await Promise.all([w.context.window.savePerformance(),w.context.window.savePerformance()]);assert.equal(w.writes.length,1);assert.equal(w.writes[0]['monthly_performance/2026-10'].groups['801'].txn,300);assert.equal(w.writes[0].dms_live_update_signal.type,'monthly-performance');assert.equal(w.get('perf-upload-status').textContent,'Report saved.');});

test('DSS uses updated Uddokta Information instead of the separate assignment upload',async()=>{const w=workspace();w.context.dssDsoAssignmentIndex=new Map([['OLD DSS',new Set(['801'])]]);await w.context.window.openPerformanceReport();w.snapshot({'2026-09':{groups:{801:group('801',10000000)}}});w.get('perf-group').value='dss';w.context.window.renderPerformance();assert.match(w.get('perf-table-body').innerHTML,/DSS ONE/);assert(!w.get('perf-table-body').innerHTML.includes('OLD DSS'));w.context.uddoktaDB[0][3]='UPDATED DSS';w.context.window.renderPerformance();assert.match(w.get('perf-table-body').innerHTML,/UPDATED DSS/);});

const flatRows=[['DSO','AGENT','MTD_TXN','MTD_CASH_IN','MTD_CASH_OUT'],['801','01700000001',300,100,200]];
test('monthly upload automatically accepts Sheet1 when its columns match',async()=>{const w=workspace();w.context.ensureXlsxSdk=async()=>{};w.context.XLSX={read:()=>({SheetNames:['Sheet1'],Sheets:{Sheet1:{}}}),utils:{sheet_to_json:()=>flatRows}};await w.context.window.previewPerformance({files:[{arrayBuffer:async()=>new ArrayBuffer(0)}]});assert.equal(w.get('perf-upload-button').disabled,false);assert.match(w.get('perf-upload-status').textContent,/Sheet: Sheet1/);assert.equal(w.get('perf-sheet-wrap').hidden,true);});
test('multiple matching sheets require a selection and never silently combine totals',async()=>{const w=workspace();w.context.ensureXlsxSdk=async()=>{};w.context.XLSX={read:()=>({SheetNames:['September','October'],Sheets:{September:{},October:{}}}),utils:{sheet_to_json:()=>flatRows}};await w.context.window.previewPerformance({files:[{arrayBuffer:async()=>new ArrayBuffer(0)}]});assert.equal(w.get('perf-upload-button').disabled,true);assert.equal(w.get('perf-sheet-wrap').hidden,false);w.context.window.selectPerformanceSheet('September');assert.equal(w.get('perf-upload-button').disabled,false);assert.match(w.get('perf-upload-status').textContent,/Sheet: September/);});

test('DSS and DSO request server-scoped months and cannot upload',async()=>{for(const role of ['DSS','DSO']){const w=workspace(role);w.context.currentUser=role==='DSS'?'alamin':'01332517801';w.context.getRoleInfo=()=>({role,dsoWallet:'1332517801',dssName:'MD. ALAMIN'});w.context.normalizeScopeWallet=()=> '801';let calls=0;w.context.firebase={auth:()=>({currentUser:{getIdToken:async()=> 'verified-session'}})};w.context.authServerRequest=async(path,input)=>{assert.equal(path,'/performance');assert.equal(input.idToken,'verified-session');calls++;return {allowedDsos:['801'],dssNames:{801:'MD. ALAMIN'},months:{'2026-09':{groups:{801:group('801',10000000),802:group('802',80000000)}}}}};await w.context.window.openPerformanceReport();assert.equal(calls,1);assert.equal(w.get('perf-upload-wrap').hidden,true);assert.match(w.get('perf-cards').innerHTML,/1.00 Cr/);assert(!w.get('perf-dso').innerHTML.includes('802'));await w.context.window.savePerformance();assert.equal(w.writes.length,0);w.context.window.closePerformance();}});
test('scoped response arriving after logout cannot restore data',async()=>{const w=workspace('DSS');w.context.currentUser='alamin';w.context.firebase={auth:()=>({currentUser:{getIdToken:async()=> 'session'}})};w.context.authServerRequest=async()=>{w.context.window.closePerformance();w.context.currentUser=null;return {months:{'2026-09':{groups:{801:group('801',90000000)}}}}};await w.context.window.openPerformanceReport();assert(!w.get('perf-cards').innerHTML.includes('9.00 Cr'));});
test('agent view lists own filtered agents and computes agent growth with pagination',async()=>{const w=workspace();await w.context.window.openPerformanceReport();const make=(n)=>({...group('801',n),agentRows:Array.from({length:30},(_,i)=>({agent:'017'+String(i).padStart(8,'0'),dso:'801',txn:n,ci:n/2,co:n/2,islamic:0}))});w.snapshot({'2026-08':{groups:{801:make(500000)}},'2026-09':{groups:{801:make(1000000)}}});w.get('perf-group').value='agent';w.context.window.renderPerformance();assert.match(w.get('perf-table-head').innerHTML,/Uddokta Number/);assert.equal((w.get('perf-table-body').innerHTML.match(/<tr>/g)||[]).length,25);assert.match(w.get('perf-table-body').innerHTML,/100.00%/);assert.match(w.get('perf-agent-page').textContent,/30 agents/);w.context.window.performanceAgentPage(1);assert.equal((w.get('perf-table-body').innerHTML.match(/<tr>/g)||[]).length,5);assert(!w.get('perf-cards').innerHTML.includes('Below 5 Lac'));});
test('legacy aggregate report asks for reupload instead of fabricating agent data',async()=>{const w=workspace();await w.context.window.openPerformanceReport();w.snapshot({'2026-09':{groups:{801:group('801',1000000)}}});w.get('perf-group').value='agent';w.context.window.renderPerformance();assert.match(w.get('perf-table-body').innerHTML,/upload its Excel file again/);});

test('DH, DSS and DSO summarize calendar periods and chart missing months as gaps',async()=>{
 const w=workspace();
 await w.context.window.openPerformanceReport();
 w.snapshot({
  '2025-12':{groups:{801:group('801',10000000)}},
  '2026-01':{groups:{801:group('801',20000000),802:group('802',30000000)}},
  '2026-03':{groups:{801:group('801',40000000),802:group('802',50000000)}},
  '2026-07':{groups:{801:group('801',60000000)}}
 });
 w.get('perf-month').value='2026-03';
 w.get('perf-period').value='quarterly';
 w.get('perf-group').value='dh';
 w.get('perf-dso').value='801';
 w.context.window.renderPerformance();
 assert.match(w.get('perf-meta').textContent,/2026 · Q1.*2 \/ 3 months uploaded/);
 assert.match(w.get('perf-table-head').innerHTML,/2026 · Q1 Average/);
 assert.match(w.get('perf-cards').innerHTML,/7\.00 Cr/);
 assert.match(w.get('perf-table-body').innerHTML,/M\/S\. Mostafa.*7\.00 Cr/);
 assert.match(w.get('perf-chart').innerHTML,/2026-02 · No data/);
 assert.match(w.get('perf-table-head').innerHTML,/MTD_TXN-Jan&#39;26.*MTD_TXN-Feb&#39;26.*MTD_TXN-Mar&#39;26/);
 assert.match(w.get('perf-table-body').innerHTML,/5\.00 Cr<\/td><td>—<\/td><td>9\.00 Cr/);
 assert.ok(!w.get('perf-table-body').innerHTML.split('</tr>')[0].includes('%'));
 w.get('perf-group').value='dss';
 w.get('perf-dso').value='';
 w.get('perf-period').value='halfyearly';
 w.context.window.renderPerformance();
 assert.match(w.get('perf-meta').textContent,/2026 · H1.*2 \/ 6 months uploaded/);
 assert.match(w.get('perf-table-body').innerHTML,/DSS ONE.*6\.00 Cr.*DSS TWO.*8\.00 Cr/);
 w.get('perf-group').value='dso';
 w.get('perf-period').value='yearly';
 w.context.window.renderPerformance();
 assert.match(w.get('perf-meta').textContent,/3 \/ 12 months uploaded/);
 assert.match(w.get('perf-table-body').innerHTML,/801.*12\.00 Cr.*802.*8\.00 Cr/);
});

test('metric selection updates table, monthly chart and printable report together',async()=>{
 const w=workspace();
 await w.context.window.openPerformanceReport();
 w.snapshot({'2026-10':{groups:{801:group('801',10000000)}},'2026-11':{groups:{801:group('801',20000000)}}});
 w.get('perf-metric').value='ci';
 w.context.window.renderPerformance();
 assert.match(w.get('perf-table-head').innerHTML,/MTD_CASH_IN/);
 assert.doesNotMatch(w.get('perf-table-head').innerHTML,/MTD_CASH_OUT|MTD_TXN/);
 assert.match(w.get('perf-table-body').innerHTML,/0\.60 Cr.*1\.20 Cr/);
 assert.match(w.get('perf-chart').innerHTML,/MTD_CASH_IN by month/);
 assert.match(w.get('perf-chart').innerHTML,/Oct&#39;26/);
 let printed=false,html='';
 w.context.window.open=()=>({document:{write:value=>{html=value;},close(){}},addEventListener(){},focus(){},print(){printed=true;}});
 w.context.window.printPerformance();
 assert.equal(printed,true);
 assert.match(html,/<table>[\s\S]*MTD_CASH_IN-Nov&#39;26[\s\S]*<svg/);
 assert.doesNotMatch(html,/MTD_CASH_OUT/);
});

test('a performance update signal refreshes scoped data and ignores duplicates or closed sessions',async()=>{
 const w=workspace('DSO');
 w.context.getRoleInfo=()=>({role:'DSO',dsoWallet:'801'});
 w.context.firebase={auth:()=>({currentUser:{getIdToken:async()=> 'verified-session'}})};
 let loads=0;
 w.context.authServerRequest=async()=>({months:{'2026-11':{groups:{801:group('801',++loads*10000000)}}}});
 await w.context.window.openPerformanceReport();
 assert.match(w.get('perf-cards').innerHTML,/1.00 Cr/);
 w.signal({type:'monthly-performance',revision:'upload-2'});
 w.signal({type:'monthly-performance',revision:'upload-2'});
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(loads,2);
 assert.match(w.get('perf-cards').innerHTML,/2.00 Cr/);
 w.context.window.closePerformance();
 w.signal({type:'monthly-performance',revision:'upload-3'});
 assert.equal(loads,2);
});

test('loading and connection failure do not appear as missing uploads',async()=>{
 const w=workspace();
 let finish;
 w.context.fetch=()=>new Promise(resolve=>{finish=resolve;});
 const opening=w.context.window.openPerformanceReport();
 assert.match(w.get('perf-meta').textContent,/Loading monthly/);
 assert.equal(w.get('perf-month').disabled,true);
 await Promise.resolve();
 finish({status:503});
 await opening;
 w.context.window.renderPerformance();
 assert.match(w.get('perf-meta').textContent,/Could not verify/);
 assert.equal(w.get('perf-retry').hidden,false);
 w.context.fetch=async()=>({status:401});
 await w.context.window.openPerformanceReport();
 w.snapshot({'2026-11':{groups:{801:group('801',10000000)}}});
 assert.equal(w.get('perf-month').disabled,false);
 assert.equal(w.get('perf-month').value,'2026-11');
 assert.equal(w.get('perf-retry').hidden,true);
});

test('authenticated read loads report when realtime stays pending',async()=>{
 const w=workspace();
 let resolve;
 w.context.firebaseRestReadFresh=path=>{
  assert.equal(path,'monthly_performance');
  return new Promise(done=>{resolve=done;});
 };
 await w.context.window.openPerformanceReport();
 assert.match(w.get('perf-meta').textContent,/Loading/);
 resolve({'2026-11':{groups:{801:group('801',10000000)}}});
 await new Promise(done=>setImmediate(done));
 assert.match(w.get('perf-cards').innerHTML,/1.00 Cr/);
 w.snapshot({'2026-11':{groups:{801:group('801',20000000)}}});
 assert.match(w.get('perf-cards').innerHTML,/2.00 Cr/);
});

test('a stalled authenticated read ends loading and exposes retry',async()=>{
 const w=workspace();
 let watchdog;
 w.context.setTimeout=(callback,delay)=>{if(delay===12000)watchdog=callback;return 1;};
 await w.context.window.openPerformanceReport();
 watchdog();
 await new Promise(done=>setImmediate(done));
 assert.match(w.get('perf-meta').textContent,/did not respond in time/);
 assert.equal(w.get('perf-retry').hidden,false);
});

test('a save finishing after a new preview keeps the newer report, even on failure',async()=>{
 for(const outcome of ['success','failure','new session']){
  const w=workspace();
  let finish,fail,onWrite;
  const started=new Promise(resolve=>{onWrite=resolve;});
  w.context.firebaseRestWrite=()=>new Promise((resolve,reject)=>{finish=resolve;fail=reject;onWrite();});
  w.context.ensureXlsxSdk=async()=>{};
  w.context.XLSX={read:bytes=>{const name=bytes.byteLength===1?'Old report':'New report';return {SheetNames:[name],Sheets:{[name]:{}}};},utils:{sheet_to_json:()=>flatRows}};
  const preview=size=>w.context.window.previewPerformance({files:[{arrayBuffer:async()=>new ArrayBuffer(size)}]});
  await preview(1);
  w.get('perf-upload-month').value='2026-11';
  const save=w.context.window.savePerformance();
  await started;
  if(outcome==='new session'){
   w.get('perf-upload-file').value='old.xlsx';
   w.context.appSessionGeneration++;
   w.context.window.closePerformance();
   assert.equal(w.get('perf-upload-status').textContent,'');
   assert.equal(w.get('perf-upload-file').value,'');
  }
  await preview(2);
  assert.equal(w.get('perf-upload-button').disabled,true);
  if(outcome==='failure')fail(Error('Network error'));else finish();
  await save;
  assert.match(w.get('perf-upload-status').textContent,/Sheet: New report/);
  assert.equal(w.get('perf-upload-button').disabled,false);
 }
});

test('undated sheets require a fresh report month before upload',async()=>{
 const w=workspace();
 w.context.ensureXlsxSdk=async()=>{};
 w.context.XLSX={read:()=>({SheetNames:['October','Undated'],Sheets:{October:{B2:{v:w.run("new Date(2026,9,31)")}},Undated:{}}}),utils:{sheet_to_json:()=>flatRows}};
 const preview=()=>w.context.window.previewPerformance({files:[{arrayBuffer:async()=>new ArrayBuffer(0)}]});
 await preview();
 w.context.window.selectPerformanceSheet('October');
 assert.equal(w.get('perf-upload-month').value,'2026-10');
 w.context.window.selectPerformanceSheet('Undated');
 assert.equal(w.get('perf-upload-month').value,'');
 await assert.rejects(w.context.window.savePerformance(),/Select a valid report month/);
 assert.equal(w.writes.length,0);
 w.get('perf-upload-month').value='2026-11';
 await w.context.window.savePerformance();
 assert.ok(w.writes[0]['monthly_performance/2026-11']);
 await preview();
 assert.equal(w.get('perf-upload-month').value,'');
});
