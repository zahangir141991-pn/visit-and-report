import * as C from './core.mjs?v=138';
import {workbook} from './excel.mjs?v=107';
const $=id=>document.getElementById(id),E=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const paths={dashboard:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',employees:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M22 21v-2a4 4 0 0 0-3-3.87',reports:'M4 20h16M7 16V9M12 16V4M17 16v-5',leave:'M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14H3V6a2 2 0 0 1 2-2',devices:'M5 3h14v18H5zM9 7h6M9 11h6M10 17h4',activity:'M3 12h4l3-7 4 14 3-7h4',settings:'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 2v3M12 19v3M2 12h3M19 12h3',clock:'M12 8v4l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0',check:'m5 12 4 4L19 6',arrow:'M5 12h14m-5-5 5 5-5 5'};
const icon=name=>'<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="'+(paths[name]||paths.clock)+'"/></svg>';
const menus=[['dashboard','Overview'],['employees','Employees'],['reports','Attendance reports'],['leave','Leave management'],['devices','Devices'],['activity','Sync activity'],['settings','Settings']];
const state={records:[],page:'dashboard',connected:false,received:false,updatedAt:null,identity:null,closed:false,generation:0,dirty:false,pages:{},sizes:{},overviewDate:C.today(),overviewBranch:'',employeeSelected:[],employeeSearch:'',employeeBranch:'',employeeStatus:'all',reportMode:'daily',reportDate:C.today(),reportMonth:C.today().slice(0,7),from:C.today(),to:C.today(),reportView:'detail',reportSearch:'',reportBranch:'',reportEmployee:'',reportStatus:'',deviceSearch:'',activityStatus:'',lastDay:C.today()};
let auth,db,unsubRecords,unsubConnected,dataTimer,renderTimer;
const records=kind=>state.records.filter(r=>r.kind===kind),employees=()=>records('employee').filter(e=>!e.mergedInto),devices=()=>records('device'),rules=()=>C.rulesFor(state.records);
const tag=(text,type='')=>'<span class="tag '+type+'">'+E(text)+'</span>';
const button=(label,action,extra='',cls='secondary small')=>'<button type="button" class="'+cls+'" data-action="'+action+'" '+extra+'>'+label+'</button>';
const stampFormat=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Dhaka',day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit',hour12:false});
const stamp=value=>{const d=new Date(value);return Number.isFinite(+d)?stampFormat.format(d):'—'};
const dateFormat=new Intl.DateTimeFormat('en-GB',{timeZone:'UTC',day:'2-digit',month:'short',year:'numeric'});
const weekdayFormat=new Intl.DateTimeFormat('en-GB',{weekday:'short',timeZone:'UTC'});
const displayDate=value=>C.validDate(value)?dateFormat.format(new Date(value+'T00:00:00Z')):E(value||'—');
const person=(name,subtitle='')=>'<div class="person"><span><strong>'+E(name)+'</strong><small>'+E(subtitle)+'</small></span></div>';
const heading=(label,title,description,actions='')=>'<div class="page-header"><div><span class="eyebrow">'+label+'</span><h1>'+title+'</h1>'+(description?'<p>'+description+'</p>':'')+'</div><div class="toolbar">'+actions+'</div></div>';
const metric=(title,value,detail,style='',symbol='clock')=>'<article class="metric '+style+'"><div class="metric-top"><span>'+title+'</span><span class="metric-icon">'+icon(symbol)+'</span></div><b>'+E(value)+'</b><small>'+E(detail)+'</small></article>';
const options=(values,current,all)=> (all!==undefined?'<option value="">'+all+'</option>':'')+values.map(v=>{const [value,label]=Array.isArray(v)?v:[v,v];return '<option value="'+E(value)+'" '+(String(value)===String(current)?'selected':'')+'>'+E(label)+'</option>'}).join('');
const directoryEmployees=()=>employees().filter(e=>!e.deleted);
const branches=()=>[...new Set(['Singair',...employees().map(e=>e.branch),...devices().map(d=>d.location)].filter(Boolean))].sort();
function branchInput(value=''){return select('Branch','branch',[...new Set([...branches(),value].filter(Boolean))].map(b=>[b,b]),value)}
function table(headers,rows,empty='No records match your selection.'){return '<div class="table-wrap"><table><thead><tr>'+headers.map(h=>'<th scope="col">'+h+'</th>').join('')+'</tr></thead><tbody>'+(rows.length?rows.map(row=>'<tr>'+row.map(cell=>'<td>'+cell+'</td>').join('')+'</tr>').join(''):'<tr><td colspan="'+headers.length+'"><div class="empty"><strong>No records to display</strong>'+empty+'</div></td></tr>')+'</tbody></table></div>'}
function paged(key,headers,rows,empty,renderRow){const size=state.sizes[key]||25,max=Math.max(1,Math.ceil(rows.length/size));state.pages[key]=Math.max(1,Math.min(max,state.pages[key]||1));const page=state.pages[key],start=(page-1)*size;const visible=rows.slice(start,start+size);return table(headers,renderRow?visible.map(renderRow):visible,empty)+'<div class="pagination"><span>Showing '+(rows.length?start+1:0)+'–'+Math.min(start+size,rows.length)+' of '+rows.length+'</span><div class="toolbar"><select data-size="'+key+'" aria-label="Rows per page">'+options([25,50,100],size)+'</select>'+button('←','page','data-key="'+key+'" data-delta="-1" '+(page===1?'disabled':''))+'<span>'+page+' / '+max+'</span>'+button('→','page','data-key="'+key+'" data-delta="1" '+(page===max?'disabled':''))+'</div></div>'}
function attendedDevices(row){return [...new Set(records('punch').filter(p=>p.employee===row.employee&&p.date===row.date&&p.device).map(p=>{const d=devices().find(d=>d.id===p.device);return d?[d.location,d.name].filter(Boolean).join(' · '):p.device}))].join(', ')||'—';}
function reportPunchTime(value){
 const match=/^([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/.exec(String(value??''));
 if(!match)return '—';
 const hour=Number(match[1]);
 return (hour%12||12)+':'+match[2]+(hour<12?' AM':' PM');
}
function attendanceCells(row){const issue=[row.lateMinutes?tag('Late '+row.lateMinutes+'m','amber'):'',row.earlyMinutes?tag('Early '+row.earlyMinutes+'m','amber'):'',row.overtimeMinutes?tag('Late out '+row.overtimeMinutes+'m','blue'):'',row.missingIn?tag('Missing in','red'):'',row.missingOut?tag('Missing out','red'):''].join('');return [displayDate(row.date),person(row.name,row.employeeId+' · '+row.branch),E(row.designation||'—'),E(attendedDevices(row)),reportPunchTime(row.first),reportPunchTime(row.last),row.workMinutes?C.formatMinutes(row.workMinutes):'—',(row.status?tag(row.status,row.status==='Absent'?'red':['Upcoming','Off day','Not scheduled'].includes(row.status)?'neutral':row.status==='Leave'?'blue':''):'—')+(row.holiday?'<small>'+E(row.holiday)+'</small>':''),issue||'—'];}
const attendanceHeaders=['Date','Employee','Designation','Attendance device / branch','Check-in','Check-out','Work duration','Status','Exceptions'];
function overviewRing(title, center, caption, entries) {
    const total=entries.reduce((sum,[,count])=>sum+count,0);
    let offset=0;
    const segments=entries.filter(([,count])=>count>0).map(([,count,color])=>{
        const start=offset;
        offset+=count;
        return `var(--overview-${color}) ${start/total*100}% ${offset/total*100}%`;
    });
    const background=total?`conic-gradient(${segments.join(',')})`:'var(--overview-neutral)';
    return `<section class="panel overview-chart">
        <div class="panel-heading"><h2>${title}</h2></div>
        <div class="overview-chart-body">
            <div class="overview-ring" style="background:${background}" aria-hidden="true"><div><strong>${center}</strong><small>${caption}</small></div></div>
            <dl class="overview-legend">${entries.map(([label,count,color])=>`<div><dt><i class="overview-${color}"></i>${label}</dt><dd>${count}</dd></div>`).join('')}</dl>
        </div>
    </section>`;
}

function renderDashboard(){
    const date=state.overviewDate||C.today();
    const branchEmployees=directoryEmployees().filter(e=>!state.overviewBranch||e.branch===state.overviewBranch);
    const selected=branchEmployees.sort((a,b)=>
        String(a.code||a.employeeId).localeCompare(String(b.code||b.employeeId),undefined,{numeric:true,sensitivity:'base'}));
    const index=C.makeIndex(state.records), r=rules(), now=new Date();
    const rowFor=(employee,day)=>C.attendanceRow(employee,day,state.records,{rules:r,index,now});
    const today=C.today(now), afterNoon=C.timeNow(now)>='12:00';
    const rows=selected.map(e=>attendanceReportRow(rowFor(e,date),today,afterNoon));
    const count=status=>rows.filter(row=>row.status===status).length;
    const present=count('Present'), absent=count('Absent'), onLeave=count('Leave');
    const selectedIds=new Set(selected.map(employee=>employee.id));
    const leaves=records('leave').filter(leave=>selectedIds.has(leave.employee)&&leave.from<=date&&leave.to>=date);
    const leaveEntries=['Approved','Pending','Rejected'].map((status,i)=>
        [status,leaves.filter(leave=>leave.status===status).length,['green','amber','red'][i]]);
    const recent=rows.filter(row=>row.first&&row.status==='Present')
        .sort((a,b)=>b.first.localeCompare(a.first)).slice(0,4);
    const trend=Array.from({length:7},(_,i)=>{
        const day=C.addDays(date,i-6);
        const dayRows=day===date?rows.filter((row,i)=>C.eligible(selected[i],day)):branchEmployees.filter(e=>C.eligible(e,day)).map(e=>rowFor(e,day));
        return {day,present:dayRows.filter(row=>row.status==='Present').length,
            late:dayRows.filter(row=>row.status==='Present'&&row.lateMinutes>0).length};
    });
    const scopedDevices=devices().filter(device=>!state.overviewBranch||device.location===state.overviewBranch);
    const online=scopedDevices.filter(device=>C.connectionState(device,state.records,+now,r.heartbeatSeconds).online).length;
    const peak=Math.max(1,...trend.map(day=>day.present));
    const weekday=weekdayFormat;
    return `<div class="attendance-overview">
        ${heading('','Attendance Overview','',button('View report →','open-report','','ghost')+button('+ Add employee','employee-new','',''))}
        <section class="panel overview-filters"><div class="filters">
            <label>Date<input id="overview-date" type="date" value="${E(date)}"></label>
            <label>Branch<select id="overview-branch">${options(branches(),state.overviewBranch,'All branches')}</select></label>
            ${tag(online+' / '+scopedDevices.length+' devices online','neutral')}
        </div></section>
        <div class="metrics overview-metrics">
            ${metric('Total Employees',selected.length,'','','employees')}
            ${metric('Present',present,'','green','check')}
            ${metric('On Leave',onLeave,'','amber','leave')}
            ${metric('Absent',absent,'','red','employees')}
        </div>
        <div class="overview-grid">
            ${overviewRing('Attendance Breakdown',present,'Present',[
                ['Present',present,'green'],['Absent',absent,'red'],['On Leave',onLeave,'amber'],
                ['Off day',count('Off day'),'neutral'],['Upcoming',count('Upcoming'),'gray']
            ])}
            ${overviewRing('Leave Overview',leaveEntries.reduce((sum,[,value])=>sum+value,0),'Requests',leaveEntries)}
            <section class="panel overview-chart">
                <div class="panel-heading"><h2>Recent Check-ins</h2></div>
                <div class="overview-checkins">${recent.length?recent.map(row=>`<div class="overview-checkin">
                    ${person(row.name,[row.branch,reportPunchTime(row.first)].filter(Boolean).join(' · '))}
                    ${row.lateMinutes?tag('Late','amber'):tag('Present')}
                </div>`).join(''):'<div class="empty">No check-ins for this date and branch.</div>'}</div>
            </section>
            <section class="panel overview-chart">
                <div class="panel-heading"><h2>Attendance Trend</h2><small>Last 7 days</small></div>
                <div class="overview-trend-legend"><span><i class="overview-green"></i>On time</span><span><i class="overview-amber"></i>Late</span></div>
                <ol class="overview-trend">${trend.map(({day,present,late})=>`<li title="${day} · ${present-late} on time · ${late} late">
                    <div class="overview-bar" aria-hidden="true"><div class="overview-bar-track" style="height:${present/peak*100}%">${present?`<i style="height:${late/present*100}%"></i>`:''}</div></div>
                    <span class="overview-sr">${displayDate(day)}, ${present-late} on time, ${late} late</span><small aria-hidden="true">${weekday.format(new Date(day+'T00:00:00Z'))}</small>
                </li>`).join('')}</ol>
            </section>
        </div>
    </div>`;
}
function filteredEmployees(){return C.filterEmployeeDirectory(employees(),{branch:state.employeeBranch,status:state.employeeStatus,search:state.employeeSearch})}
function renderEmployees(){const list=filteredEmployees();return heading('PEOPLE DIRECTORY','Employees','Employee profiles and device user mapping.',button('Remove selected ('+state.employeeSelected.length+')','employee-delete-selected','','danger small')+button('Review Sadar duplicates','employee-cleanup','','ghost')+button('Select page','employee-select-page','','ghost')+button('Import device users','employee-import-device','','ghost')+button('Export Excel','employee-export','','ghost')+button('+ Add employee','employee-new','',''))+'<section class="panel"><div class="panel-heading"><h2>Employee directory</h2>'+tag(list.length+' employees shown','neutral')+'</div><div class="filters"><input type="search" id="employee-search" placeholder="Search name, employee ID, device ID or phone" aria-label="Search employees" value="'+E(state.employeeSearch)+'"><select id="employee-branch" aria-label="Branch">'+options(branches(),state.employeeBranch,'All branches')+'</select><select id="employee-status" aria-label="Employment status">'+options([['all','All employees'],['active','Active employees'],['inactive','Inactive employees'],['deleted','Resigned employees']],state.employeeStatus)+'</select></div>'+paged('employees',['Select','SL','Employee','Employee ID','Department / Role','Contact','Branch','Joined','Device ID','Status',''],list.map((e,i)=>[e.deleted?'—':'<input type="checkbox" data-employee-select="'+E(e.id)+'" aria-label="Select '+E(e.name)+'" '+(state.employeeSelected.includes(e.id)?'checked':'')+'>',i+1,person(e.name,e.email||''),E(e.employeeId),E(e.department||'—')+'<small>'+E(e.designation||'')+'</small>',E(e.employeeNumber||'—')+'<small>'+E(e.personalNumber||'')+'</small>',E(e.branch),displayDate(e.join),'<span class="mono">'+E(e.code)+'</span>',tag(e.deleted?'Resigned':e.active===false?'Inactive':'Active',e.deleted||e.active===false?'neutral':''),'<div class="inline-actions">'+(e.deleted?button('Restore','employee-restore','data-id="'+E(e.id)+'"'):button('Edit','employee-edit','data-id="'+E(e.id)+'"')+button('Delete','employee-delete','data-id="'+E(e.id)+'"','danger small'))+'</div>']))+'</section>'}
function attendanceReportStatus(row,today,afterNoon){
 if(row.date===today&&['Pending','Absent'].includes(row.status))return afterNoon?'Absent':'';
 return row.status;
}
function attendanceReportRow(row,today,afterNoon){
 const status=attendanceReportStatus(row,today,afterNoon);
 if(row.date===today&&!afterNoon)return {...row,status,missingIn:false,missingOut:false};
 return {...row,status};
}
function getReport(){let range;if(state.reportMode==='range')range={from:state.from,to:state.to};else range=C.period(state.reportMode,state.reportMode==='monthly'?state.reportMonth+'-01':state.reportDate);const selected=employees().filter(e=>(!e.deleted||(C.validDate(e.inactiveFrom)&&range.from<e.inactiveFrom))&&(!state.reportBranch||e.branch===state.reportBranch)&&(!state.reportEmployee||e.id===state.reportEmployee)&&[e.name,e.employeeId,e.code,e.branch,e.designation].join(' ').toLowerCase().includes(state.reportSearch.toLowerCase()));const archived=new Set(selected.filter(e=>e.deleted).map(e=>e.id));const now=new Date(),today=C.today(now),afterNoon=C.timeNow(now)>='12:00';let rows=C.buildReport(selected,state.records,range.from,range.to,{now,includeNotScheduled:true}).filter(row=>row.status!=='Not scheduled'||!archived.has(row.employee)).map(row=>attendanceReportRow(row,today,afterNoon));rows=rows.filter(r=>!state.reportStatus||state.reportStatus==='Late'?(!state.reportStatus||r.lateMinutes>0):state.reportStatus==='Early'?r.earlyMinutes>0:state.reportStatus==='Missing'?r.missingIn||r.missingOut:r.status===state.reportStatus);const summary=C.summarize(rows);return {...range,rows,summary,employeeCount:summary.length};}
const reportSummaryHeaders=['Employee','Designation','Working days','Present','Absent','Leave','Late days','Early out','Missing punches','Work duration','Late minutes','Late out'];
const summaryCells=r=>[person(r.name,r.employeeId+' · '+r.branch),E(r.designation||'—'),r.workingDays,r.present,r.absent,r.leave,r.late,r.early,r.missing,C.formatMinutes(r.workMinutes),r.lateMinutes+'m',C.formatMinutes(r.overtimeMinutes)];
function reportControls(){return '<div class="filters"><div class="segmented">'+[['daily','Daily'],['weekly','Weekly'],['monthly','Monthly'],['range','Date range']].map(([value,label])=>button(label,'report-mode','data-value="'+value+'"',state.reportMode===value?'active':'')).join('')+'</div>'+(state.reportMode==='range'?'<input aria-label="Start date" id="report-from" type="date" value="'+state.from+'"><span>to</span><input aria-label="End date" id="report-to" type="date" value="'+state.to+'">':state.reportMode==='monthly'?'<input id="report-month" aria-label="Report month" type="month" value="'+state.reportMonth+'">':'<input id="report-date" aria-label="Report date" type="date" value="'+state.reportDate+'">')+'<span class="spacer"></span><div class="segmented">'+button('Detailed','report-view','data-value="detail"',state.reportView==='detail'?'active':'')+button('Summary','report-view','data-value="summary"',state.reportView==='summary'?'active':'')+'</div></div><div class="filters"><input id="report-search" type="search" aria-label="Search attendance" placeholder="Search employee / ID" value="'+E(state.reportSearch)+'"><select id="report-branch" aria-label="Report branch">'+options(branches(),state.reportBranch,'All branches')+'</select><select id="report-employee" aria-label="Report employee">'+options(directoryEmployees().map(e=>[e.id,e.name]),state.reportEmployee,'All employees')+'</select><select id="report-status" aria-label="Attendance status">'+options(['Present','Absent','Leave','Off day','Upcoming','Late','Early','Missing'],state.reportStatus,'All statuses')+'</select></div>'}
function renderReports(){const head=heading('ATTENDANCE INTELLIGENCE','Attendance reports','Check-in, check-out, late arrivals and exceptions.',button('Print / PDF','report-print','','ghost')+button('Export Excel','report-export','',''));let data;try{data=getReport()}catch(e){return head+'<section class="panel">'+reportControls()+'<div class="panel-content"><p class="notice error">'+E(e.message)+'</p></div></section>'}const present=data.rows.filter(r=>r.status==='Present').length;return head+'<section class="panel"><div class="panel-heading"><div><h2>'+displayDate(data.from)+(data.from!==data.to?' — '+displayDate(data.to):'')+'</h2><small>Asia/Dhaka · Work duration is the first-in to last-out span less configured break.</small></div>'+tag(state.reportView==='summary'?'Employee summary':'Daily detail','neutral')+'</div>'+reportControls()+'<div class="summary-line"><span>Total Employees <b>'+data.employeeCount+'</b></span><span>'+(data.from===data.to?'Present':'Present days')+' <b>'+present+'</b></span><span>'+(data.from===data.to?'Absent':'Absent days')+' <b>'+data.rows.filter(r=>r.status==='Absent').length+'</b></span><span>Late arrivals <b>'+data.rows.filter(r=>r.lateMinutes).length+'</b></span><span>Early departures <b>'+data.rows.filter(r=>r.earlyMinutes).length+'</b></span><span>Missing punches <b>'+data.rows.filter(r=>r.missingIn||r.missingOut).length+'</b></span></div>'+paged('reports',state.reportView==='summary'?reportSummaryHeaders:attendanceHeaders,state.reportView==='summary'?data.summary:data.rows,undefined,state.reportView==='summary'?summaryCells:attendanceCells)+'</section>'}
function renderLeave(){return heading('TIME OFF','Leave management','Review requests and approved leave dates.',button('+ Add leave request','leave-new','',''))+'<section class="panel"><div class="panel-heading"><h2>Leave requests</h2>'+tag(records('leave').filter(l=>l.status==='Pending').length+' pending','amber')+'</div>'+paged('leave',['Employee','From','To','Reason','Status',''],records('leave').sort((a,b)=>String(b.from).localeCompare(String(a.from))).map(l=>[person(employees().find(e=>e.id===l.employee)?.name||'Unknown employee'),displayDate(l.from),displayDate(l.to),E(l.reason||'—'),tag(l.status||'Pending',l.status==='Approved'?'':l.status==='Rejected'?'red':'amber'),l.status==='Pending'?'<div class="inline-actions">'+button('Approve','leave-status','data-id="'+E(l.id)+'" data-status="Approved"')+button('Reject','leave-status','data-id="'+E(l.id)+'" data-status="Rejected"','danger small')+'</div>':'—']))+'</section>'}
function deviceBadge(d){const c=C.connectionState(d,state.records,Date.now(),rules().heartbeatSeconds);return tag(c.label,c.online?'':d.active===false?'neutral':'amber')+'<small>'+(c.lastSeen?stamp(c.lastSeen):'No heartbeat received')+'</small>'}
function renderDevices(){const list=devices().filter(d=>[d.name,d.serial,d.location,d.model].join(' ').toLowerCase().includes(state.deviceSearch.toLowerCase()));const receiver=rules().receiverHost||devices().find(d=>d.serverHost)?.serverHost;return heading('DEVICE MANAGEMENT','Connected devices','Receive attendance and manage enrolled users.',button('+ Add device','device-new','',''))+'<section class="panel"><div class="server-bar">'+icon('devices')+'<span>ADMS receiver</span><strong>'+E(receiver||'Not configured')+'</strong>'+button('Configure','receiver-configure')+'</div><div class="filters"><input id="device-search" type="search" aria-label="Search devices" placeholder="Device name, serial or branch" value="'+E(state.deviceSearch)+'"><span class="spacer"></span>'+tag(devices().filter(d=>C.connectionState(d,state.records).online).length+' online','neutral')+'</div>'+paged('devices',['Device','Branch','Connection','Serial / Local IP','Status / Last seen','Last data received','Users',''],list.map(d=>{const c=C.connectionState(d,state.records,Date.now(),rules().heartbeatSeconds);const inventory=records('deviceUser').filter(r=>r.device===d.id);return ['<div class="device-name"><span class="device-logo">'+icon('devices')+'</span><span><strong>'+E(d.name)+'</strong><small>'+E(d.model)+'</small></span></div>',E(d.location),tag(d.accessType==='ADMS'?'ADMS / Cloud':'Local connector','blue'),'<span class="mono">'+E(d.accessType==='ADMS'?d.serial:d.address+':'+(d.port||4370))+'</span>',deviceBadge(d),stamp(c.status.lastDataAt),c.status.userCount??(inventory.length||'—'),'<div class="inline-actions">'+button('Setup','device-setup','data-id="'+E(d.id)+'"')+button('Edit','device-edit','data-id="'+E(d.id)+'"')+button('Sync','device-sync','data-id="'+E(d.id)+'" '+(!c.online||Number(c.status.protocolVersion)<2?'disabled title="An online receiver v2 or local connector is required"':''))+button('Push users','device-push','data-id="'+E(d.id)+'" '+(!c.supportsPush?'disabled title="Requires a confirmed online receiver v2 or local connector"':''))+'</div>'+(c.online&&Number(c.status.protocolVersion)<2?'<small>Receiver upgrade required for commands</small>':'')]}))+'</section>'}
function renderActivity(){const all=state.records.filter(r=>['pushjob','syncjob'].includes(r.kind)),list=all.filter(j=>!state.activityStatus||j.status===state.activityStatus).sort((a,b)=>String(b.created).localeCompare(String(a.created)));return heading('LIVE OPERATIONS','Sync activity','Delivery and device acknowledgements in one place.',button('Devices →','open-devices','','ghost'))+'<div class="metrics">'+metric('Waiting',all.filter(j=>j.status==='Queued').length,'Queued for the next device poll','','clock')+metric('Delivered',all.filter(j=>j.status==='Sent').length,'Awaiting device acknowledgement','amber','arrow')+metric('Confirmed',all.filter(j=>['Synced','Acknowledged'].includes(j.status)).length,'Confirmed by the device','green','check')+metric('Failed',all.filter(j=>j.status==='Failed').length,'Check the returned device response','red','activity')+'</div><section class="panel"><div class="filters"><select id="activity-status" aria-label="Sync status">'+options(['Queued','Sent','Synced','Acknowledged','Failed'],state.activityStatus,'All statuses')+'</select></div>'+paged('activity',['Requested','Device','Operation','Employee / User ID','Status','Device response','Confirmed'],list.map(j=>[stamp(j.created),E(devices().find(d=>d.id===j.device)?.name||'Unknown device'),E(j.kind==='pushjob'?(j.action==='delete_user'?'Delete device user':'Push user'):j.action==='inspect_users'?'Read device users':'Download attendance'),E(j.name||'—')+'<small>'+E(j.code||'')+'</small>',tag(j.status||'Queued',j.status==='Failed'?'red':['Sent','Queued'].includes(j.status)?'amber':''),E(j.error||j.resultMessage||(j.returnCode!==undefined?'Return '+j.returnCode:'—')),stamp(j.completedAt)]))+'</section>'}
function input(label,name,value='',type='text',required=false,help=''){return '<label>'+label+'<input name="'+name+'" type="'+type+'" value="'+E(value)+'" '+(required?'required':'')+'>'+(help?'<small>'+help+'</small>':'')+'</label>'}
const select=(label,name,values,value,all)=>'<label>'+label+'<select name="'+name+'">'+options(values,value,all)+'</select></label>';
const formHeading=label=>'<div class="form-heading">'+label+'</div>';
const actions=label=>'<div class="form-actions">'+button('Cancel','dialog-close','','secondary')+'<button type="submit">'+label+'</button></div>';
function renderSettings(){const r=rules();return heading('WORKSPACE PREFERENCES','Attendance settings','Shift rules, receiver address and company holidays.')+'<section class="panel"><div class="panel-heading"><h2>Shift & connection settings</h2>'+tag('Asia/Dhaka','neutral')+'</div><div class="panel-content"><form class="form-grid" data-form="settings">'+formHeading('Working schedule')+input('Shift start','start',r.start,'time',true)+input('Shift end','end',r.end,'time',true)+input('Arrival grace (minutes)','grace',r.grace,'number',true)+input('Unpaid break (minutes)','breakMinutes',r.breakMinutes,'number',true)+select('Weekly off day','off',['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'].map((v,i)=>[i,v]),r.off)+input('Device offline after (seconds)','heartbeatSeconds',r.heartbeatSeconds,'number',true,'ADMS devices allow at least 180 seconds between check-ins.')+formHeading('Device server')+input('ADMS receiver hostname','receiverHost',r.receiverHost||'','text',false,'Hostname only; use the device receiver, not the login service.')+'<div class="wide hint">Grace applies to late-arrival classification. After grace, lateness is counted from shift start. This workspace supports same-day shifts.</div>'+actions('Save settings')+'</form></div></section><section class="panel"><div class="panel-heading"><h2>Company holidays</h2>'+button('+ Add holiday','holiday-new')+'</div>'+table(['Date','Holiday'],records('holiday').sort((a,b)=>a.date.localeCompare(b.date)).map(h=>[displayDate(h.date),E(h.name)]),'No company holidays added.')+'</section>'}
function render(){if(!state.received||state.closed)return;try{$('navigation').innerHTML=menus.map(([id,label])=>'<button type="button" data-nav="'+id+'" class="'+(state.page===id?'active':'')+'">'+icon(id)+'<span>'+label+'</span></button>').join('');$('breadcrumb').textContent=menus.find(m=>m[0]===state.page)?.[1]||'Attendance';$('app').dataset.attendancePage=state.page;const pages={dashboard:renderDashboard,employees:renderEmployees,reports:renderReports,leave:renderLeave,devices:renderDevices,activity:renderActivity,settings:renderSettings};$('app').innerHTML=pages[state.page]();state.dirty=false;window.attendanceBoot.phase('ready');updateStatus();}catch(e){window.attendanceBoot.fail('Some attendance records could not be displayed. Please try again.');console.error('Attendance render failed',e?.message)}}
function canDraw(){return !$('dialog').open&&!document.activeElement?.matches?.('input,select,textarea')}
function scheduleRender(){state.dirty=true;clearTimeout(renderTimer);renderTimer=setTimeout(()=>{if(canDraw())render()},120)}
function updateStatus(){const c=$('connection');c.className='connection '+(state.connected&&state.received?'live':'offline');c.replaceChildren();const dot=document.createElement('i');c.append(dot,document.createTextNode(state.connected&&state.received?'Live · '+(state.updatedAt?stamp(state.updatedAt):'Connected'):state.received?'Reconnecting':'Connecting'));$('clock').textContent=stampFormat.format(new Date());$('admin-avatar').textContent=(state.identity?.role||'Admin').slice(0,1)}
function notify(message,error=false){const n=document.createElement('div');n.className='toast'+(error?' error':'');n.textContent=message;$('toasts').append(n);setTimeout(()=>n.remove(),6000)}
function openDialog(title,body,eyebrow='WORKFORCE MANAGEMENT'){clearTimeout(renderTimer);$('dialog-title').textContent=title;$('dialog-eyebrow').textContent=eyebrow;$('dialog-body').innerHTML=body;$('dialog-error').textContent='';$('dialog').showModal()}
function closeDialog(){const d=$('dialog');if(d.open)d.close();if(state.dirty)scheduleRender()}
function employeeDialog(id,prefill={}){const e=employees().find(v=>v.id===id)||prefill;if(e.deleted)throw Error('Restore this resigned employee before editing.');openDialog(e.id?'Edit employee':'Add employee','<form data-form="employee" data-id="'+E(e.id||'')+'" class="form-grid">'+formHeading('Employee information')+input('Employee ID','employeeId',e.employeeId||'','text',true)+input('Full name','name',e.name||'','text',true)+branchInput(e.branch||'')+input('Joining date','join',e.join||C.today(),'date',true)+input('Department','department',e.department||'')+input('Designation','designation',e.designation||'')+select('Attendance access','allBranchAttendance',[[false,'Home branch only'],[true,'All branches — consolidate profiles (DM only)']],e.allBranchAttendance===true)+ '<p class="notice wide">For DM access, use designation DM and the same unique user ID on every device. Saving All branches combines profiles with the same name and user ID, including saved attendance. Face/fingerprint must be enrolled on each machine.</p>'+formHeading('Contact information')+input('Employee mobile','employeeNumber',e.employeeNumber||'','tel')+input('Personal mobile','personalNumber',e.personalNumber||'','tel')+input('Email','email',e.email||'','email')+input('Emergency contact','emergencyContact',e.emergencyContact||'','tel')+input('Address','address',e.address||'')+select('Status','active',[[true,'Active'],[false,'Inactive']],e.active!==false)+input('Inactive from','inactiveFrom',e.inactiveFrom||C.today(),'date')+formHeading('Machine mapping')+input('Device user ID','code',e.code||'','text',true,'Must match the employee’s ID on the machine.')+input('Device display name (optional)','deviceName',e.deviceName||'','text',false,'Use a short name supported by your machine.')+actions(e.id?'Save changes':'Save employee')+'</form>')}
function deviceImportDialog(deviceId){
 const available=devices();
 if(!available.length){notify('Add a device in Devices before importing users.',true);return;}
 const selected=available.find(d=>d.id===deviceId)||available[0];
 openDialog('Import device users','<form data-form="device-employees" class="form-grid">'+select('Device','device',available.map(d=>[d.id,d.name+' · '+(d.location||'No branch')]),selected.id)+branchInput(selected.location||'')+input('Joining date for this batch','join','','date',true,'Enter the joining date for these employees. Correct individual dates in Edit after import if needed.')+'<div class="wide hint">Import all unmapped downloaded users as employees. Employee ID uses the machine user ID. Existing employees and their profile details remain unchanged. Review contact details after import.</div><div class="wide" id="device-import-preview"></div>'+actions('Import users to Employees')+'</form>','EMPLOYEE IMPORT');
 updateDeviceImportPreview();
}
function updateDeviceImportPreview(){
 const f=$('dialog-body').querySelector('[data-form="device-employees"]');if(!f)return;
 const users=records('deviceUser').filter(u=>u.device===f.elements.device.value),mapped=users.filter(u=>employees().some(e=>C.deviceEmployeeMatches(e,devices().find(d=>d.id===f.elements.device.value)||{},u.code)));
 const device=devices().find(d=>d.id===f.elements.device.value),submit=f.querySelector('button[type=submit]');if(submit)submit.disabled=!users.length;
 if(!users.length){const ready=device&&C.connectionState(device,state.records).supportsPush;$('device-import-preview').innerHTML='<div class="notice">No users downloaded from '+E(device?.name||'this device')+' yet. '+(ready?'Use Read device users, then reopen this import window.':'Open device Setup to check the connection. Online receiver v2 with user commands is required for ADMS downloads.')+'</div>'+button('Open device setup','device-setup','data-id="'+E(device?.id||'')+'"')+(ready?button('Read device users','device-users','data-id="'+E(device.id)+'"'):'');return;}
 $('device-import-preview').innerHTML='<p>'+users.length+' downloaded · '+(users.length-mapped.length)+' new · '+mapped.length+' already registered</p>'+table(['Device user ID','Name','Import status'],users.map(u=>[E(u.code),E(u.name||'Missing name'),mapped.includes(u)?tag('Already registered','neutral'):tag('New employee','blue')]));
}
async function importDeviceEmployees(data){
 const plan=C.deviceEmployeeImport(state.records,data.device,data.join,data.branch);
 const updatedAt=new Date().toISOString();for(const value of Object.values(plan.updates)){value.updatedAt=updatedAt;value.importedBy=auth.currentUser.uid;}
 const added=Object.keys(plan.updates).length;if(added)await commit(plan.updates);
 return {added,skipped:plan.skipped.length};
}
function receiverConfigureDialog(){
 openDialog('Configure ADMS receiver','<form data-form="receiver" class="form-grid">'+input('ADMS receiver address','receiverHost',rules().receiverHost||'','text',true,'Enter the hostname or paste the HTTPS home address.')+'<div class="wide hint">This saves the server address only. Shift and attendance settings stay unchanged.</div>'+actions('Save receiver')+'</form>','DEVICE CONNECTION');
}
async function saveReceiver(input){
 const host=C.normalizeReceiverHost(input.receiverHost),updatedAt=new Date().toISOString();
 await commit({'settings/receiverHost':host,'settings/kind':'settings','settings/updatedAt':updatedAt});
 const existing=state.records.find(r=>r.id==='settings');
 if(existing)Object.assign(existing,{receiverHost:host,kind:'settings',updatedAt});
 else state.records.push({id:'settings',kind:'settings',receiverHost:host,updatedAt});
 return host;
}
function deviceDialog(id){const d=devices().find(v=>v.id===id)||{};openDialog(d.id?'Edit device':'Add device','<form data-form="device" data-id="'+E(d.id||'')+'" class="form-grid">'+input('Device name','name',d.name||'','text',true)+input('Branch / location','location',d.location||'','text',true)+select('Model','model',['ZKTeco MB20-VL','ZKTeco K60','ZKTeco MB20','Other'],d.model||'ZKTeco MB20-VL')+select('Connection type','accessType',[['ADMS','ADMS / Cloud'],['Device','Local TCP/IP connector']],d.accessType||'ADMS')+'<div class="form-grid wide" id="adms-fields">'+input('Device serial number','serial',d.serial||'','text',true)+'</div><div class="form-grid wide" id="local-fields" hidden>'+input('Device local IP','address',d.address||'','text',false)+input('TCP port','port',d.port||4370,'number',false)+'</div><details class="advanced"><summary>Advanced settings</summary><div class="form-grid">'+input('Receiver hostname','serverHost',d.serverHost||rules().receiverHost||'')+select('Server protocol','transport',['HTTPS','HTTP'],d.transport||'HTTPS')+input('Server port','serverPort',d.serverPort||(d.transport==='HTTP'?80:443),'number')+select('Device status','active',[[true,'Active'],[false,'Inactive']],d.active!==false)+'</div></details>'+actions('Save device')+'</form>','ZKTECO DEVICE');updateDeviceFields()}
function updateDeviceFields(){const f=$('dialog-body').querySelector('[data-form=device]');if(!f)return;const adms=f.elements.accessType.value==='ADMS';for(const [id,visible]of [['adms-fields',adms],['local-fields',!adms]]){$(id).hidden=!visible;$(id).querySelectorAll('input').forEach(n=>n.disabled=!visible)}f.elements.address.required=!adms;f.elements.port.required=!adms;f.elements.serial.required=adms}
function setupDialog(id){const d=devices().find(d=>d.id===id);if(!d)return;const adms=d.accessType==='ADMS',host=d.serverHost||rules().receiverHost||'',values=adms?[['Server address',host||'Not configured'],['Port',d.serverPort||(d.transport==='HTTP'?80:443)],['HTTPS',d.transport==='HTTP'?'Off':'On'],['Domain name','On'],['Serial number',d.serial],['Last accepted public IP',C.connectionState(d,state.records).status.lastPublicIp||'—'],['Time zone','UTC+06:00']]:[['Connection','Local connector'],['Device ID',d.id],['Local IP',d.address],['Port',d.port||4370]];openDialog(d.name+' · Setup','<div class="setup-values">'+values.map(([k,v])=>'<div><small>'+E(k)+'</small>'+E(v)+'</div>').join('')+'</div><ol class="setup-steps">'+(adms?'<li>Connect the machine to Internet through Ethernet or Wi-Fi.</li><li>Open COMM → Cloud Server / ADMS settings. Enter the server address and port shown above. Do not include https:// or a path in the address.</li><li>The device firmware must support the selected HTTP/HTTPS protocol. Use the local connector if ADMS is unavailable.</li><li>Match the registered serial number. Public IP changes do not require configuration. The first accepted heartbeat changes the status to Online.</li>':'<li>Run the local connector on a computer connected to the same LAN as the device.</li><li>Use the device ID, local IP and port shown above. Configure the machine communication key privately on that computer.</li><li>Keep the connector computer and its Internet connection running.</li>')+'<li>Match each employee’s device user ID, then record a test punch.</li></ol><div class="toolbar">'+button('Copy settings','copy-setup','data-id="'+E(id)+'"','','')+button('Import to Employees','employee-import-device','data-id="'+E(id)+'"')+button('Read device users','device-users','data-id="'+E(id)+'" '+(!C.connectionState(d,state.records).supportsPush?'disabled':''))+(adms?'':button('Connector config','connector-config','data-id="'+E(id)+'"'))+'</div>'+(records('deviceUser').some(u=>u.device===id)?'<div class="subtle-divider"></div><h3>Device users</h3>'+table(['User ID','Device name','Employee mapping'],records('deviceUser').filter(u=>u.device===id).slice(0,50).map(u=>['<span class="mono">'+E(u.code)+'</span>',E(u.name),employees().some(e=>C.deviceEmployeeMatches(e,d,u.code))?tag('Mapped'):button('Create employee','employee-from-device','data-id="'+E(u.id)+'"')])):'') ,'DEVICE CONNECTION')}
function manualDialog(){openDialog('Manual attendance','<form data-form="punch" class="form-grid">'+select('Employee','employee',employees().map(e=>[e.id,e.name]),'', 'Select employee')+input('Date','date',C.today(),'date',true)+input('Time','time',C.timeNow(),'time',true)+select('Punch type','direction',[['in','Check-in'],['out','Check-out']],'in')+actions('Save attendance')+'</form>')}
function leaveDialog(){openDialog('New leave request','<form data-form="leave" class="form-grid">'+select('Employee','employee',employees().map(e=>[e.id,e.name]),'','Select employee')+input('From','from',C.today(),'date',true)+input('To','to',C.today(),'date',true)+'<label class="wide">Reason<textarea name="reason" required maxlength="500"></textarea></label>'+actions('Submit request')+'</form>')}
function pushDialog(id){const d=devices().find(d=>d.id===id);if(!d)return;if(!C.connectionState(d,state.records,Date.now(),rules().heartbeatSeconds).supportsPush){notify('An online receiver v2 or local connector is required.',true);return}const candidates=employees().filter(e=>!e.deleted&&e.active!==false).sort((a,b)=>String(a.name).localeCompare(String(b.name)));openDialog('Push users · '+d.name,'<form data-form="push" data-device="'+E(d.id)+'"><p class="hint">Sends device user IDs and display names. Fingerprints and face templates remain on the machine.</p><div class="selection-tools"><span>Select employees</span><button type="button" class="secondary small" data-action="select-users">Select all</button></div><div class="check-list">'+candidates.map(e=>'<label><input type="checkbox" name="employees" value="'+E(e.id)+'"><span>'+E(e.name)+'</span><small>'+E(e.code)+' · '+E(e.branch)+'</small></label>').join('')+'</div>'+actions('Queue user push')+'</form>','DEVICE USER SYNC')}
async function saveAttendanceViaRest(updates, current){
 const parent=window.parent;
 const base=parent.firebase.app().options.databaseURL;
 const endpoint=new URL('attendance/records.json',base.replace(/\/$/,'')+'/');
 const controller=new AbortController();
 const timeout=setTimeout(()=>controller.abort(),12000);
 let url;
 try{
  url=await withTimeout(parent.authenticatedDatabaseUrl(endpoint.href),10000,'Attendance sign-in could not be checked. Try again.');
  if(!current())throw Error('Your session has ended. Reopen Attendance from DMS.');
  const response=await fetch(url,{
   method:'PATCH',headers:{'Content-Type':'application/json'},
   credentials:'omit',body:JSON.stringify(updates),signal:controller.signal
  });
  if(response.status===401||response.status===403)throw Error('Attendance save permission was denied. Sign in again and retry.');
  if(!response.ok)throw Error('Attendance server rejected the save ('+response.status+').');
 }catch(error){
  if(error.name==='AbortError'||error instanceof TypeError)throw Error('Attendance server did not confirm the save. Check the record before submitting again.');
  throw error;
 }finally{clearTimeout(timeout)}
 if(!current()||state.connected)return;
 const updatedAt=state.updatedAt;
 void (async()=>{
  const refresh=new AbortController();
  const timer=setTimeout(()=>refresh.abort(),12000);
  try{
   const response=await fetch(url,{cache:'no-store',credentials:'omit',signal:refresh.signal});
   if(!response.ok)return;
   const records=await response.json();
   if(current()&&!state.connected&&state.updatedAt===updatedAt){
    state.records=C.cleanRecords(records);state.updatedAt=Date.now();scheduleRender();
   }
  }catch(error){console.warn('Attendance refresh after save failed:',error.message)}
  finally{clearTimeout(timer)}
 })();
}
async function commit(updates){
 const account=auth?.currentUser;
 if(!account||state.closed)throw Error('Your session has ended. Reopen Attendance from DMS.');
 if(navigator.onLine===false)throw Error('Your browser has no internet connection. Reconnect before saving.');
 const generation=state.generation;
 const current=()=>!state.closed&&generation===state.generation&&auth.currentUser===account;
 const timer=setTimeout(()=>notify('Awaiting server confirmation. Keep this form open; do not submit it again.'),12000);
 try{
  // Decide before sending so the same edit is never sent by both transports.
  if(state.connected)await db.ref('attendance/records').update(updates);
  else await saveAttendanceViaRest(updates,current);
  if(!current())throw Error('The session ended before confirmation. Reopen Attendance to verify.');
 }finally{clearTimeout(timer)}
}
async function saveRecord(kind,data,id){if(id&&/[.#$\[\]\/]/.test(id))throw Error('Invalid record ID.');let value={...data},merge={updates:{},ids:[]};if(kind==='employee'){const existing=employees().find(e=>e.id===id);if(existing?.deleted)throw Error('Restore this resigned employee before editing.');const input={...existing,...data};merge=C.prepareDmMerge(state.records,input,id);value=C.validateEmployee(input,employees().filter(e=>!merge.ids.includes(e.id)),id);}else if(kind==='device')value=C.validateDevice(data,devices(),id);else if(kind==='settings')value=C.validateRules(data);else if(kind==='punch'){if(!employees().some(e=>e.id===data.employee)||!C.validDate(data.date)||!C.validTime(data.time)||!['in','out'].includes(data.direction))throw Error('Select a valid employee, date, time and punch type.');if(records('punch').some(p=>p.employee===data.employee&&p.date===data.date&&p.time===data.time&&C.punchDirection(p)===data.direction))throw Error('This attendance punch already exists.');value.source='Manual';}else if(kind==='leave'){if(!employees().some(e=>e.id===data.employee)||!C.validDate(data.from)||!C.validDate(data.to)||data.from>data.to||!data.reason)throw Error('Select a valid employee, leave dates and reason.');if(!id)value.status='Pending';}else if(kind==='holiday'){if(!C.validDate(data.date)||!data.name?.trim())throw Error('Enter a holiday name and valid date.');}else throw Error('Unsupported record type.');const key=kind==='settings'?'settings':kind==='holiday'?'holiday_'+data.date:kind==='punch'?'p_'+data.employee+'_'+data.date+'_'+data.time.replaceAll(':','')+'_'+data.direction:id||crypto.randomUUID();value={...(id?state.records.find(r=>r.id===id):{}),...value,kind,updatedAt:new Date().toISOString()};delete value.id;await commit({...merge.updates,[key]:value});return key;}
async function queueOperation(device,action,employeeIds=[]){const d=devices().find(v=>v.id===device),connection=d&&C.connectionState(d,state.records,Date.now(),rules().heartbeatSeconds);if(!d||!connection.online||Number(connection.status.protocolVersion)<2)throw Error('Connect the upgraded device receiver first.');if(!['upsert_user','pull_attendance','inspect_users'].includes(action))throw Error('Unsupported device operation.');if(action==='upsert_user'&&!connection.supportsPush)throw Error('User push is not supported by this connection.');const updates={},created=new Date().toISOString();if(action==='upsert_user'){if(!employeeIds.length||employeeIds.length>100)throw Error('Select between 1 and 100 employees per batch.');for(const id of new Set(employeeIds)){const e=employees().find(e=>e.id===id);if(!e||e.deleted||!C.safeDeviceCode(e.code))throw Error('An employee has an invalid device user ID.');if(state.records.some(j=>j.kind==='pushjob'&&j.device===device&&j.employee===id&&['Queued','Sent'].includes(j.status)))throw Error(e.name+' already has a pending push.');updates[crypto.randomUUID()]={kind:'pushjob',action,device,employee:id,code:String(e.code),name:e.deviceName||e.name,status:'Queued',created,requestedBy:auth.currentUser.uid};}}else{if(state.records.some(j=>j.kind==='syncjob'&&j.device===device&&j.action===action&&['Queued','Sent'].includes(j.status)))throw Error('This device already has a pending request.');updates[crypto.randomUUID()]={kind:'syncjob',action,device,status:'Queued',created,requestedBy:auth.currentUser.uid};}await commit(updates);}
function download(name,content,type='text/csv;charset=utf-8'){const url=URL.createObjectURL(new Blob([content],{type})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1500)}
function reportExportData(data=getReport()){
 const summary=state.reportView==='summary';
 return {headers:summary?['Employee ID','Name','Designation','Branch','Working days','Present','Absent','Leave','Late days','Early out days','Missing punches','Work minutes','Late minutes','Late checkout minutes']:['Date','Employee ID','Name','Designation','Branch','Attendance device / branch','Device user ID','Check-in','Check-out','Work minutes','Status','Late minutes','Early checkout minutes','Late checkout minutes','Missing in','Missing out'],
 rows:summary?data.summary.map(r=>[r.employeeId,r.name,r.designation||'—',r.branch,r.workingDays,r.present,r.absent,r.leave,r.late,r.early,r.missing,r.workMinutes,r.lateMinutes,r.overtimeMinutes]):data.rows.map(r=>[r.date,r.employeeId,r.name,r.designation||'—',r.branch,attendedDevices(r),r.code,reportPunchTime(r.first),reportPunchTime(r.last),r.workMinutes,r.status,r.lateMinutes,r.earlyMinutes,r.overtimeMinutes,r.missingIn?'Yes':'No',r.missingOut?'Yes':'No']),
 tones:summary?data.summary.map(r=>r.absent?'red':r.late||r.early||r.missing?'amber':'green'):data.rows.map(r=>r.status==='Absent'?'red':r.lateMinutes||r.earlyMinutes||r.missingIn||r.missingOut?'amber':r.status==='Present'?'green':r.status==='Leave'?'blue':'neutral')};
}
function exportReport(){const data=getReport(),out=reportExportData(data);download('attendance-'+data.from+'-'+data.to+'.xlsx',workbook({title:'M/S. Mostafa · Attendance report',subtitle:data.from+' — '+data.to+' | '+(state.reportView==='summary'?'Employee summary':'Daily detail')+' | Asia/Dhaka',...out}),'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');notify('All '+out.rows.length+' filtered rows exported to Excel.');}
function exportEmployees(){const list=directoryEmployees();download('employees.xlsx',workbook({title:'M/S. Mostafa · Employee directory',subtitle:'Generated '+C.today()+' | '+list.length+' employees',headers:['Employee ID','Name','Designation','Branch','Department','Joining date','Device user ID','Employee mobile','Personal mobile','Email','Status'],rows:list.map(e=>[e.employeeId,e.name,e.designation||'—',e.branch,e.department,e.join,e.code,e.employeeNumber,e.personalNumber,e.email,e.active===false?'Inactive':'Active']),tones:list.map(e=>e.active===false?'neutral':'green')}),'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');notify('Employee directory exported to Excel.');}
function printReport(){const data=getReport(),summary=state.reportView==='summary',present=data.rows.filter(r=>r.status==='Present').length,absent=data.rows.filter(r=>r.status==='Absent').length,late=data.rows.filter(r=>r.lateMinutes).length;const content=table(summary?reportSummaryHeaders:attendanceHeaders,summary?data.summary.map(summaryCells):data.rows.map(attendanceCells));$('print-area').innerHTML='<header class="print-heading"><div><span class="print-brand">M/S. MOSTAFA</span><h1>Attendance report</h1><p>'+displayDate(data.from)+(data.from!==data.to?' — '+displayDate(data.to):'')+' · '+(summary?'Employee summary':'Daily detail')+'</p></div><div class="print-meta">DMS Workforce<br>Generated '+E(stamp(new Date()))+'<br>Asia/Dhaka</div></header><div class="print-summary"><span>Employees <b>'+data.employeeCount+'</b></span><span>Present <b>'+present+'</b></span><span>Absent <b>'+absent+'</b></span><span>Late <b>'+late+'</b></span><span>Rows <b>'+ (summary?data.summary.length:data.rows.length)+'</b></span></div><p class="print-filter">'+E([state.reportBranch||'All branches',state.reportEmployee?employees().find(e=>e.id===state.reportEmployee)?.name:'All employees',state.reportStatus||'All statuses',state.reportSearch?'Search: '+state.reportSearch:''].filter(Boolean).join(' · '))+'</p>'+content+'<div class="print-signatures"><span>Prepared by</span><span>Checked by</span><span>Approved by</span></div><footer class="print-footer">Copyright © 2026 Zahangir Kabir. All rights reserved.</footer>';window.print();}
function employeeDevice(e){const exact=devices().find(d=>d.id===e.sourceDevice);if(exact)return exact;const matches=devices().filter(d=>String(d.location||'').trim().toLowerCase()===String(e.branch||'').trim().toLowerCase());return matches.length===1?matches[0]:null;}
function duplicateSadarEmployees(){const normalize=v=>String(v||'').toLowerCase().replace(/[^a-z0-9]/g,'');return employees().filter(e=>!e.deleted&&/sadar|manikganj/i.test(e.branch||'')&&employees().some(other=>!other.deleted&&other.id!==e.id&&/^singair$/i.test(other.branch||'')&&String(e.code)===String(other.code)&&normalize(e.name)&&normalize(e.name)===normalize(other.name)));}
function deleteEmployeesDialog(ids,cleanup=false){const selected=employees().filter(e=>ids.includes(e.id)&&!e.deleted);if(!selected.length)throw Error('Select employees first. No exact Sadar duplicates found if reviewing duplicates.');openDialog(cleanup?'Remove duplicate Sadar employees':'Remove selected employees','<form data-form="employees-delete"><input type="hidden" name="ids" value="'+E(selected.map(e=>e.id).join(','))+'"><p>Review '+selected.length+' employees before removing them.</p>'+table(['User ID','Name','Branch','Device'],selected.map(e=>[E(e.code),E(e.name),E(e.branch),E(employeeDevice(e)?.name||'Not mapped')]))+'<p class="notice">Device removal permanently deletes the enrolled user from the mapped machine. Re-enrollment may be required. Previous attendance remains in DMS. Offline devices process queued requests when they reconnect.</p><label class="delete-choice"><input type="checkbox" name="removeDevice" value="yes" checked> Permanently remove from the mapped device too</label>'+input('Type DELETE to confirm','confirmation','','text',true)+actions('Remove employees')+'</form>','CONFIRM DELETION');}
function restoreEmployeeDialog(id){
 if(!['Admin','DM'].includes(state.identity?.role))throw Error('An Admin or DM session is required.');
 const e=employees().find(e=>e.id===id&&e.deleted);if(!e)throw Error('Resigned employee not found.');
 openDialog('Restore employee','<form data-form="employee-restore" data-id="'+E(id)+'"><p>Restore '+E(e.name)+' (Device ID '+E(e.code)+') to the employee directory?</p><p class="notice">The employee ID, inactive date and previous attendance are kept. The employee’s existing attendance status is retained. To reactivate an inactive employee, edit the status after restoring. This does not restore any user or biometric enrollment on a machine.</p>'+actions('Restore employee')+'</form>');
}
async function restoreEmployee(id){
 if(!['Admin','DM'].includes(state.identity?.role))throw Error('An Admin or DM session is required.');
 const e=employees().find(e=>e.id===id),fields=C.employeeRestoration(e,state.records,new Date().toISOString(),auth.currentUser.uid);
 const updates={};for(const [key,value]of Object.entries(fields))updates[id+'/'+key]=value;
 await commit(updates);state.employeeStatus='all';state.employeeBranch='';state.employeeSearch=String(e.code||e.employeeId||'');resetPage('employees');notify('Employee restored to the directory. Previous attendance preserved.');
}
function deleteEmployeeDialog(id){return deleteEmployeesDialog([id]);}
async function removeEmployees(ids,removeDevice){if(!['Admin','DM'].includes(state.identity?.role))throw Error('An Admin or DM session is required.');const selected=employees().filter(e=>ids.includes(e.id)&&!e.deleted);if(!selected.length)throw Error('No employees selected.');const now=new Date().toISOString(),updates={};for(const e of selected){const fields=C.employeeDeletion(e,C.today(),now,auth.currentUser.uid);for(const [k,v]of Object.entries(fields))updates[e.id+'/'+k]=v;for(const j of records('pushjob').filter(j=>j.employee===e.id&&j.status==='Queued'&&j.action!=='delete_user')){updates[j.id+'/status']='Failed';updates[j.id+'/error']='Employee removed before delivery';updates[j.id+'/completedAt']=now;}if(removeDevice){const d=employeeDevice(e),st=d&&C.connectionState(d,state.records).status;if(!d)throw Error(e.name+': device mapping is missing.');if(!st?.capabilities?.includes('delete_user'))throw Error(d.name+': update the ADMS receiver or local connector for user deletion first.');if(!C.safeDeviceCode(e.code))throw Error('Invalid device user ID.');if(employees().some(other=>other.id!==e.id&&!other.deleted&&!ids.includes(other.id)&&String(other.code)===String(e.code)&&employeeDevice(other)?.id===d.id))throw Error(e.name+': another employee uses this ID on the same device.');updates[crypto.randomUUID()]={kind:'pushjob',action:'delete_user',device:d.id,employee:e.id,code:String(e.code),name:e.name,status:'Queued',created:now,requestedBy:auth.currentUser.uid};updates[e.id+'/deviceDeletionStatus']='Queued';}}
await commit(updates);state.employeeSelected=[];notify(removeDevice?'Employees removed. Device deletion queued; check Sync activity.':'Employees removed from DMS. Attendance history preserved.');}

async function deleteEmployee(id){if(!['Admin','DM'].includes(state.identity?.role))throw Error('An Admin or DM session is required.');const e=employees().find(e=>e.id===id&&!e.deleted);if(!e)throw Error('Employee has already been deleted.');const now=new Date().toISOString(),updates={};const fields=C.employeeDeletion(e,C.today(),now,auth.currentUser.uid);for(const [key,value]of Object.entries(fields))updates[id+'/'+key]=value;for(const job of state.records.filter(j=>j.kind==='pushjob'&&j.employee===id&&j.status==='Queued')){updates[job.id+'/status']='Failed';updates[job.id+'/error']='Employee deleted before delivery';updates[job.id+'/completedAt']=now;}await commit(updates);notify('Employee deleted. Previous attendance is preserved.');}
function parseCsv(text){const rows=[];let row=[],cell='',quoted=false;for(let i=0;i<text.length;i++){const ch=text[i];if(ch==='"'){if(quoted&&text[i+1]==='"'){cell+='"';i++}else quoted=!quoted}else if(ch===','&&!quoted){row.push(cell);cell=''}else if((ch==='\n'||ch==='\r')&&!quoted){if(ch==='\r'&&text[i+1]==='\n')i++;row.push(cell);if(row.some(v=>v.trim()))rows.push(row);row=[];cell=''}else cell+=ch}if(quoted)throw Error('Unclosed CSV quote.');row.push(cell);if(row.some(v=>v.trim()))rows.push(row);return rows;}
async function importAttendance(file){if(!file||file.size>2*1024*1024)throw Error('Choose a CSV file smaller than 2 MB.');const rows=parseCsv((await file.text()).replace(/^\ufeff/,'')),header=rows.shift()?.map(v=>v.trim().toLowerCase());if(!header||header.slice(0,3).join(',')!=='user_id,date,time')throw Error('CSV columns must be user_id,date,time,direction (direction is optional).');if(rows.length>2000)throw Error('Import no more than 2,000 punches at once.');const updates={};let skipped=0;for(const [i,row]of rows.entries()){const [code,date,time,directionRaw]=row.map(v=>v.trim()),e=employees().find(e=>String(e.code)===code);if(!e||!C.validDate(date)||!C.validTime(time))throw Error('Row '+(i+2)+': employee mapping, date or time is invalid.');const direction=directionRaw?.toLowerCase();if(direction&&!['in','out'].includes(direction))throw Error('Row '+(i+2)+': direction must be in or out.');if(records('punch').some(p=>p.employee===e.id&&p.date===date&&p.time===time&&(C.punchDirection(p)||'')===(direction||''))){skipped++;continue}const key='p_'+e.id+'_'+date+'_'+time.replaceAll(':','')+(direction?'_'+direction:'');updates[key]={kind:'punch',employee:e.id,date,time,source:'CSV',...(direction?{direction}:{})};}if(Object.keys(updates).length)await commit(updates);return {added:Object.keys(updates).length,skipped};}
function resetPage(key){state.pages[key]=1}
async function action(node){const name=node.dataset.action,id=node.dataset.id;switch(name){case'dialog-close':closeDialog();break;case'employee-delete-selected':deleteEmployeesDialog(state.employeeSelected);break;case'employee-cleanup':deleteEmployeesDialog(duplicateSadarEmployees().map(e=>e.id),true);break;case'employee-select-page':{const list=filteredEmployees(),size=state.sizes.employees||25,page=state.pages.employees||1;const ids=list.slice((page-1)*size,page*size).filter(e=>!e.deleted).map(e=>e.id),all=ids.every(id=>state.employeeSelected.includes(id));state.employeeSelected=all?state.employeeSelected.filter(id=>!ids.includes(id)):[...new Set([...state.employeeSelected,...ids])];render();break;}case'employee-import-device':deviceImportDialog(id);break;case'employee-new':employeeDialog();break;case'employee-edit':employeeDialog(id);break;case'employee-restore':restoreEmployeeDialog(id);break;case'employee-delete':deleteEmployeeDialog(id);break;case'employee-from-device':{const user=records('deviceUser').find(u=>u.id===id),device=devices().find(d=>d.id===user?.device);if(!user)throw Error('Device user record is unavailable.');if(employees().some(e=>String(e.code)===String(user.code)))throw Error('This device user is already mapped to an employee.');closeDialog();employeeDialog(undefined,{employeeId:String(user.code),code:String(user.code),name:user.name||'',branch:device?.location||''});break;}case'device-new':deviceDialog();break;case'device-edit':deviceDialog(id);break;case'device-setup':setupDialog(id);break;case'device-push':pushDialog(id);break;case'manual-new':manualDialog();break;case'leave-new':leaveDialog();break;case'open-report':state.page='reports';state.reportMode='daily';state.reportDate=C.today();render();break;case'open-devices':state.page='devices';render();break;case'receiver-configure':receiverConfigureDialog();break;case'open-settings':state.page='settings';render();break;case'report-mode':state.reportMode=node.dataset.value;state.reportView=state.reportMode==='daily'?'detail':'summary';resetPage('reports');render();break;case'report-view':state.reportView=node.dataset.value;resetPage('reports');render();break;case'page':state.pages[node.dataset.key]=(state.pages[node.dataset.key]||1)+Number(node.dataset.delta);render();break;case'employee-export':exportEmployees();break;case'report-export':exportReport();break;case'report-print':printReport();break;case'leave-status':{const l=records('leave').find(l=>l.id===id);if(!l||l.status!=='Pending')throw Error('This request has already been processed.');node.disabled=true;try{await saveRecord('leave',{...l,status:node.dataset.status},id);notify('Leave request updated.')}finally{node.disabled=false}break}case'holiday-new':openDialog('Add holiday','<form data-form="holiday" class="form-grid">'+input('Date','date',C.today(),'date',true)+input('Holiday name','name','','text',true)+actions('Save holiday')+'</form>');break;case'select-users':{const checks=$('dialog-body').querySelectorAll('input[name=employees]'),all=[...checks].every(c=>c.checked);checks.forEach(c=>c.checked=!all);node.textContent=all?'Select all':'Clear selection';break}case'device-users':node.disabled=true;try{await queueOperation(id,'inspect_users');notify('Device user download queued. Check Sync activity for confirmation.')}finally{node.disabled=false}break;case'device-sync':node.disabled=true;try{await queueOperation(id,'pull_attendance');notify('Attendance download queued. Completion waits for the device response.')}finally{node.disabled=false}break;case'copy-setup':{const d=devices().find(d=>d.id===id);await navigator.clipboard.writeText(d.accessType==='ADMS'?'Server: '+(d.serverHost||rules().receiverHost||'')+'\nPort: '+(d.serverPort||443)+'\nHTTPS: '+(d.transport==='HTTP'?'Off':'On')+'\nSerial: '+d.serial:'Device ID: '+d.id+'\nIP: '+d.address+'\nPort: '+(d.port||4370));notify('Settings copied.');break}case'connector-config':{const d=devices().find(d=>d.id===id);download('device-'+id+'.json',JSON.stringify({deviceId:id,ip:d.address,port:d.port||4370,pollSeconds:15},null,2),'application/json');break}case'import':openDialog('Import attendance','<form data-form="import" class="form-grid"><div class="notice wide">CSV: user_id,date,time,direction · YYYY-MM-DD · HH:MM · in/out. Existing punches are skipped.</div><label class="wide">Attendance CSV<input type="file" name="file" accept=".csv" required></label><div class="wide">'+button('Download template','import-template','','ghost small')+'</div>'+actions('Import records')+'</form>');break;case'import-template':download('attendance-template.csv','user_id,date,time,direction\r\n101,'+C.today()+',08:30,in\r\n101,'+C.today()+',21:00,out');break;}}
document.addEventListener('click',event=>{const nav=event.target.closest('[data-nav]');if(nav){event.preventDefault();state.page=nav.dataset.nav;render();return}const n=event.target.closest('[data-action]');if(n&&!n.disabled)Promise.resolve(action(n)).catch(e=>notify(e.message,true))});
$('dialog-close').onclick=closeDialog;$('dialog').addEventListener('close',()=>{if(state.dirty)scheduleRender()});document.addEventListener('focusout',()=>setTimeout(()=>{if(state.dirty&&canDraw())render()},50));
const bindings={'overview-date':['overviewDate','overview'],'overview-branch':['overviewBranch','overview'],'employee-search':['employeeSearch','employees'],'employee-branch':['employeeBranch','employees'],'employee-status':['employeeStatus','employees'],'report-search':['reportSearch','reports'],'report-branch':['reportBranch','reports'],'report-employee':['reportEmployee','reports'],'report-status':['reportStatus','reports'],'report-date':['reportDate','reports'],'report-month':['reportMonth','reports'],'report-from':['from','reports'],'report-to':['to','reports'],'device-search':['deviceSearch','devices'],'activity-status':['activityStatus','activity']};
function changeFilter(target){const binding=bindings[target.id];if(!binding)return;const focus=target.type==='search',pos=target.selectionStart;state[binding[0]]=target.value;resetPage(binding[1]);render();if(focus){const current=$(target.id);current?.focus();current?.setSelectionRange(pos,pos)}}
document.addEventListener('input',e=>{if(e.target.type==='search'&&bindings[e.target.id])changeFilter(e.target)});document.addEventListener('change',e=>{if(e.target.type!=='search'&&bindings[e.target.id])changeFilter(e.target);if(e.target.dataset.size){state.sizes[e.target.dataset.size]=Number(e.target.value);resetPage(e.target.dataset.size);render()}if(e.target.name==='accessType')updateDeviceFields();if(e.target.name==='transport'){const f=e.target.form;if(f&&['80','443',''].includes(f.elements.serverPort.value))f.elements.serverPort.value=e.target.value==='HTTP'?'80':'443'}});
document.addEventListener('submit',async event=>{const f=event.target.closest('[data-form]');if(!f)return;event.preventDefault();if(f.dataset.busy)return;const b=f.querySelector('button[type=submit]'),label=b.textContent;f.dataset.busy='true';b.disabled=true;b.textContent='Saving…';$('dialog-error').textContent='';try{const type=f.dataset.form,data=Object.fromEntries(new FormData(f));if(type==='employees-delete'){if(data.confirmation!=='DELETE')throw Error('Type DELETE to confirm.');await removeEmployees(data.ids.split(','),data.removeDevice==='yes');}else if(type==='receiver'){await saveReceiver(data);notify('ADMS receiver saved.')}else if(type==='employee-delete'){await deleteEmployee(f.dataset.id);}else if(type==='employee-restore'){await restoreEmployee(f.dataset.id);}else if(type==='device-employees'){const result=await importDeviceEmployees(data);state.page='employees';state.employeeSearch='';state.employeeBranch='';state.employeeStatus='active';resetPage('employees');notify(result.added+' employees imported; '+result.skipped+' existing users skipped.')}else if(type==='push'){await queueOperation(f.dataset.device,'upsert_user',new FormData(f).getAll('employees'));notify('User push queued. Synced is shown only after device confirmation.')}else if(type==='import'){const result=await importAttendance(f.elements.file.files[0]);notify(result.added+' punches imported; '+result.skipped+' duplicates skipped.')}else{await saveRecord(type,data,f.dataset.id||undefined);notify(type==='settings'?'Settings saved.':'Record saved successfully.')}if($('dialog').open)closeDialog();state.dirty=true;scheduleRender();}catch(e){if($('dialog').open)$('dialog-error').textContent=e.message;else notify(e.message,true)}finally{delete f.dataset.busy;b.disabled=false;b.textContent=label}});
function withTimeout(promise,ms,message){let t;return Promise.race([Promise.resolve(promise),new Promise((_,reject)=>{t=setTimeout(()=>reject(Error(message)),ms)})]).finally(()=>clearTimeout(t))}
async function start(){
 const phase=value=>window.attendanceBoot.phase(value);
 if(window.parent===window){window.attendanceBoot.fail('Open Attendance from an Admin or DM session in DMS.');return;}
 let handshakeTimer,unsubAuth,recordsRead,deviceStatusRead,refreshDeviceStatus;
 const stop=()=>{
  if(state.closed)return;
  state.closed=true;state.generation++;state.records=[];state.identity=null;state.received=false;
  clearTimeout(dataTimer);clearTimeout(handshakeTimer);recordsRead?.abort();deviceStatusRead?.abort();
  unsubRecords?.();unsubConnected?.();unsubAuth?.();closeDialog();phase('closed');
 };
 window.addEventListener('pagehide',stop,{once:true});
 window.addEventListener('message',event=>{
  if(event.origin!==location.origin||event.source!==window.parent||state.closed)return;
  const msg=event.data||{};
  if(msg.type==='DMS_ATTENDANCE_CLOSED'){stop();return;}
  if(msg.type==='DMS_ATTENDANCE_ERROR'){
   clearTimeout(handshakeTimer);window.attendanceBoot.fail(String(msg.message||'DMS access could not be verified.'));return;
  }
  if(msg.type!=='DMS_ATTENDANCE_SESSION'||state.identity||!['Admin','DM'].includes(msg.identity?.role))return;
  clearTimeout(handshakeTimer);
  try{
   auth=window.parent.firebase.auth();db=window.parent.firebase.database();
   const account=auth.currentUser;
   if(!account||account.uid!=='dms_'+msg.identity.userId)throw Error('DMS session ended.');
   state.identity=msg.identity;phase('data');
   const watch=(path,fn,fail)=>{
    const ref=db.ref(path);
    const listener=ref.on('value',fn,fail);
    return ()=>ref.off('value',listener);
   };
   unsubAuth=auth.onAuthStateChanged(user=>{if(user?.uid!==account.uid)stop();});
   unsubConnected=watch('.info/connected',snap=>{state.connected=snap.val()===true;updateStatus();});
   const current=()=>!state.closed&&auth.currentUser===account;
   refreshDeviceStatus=async()=>{
    if(!current()||!state.received||state.connected||deviceStatusRead||document.hidden
      ||navigator.onLine===false||!['dashboard','devices'].includes(state.page))return;
    const controller=new AbortController();
    deviceStatusRead=controller;
    const timeout=setTimeout(()=>controller.abort(),10000);
    try{
     const parent=window.parent;
     const endpoint=new URL('attendance/records.json',parent.firebase.app().options.databaseURL.replace(/\/$/,'')+'/');
     endpoint.searchParams.set('orderBy',JSON.stringify('kind'));
     endpoint.searchParams.set('equalTo',JSON.stringify('deviceStatus'));
     const url=await withTimeout(parent.authenticatedDatabaseUrl(endpoint.href),8000,'Attendance status authentication timed out.');
     if(!current()||state.connected||controller.signal.aborted)return;
     const response=await fetch(url,{cache:'no-store',credentials:'omit',signal:controller.signal});
     if(!response.ok)return;
     const statuses=C.cleanRecords(await response.json()).filter(record=>record.kind==='deviceStatus');
     if(!current()||state.connected)return;
     state.records=[...state.records.filter(record=>record.kind!=='deviceStatus'),...statuses];
     scheduleRender();
    }catch(error){
     if(error.name!=='AbortError')console.warn('Device status refresh unavailable:',error.message);
    }finally{
     clearTimeout(timeout);
     if(deviceStatusRead===controller)deviceStatusRead=null;
    }
   };
   const acceptRecords=records=>{
    if(!current())return;
    clearTimeout(dataTimer);
    state.records=C.cleanRecords(records);state.received=true;state.updatedAt=Date.now();
    phase('ready');updateStatus();if(canDraw())render();else state.dirty=true;
   };
   const readFallback=async()=>{
    if(!current()||state.received)return;
    const controller=new AbortController();
    recordsRead=controller;
    const timeout=setTimeout(()=>controller.abort(),12000);
    try{
     const parent=window.parent;
     const endpoint=new URL('attendance/records.json',parent.firebase.app().options.databaseURL+'/');
     const url=await parent.authenticatedDatabaseUrl(endpoint.href);
     if(!current()||state.received||controller.signal.aborted)return;
     const response=await fetch(url,{cache:'no-store',credentials:'omit',signal:controller.signal});
     if(!response.ok){
      if(response.status===401||response.status===403)throw Error('Attendance permission was denied. Sign in again and retry.');
      throw Error('Attendance records could not be loaded. Try again.');
     }
     const records=await response.json();
     if(current()&&!state.received)acceptRecords(records);
    }catch(error){
     if(current()&&!state.received)window.attendanceBoot.fail(error.name==='AbortError'?'Attendance records did not arrive. Check your connection and retry.':error.message);
    }finally{
     clearTimeout(timeout);
     if(recordsRead===controller)recordsRead=null;
    }
   };
   // Keep the normal SDK grace period; use the existing authenticated fallback sooner if disconnected.
   dataTimer=setTimeout(()=>{if(!current()||state.received)return;if(state.connected)dataTimer=setTimeout(readFallback,1500);else void readFallback();},1500);
   unsubRecords=watch('attendance/records',snapshot=>{
    if(!current())return;
    acceptRecords(snapshot.val());recordsRead?.abort();
   },()=>{
    if(!current())return;
    clearTimeout(dataTimer);recordsRead?.abort();
    window.attendanceBoot.fail('Attendance permission was denied. Verify the DMS account and Firebase rules.');
   });
  }catch(error){window.attendanceBoot.fail(error.message);}
 });
 phase('waiting');
 handshakeTimer=setTimeout(()=>window.attendanceBoot.fail('DMS session verification timed out. Try again.'),15000);
 window.parent.postMessage({type:'DMS_ATTENDANCE_READY'},location.origin);
 let reportAfterNoon=C.timeNow()>='12:00';setInterval(()=>{updateStatus();void refreshDeviceStatus?.();const afterNoon=C.timeNow()>='12:00';if(state.received&&canDraw()&&(['dashboard','devices'].includes(state.page)||(state.page==='reports'&&afterNoon!==reportAfterNoon)))render();reportAfterNoon=afterNoon;const now=C.today();if(now!==state.lastDay){if(state.overviewDate===state.lastDay)state.overviewDate=now;state.lastDay=now;scheduleRender()}},15000);}
start().catch(()=>window.attendanceBoot.fail('The secure connection could not start. Check your Internet connection and try again.'));

document.addEventListener('change',event=>{if(event.target.dataset.employeeSelect){const id=event.target.dataset.employeeSelect;state.employeeSelected=event.target.checked?[...new Set([...state.employeeSelected,id])]:state.employeeSelected.filter(v=>v!==id);render();return;}const f=event.target.closest('[data-form="device-employees"]');if(!f||event.target.name!=='device')return;const d=devices().find(d=>d.id===event.target.value);f.elements.branch.value=d?.location||'';updateDeviceImportPreview();});
