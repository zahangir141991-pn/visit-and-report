// Shared, deterministic Attendance calculations. Dates and times are Asia/Dhaka.
export const DEFAULT_RULES={start:'08:30',end:'21:00',grace:5,off:5,breakMinutes:0,heartbeatSeconds:90,weekStart:1};
export const validDate=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
export const validTime=v=>typeof v==='string'&&/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(v);
export const minutes=v=>validTime(v)?Number(v.slice(0,2))*60+Number(v.slice(3,5)):null;
export const today=(now=new Date())=>new Date(+now+21600000).toISOString().slice(0,10);
export const timeNow=(now=new Date())=>new Date(+now+21600000).toISOString().slice(11,16);
export const addDays=(date,n)=>{if(!validDate(date))throw Error('Invalid date');return new Date(Date.parse(date+'T00:00:00Z')+n*86400000).toISOString().slice(0,10)};
export const weekday=date=>new Date(date+'T00:00:00Z').getUTCDay();
export function dateRange(from,to,max=366){if(!validDate(from)||!validDate(to)||from>to)throw Error('Choose a valid start and end date.');const count=Math.round((Date.parse(to)-Date.parse(from))/86400000)+1;if(count>max)throw Error('Select no more than '+max+' days.');return Array.from({length:count},(_,i)=>addDays(from,i));}
export function period(mode,date=today()){if(!validDate(date))throw Error('Invalid date');if(mode==='weekly'){const from=addDays(date,-((weekday(date)+6)%7));return {from,to:addDays(from,6)}}if(mode==='monthly'){const from=date.slice(0,7)+'-01',last=new Date(Date.UTC(Number(date.slice(0,4)),Number(date.slice(5,7)),0)).toISOString().slice(0,10);return {from,to:last}}return {from:date,to:date};}
export function cleanRecords(value){return Object.entries(value||{}).filter(([,v])=>v&&typeof v==='object'&&!Array.isArray(v)).map(([id,v])=>({...v,id}));}
export function rulesFor(records){return {...DEFAULT_RULES,...records.find(r=>r.kind==='settings')};}
export function eligible(e,date){return (!e.join||date>=e.join)&&!(e.active===false&&(!e.inactiveFrom||date>=e.inactiveFrom));}
export function punchDirection(p){if(['in','out'].includes(p.direction))return p.direction;const raw=p.punchState??p.attendanceStatus??p.status;return String(raw)==='0'?'in':String(raw)==='1'?'out':null;}
export function makeIndex(records){const punches=new Map(),leaves=new Map(),holidays=new Map();for(const r of records){if(r.kind==='punch'&&validDate(r.date)&&validTime(r.time)){const key=r.employee+'|'+r.date;if(!punches.has(key))punches.set(key,[]);punches.get(key).push(r)}if(r.kind==='leave'&&r.status==='Approved'){if(!leaves.has(r.employee))leaves.set(r.employee,[]);leaves.get(r.employee).push(r)}if(r.kind==='holiday'&&validDate(r.date))holidays.set(r.date,r.name||'Holiday')}return {punches,leaves,holidays};}
const reportPunchDirection=p=>minutes(p.time)<12*60?'in':punchDirection(p);
export function attendanceRow(employee,date,records,options={}){const rules=options.rules||rulesFor(records),index=options.index||makeIndex(records),now=options.now||new Date(),dateToday=today(now),isFuture=date>dateToday,final=date<dateToday||(date===dateToday&&minutes(timeNow(now))>=minutes(rules.end));const all=(index.punches.get(employee.id+'|'+date)||[]).filter(p=>validTime(p.time));const unique=new Map();for(const p of all){const k=p.time.slice(0,5)+'|'+(reportPunchDirection(p)||'');if(!unique.has(k))unique.set(k,p)}const punches=[...unique.values()].sort((a,b)=>a.time.localeCompare(b.time));const incoming=punches.filter(p=>reportPunchDirection(p)==='in'),outgoing=punches.filter(p=>reportPunchDirection(p)==='out'),explicit=incoming.length>0||outgoing.length>0;const unknown=punches.filter(p=>!reportPunchDirection(p));let first=(explicit?(incoming[0]||unknown[0]):punches[0])?.time||null;let last=(explicit?(outgoing.at(-1)||(unknown.length&&first&&minutes(unknown.at(-1).time)>minutes(first)?unknown.at(-1):null)):punches.length>1?punches.at(-1):null)?.time||null;if(date<dateToday&&!first&&outgoing.length){first=outgoing[0].time;last=null;}const invalidOrder=first&&last&&minutes(last)<minutes(first);if(invalidOrder)last=null;const holiday=index.holidays.get(date),offDay=weekday(date)===Number(rules.off)||!!holiday,leave=(index.leaves.get(employee.id)||[]).find(l=>l.from<=date&&l.to>=date);let status=punches.length?'Present':leave?'Leave':offDay?'Off day':final?'Absent':'Pending';if(!eligible(employee,date))status='Not scheduled';if(isFuture)status='Upcoming';const lateMinutes=first&&minutes(first)>minutes(rules.start)+Number(rules.grace)?minutes(first)-minutes(rules.start):0,earlyMinutes=last?Math.max(0,minutes(rules.end)-minutes(last)):0,overtimeMinutes=last?Math.max(0,minutes(last)-minutes(rules.end)):0,workMinutes=first&&last?Math.max(0,minutes(last)-minutes(first)-Number(rules.breakMinutes||0)):0;return {employee:employee.id,employeeId:employee.employeeId||employee.code,name:employee.name||'',branch:employee.branch||'',department:employee.department||'',designation:employee.designation||'',code:String(employee.code||''),date,status,offDay,holiday:holiday||'',first,last,lateMinutes,earlyMinutes,overtimeMinutes,workMinutes,punchCount:punches.length,missingIn:punches.length>0&&!first,missingOut:!!first&&!last&&final,final,punches,invalidOrder:!!invalidOrder};}
export function buildReport(employees,records,from,to,options={}){const dates=dateRange(from,to),index=makeIndex(records),rules=rulesFor(records);return dates.flatMap(date=>employees.filter(e=>options.includeNotScheduled||eligible(e,date)).map(e=>attendanceRow(e,date,records,{...options,index,rules})));}
export function summarize(rows){const byEmployee=new Map();for(const r of rows){if(!byEmployee.has(r.employee))byEmployee.set(r.employee,{employee:r.employee,name:r.name,employeeId:r.employeeId,branch:r.branch,designation:r.designation||'',code:r.code,days:0,workingDays:0,present:0,absent:0,leave:0,late:0,early:0,missing:0,workMinutes:0,lateMinutes:0,overtimeMinutes:0});const s=byEmployee.get(r.employee);if(!['Upcoming','Not scheduled'].includes(r.status)){s.days++;if(!r.offDay)s.workingDays++}if(r.status==='Present')s.present++;if(r.status==='Absent')s.absent++;if(r.status==='Leave')s.leave++;if(r.lateMinutes)s.late++;if(r.earlyMinutes)s.early++;if(r.missingIn||r.missingOut)s.missing++;s.workMinutes+=r.workMinutes;s.lateMinutes+=r.lateMinutes;s.overtimeMinutes+=r.overtimeMinutes;}return [...byEmployee.values()];}
// Allow longer gaps between ADMS polls without masking explicit disconnects.
export function connectionState(device,records,now=Date.now(),seconds=90){const offlineAfter=device.accessType==='ADMS'?Math.max(seconds,180):seconds;const st=records.find(r=>r.kind==='deviceStatus'&&r.device===device.id),stamp=Date.parse(st?.updated),age=now-stamp;const online=device.active!==false&&st?.online===true&&Number.isFinite(age)&&age>=-10000&&age<=offlineAfter*1000;return {label:device.active===false?'Inactive':online?'Online':Number.isFinite(stamp)?'Offline':'Awaiting connection',online,lastSeen:Number.isFinite(stamp)?stamp:null,status:st||{},supportsPush:online&&Number(st?.protocolVersion)>=2&&Array.isArray(st.capabilities)&&st.capabilities.includes('push_user')};}
export function safeDeviceCode(value){return /^[A-Za-z0-9_-]{1,24}$/.test(String(value||''));}
export function validHost(value){try{const v=String(value||'').trim().toLowerCase();if(!v)return true;const u=new URL('https://'+v);return u.hostname===v&&v.includes('.')&&!u.port&&!u.username&&!u.password&&u.pathname==='/'&&!u.search&&!u.hash}catch{return false}}
export function validIp(value){const s=String(value||'').trim();if(/^\d{1,3}(\.\d{1,3}){3}$/.test(s))return s.split('.').every(n=>Number(n)<=255&&String(Number(n))===n);try{return s.includes(':')&&!s.includes('%')&&new URL('http://['+s+']/').hostname.length>2}catch{return false}}
export const isRoamingDM=e=>!e.deleted&&e.allBranchAttendance===true&&/^(dm|distribution manager)$/i.test(String(e.designation||'').trim());
// Keep reserved identifiers discoverable, including inactive and removed profiles.
export function employeeIdentityConflict(input,employees,id){
 const normalized=v=>String(v||'').trim().toLowerCase(),code=String(input.code||'').trim();
 return employees.find(e=>e.id!==id&&!e.mergedInto&&(normalized(input.employeeId)&&normalized(e.employeeId)===normalized(input.employeeId)||code&&String(e.code||'').trim()===code&&(!e.sourceDevice||!input.sourceDevice?normalized(e.branch)===normalized(input.branch):e.sourceDevice===input.sourceDevice)));
}
export function employeeConflictMessage(e){
 const status=e.deleted?'Resigned':e.active===false?'Inactive':'Active';
 return 'ID already exists: '+String(e.name||'Employee')+' (Device ID '+String(e.code||'—')+', '+String(e.branch||'—')+', '+status+'). '+(e.deleted?'Find the record under Resigned employees and use Restore.':'Find the existing record in All employees and use Edit.');
}
export function filterEmployeeDirectory(employees,{branch='',status='all',search=''}={}){
 const query=String(search).trim().toLowerCase();
 return employees.filter(e=>!e.mergedInto&&(!branch||e.branch===branch)&&(status==='all'||(status==='deleted'?e.deleted===true:!e.deleted&&(status==='active'?e.active!==false:status==='inactive'&&e.active===false)))&&[e.employeeId,e.name,e.code,e.branch,e.department,e.designation,e.employeeNumber,e.personalNumber,e.deviceName,e.email].join(' ').toLowerCase().includes(query)).sort((a,b)=>String(a.code||a.employeeId).localeCompare(String(b.code||b.employeeId),undefined,{numeric:true,sensitivity:'base'})||String(a.name).localeCompare(String(b.name)));
}
// Restore the same directory record without altering historical eligibility or device jobs.
export function employeeRestoration(employee,records,restoredAt,restoredBy){
 if(!employee?.deleted||employee.mergedInto)throw Error('This employee cannot be restored.');
 const conflict=employeeIdentityConflict(employee,records.filter(e=>e.kind==='employee'),employee.id);
 if(conflict)throw Error(employeeConflictMessage(conflict));
 if(records.some(j=>j.kind==='pushjob'&&j.employee===employee.id&&j.action==='delete_user'&&['Queued','Sent'].includes(j.status)))throw Error('Device deletion is pending. Wait for the job to finish before restoring.');
 return {deleted:false,restoredAt,restoredBy,updatedAt:restoredAt};
}
export function validateEmployee(input,employees,id){const d={...input};for(const k of ['employeeId','name','code','branch','employeeNumber','personalNumber','department','designation','email','address','emergencyContact','deviceName'])d[k]=String(d[k]||'').trim();if(!d.employeeId||!d.name||!d.branch||!d.code)throw Error('Employee ID, full name, branch and device user ID are required.');if(!validDate(d.join))throw Error('Choose a valid joining date.');if(!safeDeviceCode(d.code))throw Error('Device user ID must contain 1–24 letters, digits, hyphens or underscores.');if(d.name.length>100||d.employeeId.length>50)throw Error('Employee name or ID is too long.');if(d.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email))throw Error('Enter a valid email address.');const conflict=employeeIdentityConflict(d,employees,id);if(conflict)throw Error(employeeConflictMessage(conflict));d.allBranchAttendance=String(d.allBranchAttendance)==='true';if(d.allBranchAttendance&&!/^(dm|distribution manager)$/i.test(d.designation))throw Error('All-branch attendance is available for DM designation only.');if(employees.some(e=>e.id!==id&&!e.deleted&&String(e.code)===d.code&&(isRoamingDM(e)||isRoamingDM(d))))throw Error('A DM attending all branches needs a unique device user ID across employees.');d.active=String(d.active)!=='false';if(!d.active&&!validDate(d.inactiveFrom))throw Error('Choose the inactive-from date.');return d;}
export function approvedPublicIps(value){const ips=[...new Set(String(value||'').split(/[,;\s]+/).filter(Boolean))];if(ips.length>8||ips.some(ip=>!validIp(ip)))throw Error('Enter up to 8 exact public IP addresses, separated by commas.');return ips;}
export function validateDevice(input,devices,id){const d={...input};for(const k of ['name','model','serial','location','publicIp','address','serverHost'])d[k]=String(d[k]||'').trim();d.approvedPublicIps=approvedPublicIps(d.approvedPublicIps).join(', ');d.serverHost=d.serverHost.toLowerCase();d.shortName=d.name;d.brand='ZKTeco';d.active=String(d.active)!=='false';if(!d.name||!d.location||!d.model)throw Error('Device name, model and branch are required.');if(!['ADMS','Device'].includes(d.accessType))throw Error('Select a connection type.');if(d.accessType==='ADMS'&&!/^[A-Za-z0-9_-]{1,64}$/.test(d.serial))throw Error('Enter the serial number shown on the device.');if(d.publicIp&&!validIp(d.publicIp))throw Error('Enter a valid branch Internet public IP.');if(!validHost(d.serverHost))throw Error('Server address must be a hostname, without protocol or path.');d.port=Number(d.port||4370);d.serverPort=Number(d.serverPort||(d.transport==='HTTP'?80:443));d.transport=d.transport==='HTTP'?'HTTP':'HTTPS';if(![d.port,d.serverPort].every(n=>Number.isInteger(n)&&n>0&&n<=65535))throw Error('Port must be between 1 and 65535.');if(d.accessType==='Device'&&!validIp(d.address))throw Error('Enter the device local IP address.');if(d.serial&&devices.some(v=>v.id!==id&&v.serial===d.serial))throw Error('This serial number is already registered.');return d;}
export function normalizeReceiverHost(value){
 const raw=String(value||'').trim().toLowerCase();if(!raw)throw Error('Enter the ADMS receiver address.');
 let url;try{url=new URL(raw.includes('://')?raw:'https://'+raw)}catch{throw Error('Enter a valid ADMS receiver hostname.');}
 if(url.protocol!=='https:'||url.username||url.password||url.port||url.pathname!=='/'||url.search||url.hash||!validHost(url.hostname))throw Error('Use the receiver hostname or its HTTPS home address, without a path or custom port.');
 if(url.hostname.includes('dms-attendance-login'))throw Error('Use the ADMS receiver address, not the DMS login server.');
 return url.hostname;
}
export function validateRules(input){const d={...DEFAULT_RULES,...input};for(const k of ['grace','off','breakMinutes','heartbeatSeconds'])d[k]=Number(d[k]);if(!validTime(d.start)||!validTime(d.end)||minutes(d.start)>=minutes(d.end))throw Error('This workspace supports same-day shifts. End time must be after start time.');if(!Number.isInteger(d.grace)||d.grace<0||d.grace>180||!Number.isInteger(d.off)||d.off<0||d.off>6||!Number.isInteger(d.breakMinutes)||d.breakMinutes<0||d.breakMinutes>=minutes(d.end)-minutes(d.start)||!Number.isInteger(d.heartbeatSeconds)||d.heartbeatSeconds<30||d.heartbeatSeconds>600)throw Error('Check grace, weekly off, break and heartbeat settings.');if(d.receiverHost)d.receiverHost=normalizeReceiverHost(d.receiverHost);return d;}
export const formatMinutes=n=>Math.floor(Number(n||0)/60)+'h '+String(Number(n||0)%60).padStart(2,'0')+'m';
export const csvCell=v=>'"'+String(v??'').replace(/^([\s]*[=+@-])/,"'$1").replace(/"/g,'""')+'"';
export const makeCsv=rows=>'\ufeff'+rows.map(row=>row.map(csvCell).join(',')).join('\r\n');

export function deviceEmployeeMatches(e,device,code){return String(e.code||'').trim()===String(code).trim()&&(isRoamingDM(e)|| (e.sourceDevice?e.sourceDevice===device.id:String(e.branch||'').trim().toLowerCase()===String(device.location||'').trim().toLowerCase()));}
export function deviceEmployeeImport(records,deviceId,join,branch){
 if(!validDate(join))throw Error('Choose the actual joining date for this batch.');
 const device=records.find(r=>r.kind==='device'&&r.id===deviceId);
 if(!device)throw Error('Select a registered device.');
 const existing=records.filter(r=>r.kind==='employee'),updates={},skipped=[];
 const users=records.filter(r=>r.kind==='deviceUser'&&r.device===deviceId).sort((a,b)=>String(a.code).localeCompare(String(b.code),undefined,{numeric:true}));
 if(!users.length)throw Error('No downloaded users found. Keep the connector running and read device users first.');
 const candidates=[...existing];
 for(const user of users){
  const code=String(user.code??'').trim(),key=existing.some(e=>String(e.code).trim()===code)?'employee_device_'+deviceId+'_'+code:'employee_device_'+code;
  if(candidates.some(e=>deviceEmployeeMatches(e,device,code))){skipped.push(code);continue;}
  if(records.some(r=>r.id===key))throw Error('Employee record ID conflict for device user '+code+'.');
  let employee;try{employee=validateEmployee({employeeId:candidates.some(e=>String(e.employeeId||'').toLowerCase()===code.toLowerCase())?String(device.location||branch).replace(/[^A-Za-z0-9_-]/g,'').slice(0,20)+'-'+code:code,code,name:user.name,branch,join,active:true,sourceDevice:deviceId},candidates);}catch(e){throw Error('Device user '+code+': '+e.message);}
  updates[key]={...employee,kind:'employee',sourceDevice:deviceId,source:'Device import'};
  candidates.push({...employee,id:key});
 }
 return {updates,skipped,total:users.length};
}

// Keep the employee mapping and historical reports when removing a directory entry.
export function employeeDeletion(employee,date,deletedAt,deletedBy){
 if(!employee||employee.deleted)throw Error('Employee has already been deleted.');
 if(!validDate(date))throw Error('Invalid deletion date.');
 const stop=addDays(date,1),inactiveFrom=employee.active===false&&validDate(employee.inactiveFrom)&&employee.inactiveFrom<stop?employee.inactiveFrom:stop;
 return {deleted:true,deletedAt,deletedBy,active:false,inactiveFrom,updatedAt:deletedAt};
}

export function prepareDmMerge(records,input,id){
 const normalized=v=>String(v||'').trim().replace(/\s+/g,' ').toLowerCase();
 if(!id||String(input.allBranchAttendance)!=='true'||!/^(dm|distribution manager)$/i.test(String(input.designation||'').trim()))return {updates:{},ids:[]};
 const duplicates=records.filter(e=>e.kind==='employee'&&e.id!==id&&!e.deleted&&!e.mergedInto&&String(e.code)===String(input.code)&&normalized(e.name)===normalized(input.name));
 const ids=duplicates.map(e=>e.id),updates={},now=new Date().toISOString();
 if(records.some(j=>['pushjob','syncjob'].includes(j.kind)&&ids.includes(j.employee)&&['Queued','Sent'].includes(j.status)))throw Error('Wait for pending device operations before consolidating DM profiles.');
 for(const e of duplicates){const value={...e,mergedInto:id,mergedAt:now,deleted:true,active:false,inactiveFrom:today()};delete value.id;updates[e.id]=value;}
 for(const record of records.filter(v=>['punch','leave'].includes(v.kind)&&ids.includes(v.employee))){const value={...record,employee:id,previousEmployee:record.employee};delete value.id;updates[record.id]=value;}
 return {updates,ids};
}
