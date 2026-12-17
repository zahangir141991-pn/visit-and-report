(() => {
 const $=id=>document.getElementById('dss-report-'+id);
 const titles={morning:'Morning Report',afternoon:'Afternoon/Evening Report',degrowth:'MTD Degrowth Report'};
 const metrics={
  morning:[['count','Active Uddokta'],['txn','MTD_TXN'],['lastDay','LAST_DAY_TXN'],['balance','Cash Out Balance'],['cashIn','MTD Cash In'],['cashOut','MTD Cash Out'],['lastZero','Last Day Zero B2B'],['mtdZero','MTD Zero B2B']],
  afternoon:[['count','Active Uddokta'],['txn','Total TXN'],['balance','Balance'],['cashIn','Cash In'],['cashOut','Cash Out'],['b2br','B2B Receive'],['b2bs','B2B Send'],['zero','Zero B2B']],
  degrowth:[['count','Degrowth Uddokta'],['decline','Degrowth Amount (৳)'],['previous','Last Month MTD_TXN'],['current','Current Month MTD_TXN']]
 };
 let kind='',data=null,request=0;
 const element=(tag,value)=>Object.assign(document.createElement(tag),{textContent:value});
 function render(){
  if(!data||getRoleInfo().role!=='DSS')return;
  const fields=metrics[kind], dso=$('dso').value, type=kind==='degrowth'?'all':$('type').value;
  const rows=data.groups.filter(row=>row.type===type&&(!dso||row.dso===dso));
  const totals=Object.fromEntries(fields.map(([key])=>[key,rows.reduce((n,row)=>n+(row[key]||0),0)]));
  $('cards').replaceChildren(...fields.map(([key,label])=>{
   const card=element('div','');card.className='card';
   card.append(element('span',label),element('b',formatMorningNumber(totals[key])));return card;
  }));
  const header=element('tr','');
  header.append(element('th','DSO'),...fields.map(([,label])=>element('th',label)));
  $('head').replaceChildren(header);
  $('body').replaceChildren(...rows.sort((a,b)=>a.dso.localeCompare(b.dso)).map(row=>{
   const tr=element('tr','');
   tr.append(element('th',row.dso),...fields.map(([key])=>element('td',formatMorningNumber(row[key]||0))));return tr;
  }));
  $('status').textContent=rows.length?'':'No matching DSO totals.';
 }
 async function load(){
  const id=++request,session=appSessionGeneration;
  data=null;$('cards').replaceChildren();$('head').replaceChildren();$('body').replaceChildren();$('status').textContent='Loading…';
  try{
   const result=await securePrivateRead('dss_report_summary/'+kind+(kind==='degrowth'?'/'+$('date').value:''));
   if(id!==request||session!==appSessionGeneration)return;
   if(!result||!Array.isArray(result.groups)||!Array.isArray(result.wallets))throw Error('Report totals are unavailable.');
   data=result;
   const old=$('dso').value;
   $('dso').replaceChildren(new Option('All assigned DSO',''),...data.wallets.map(w=>new Option(w,w)));
   if(data.wallets.includes(old))$('dso').value=old;
   render();
  }catch(error){if(id===request&&session===appSessionGeneration)$('status').textContent=error.message;}
 }
 window.openDssReportSummary=report=>{
  if(getRoleInfo().role!=='DSS'||!titles[report])return;
  kind=report;
  $('title').textContent=titles[kind];
  $('name').textContent=getRoleInfo().dssName;
  $('date-field').hidden=kind!=='degrowth';
  $('type-field').hidden=kind==='degrowth';
  $('type').replaceChildren(new Option('All types','all'),new Option('Cash In','cash-in'),new Option('Cash Out','cash-out'),new Option(kind==='morning'?'Last Day Zero B2B':'Zero B2B','zero-last'),...(kind==='morning'?[new Option('MTD Zero B2B','zero-mtd')]:[]));
  $('date').max=getDhakaToday();
  if(!$('date').value)$('date').value=DmsTargets.morningAsOf(getDhakaToday());
  void load();
 };
 window.clearDssReportSummary=()=>{
  request++;data=null;kind='';
  for(const id of ['cards','head','body','dso','status','name'])$(id).replaceChildren();
  $('date').value='';
 };
 $('dso').addEventListener('change',render);
 $('type').addEventListener('change',render);
 $('date').addEventListener('change',()=>{if(kind==='degrowth'&&$('date').validity.valid&&$('date').value)void load();});
})();