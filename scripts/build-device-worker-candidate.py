#!/usr/bin/env python3
"""Build a private candidate from the exact exported v194 Worker, never deploy it."""
import argparse, hashlib, pathlib
p=argparse.ArgumentParser()
p.add_argument('source',type=pathlib.Path)
p.add_argument('output',type=pathlib.Path)
a=p.parse_args()
original=a.source.read_bytes()
if hashlib.sha256(original).hexdigest()!='c26c9549e1bad971b6a935922b0a1b96cc83f907e279eb4a3f59300a9d278546':
    raise SystemExit('Source differs from the inspected v194 bundle; review before applying.')
s=original.decode('utf-8')
def rep(old,new):
    global s
    if s.count(old)!=1: raise SystemExit('Unexpected source occurrence: '+old[:70])
    s=s.replace(old,new,1)
core=(pathlib.Path(__file__).resolve().parents[1]/'server/device-approval.mjs').read_text()
core=core.replace('export async function ','async function ').replace('export function ','function ')
helper='''
const DmsDeviceCore=(()=>{'''+core+'''
return {createDeviceService,createDsoProvisioner};
})();
function dmsDeviceMode(env){return env.DMS_DEVICE_APPROVAL_MODE==="enroll"?"enroll":"enforce"}
function dmsDeviceStore(env){
 const read=async path=>{const r=await firebase(env,path);if(!r.ok)throw Error("FIREBASE_ACCESS_DENIED");return r.json()};
 const transact=async(path,mutate)=>{
  for(let attempt=0;attempt<3;attempt++){
   const r=await firebase(env,path,{headers:{"X-Firebase-ETag":"true"}});
   if(!r.ok||!r.headers.get("etag"))throw Error("FIREBASE_ACCESS_DENIED");
   const value=await r.json(),next=mutate(value);
   if(JSON.stringify(value)===JSON.stringify(next))return value;
   const w=await firebase(env,path,{method:"PUT",headers:{"Content-Type":"application/json","If-Match":r.headers.get("etag")},body:JSON.stringify(next)});
   if(w.ok)return next;if(w.status!==412)throw Error("FIREBASE_ACCESS_DENIED");
  }
  throw Object.assign(Error("Record changed; retry"),{status:409});
 };
 const service=DmsDeviceCore.createDeviceService({read,transact});
 return {read,transact,service};
}
async function dmsDeviceBeforeLogin(env,id,input){
 if(!input.deviceSecret&&dmsDeviceMode(env)==="enroll")return null;
 const d=await dmsDeviceStore(env).service.enrollVerifiedUser({userId:id,secret:input.deviceSecret,label:input.deviceLabel});
 if(d.status!=="approved"){
  if(dmsDeviceMode(env)==="enforce")throw Object.assign(Error("Device approval required. Contact Admin."),{status:403});
  return null;
 }
 return {deviceKey:d.deviceKey,deviceEpoch:d.epoch};
}
function dmsDeviceClaims(token){
 const x=token.split(".")[1].replace(/-/g,"+").replace(/_/g,"/");
 return JSON.parse(atob(x.padEnd(Math.ceil(x.length/4)*4,"=")));
}
async function dmsDeviceAdmin(env,input){
 const id=await performanceSession(env,input);
 if(id!=="admin")throw Object.assign(Error("Admin permission required"),{status:403});
 const c=dmsDeviceClaims(input.idToken);
 const session={userId:id,deviceKey:c.dmsDeviceKey,deviceEpoch:c.dmsDeviceEpoch};
 const store=dmsDeviceStore(env);
 await store.service.assertApproved(session);
 return {session,store};
}
async function dmsDeviceAdminRoute(env,input,route){
 const {session,store}=await dmsDeviceAdmin(env,input);
 if(route==="/admin/devices/list"){
  if(input.targetUser){const userId=normalizeUser(input.targetUser);return {devices:(await store.service.list(session,userId)).map(row=>({...row,userId}))}}
  const all=await store.read("dms_device_approval");
  const devices=[];for(const [userId,rows] of Object.entries(all||{})){if(!approvedUser(userId))continue;for(const [deviceKey,record] of Object.entries(rows||{})){if(!/^[a-f0-9]{64}$/.test(deviceKey))continue;devices.push({userId,deviceKey,status:record.status,label:record.label,requestedAt:record.requestedAt,decidedAt:record.decidedAt||null})}}
  return {devices};
 }
 if(route==="/admin/devices/decide")return store.service.decide(session,{userId:normalizeUser(input.targetUser),deviceKey:input.deviceKey,decision:input.decision});
 if(route==="/admin/users/disable"){
  const id=normalizeUser(input.targetUser);
  if(!/^013325178(?:0[1-9]|[1-9][0-9])$/.test(id))throw Object.assign(Error("Select a DSO"),{status:400});
  await store.transact("user_auth/"+id,record=>{if(!record)throw Object.assign(Error("User not found"),{status:404});return {...record,enabled:false,disabled:true,updatedAt:Date.now(),updatedBy:"admin"}});
  return {ok:true};
 }
 if(route==="/admin/users/create"){
  if(isWeakDmsPassword(input.initialPassword))throw Object.assign(Error("Strong temporary password required"),{status:400});
  return DmsDeviceCore.createDsoProvisioner({transact:store.transact,makePasswordRecord:newPasswordRecord,authorize:async s=>store.service.assertApproved(s)})(session,input);
 }
 throw Object.assign(Error("Not found"),{status:404});
}
'''
rep('var dms_login_worker_default = { async fetch(req, env) {',helper+'\nvar dms_login_worker_default = { async fetch(req, env) {')
s=s.replace('0[1-9]|[1-3]\\d|4[0-7]','0[1-9]|[1-9]\\d').replace('numeric <= 847','numeric <= 899')
rep('...attendanceOnly ? {} : { dmsAuthenticated: true, dmsPasswordChangeRequired: mustChange }','...attendanceOnly ? {} : { dmsAuthenticated: true, dmsPasswordChangeRequired: mustChange, ...(account.deviceApproval?{dmsDeviceKey:account.deviceApproval.deviceKey,dmsDeviceEpoch:account.deviceApproval.deviceEpoch}:{}) }')
rep('  const token = await issueToken2(env, id, latest, false);','  const deviceApproval=await dmsDeviceBeforeLogin(env,id,input);\n  const token = await issueToken2(env, id, {...latest,deviceApproval}, false);')
rep('  return id;\n}\nasync function editKycUddoktaNumber','  if(dmsDeviceMode(env)==="enforce")await dmsDeviceStore(env).service.assertApproved({userId:id,deviceKey:claims.dmsDeviceKey,deviceEpoch:claims.dmsDeviceEpoch});\n  return id;\n}\nasync function editKycUddoktaNumber')
rep('version: "194", configured: true','version: "195-device-candidate", deviceMode:dmsDeviceMode(env), configured: true')
rep('"kyc-number-edit-v1", "passkey-v1"], note:', '"kyc-number-edit-v1", "passkey-v1", "device-approval-v1"], note:')
rep('"/visit-feedback", "/admin/kyc-number"].includes(u.pathname)','"/visit-feedback", "/admin/kyc-number", "/admin/devices/list", "/admin/devices/decide", "/admin/users/create", "/admin/users/disable"].includes(u.pathname)')
rep('    if (u.pathname === "/admin/kyc-number") {','    if (["/admin/devices/list","/admin/devices/decide","/admin/users/create", "/admin/users/disable"].includes(u.pathname)) return json(await dmsDeviceAdminRoute(env,input,u.pathname),200,origin2);\n    if (u.pathname === "/admin/kyc-number") {')
rep('    if (u.pathname === "/admin/password") {','    const deviceApproval=attendanceOnly?null:await dmsDeviceBeforeLogin(env,id,input);\n    if (u.pathname === "/admin/password") {')
rep('      if (!etag) return json({ error: "Password update unavailable. Try again." }, 503, origin2);','      if (!latest) return json({error:"User not found. Use User Management first."},404,origin2);\n      if (!etag) return json({ error: "Password update unavailable. Try again." }, 503, origin2);')
rep('const token = await issueToken(env, id, { ...account, forceChange: account.forceChange === true || isWeakDmsPassword(password) }, attendanceOnly);','const token = await issueToken(env, id, { ...account, deviceApproval, forceChange: account.forceChange === true || isWeakDmsPassword(password) }, attendanceOnly);')
if a.output.exists():raise SystemExit('Refusing to overwrite candidate')
a.output.write_text(s)
print('Candidate created. Deployment disabled; review, test and owner bootstrap first.')
