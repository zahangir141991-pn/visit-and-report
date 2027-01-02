// All client data paths are allowlisted. Scope is resolved from verified identity,
// never from a role, wallet, DSS name or user ID supplied by the browser.
export const DSS_USERS={sohag:'MOHOSIN HOSSAIN SOHAG',alamin:'MD. ALAMIN',rubel:'MD. IMRAN HOSSAIN',shofiq:'MD. SHOFIQ'};
export const wallet=v=>{const n=String(v||'').replace(/\D/g,'');return /^8(?:0[1-9]|[1-3]\d|4[0-7])$/.test(n)?n:/^0?13325178(?:0[1-9]|[1-3]\d|4[0-7])$/.test(n)?n.slice(-3):'';};
const name=v=>String(v||'').trim().toUpperCase().replace(/\s+/g,' ');
export function securityScope(id,assignments={}){
 const all=['admin','zahangir'].includes(id),dss=DSS_USERS[id],own=wallet(id),wallets=new Set();
 if(own)wallets.add(own);
 // Ambiguous assignment fails closed. Short aliases have exact canonical mappings.
 const seen=new Map();for(const r of Object.values(assignments||{})){const w=wallet(r?.dso),n=(name(r?.dss)==='IMRAN'?DSS_USERS.rubel:DSS_USERS[String(r?.dss||'').trim().toLowerCase()])||name(r?.dss);if(!w||!n)continue;if(!seen.has(w))seen.set(w,new Set());seen.get(w).add(n);}
 if(dss)for(const [w,names]of seen)if(names.size===1&&names.has(dss))wallets.add(w);
 return {id,all,dss,own,wallets};
}
const pick=(value,parts)=>parts.reduce((v,p)=>v&&typeof v==='object'?v[p]:null,value)??null;
const filter=(data,predicate)=>Object.fromEntries(Object.entries(data||{}).filter(([,r])=>r&&predicate(r)));
async function dssReportSummary(path, id, read) {
  const denied = () => Object.assign(Error('Data permission required'), {status:403});
  if (!securityScope(id).dss) throw denied();
  const [,kind,date,extra] = path.split('/');
  if (extra !== undefined || !['morning','afternoon','degrowth'].includes(kind)
      || (kind === 'degrowth' ? !/^\d{4}-\d{2}-\d{2}$/.test(date || '') : date !== undefined)) throw denied();
  const {wallets} = securityScope(id, await read('dss_dso_assignments_common'));
  const normalize = value => String(value ?? '').normalize('NFKC').trim().toUpperCase().replace(/[^A-Z0-9]/g,'');
  const index = (headers, aliases) => headers.findIndex(header => aliases.includes(normalize(header)));
  const amount = value => Number(String(value ?? '').replace(/,/g,'').trim()) || 0;
  const agent = value => String(value ?? '').trim().replace(/^(\+?88)(?=01\d{9}$)/,'');
  async function snapshot(report, asOf) {
    const current = report + '_report_current';
    const prefix = report + '_report_chunks/';
    let data = asOf ? await read(prefix + 'by_date/' + asOf) : null;
    if (!data) data = await read(current);
    if (!data || (asOf && data.asOf !== asOf)) throw Error('Morning Report পাওয়া যায়নি: ' + (asOf || 'latest'));
    const headers = Array.isArray(data.headers) ? data.headers : [];
    const dso = index(headers,['DSO','DSOWALLET','DSONUMBER','DSONO','DSOID']);
    if (dso < 0) throw Error('Report is missing the DSO column.');
    let rows = Array.isArray(data.rows) ? data.rows : [];
    if (data.chunked) {
      const root = data.chunkRoot;
      if (typeof root !== 'string' || !root.startsWith(prefix) || !/^\w+\/[-\w]+$/.test(root)
          || !Number.isInteger(data.chunkCount) || data.chunkCount < 0 || data.chunkCount > 250) throw Error('Invalid report manifest');
      rows = [];
      const paths = data.dsoShards === true ? Array.from(wallets,w=>root+'/by_dso/'+w)
        : Array.from({length:data.chunkCount},(_,i)=>root+'/chunk_'+i);
      for (let i=0; i<paths.length; i+=8) {
        const parts = await Promise.all(paths.slice(i,i+8).map(key=>read(key)));
        for (const part of parts) if (Array.isArray(part)) rows.push(...part);
      }
    }
    return {headers, rows:rows.filter(row=>Array.isArray(row)&&wallets.has(wallet(row[dso]))), dso};
  }
  const groups = new Map();
  const tally = (dso,type,values) => {
    const key=dso+'|'+type;
    if(!groups.has(key))groups.set(key,{dso,type});
    const group=groups.get(key);
    for(const [metric,value] of Object.entries(values))group[metric]=(group[metric]||0)+value;
  };
  if (!wallets.size) return {wallets:[],groups:[]};
  const agentColumns=['AGENT','AGENTNUMBER','UDDOKTANUMBER','UDDOKTANO','UDDOKTAMOBILE'];
  const txnColumns=['MTDTXN','MTDTRANSACTION','MTDTXNCOUNT','MTDTRANSACTIONCOUNT'];
  const morning = await snapshot('morning',kind==='degrowth'?date:null);
  const ma=index(morning.headers,agentColumns),mt=index(morning.headers,txnColumns);
  const status=index(morning.headers,['STATUS','ACCOUNTSTATUS','UDDOKTAACCOUNTSTATUS','AGENTACCOUNTSTATUS','UDDOKTASTATUS','AGENTSTATUS']);
  if(ma<0||mt<0||status<0)throw Error('Morning Report requires Agent, MTD_TXN and Account Status.');
  const active = row=>normalize(row[status])==='ACTIVE';
  const ci=index(morning.headers,['MTDCASHIN']),co=index(morning.headers,['MTDCASHOUT']);
  const type = row=>amount(row[co])>amount(row[ci])?'cash-out':'cash-in';
  if (kind==='degrowth') {
    const [year,month,day]=date.split('-').map(Number);
    const prior=new Date(Date.UTC(year,month-2,day));
    if(prior.getUTCDate()!==day)throw Error('Select a date that exists in the previous month.');
    const baseline=await snapshot('morning',prior.toISOString().slice(0,10));
    const pa=index(baseline.headers,agentColumns),pt=index(baseline.headers,txnColumns);
    if(pa<0||pt<0)throw Error('Previous Morning Report requires Agent and MTD_TXN.');
    const earlier=new Map(baseline.rows.map(row=>[agent(row[pa]),amount(row[pt])]));
    for(const row of morning.rows){
      const key=agent(row[ma]),previous=earlier.get(key),current=amount(row[mt]);
      if(active(row)&&key&&previous>0&&current>=0&&previous>current&&String(row[mt]??'').trim())
        tally(wallet(row[morning.dso]),'all',{count:1,decline:previous-current,previous,current});
    }
  } else if (kind==='morning') {
    const last=index(morning.headers,['LASTDAYTXN','LASTDAYTRANSACTION']);
    const balance=index(morning.headers,['BALANCE','OPENINGBALANCE','EMONEYBALANCE']);
    const [lr,ls,mr,ms]=['LASTDAYB2BR','LASTDAYB2BS','MTDB2BR','MTDB2BS'].map(key=>index(morning.headers,[key,key+'AMT',key+'AMOUNT']));
    const low=(row,txn,r,s)=>r>=0&&s>=0&&amount(row[txn])>0&&amount(row[r])+amount(row[s])<5000;
    for(const row of morning.rows){
      const dso=wallet(row[morning.dso]), category=type(row), isActive=active(row);
      const lastZero=low(row,last,lr,ls), mtdZero=low(row,mt,mr,ms);
      const values={count:Number(isActive&&!!agent(row[ma])),txn:amount(row[mt]),lastDay:amount(row[last]),cashIn:amount(row[ci]),cashOut:amount(row[co]),balance:category==='cash-out'?amount(row[balance]):0,lastZero:Number(isActive&&lastZero),mtdZero:Number(isActive&&mtdZero)};
      for(const label of ['all',category,...(lastZero?['zero-last']:[]),...(mtdZero?['zero-mtd']:[])])tally(dso,label,values);
    }
  } else {
    const evening=await snapshot('afternoon');
    const ae=index(evening.headers,agentColumns),tx=index(evening.headers,['TOTALTXN','TOTALTRANSACTION']);
    const [ie,oe,be,rs,ss]=[['CASHIN'],['CASHOUT'],['BALANCE','EMONEYBALANCE'],['B2BR','B2BRAMT','B2BRAMOUNT'],['B2BS','B2BSAMT','B2BSAMOUNT']].map(keys=>index(evening.headers,keys));
    if (ae<0||tx<0) throw Error('Evening Report requires Agent and TOTAL_TXN.');
    const activeByAgent=new Map(morning.rows.filter(row=>active(row)&&agent(row[ma])).map(row=>[wallet(row[morning.dso])+'|'+agent(row[ma]),type(row)]));
    for(const row of evening.rows){
      const dso=wallet(row[evening.dso]),category=activeByAgent.get(dso+'|'+agent(row[ae]));
      if(!category)continue;
      const zero=rs>=0&&ss>=0&&amount(row[tx])>0&&amount(row[rs])+amount(row[ss])<5000;
      const values={count:1,txn:amount(row[tx]),cashIn:amount(row[ie]),cashOut:amount(row[oe]),balance:amount(row[be]),b2br:amount(row[rs]),b2bs:amount(row[ss]),zero:Number(zero)};
      for(const label of ['all',category,...(zero?['zero-last']:[])])tally(dso,label,values);
    }
  }
  return {wallets:Array.from(wallets).sort(),groups:Array.from(groups.values())};
}

export async function secureData(input,id,read){
 const path=String(input.path||'');if(!/^[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*$/.test(path)||path.length>240)throw Object.assign(Error('Data permission required'),{status:403});
 if(path.split('/')[0]==='dss_report_summary')return dssReportSummary(path,id,read);
 const [section,...parts]=path.split('/');
 const assignments=DSS_USERS[id]?await read('dss_dso_assignments_common'):{};
 const s=securityScope(id,assignments),owned=r=>s.all||s.wallets.has(wallet(r.dsoWallet||r.dsoNumber));
 const visitOwned=r=>s.all||String(r.user||'').toLowerCase()===id||(!s.dss&&owned(r));
 let data;
 const morningArchive=section==='morning_report_archive';
 if(morningArchive&&(!s.own||parts.length!==1||!/^\d{4}-\d{2}-\d{2}$/.test(parts[0])))throw Object.assign(Error('Data permission required'),{status:403});
 if(morningArchive||['uddokta_master','morning_report_current','afternoon_report_current'].includes(section)){
  if(!morningArchive&&(s.dss||(!s.all&&!s.own)))return parts.length?null:section==='uddokta_master'?{}:{headers:[],rows:[]};
  data=morningArchive?await read('morning_report_chunks/by_date/'+parts[0]):await read(section);
  if(morningArchive&&data?.asOf!==parts[0]){
   data=await read('morning_report_current');
   if(data?.asOf!==parts[0])return null;
  }
  if(section==='uddokta_master')data=filter(data,owned);
  else if(data){
   let rows=data.rows||[];
   if(morningArchive&&!s.wallets.size)return {asOf:data.asOf,headers:data.headers||[],rows:[]};
   if(data.chunked){
    const prefix=morningArchive?'morning_report_chunks/':section.replace('_current','_chunks')+'/';
    if(typeof data.chunkRoot!=='string'||!data.chunkRoot.startsWith(prefix)||!/^\w+\/[-\w]+$/.test(data.chunkRoot)||!Number.isInteger(data.chunkCount)||data.chunkCount<0||data.chunkCount>250)throw Error('Invalid report manifest');
    if(!s.all&&data.dsoShards===true){
     const scopedRows=await Promise.all(Array.from(s.wallets, wallet=>read(data.chunkRoot+'/by_dso/'+wallet)));
     rows=scopedRows.flatMap(part=>Array.isArray(part)?part:[]);
    }else{
     rows=[];
     for(let i=0;i<data.chunkCount;i+=8){
      const chunks=await Promise.all(Array.from({length:Math.min(8,data.chunkCount-i)},(_,j)=>read(data.chunkRoot+'/chunk_'+(i+j))));
      for(const chunk of chunks)if(Array.isArray(chunk))rows.push(...chunk);
     }
    }
   }
   const headers=data.headers||[],column=headers.findIndex(h=>/^DSO(?:[ _-]*(?:WALLET|NUMBER|NO|ID))?$/i.test(String(h).trim()));
   rows=rows.filter(r=>s.all||(column>=0&&s.wallets.has(wallet(r[column]))));
   data={...data,rows,chunked:false,rowCount:rows.length};delete data.chunkRoot;delete data.chunkCount;delete data.dsoShards;
  }
 }else if(['visit_reports','visit_reports_index','visit_notices','new_uddokta_kyc'].includes(section)){
  const predicate=section==='new_uddokta_kyc'?owned:section==='visit_notices'?(r=>!s.dss&&owned(r)):visitOwned;
  // Fetch a single record only when requested; authorize its parent before any child.
  if(parts.length){const r=await read(section+'/'+parts[0]);return r&&predicate(r)?pick(r,parts.slice(1)):null;}
  data=filter(await read(section),predicate);
 }else if(['visit_report_photos','new_uddokta_kyc_photos'].includes(section)){
  if(parts.length!==1)throw Object.assign(Error('Photo permission required'),{status:403});
  const record=await read((section==='visit_report_photos'?'visit_reports':'new_uddokta_kyc')+'/'+parts[0]);
  if(!record||!(section==='visit_report_photos'?visitOwned(record):owned(record)))throw Object.assign(Error('Photo permission required'),{status:403});
  return read(path);
 }else if(section==='dss_dso_assignments_common')data=s.all?await read(section):filter(await read(section),r=>s.wallets.has(wallet(r.dso)));
 else if(section==='uddokta_master_meta')data=s.all?await read(section):null;
 else throw Object.assign(Error('Data permission required'),{status:403});
 return morningArchive?(data?{asOf:data.asOf,headers:data.headers,rows:data.rows}:null):pick(data,parts);
}
