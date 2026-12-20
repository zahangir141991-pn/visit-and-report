/* Read adapter: private reads always use the authenticated server scope.
   Writes still use Firebase, whose rules independently enforce ownership. */
(function(global){
 const roots=new Set(['uddokta_master','uddokta_master_meta','morning_report_current','afternoon_report_current','visit_reports','visit_reports_index','visit_notices','new_uddokta_kyc','visit_report_photos','new_uddokta_kyc_photos','dss_dso_assignments_common']);
 const handles=()=>new Set();
 // The authenticated endpoints return complete scoped snapshots. Avoid repeatedly
 // transferring large datasets while the user is on another page or tab.
 const signalRoots={
  morning:['morning_report_current'],afternoon:['afternoon_report_current'],
  visit:['visit_reports_index','visit_reports','visit_notices'],
  'visit-reply':['visit_reports_index','visit_reports','visit_notices'],
  kyc:['new_uddokta_kyc'],'kyc-status':['new_uddokta_kyc'],
  uddokta_master:['uddokta_master','uddokta_master_meta'],
  assignment:['dss_dso_assignments_common','uddokta_master','uddokta_master_meta','morning_report_current','afternoon_report_current','visit_reports_index','new_uddokta_kyc']
 };
 function paused(){return global.document?.hidden===true||global.navigator?.onLine===false;}
 // Full scoped reads are expensive even when the response has not changed.
 // Keep alerts/permissions active, but defer page-specific datasets until needed.
 const pageRoots=new Set(['visit_reports_index','visit_reports','morning_report_current','afternoon_report_current','new_uddokta_kyc']);
 function visibleFor(path){
  const root=path.split('/')[0],page=global.document?.querySelector('#main-app .page.active')?.id||'';
  if(!page)return true;
  if(root==='new_uddokta_kyc')return /^view-kyc-/.test(page);
  if(root==='visit_reports_index'||root==='visit_reports')return /^view-(dashboard|daily|form|notices|visit-feedback)$/.test(page);
  if(root==='morning_report_current'||root==='afternoon_report_current')return /^view-(morning-report|morning-upload|afternoon-report|afternoon-upload|mtd-degrowth|dss-report-summary|monthly-performance)$/.test(page);
  return true;
 }
 function interval(path){
  const root=path.split('/')[0];
  if(root==='visit_reports_index'||root==='visit_reports'||root==='visit_notices'||root==='new_uddokta_kyc')return 120000;
  return 300000;
 }
 function refreshGap(root){return root==='visit_reports_index'||root==='visit_reports'||root==='visit_notices'?30000:5000;}
 function snapshot(value,key=null){return {key,val:()=>value??null,exists:()=>value!=null,numChildren:()=>Object.keys(value||{}).length,child:path=>snapshot(String(path).split('/').reduce((v,p)=>v?.[p],value),String(path).split('/').pop()),forEach:fn=>{for(const [k,v]of Object.entries(value||{}))if(fn(snapshot(v,k))===true)return true;return false;}};}
 function select(data,q){if(!q.order)return data;let rows=Object.entries(data||{});const val=([k,v])=>q.order==='$key'?k:q.order.split('/').reduce((x,p)=>x?.[p],v)??null;rows.sort((a,b)=>val(a)<val(b)?-1:val(a)>val(b)?1:a[0].localeCompare(b[0]));if('equal'in q)rows=rows.filter(r=>val(r)===q.equal);if('start'in q)rows=rows.filter(r=>val(r)>=q.start);if('end'in q)rows=rows.filter(r=>val(r)<=q.end);if(q.first)rows=rows.slice(0,q.first);if(q.last)rows=rows.slice(-q.last);return Object.fromEntries(rows);}
 function database(native,request){const subscriptions=handles();
  function ref(path='',q={}){path=String(path).replace(/^\/+|\/+$/g,'');if(!path)return native.ref();if(!roots.has(path.split('/')[0]))return native.ref(path);
   const target=native.ref(path),own=new Set();const result={
    child:p=>ref(path+'/'+p,q),get key(){return path.split('/').pop();},toString:()=>target.toString(),
    orderByChild:order=>ref(path,{...q,order}),orderByKey:()=>ref(path,{...q,order:'$key'}),equalTo:equal=>ref(path,{...q,equal}),startAt:start=>ref(path,{...q,start}),endAt:end=>ref(path,{...q,end}),limitToFirst:first=>ref(path,{...q,first,order:q.order||'$key'}),limitToLast:last=>ref(path,{...q,last,order:q.order||'$key'}),
    once:async(event,ok,fail)=>{try{if(event!=='value')throw Error('Unsupported scoped event');const value=snapshot(select(await request(path),q),result.key);ok?.(value);return value;}catch(e){fail?.(e);throw e;}},
    on:(event,callback,fail)=>{if(event!=='value')throw Error('Unsupported scoped event');
      const h={active:true,timer:null,path,root:path.split('/')[0],lastStarted:0,unchanged:0};own.add(h);subscriptions.add(h);let previous;
      const schedule=delay=>{clearTimeout(h.timer);if(h.active)h.timer=setTimeout(poll,delay);};
      const poll=async()=>{if(!h.active)return;clearTimeout(h.timer);
        if(paused()||!visibleFor(path)){schedule(60000);return;}
        if(h.busy){h.pending=true;return;}
        h.busy=true;h.lastStarted=Date.now();
        try{const value=select(await request(path),q),encoded=JSON.stringify(value);if(h.active&&encoded!==previous){previous=encoded;h.unchanged=0;callback(snapshot(value,result.key));}else if(h.active){h.unchanged=Math.min(3,h.unchanged+1);}}
        catch(e){if(h.active)fail?.(e);}
        finally{h.busy=false;if(h.active){const pending=h.pending;h.pending=false;schedule(pending?refreshGap(h.root):Math.min(900000,interval(path)*(1+h.unchanged)));}}
      };
      // Coalesce bursts of update signals. A trailing poll still observes changes
      // that happened during the previous request.
      h.refresh=()=>{if(!h.active||paused()||!visibleFor(path))return;h.unchanged=0;if(h.busy){h.pending=true;return;}const delay=Math.max(0,refreshGap(h.root)-(Date.now()-h.lastStarted));schedule(delay);};
      h.callback=callback;poll();return callback;},

    off:(event,callback)=>{for(const h of own)if(!callback||h.callback===callback){h.active=false;clearTimeout(h.timer);subscriptions.delete(h);own.delete(h);}},
   };for(const method of ['set','update','push','transaction','onDisconnect'])result[method]=(...args)=>target[method](...args);return result;
  }
  return {ref,refreshScopedReads:type=>{const selected=signalRoots[type];for(const h of subscriptions)if(!selected||selected.includes(h.root))h.refresh?.();},refreshVisibleScopedReads:()=>{for(const h of subscriptions)if(pageRoots.has(h.root)&&visibleFor(h.path)&&(!h.lastStarted||Date.now()-h.lastStarted>=30000))h.refresh?.();},goOffline:()=>native.goOffline(),goOnline:()=>native.goOnline(),stopScopedReads:()=>{for(const h of subscriptions){h.active=false;clearTimeout(h.timer);}subscriptions.clear();}};
 }
 global.DmsSecureData={database,isPrivate:path=>roots.has(String(path).split('/')[0]),snapshot,select};
})(globalThis);
