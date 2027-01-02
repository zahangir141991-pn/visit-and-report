(function(g){
'use strict';
const el=id=>document.getElementById(id);
const money=n=>Number(n).toLocaleString('en-IN',{maximumFractionDigits:2});
let revision=0, timer, busy=false, lastGood=null;
// Private, verified-session-only snapshots. No persistent browser storage.
const TARGET_CACHE_MS=600000,targetMetricCache=new Map();
let morningFallback=null;
function invalidateTargetCache(){targetMetricCache.clear();morningFallback=null;revision++;}
function readTargetMetric(idToken,month,metric,useCache,user,session){
 const key=JSON.stringify([user,session,month,metric]),now=Date.now(),old=targetMetricCache.get(key);
 if(old&&(old.pending||(useCache&&now-old.completedAt<TARGET_CACHE_MS)))return old.promise;
 const entry={pending:true,completedAt:0,promise:null};
 entry.promise=Promise.resolve().then(()=>{if(currentUser!==user||appSessionGeneration!==session)throw Error('Login session changed');return authServerRequest('/targets',{idToken,month,metric});}).then(data=>{
  if(!data||(metric!=='cico'&&data.metric!==metric))throw Error('Selected metric unavailable from the target server.');
  entry.pending=false;entry.completedAt=Date.now();return data;
 }).catch(error=>{if(targetMetricCache.get(key)===entry)targetMetricCache.delete(key);throw error;});
 targetMetricCache.set(key,entry);
 while(targetMetricCache.size>24)targetMetricCache.delete(targetMetricCache.keys().next().value);
 return entry.promise;
}
function loadCached(){return load(true);}
function wallet(v){const s=String(v??'').trim();return /^(?:0?1332517)?8(?:0[1-9]|[1-3]\d|4[0-7])$/.test(s)?s.slice(-3):'';}
function amount(v){const s=String(v??'').trim().replace(/[,৳\s]/g,'');return /^\d+(?:\.\d+)?$/.test(s)?Number(s):NaN;}
const header=v=>String(v??'').normalize('NFKC').toLowerCase().replace(/[^a-z0-9\u0980-\u09ff]/g,'');
const dsoHeaders=new Set(['dso','dsowallet','dsoid','dsonumber','dsono','dsowalletnumber','dsowalletno','ডিএসও','ডিএসওনম্বর']);
const targetHeaders=new Set(['target','monthlytarget','txntarget','monthlytxntarget','targetamount','monthlytargetamount','transactiontarget','monthlytransactiontarget','targetbdt','monthlytargetbdt','টার্গেট','মাসিকটার্গেট','লক্ষ্যমাত্রা','মাসিকলক্ষ্যমাত্রা']);
const phaseHeader=v=>{const raw=String(v??'').normalize('NFKC');if(/%|percent/i.test(raw))return '';const h=raw.toLowerCase().replace(/[^a-z0-9]/g,'');return /^(?:monthly)?(?:txn|transaction)?(?:target(?:amount)?(?:for)?)?(?:phase|part)0*([1-9][0-9]*)(?:target(?:amount)?|amount|bdt)?$/.exec(h)?.[1]||'';};
const totalHeaders=new Set(['monthlytarget','monthlytargetamount','monthlytargetbdt','monthlytxntarget','monthlytransactiontarget','totalmonthlytarget','totaltarget','totaltargetamount','dsowisecicotarget','cico','মাসিকটার্গেট','মাসিকলক্ষ্যমাত্রা']);
function columns(rows){return rows.slice(0,50).flatMap((row,index)=>{const h=row.map(header),d=h.flatMap((v,i)=>dsoHeaders.has(v)?[i]:[]),totals=h.flatMap((v,i)=>totalHeaders.has(v)?[i]:[]),t=totals.length?totals:h.flatMap((v,i)=>targetHeaders.has(v)?[i]:[]),phases=row.flatMap((v,i)=>phaseHeader(v)?[{i,key:phaseHeader(v)}]:[]),phase=row.flatMap((v,i)=>/^(?:phase|part|target[ _-]*phase)$/i.test(String(v??'').trim())?[i]:[]);return d.length&&(t.length||phases.length)?[{index,d,t,phases,phase:totals.length?[]:phase}]:[];})[0];}
function parse(rows){
 const c=columns(rows);if(!c)throw Error('DSO এবং Target Amount বা Phase Target কলাম পাওয়া যায়নি।');
 if(c.d.length!==1||c.t.length>1||c.phase.length>1||(!c.t.length&&new Set(c.phases.map(p=>p.key)).size!==c.phases.length))throw Error('একটি DSO কলাম এবং আলাদা Phase বা একটি মাসিক Target কলাম রাখুন।');
 const out={},seen=new Set();rows.slice(c.index+1).forEach((row,i)=>{
  const d=row[c.d[0]],values=c.t.length?[row[c.t[0]]]:c.phases.map(p=>row[p.i]);
  if(!String(d??'').trim()&&values.every(v=>!String(v??'').trim()))return;
  if(/^(?:grand\s+)?total$|^মোট$/i.test(String(d??'').trim()))return;
  const key=wallet(d),phase=c.phase.length&&c.t.length?String(row[c.phase[0]]??'').trim().toLowerCase().replace(/^(?:phase|part)\s*/,''):'';
  const n=values.map(v=>amount(v)).reduce((sum,v)=>sum+v,0),unique=key+'|'+phase;
  if(!key||!Number.isFinite(n)||n<0||(!phase&&n===0)||(c.phase.length&&c.t.length&&!phase)||seen.has(unique))throw Error('Invalid or duplicate DSO / Target in row '+(c.index+i+2));
  seen.add(unique);out[key]=(out[key]||0)+n;
 });if(!Object.keys(out).length||Object.values(out).some(v=>!Number.isFinite(v)||v<=0))throw Error('প্রতি DSO-এর মোট Target শূন্যের বেশি হতে হবে।');return out;
}
function parseSheets(sheets){const candidates=sheets.filter(sheet=>columns(sheet.rows));if(!candidates.length)return parse([]);if(candidates.length>1)throw Error('একাধিক শিটে DSO ও Target আছে। আপলোডের জন্য শুধু একটি Target শিট রাখুন।');return parse(candidates[0].rows);}
const workbookMetrics={ci:['dsowisecitarget','cashin'],co:['dsowisecotarget','cashout'],islamic:['nagadislamiccicotarget','islamiccico'],five:['lactarget','lacuddoktacount','5lac','5lactarget','5lacuddoktacount'],b2b20:['20kb2b','20kb2btarget','20kb2bcount','b2b20k','b2b20ktarget']};
function importWorkbook(sheets){
 const targets=parseSheets(sheets);
 const sheet=sheets.find(sheet=>columns(sheet.rows)),c=columns(sheet.rows),headers=sheet.rows[c.index].map(header),metrics={};
 if(!['dsowisecicotarget','cico'].some(name=>headers.includes(name)))return {targets,metrics};
 for(const [metric,names] of Object.entries(workbookMetrics)){
  const indices=headers.flatMap((h,i)=>names.includes(h)?[i]:[]);if(!indices.length)continue;if(indices.length!==1)throw Error('Duplicate '+metric+' target column.');
  const name=sheet.rows[c.index][indices[0]];
  const values={};
  for(const [i,row] of sheet.rows.slice(c.index+1).entries()){
   const d=wallet(row[c.d[0]]);if(!d||!Object.hasOwn(targets,d))continue;
   const value=amount(row[indices[0]]);
   if(!Number.isFinite(value)||(['five','b2b20'].includes(metric)&&!Number.isInteger(value)))throw Error('Invalid '+name+' in row '+(c.index+i+2));
   values[d]=value;
  }
  metrics[metric]=values;
 }
 return {targets,metrics};
}
function morningReportAmount(value){
 const raw=String(value??'').normalize('NFKC').trim();
 if(!raw||/^[-–—]$/.test(raw))return 0;
 let text=raw.replace(/[০-৯]/g,d=>String(d.charCodeAt(0)-0x09e6)).replace(/[,৳\s]/g,'').replace(/^−/,'-');
 if(/^\(\d[\d.]*\)$/.test(text))text='-'+text.slice(1,-1);
 return /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(text)?Number(text):NaN;
}
function achievementMetrics(report,map){
 const result={};
 for(const [metric,column] of Object.entries({ci:map.mtdCashIn,co:map.mtdCashOut,islamic:map.islamicCico,five:map.mtdTxn})){
  if(!Number.isInteger(column)||column<0)continue;
  result[metric]={};
  for(const row of report.rows){
   const d=wallet(row[map.dso]);if(!d)continue;
   const v=morningReportAmount(row[column]);
   if(!Number.isFinite(v))throw Error('Invalid Morning Report value for DSO '+d);
   result[metric][d]=(result[metric][d]||0)+(metric==='five'?Number(v>=500000):v);
  }
 }
 // Count unique active Uddoktas meeting Last Day B2B Send + Receive >= 20,000.
 if([map.lastDayB2bs,map.lastDayB2br,map.agent,map.status].every(i=>Number.isInteger(i)&&i>=0)){
  result.b2b20={};const qualifying=new Set();
  for(const row of report.rows){
   const d=wallet(row[map.dso]);if(!d)continue;result.b2b20[d]??=0;
   if(String(row[map.status]??'').normalize('NFKC').trim().toUpperCase()!=='ACTIVE')continue;
   const agent=String(row[map.agent]??'').trim().replace(/^(?:\+?88)(?=01\d{9}$)/,'');if(!agent)continue;
   const send=morningReportAmount(row[map.lastDayB2bs]),receive=morningReportAmount(row[map.lastDayB2br]);
   if(!Number.isFinite(send)||!Number.isFinite(receive))throw Error('Invalid Last Day B2B for DSO '+d);
   const key=d+'|'+agent;if(send+receive>=20000&&!qualifying.has(key)){qualifying.add(key);result.b2b20[d]++;}
  }
 }
 return result;
}
function snapshot(report,map){const out={};for(const row of report.rows){const key=wallet(row[map.dso]);if(!key)continue;const n=morningReportAmount(row[map.mtdTxn]);if(!Number.isFinite(n))throw Error('Invalid MTD TXN for DSO '+key);out[key]=(out[key]||0)+n;}return out;}
function morningAsOf(reportDate){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(reportDate))throw Error('Select a valid Morning Report date.');
 const date=new Date(reportDate+'T00:00:00Z');if(!Number.isFinite(+date)||date.toISOString().slice(0,10)!==reportDate)throw Error('Invalid Morning Report date.');
 return new Date(+date-86400000).toISOString().slice(0,10);
}
function historyUpdates(reportDate,groups,metrics,correct=false){
 const date=morningAsOf(reportDate),updates={['dms_target_tracking/'+date.slice(0,7)+'/history/'+date]:groups};
 for(const [metric,rows]of Object.entries(metrics))updates['dms_target_tracking/'+date.slice(0,7)+'/metrics/'+metric+'/history/'+date]=rows;
 if(correct){updates['dms_target_tracking/'+reportDate.slice(0,7)+'/history/'+reportDate]=null;for(const metric of ['ci','co','islamic','five','b2b20'])updates['dms_target_tracking/'+reportDate.slice(0,7)+'/metrics/'+metric+'/history/'+reportDate]=null;}
 return updates;
}
async function correctMorningDate(){
 if(busy||getRoleInfo().role!=='Admin')return;
 const user=currentUser,session=appSessionGeneration,date=el('morning-target-date').value,report=fullMorningReport;
 try{
  const asOf=morningAsOf(date);
  if(date>getDhakaToday())throw Error('Future report dates are not allowed.');
  if(!report||!Array.isArray(report.rows)||!report.rows.length)throw Error('Morning Report has not loaded. Open Morning Report, then return here.');
  if(!confirm('Use the currently uploaded Morning Report ('+(report.fileName||'current file')+') for '+date+'? Achievement will be saved through '+asOf+'. The mistaken achievement entry dated '+date+' will be removed. Continue only if this file belongs to '+date+'.'))return;
  busy=true;
  if(!await privateStore())throw Error('Sign in again as Admin before correcting achievement history.');
  if(currentUser!==user||session!==appSessionGeneration||getRoleInfo().role!=='Admin')return;
  const map=morningColumnMap(report.headers),updates=historyUpdates(date,snapshot(report,map),achievementMetrics(report,map),true);
  await firebaseRestWrite('',JSON.stringify(updates),'PATCH');
  if(currentUser===user&&session===appSessionGeneration){invalidateTargetCache();void firebaseRestWrite('dms_live_update_signal',JSON.stringify({type:'target',revision:Date.now()}),'PUT',null,8000).catch(()=>{});alert('Achievement date corrected to '+asOf+'.');if(el('target-month'))el('target-month').value=asOf.slice(0,7);}
 }catch(e){alert(e.message);}finally{busy=false;}
}
function summarize(data,month,today,allowPartial=false,dailyCount=false){const targets=data.targets||{}, keys=Object.keys(targets);const total=keys.reduce((s,k)=>s+targets[k],0);const days=new Date(Date.UTC(+month.slice(0,4),+month.slice(5),0)).getUTCDate();const points=Object.entries(data.history||{}).sort().filter(([date])=>date.startsWith(month+'-')&&date<=today).flatMap(([date,groups])=>{
 const reported=keys.filter(key=>Number.isFinite(groups?.[key]));
 if(!reported.length||(!allowPartial&&reported.length<keys.length))return [];
 return [{date,day:+date.slice(-2),amount:reported.reduce((sum,key)=>sum+groups[key],0),reported:reported.length,targeted:keys.length}];
});const latest=points.at(-1);const left=month===today.slice(0,7)?Math.max(0,days-Number(today.slice(-2))+(latest?.date===today?0:1)):month>today.slice(0,7)?days:0;const trend=!dailyCount&&latest&&latest.day>0&&latest.day<=days?latest.amount/latest.day*days:null;return {total,days,points,latest,left,trend,dailyCount,trendPct:trend!==null&&total?100*trend/total:null,pct:latest&&total?100*latest.amount/total:null,daily:latest?(dailyCount?Math.max(0,total-latest.amount):left?Math.max(0,total-latest.amount)/left:null):null};}
function draw(s){const box=el('target-chart');box.replaceChildren();if(!s.latest)return;const ns='http://www.w3.org/2000/svg';const svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 640 200');svg.setAttribute('role','img');svg.setAttribute('aria-label',s.dailyCount?'Daily 20K B2B count and target':'Monthly cumulative target pace and achievement');const max=Math.max(s.total,...s.points.map(p=>p.amount),1),x=n=>36+n/s.days*574,y=n=>169-n/max*138;function add(tag,attrs,label){const node=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))node.setAttribute(k,v);if(label)node.textContent=label;svg.append(node);return node;}for(let i=0;i<=4;i++){const n=max*i/4;add('line',{x1:36,x2:610,y1:y(n),y2:y(n),stroke:'#e2e8f0'});}add('path',{d:'M '+x(0)+' '+y(s.dailyCount?s.total:0)+' L '+x(s.days)+' '+y(s.total),stroke:'#64748b','stroke-width':2,'stroke-dasharray':'6 5',fill:'none'});add('polyline',{points:s.points.map(p=>x(p.day)+','+y(p.amount)).join(' '),stroke:'#087f70','stroke-width':3,fill:'none'});for(const p of s.points){const dot=add('circle',{cx:x(p.day),cy:y(p.amount),r:4,fill:'#087f70'});const title=document.createElementNS(ns,'title');title.textContent=p.date+': '+money(p.amount);dot.append(title);}for(const day of [1,Math.ceil(s.days/2),s.days])add('text',{x:x(day),y:190,'text-anchor':'middle',fill:'#475569','font-size':13},String(day));box.append(svg);}
function selectScope(data,dss,dso,index){
 const entries=Object.entries(data.targets||{}).filter(([key])=>(!dso||key===dso)&&(!dss||(index.get(dss)||new Set()).has(key)));
 const keys=new Set(entries.map(([key])=>key));
 return {targets:Object.fromEntries(entries),history:Object.fromEntries(Object.entries(data.history||{}).map(([date,rows])=>[date,Object.fromEntries(Object.entries(rows||{}).filter(([key])=>keys.has(key)))]))};
}
function adminScope(data, availableTargets=data.targets){
 if(typeof getRoleInfo!=='function'||!['Admin','DSS'].includes(getRoleInfo().role))return data;
 const role=getRoleInfo().role;
 const ds=el('target-filter-dss'),dw=el('target-filter-dso'),all=new Set(Object.keys(availableTargets||{})),index=role==='Admin'?dssDsoAssignmentIndex:new Map();
 const names=[...index].filter(([,keys])=>[...keys].some(key=>all.has(key))).map(([name])=>name).sort();
 function options(node,values,label){const old=node.value;node.replaceChildren();for(const value of ['',...values]){const option=document.createElement('option');option.value=value;option.textContent=value||label;node.append(option);}node.value=values.includes(old)?old:'';}
 if(role==='Admin')options(ds,names,'All DSS');else ds.value='';
 const keys=[...all].filter(key=>!ds.value||(index.get(ds.value)||new Set()).has(key)).sort((a,b)=>Number(a)-Number(b));
 options(dw,keys,'All DSO');
 return selectScope(data,ds.value,dw.value,index);
}
// Read-only recovery for the current Morning snapshot. Automation remains the sole uploader.
// Only use the authenticated, server-scoped source; DSS cannot access agent-level rows.
function mergeMorningSnapshot(metrics,report,month,today,map){
 if(!report||!Array.isArray(report.rows)||!report.rows.length||!Array.isArray(report.headers))return metrics;
 const date=report.asOf||(report.reportDate?morningAsOf(report.reportDate):'');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||date!==morningAsOf(today)||!date.startsWith(month+'-'))return metrics;
 if(report.reportDate&&morningAsOf(report.reportDate)!==date)return metrics;
 if(Number.isInteger(report.rowCount)&&report.rowCount!==report.rows.length)return metrics;
 const calculated=achievementMetrics(report,map);
 if(Number.isInteger(map.mtdTxn)&&map.mtdTxn>=0)calculated.cico=snapshot(report,map);
 const result={...metrics};
 for(const [metric,data] of Object.entries(metrics)){
  const records=calculated[metric];if(!records)continue;
  const prior=data.history?.[date]||{}, additions={};
  for(const key of Object.keys(data.targets||{}))if(!Number.isFinite(prior[key])&&Number.isFinite(records[key]))additions[key]=records[key];
  if(Object.keys(additions).length)result[metric]={...data,history:{...(data.history||{}),[date]:{...prior,...additions}}};
 }
 return result;
}
function needsMorningSnapshot(metrics,date){
 return Object.values(metrics).some(data=>Object.keys(data.targets||{}).some(key=>!Number.isFinite(data.history?.[date]?.[key])));
}
async function recoverCurrentMorning(metrics,month,today,user,session,useCache){
 const date=morningAsOf(today);
 if(!date.startsWith(month+'-')||!needsMorningSnapshot(metrics,date)||typeof getRoleInfo!=='function'||!['Admin','DM','DSO'].includes(getRoleInfo().role)||typeof firebaseValueOnce!=='function'||typeof morningColumnMap!=='function')return metrics;
 try{
  const key=JSON.stringify([user,session,date]);
  if(!morningFallback||morningFallback.key!==key||(!morningFallback.pending&&(!useCache||Date.now()-morningFallback.time>=TARGET_CACHE_MS))){
   const item={key,pending:true,time:0,promise:null};
   item.promise=Promise.resolve().then(()=>firebaseValueOnce('morning_report_current')).then(report=>{
    if(currentUser!==user||appSessionGeneration!==session)throw Error('Login session changed');
    item.pending=false;item.time=Date.now();return report;
   }).catch(error=>{if(morningFallback===item)morningFallback=null;throw error;});
   morningFallback=item;
  }
  const report=await morningFallback.promise;
  if(currentUser!==user||appSessionGeneration!==session)return metrics;
  return mergeMorningSnapshot(metrics,report,month,today,morningColumnMap(report?.headers||[]));
 }catch(_){return metrics;} // Keep verified history when recovery is unavailable.
}
function paintMetricSummary(data,month,today){
 const rows=el('target-metric-summary')?.rows||[];
 const dss=el('target-filter-dss')?.value||'',dso=el('target-filter-dso')?.value||'';
 const index=typeof dssDsoAssignmentIndex==='undefined'?new Map():dssDsoAssignmentIndex;
 for(const row of rows){
  const metric=data?.[row.dataset.metric];
  const summary=metric?summarize(selectScope(metric,dss,dso,index),month,today,true,row.dataset.metric==='b2b20'):null;
  row.cells[1].textContent=summary?.total?money(summary.total):'—';
  const caption=summary?.latest;
  row.cells[2].textContent=caption?money(caption.amount):'—';
  row.cells[2].title=caption?('Through '+caption.date+' · '+caption.reported+'/'+caption.targeted+' DSOs'):'';
  const coverage=row.querySelector('.target-coverage');
  if(coverage)coverage.textContent=caption&&caption.reported<caption.targeted?' ('+caption.reported+'/'+caption.targeted+' DSO)':'';
  row.cells[3].textContent=summary?.pct==null?'—':summary.pct.toFixed(2)+'%';
 }
}
async function load(useCache=false){const month=el('target-month').value;if(!currentUser||!month)return false;const token=++revision,user=currentUser,session=appSessionGeneration,metricSelected=el('target-metric').value,signature=[user,session,month,metricSelected,el('target-filter-dss')?.value||'',el('target-filter-dso')?.value||''].join('|');const retained=lastGood===signature;el('target-status').textContent=retained?'Refreshing summary…':'Loading target summary…';if(!retained){paintMetricSummary();g.DmsExecutive?.clear();el('target-chart').replaceChildren();for(const id of ['goal','actual','pct','daily','trend','trend-pct'])el('target-'+id).textContent='—';}try{const idToken=await firebase.auth().currentUser.getIdToken();if(token!==revision||user!==currentUser||session!==appSessionGeneration)return false;const metric=metricSelected;
const otherMetrics=el('target-metric-summary')?.rows?['cico','ci','islamic','five','b2b20'].filter(key=>key!==metric):[];
const overview=Promise.allSettled(otherMetrics.map(key=>readTargetMetric(idToken,month,key,useCache,user,session)));
let data,selectedError;try{for(let attempt=0;attempt<3;attempt++){try{data=await readTargetMetric(idToken,month,metric,useCache,user,session);break;}catch(error){const transient=error.name==='AbortError'||error instanceof TypeError||/failed to fetch|network|timeout/i.test(error.message);if(!transient||attempt===2)throw error;if(token!==revision||currentUser!==user||session!==appSessionGeneration)return false;el('target-status').textContent='Connection interrupted. Retrying '+(attempt+1)+'/2…';await new Promise(resolve=>setTimeout(resolve,700*(attempt+1)));if(token!==revision||currentUser!==user||session!==appSessionGeneration)return false;}}if(metric!=='cico'&&data.metric!==metric)throw Error('Selected metric unavailable from the target server.');}catch(error){selectedError=error;data=null;}if(token!==revision||user!==currentUser||session!==appSessionGeneration)return false;const results=await overview;
if(token!==revision||user!==currentUser||session!==appSessionGeneration)return false;
let metrics=data?{[metric]:data}:{};
results.forEach((result,i)=>{
 const key=otherMetrics[i];
 if(result.status==='fulfilled'&&(result.value.metric===key||(key==='cico'&&!result.value.metric)))metrics[key]=result.value;
});
metrics=await recoverCurrentMorning(metrics,month,getDhakaToday(),user,session,useCache);
if(token!==revision||user!==currentUser||session!==appSessionGeneration)return false;
data=metrics[metric]||data;
const availableTargets=Object.assign({},...Object.values(metrics).map(item=>item.targets));const scoped=adminScope(data||{},availableTargets);
if(Object.keys(metrics).length)paintMetricSummary(metrics,month,getDhakaToday());
if(selectedError)throw selectedError;lastGood=[user,session,month,metricSelected,el('target-filter-dss')?.value||'',el('target-filter-dso')?.value||''].join('|');const s=summarize(scoped,month,getDhakaToday(),true,metric==='b2b20');const daily=s.dailyCount;for(const [id,label] of Object.entries({'target-goal-label':daily?'Daily Target':'Monthly Target','target-actual-label':daily?'Last Day Achievement':'MTD Achievement','target-actual-help':daily?'Qualifying active Uddoktas':'Reported cumulative total','target-daily-label':daily?'Last Day Gap':'Daily Requirement','target-goal-help':daily?'For selected month':'Selected month','target-pct-help':daily?'Of daily target':'Of monthly target','target-chart-help':daily?'Daily qualifying Uddokta count':'Cumulative progress throughout the month','target-coverage-label':daily?'Daily target coverage':'Monthly target coverage','target-movement-help':daily?'Change in count between reports':'Change between successive cumulative reports'})){const n=el(id);if(n)n.textContent=label;}for(const id of ['target-trend','target-trend-pct']){const n=el(id);if(n?.parentElement)n.parentElement.hidden=daily;}el('target-goal').textContent=s.total?money(s.total):'—';el('target-actual').textContent=s.latest?money(s.latest.amount):'—';el('target-pct').textContent=s.pct===null?'—':s.pct.toFixed(2)+'%';el('target-daily').textContent=s.daily===null?'—':money(s.daily);el('target-trend').textContent=s.trend===null?'—':money(['five','b2b20'].includes(metric)?Math.round(s.trend):s.trend);el('target-trend-pct').textContent=s.trendPct===null?'—':s.trendPct.toFixed(2)+'%';for(const [id,help] of [['target-trend','At the current pace'],['target-trend-pct','Of monthly target']]){const label=el(id)?.parentElement?.querySelector('small');if(label)label.textContent=s.latest&&s.latest.reported<s.latest.targeted?'Partial: '+s.latest.reported+'/'+s.latest.targeted+' DSO · '+(id==='target-trend'?'Reported DSO pace':'Of full monthly target'):help;}el('target-status').textContent=!s.total?'No target assigned for this month.':!s.latest?'No Morning Report achievement for the selected month. Morning Reports count through the previous day.':((s.dailyCount?'Last Day achievement: ':'Achievement through: ')+s.latest.date+(s.latest.reported<s.latest.targeted?' · Partial: '+s.latest.reported+'/'+s.latest.targeted+' DSOs':'')+(s.dailyCount?'':' · '+s.left+' calendar days remaining'));draw(s);g.DmsExecutive?.render(s,scoped,metric);return true;
}catch(e){if(token===revision&&user===currentUser&&session===appSessionGeneration){const network=e.name==='AbortError'||e instanceof TypeError||/failed to fetch|network|timeout/i.test(e.message);el('target-status').textContent=(retained?'Showing previous data; refresh failed. ':'')+(network?'Target server-এর সংযোগ পাওয়া যায়নি। কিছুক্ষণ পরে Retry চাপুন। সমস্যা চলতে থাকলে Login Worker / Cloudflare connection পরীক্ষা করতে হবে.':'Target summary unavailable: '+e.message);}return false;}}
async function privateStore(){
 // Read access is not a capability probe: current Rules allow Admin reads.
 // Actual authorization remains enforced atomically by the database write rules.
 if(typeof currentUser==='undefined'||currentUser!=='admin'||typeof getRoleInfo!=='function'||getRoleInfo().role!=='Admin')return false;
 const auth=typeof firebase!=='undefined'&&typeof firebase.auth==='function'?firebase.auth():null;
 return auth?.currentUser?.uid==='dms_admin';
}
let targetFileRead=null;
function startTargetFileRead(file){
 const read={file,bytes:Promise.resolve().then(()=>file.arrayBuffer()).then(
  bytes=>({bytes}),
  ()=>({error:'Excel ফাইলটি পড়া যায়নি। ফাইলটি Downloads ফোল্ডারে সেভ করে Choose File থেকে আবার নির্বাচন করুন।'})
 )};
 targetFileRead=read;
 return read;
}
const targetFileInput=typeof document==='undefined'?null:el('target-file');
targetFileInput?.addEventListener?.('change',()=>{
 const file=targetFileInput.files[0];
 const status=el('target-upload-status');
 targetFileRead=null;
 if(!file){status.textContent='';return;}
 const read=startTargetFileRead(file);
 status.textContent='Excel ফাইল পড়া হচ্ছে…';
 void read.bytes.then(result=>{
  if(targetFileRead!==read||targetFileInput.files[0]!==file)return;
  if(result.error){targetFileInput.value='';targetFileRead=null;}
  status.textContent=result.error||'Excel ফাইল প্রস্তুত। Upload Monthly Target চাপুন।';
 });
});
async function upload(){
 if(busy||getRoleInfo().role!=='Admin')return;
 const month=el('target-upload-month').value,input=el('target-file'),file=input.files[0];
 const user=currentUser,session=appSessionGeneration,status=el('target-upload-status'),button=el('target-save');
 if(!file||!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)){
  status.textContent='মাস ও Excel ফাইল নির্বাচন করুন।';return;
 }
 const current=()=>session===appSessionGeneration&&user===currentUser&&getRoleInfo().role==='Admin';
 const read=targetFileRead?.file===file?targetFileRead:startTargetFileRead(file);
 busy=true;button.disabled=true;
 try{
  const result=await read.bytes;
  if(!current())return;
  if(result.error){
   if(input.files[0]===file){input.value='';targetFileRead=null;}
   throw Error(result.error);
  }
  await ensureXlsxSdk();
  if(!current()||input.files[0]!==file)return;
  const wb=XLSX.read(result.bytes,{type:'array'});
  const {targets,metrics}=importWorkbook(wb.SheetNames.map(name=>({rows:XLSX.utils.sheet_to_json(wb.Sheets[name],{header:1,defval:'',blankrows:true,raw:true})})));
  if(!confirm('Save '+Object.keys(targets).length+' DSO targets for '+month+'? This replaces targets for this month only.'))return;
  if(!await privateStore())throw Error('Sign in again as Admin before uploading targets.');
  if(!current()||input.files[0]!==file)return;
  const updates={targets};
  for(const metric of ['ci','co','islamic','five','b2b20'])updates['metrics/'+metric+'/targets']=metrics[metric]||null;
  status.textContent='Monthly targets সেভ হচ্ছে…';
  await firebaseRestWrite('dms_target_tracking/'+month,JSON.stringify(updates),'PATCH');
  invalidateTargetCache();
  void firebaseRestWrite('dms_live_update_signal',JSON.stringify({type:'target',revision:Date.now()}),'PUT',null,8000).catch(()=>{});
  if(!current()||input.files[0]!==file)return;
  input.value='';targetFileRead=null;el('target-month').value=month;
  status.textContent='Monthly targets saved for '+month+'.';
 }catch(e){if(current()&&(!input.files[0]||input.files[0]===file))status.textContent=e.message;}
 finally{busy=false;button.disabled=false;}
}
function open(){if(!currentUser)return;el('target-admin-filters').hidden=!['Admin','DSS'].includes(getRoleInfo().role);el('target-dss-filter-wrap').hidden=getRoleInfo().role!=='Admin';if(!el('target-month').value)el('target-month').value=getDhakaToday().slice(0,7);clearInterval(timer);timer=setInterval(()=>{if(!document.hidden&&navigator.onLine!==false&&el('view-dashboard').classList.contains('active'))loadCached();},TARGET_CACHE_MS);loadCached();}
function close(){invalidateTargetCache();paintMetricSummary();targetFileRead=null;g.DmsExecutive?.clear();revision++;lastGood=null;el('target-filter-dss').value='';el('target-filter-dso').value='';el('target-admin-filters').hidden=true;clearInterval(timer);if(el('target-chart')){el('target-chart').replaceChildren();for(const id of ['goal','actual','pct','daily','trend','trend-pct'])el('target-'+id).textContent='—';el('target-status').textContent='';el('target-upload-month').value='';el('target-file').value='';el('target-month').value='';}}
g.DmsTargets={mergeMorningSnapshot,needsMorningSnapshot,parse,parseSheets,importWorkbook,achievementMetrics,snapshot,selectScope,morningAsOf,historyUpdates,correctMorningDate,summarize,open,close,load,loadCached,invalidate:invalidateTargetCache,upload,privateStore};
})(globalThis);


