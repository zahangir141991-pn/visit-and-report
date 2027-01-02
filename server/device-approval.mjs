// Device approval foundation for DMS. Integrate with the current production worker
// before enabling enforcement. No default approval, password-only bootstrap or client writes.
const ID=/^(?:admin|zahangir|alamin|sohag|rubel|shofiq|013325178(?:0[1-9]|[1-9][0-9]))$/;
const KEY=/^[a-f0-9]{64}$/;
const EPOCH=/^[a-f0-9-]{36}$/;
const teams=Object.freeze({alamin:'MD. ALAMIN',sohag:'MOHOSIN HOSSAIN SOHAG',rubel:'MD. IMRAN HOSSAIN',shofiq:'MD. SHOFIQ'});
const deny=(message,status=403)=>Object.assign(Error(message),{status});
const validId=id=>{if(typeof id!=='string'||!ID.test(id))throw deny('Invalid User ID',400);return id;};
const validKey=key=>{if(typeof key!=='string'||!KEY.test(key))throw deny('Invalid device key',400);return key;};
const safeLabel=value=>String(value??'').replace(/[\u0000-\u001f\u007f]/g,'').trim().slice(0,100)||'Unnamed browser';
const own=(obj,key)=>Object.hasOwn(obj||{},key)?obj[key]:undefined;
export async function deviceKey(userId,secret){
 validId(userId);
 if(typeof secret!=='string'||!KEY.test(secret))throw deny('Device registration required',400);
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('dms-device-v1|'+userId+'|'+secret));
 return Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
}
export function createDeviceService({read,transact,now=Date.now,epoch=()=>crypto.randomUUID()}){
 // Inject a server-only, ETag compare-and-swap transaction. Callback must
 // be retried on conflict and must not commit when it throws.
 if(typeof read!=='function'||typeof transact!=='function')throw Error('Device store required');
 const path=id=>'dms_device_approval/'+validId(id);
 async function enrollVerifiedUser({userId,secret,label}){
  // Call only AFTER password or passkey authentication and account checks.
  const key=await deviceKey(userId,secret);
  const saved=await transact(path(userId),old=>{
   const devices={...(old||{})};const existing=own(devices,key);
   if(existing)return devices; // revoked devices cannot re-enroll
   if(Object.keys(devices).length>=30)throw deny('Device limit reached; contact Admin',409);
   devices[key]={status:'pending',label:safeLabel(label),requestedAt:now(),epoch:epoch()};
   return devices;
  });
  const record=own(saved,key);if(!record)throw deny('Device registration unavailable',503);
  return {deviceKey:key,epoch:record.epoch,status:record.status};
 }
 async function assertApproved({userId,deviceKey:key,deviceEpoch}){
  validId(userId);validKey(key);
  if(typeof deviceEpoch!=='string'||!EPOCH.test(deviceEpoch))throw deny('Device approval required');
  const record=own(await read(path(userId)),key);
  if(record?.status!=='approved'||record.epoch!==deviceEpoch)throw deny('Device approval required');
  return true;
 }
 async function requireAdmin(session){
  // session is derived by the worker's validated Firebase identity path, never from input JSON.
  if(session?.userId!=='admin')throw deny('Admin permission required');
  await assertApproved(session);
 }
 async function list(session,userId){
  await requireAdmin(session);const records=await read(path(userId));
  return Object.entries(records||{}).filter(([key])=>KEY.test(key)).map(([key,row])=>({deviceKey:key,status:row.status,label:row.label,requestedAt:row.requestedAt,decidedAt:row.decidedAt||null}));
 }
 async function decide(session,{userId,deviceKey:key,decision}){
  await requireAdmin(session);validId(userId);validKey(key);
  if(!['approve','reject','revoke'].includes(decision))throw deny('Invalid decision',400);
  const saved=await transact(path(userId),old=>{
   const devices={...(old||{})},record=own(devices,key);
   if(!record)throw deny('Unknown device',404);
   const expected=decision==='revoke'?'approved':'pending';
   if(record.status!==expected)throw deny('Device status changed; refresh',409);
   if(userId==='admin'&&decision==='revoke'&&Object.values(devices).filter(r=>r.status==='approved').length<=1)throw deny('Cannot revoke the last approved Admin device',409);
   devices[key]={...record,status:decision==='approve'?'approved':decision==='reject'?'rejected':'revoked',epoch:epoch(),decidedAt:now(),decidedBy:'admin'};
   return devices;
  });
  return {status:saved[key].status};
 }
 return Object.freeze({enrollVerifiedUser,assertApproved,list,decide});
}
export function validateNewDso({wallet,name,team}={}){
 const value=String(wallet??'').trim(),short=/^8(?:0[1-9]|[1-9][0-9])$/.test(value)?value:/^013325178(?:0[1-9]|[1-9][0-9])$/.test(value)?value.slice(-3):'';
 const display=String(name??'').trim().replace(/\s+/g,' ');
 if(!short||!display||display.length>100||/[\u0000-\u001f\u007f]/.test(display)||!Object.hasOwn(teams,team))throw deny('Valid DSO wallet, name and DSS team required',400);
 return Object.freeze({id:'01332517'+short,wallet:short,name:display,dss:teams[team],role:'DSO'});
}

// Two-phase creation: reserve a disabled user, persist the DSS mapping, then
// activate. Conflicts never overwrite another user or DSS assignment. A
// retry can resume an incomplete identical creation without admitting login.
export function createDsoProvisioner({transact,makePasswordRecord,authorize,now=Date.now}){
 if(typeof transact!=='function'||typeof makePasswordRecord!=='function'||typeof authorize!=='function')throw Error('Server-only provisioning dependencies required');
 return async function createDso(session,input){
  await authorize(session);const dso=validateNewDso(input);
  const password=input.initialPassword;
  if(typeof password!=='string'||password.trim().length<8||password.length>256||/^[0-9০-৯]+$/.test(password)||/^(.)\1+$/.test(password)||/^(?:password|qwerty|letmein|admin|welcome|changeme|abcd|abcdef|abc)(?:[0-9]+)?[!@#$]*$/i.test(password.trim()))throw deny('Strong temporary password required',400);
  const path='user_auth/'+dso.id;
  const credential=await makePasswordRecord(dso.id,password);
  const matches=r=>r?.provisioning==='pending'&&r.enabled===false&&r.role==='DSO'&&r.name===dso.name&&r.dsoWallet===dso.wallet&&r.dssName===dso.dss;
  await transact(path,existing=>{
   if(existing&&!matches(existing))throw deny('User already exists',409);
   return existing||{...credential,enabled:false,disabled:false,forceChange:true,role:'DSO',name:dso.name,dsoWallet:dso.wallet,dssName:dso.dss,provisioning:'pending',createdAt:now(),updatedBy:'admin'};
  });
  await transact('dss_dso_assignments_common',old=>{
   const entries={...(old||{})};
   const mapped=Object.entries(entries).filter(([,r])=>String(r?.dso??'').slice(-3)===dso.wallet);
   if(mapped.length){
    if(mapped.length!==1||mapped[0][1].dss!==dso.dss||mapped[0][1].dsoName!==dso.name)throw deny('DSO assignment already exists with different details',409);
    return entries;
   }
   const key='dso_'+dso.wallet;
   if(Object.hasOwn(entries,key))throw deny('DSO assignment key conflict',409);
   entries[key]={dso:dso.wallet,dss:dso.dss,dsoName:dso.name};return entries;
  });
  await transact(path,existing=>{
   if(!matches(existing))throw deny('User record changed',409);
   return {...existing,...credential,forceChange:true,enabled:true,provisioning:'complete',updatedAt:now(),updatedBy:'admin'};
  });
  return {userId:dso.id,wallet:dso.wallet,dss:dso.dss,name:dso.name};
 };
}
