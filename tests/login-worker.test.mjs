import test from 'node:test';import assert from 'node:assert/strict';import {webcrypto} from 'node:crypto';
import worker,{normalizeUser,approvedUser,passwordMatches,newPasswordRecord,loginClaims} from '../server/dms-login-worker.mjs';
if(!globalThis.crypto)globalThis.crypto=webcrypto;
const origin='https://zahangir141991-pn.github.io';
let audits=[],auditFails=false;
let account,limits=new Map(),writes=[],env;
const sha=async(id,p)=>Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('dms-v1|'+id+'|'+p))).toString('hex');
const key=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
const der=await crypto.subtle.exportKey('pkcs8',key.privateKey);
env={FIREBASE_SERVICE_ACCOUNT:JSON.stringify({type:'service_account',project_id:'visit-report-ea224',client_email:'test@visit-report-ea224.iam.gserviceaccount.com',private_key:'-----BEGIN PRIVATE KEY-----\n'+Buffer.from(der).toString('base64')+'\n-----END PRIVATE KEY-----'})};
async function run(path,input,options={}){
 const old=globalThis.fetch;globalThis.fetch=async(url,opts={})=>{
  options.onFetch?.(String(url),opts);
  if(opts.method==='PUT'&&String(url).includes('/attendance_server/limits/')&&options.limitPutDelay){await new Promise(resolve=>setTimeout(resolve,options.limitPutDelay));options.onLimitPutDone?.()}
  if(opts.method==='PATCH'&&String(url).endsWith('/.json')){audits.push(JSON.parse(opts.body));return Response.json(true,{status:auditFails?503:200});}
  if(String(url)==='https://oauth2.googleapis.com/token')return Response.json({access_token:'mock',expires_in:3600});
  if(String(url).includes('/attendance_server/limits/')){const path=String(url);if(opts.method==='PUT'){limits.set(path,JSON.parse(opts.body));return Response.json(true)}return Response.json(limits.get(path)||null,{headers:{etag:'"limit"'}})}
  if(String(url).includes('/user_auth/')){if(opts.method==='PUT'){writes.push(JSON.parse(opts.body));return Response.json(true)}return Response.json(account,{headers:{etag:'"account"'}})}
  throw Error('Unexpected URL');
 };
 try{return await worker.fetch(new Request('https://test.workers.dev'+path,{method:options.method||'POST',headers:{Origin:options.origin??origin,'Content-Type':'application/json','CF-Connecting-IP':'192.0.2.1'},body:JSON.stringify(input)}),env)}finally{globalThis.fetch=old}
}
test('approved IDs are exact and legacy 801–847 IDs normalize',()=>{assert.equal(normalizeUser('801'),'01332517801');assert.equal(normalizeUser('845'),'01332517845');assert.equal(normalizeUser('846'),'01332517846');assert.equal(normalizeUser('847'),'01332517847');for(const id of ['admin','zahangir','01332517801','01332517845','01332517846','01332517847'])assert.ok(approvedUser(id));for(const id of ['848','01332517800','01332517848','unknown','../admin'])assert.ok(!approvedUser(id));});
test('hash verification rejects disabled, missing, unknown algorithms and wrong passwords',async()=>{const hash=await sha('admin','known-password');const a={passwordHash:hash};assert.ok(await passwordMatches(a,'admin','known-password'));for(const b of [null,{...a,disabled:true},{...a,enabled:false},{...a,passwordAlgorithm:'unknown'}])assert.ok(!await passwordMatches(b,'admin','known-password'));assert.ok(!await passwordMatches(a,'admin','wrong'));});
test('new password hashes have unique salts and verify only for the correct account',async()=>{const a=await newPasswordRecord('admin','new-long-password'),b=await newPasswordRecord('admin','new-long-password');assert.notEqual(a.passwordHash,b.passwordHash);assert.ok(await passwordMatches(a,'admin','new-long-password'));assert.ok(!await passwordMatches(a,'zahangir','new-long-password'));assert.ok(!await passwordMatches({...a,passwordIterations:1},'admin','new-long-password'));});
test('claims separate Attendance authority from DSO and forced-change users',()=>{assert.equal(loginClaims('admin',{}).attendanceAdmin,true);assert.equal(loginClaims('01332517801',{}).attendanceAdmin,false);assert.equal(loginClaims('admin',{forceChange:true}).attendanceAdmin,false);assert.equal(loginClaims('admin',{forceChange:true}).dmsPasswordChangeRequired,true);assert.ok(!('dmsAuthenticated' in loginClaims('admin',{},true)));});
test('health identifies staged version; cross-project configuration fails closed',async()=>{let r=await worker.fetch(new Request('https://test.workers.dev/health'),env);assert.equal(r.status,200);assert.equal((await r.json()).version,'188');r=await worker.fetch(new Request('https://test.workers.dev/health'),{...env,FIREBASE_DATABASE_URL:'https://other.firebaseio.com'});assert.equal(r.status,503);});
test('routes reject foreign origins, bad bodies and unauthorized accounts',async()=>{assert.equal((await run('/login',{userId:'admin',password:'a'},{origin:'https://evil.example'})).status,403);assert.equal((await run('/login',{userId:'unknown',password:'a'})).status,401);assert.equal((await run('/token',{userId:'01332517801',password:'a'})).status,401);assert.equal((await run('/login',{padding:'x'.repeat(5000)})).status,413);});
test('valid DSO login issues a restricted signed token and returns no account hash',async()=>{limits.clear();account={passwordHash:await sha('01332517801','known-password')};const r=await run('/login',{userId:'801',password:'known-password'});assert.equal(r.status,200);const data=await r.json();assert.ok(!('passwordHash' in data));const [head,payload,signature]=data.token.split('.');assert.ok(await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key.publicKey,Buffer.from(signature,'base64url'),new TextEncoder().encode(head+'.'+payload)));const claims=JSON.parse(Buffer.from(payload,'base64url')).claims;assert.equal(claims.dmsUserId,'01332517801');assert.equal(claims.attendanceAdmin,false);});
test('wrong password never grants a token and attempts are throttled',async()=>{limits.clear();account={passwordHash:await sha('admin','known-password')};for(let i=0;i<10;i++)assert.equal((await run('/login',{userId:'admin',password:'wrong'})).status,401);assert.equal((await run('/login',{userId:'admin',password:'known-password'})).status,429);});
test('password changes require old password and write only the verified account',async()=>{limits.clear();writes=[];account={passwordHash:await sha('admin','old-password'),enabled:true,customField:'preserved'};assert.equal((await run('/password',{userId:'admin',password:'wrong',newPassword:'new-password'})).status,401);assert.equal(writes.length,0);assert.equal((await run('/password',{userId:'admin',password:'old-password',newPassword:'short'})).status,400);const r=await run('/password',{userId:'admin',password:'old-password',newPassword:'new-password'});assert.equal(r.status,200);assert.equal(writes.length,1);assert.equal(writes[0].customField,'preserved');assert.ok(await passwordMatches(writes[0],'admin','new-password'));});
test('admin reset validates administrator credentials and hashes the target password',async()=>{
 limits.clear();writes=[];account={passwordHash:await sha('admin','admin-secret'),forceChange:false};
 const response=await run('/admin/password',{userId:'admin',password:'admin-secret',targetUser:'834',newPassword:'temporary-long-password',forceChange:true});assert.equal(response.status,200);assert.equal(writes.length,1);assert.equal(writes[0].forceChange,true);assert.equal(writes[0].updatedBy,'admin');assert(await passwordMatches(writes[0],'01332517834','temporary-long-password'));
});
test('non-admin and incorrect admin credentials cannot reset passwords',async()=>{
 for(const [id,password]of [['zahangir','dm-secret'],['admin','wrong-password']]){limits.clear();writes=[];account={passwordHash:await sha(id,id==='admin'?'admin-secret':'dm-secret')};const response=await run('/admin/password',{userId:id,password,targetUser:'834',newPassword:'1234',forceChange:true});assert.equal(response.status,id==='admin'?401:403);assert.equal(writes.length,0);}
});
test('admin cannot set a short custom password or reset to a different default',async()=>{
 for(const [newPassword,forceChange]of [['abc',false],['short',true],['1234',true],['1234',false]]){limits.clear();writes=[];account={passwordHash:await sha('admin','admin-secret')};assert.equal((await run('/admin/password',{userId:'admin',password:'admin-secret',targetUser:'834',newPassword,forceChange})).status,400);assert.equal(writes.length,0);}
});


test('legacy 1234 can only obtain a password-change restricted session',async()=>{limits.clear();account={passwordHash:await sha('01332517842','1234'),forceChange:false};const r=await run('/login',{userId:'842',password:'1234'});assert.equal(r.status,200);const data=await r.json();assert.equal(data.forceChange,true);const claims=JSON.parse(Buffer.from(data.token.split('.')[1],'base64url')).claims;assert.equal(claims.dmsPasswordChangeRequired,true);assert.equal(claims.attendanceAdmin,false);});

test('every successful DMS credential login is atomically audited, including default-password accounts',async()=>{limits.clear();audits=[];account={passwordHash:await sha('01332517842','1234'),forceChange:false};const r=await run('/login',{userId:'842',password:'1234',deviceId:'device842',deviceLabel:'Android'});assert.equal(r.status,200);const data=await r.json();assert.equal(audits.length,1);const rows=Object.values(audits[0]);assert.equal(rows.length,2);assert.equal(rows[0].userId,'01332517842');assert.equal(rows[0].passwordChangeRequired,true);assert.equal(rows[0].active,false);assert.equal(rows[0].loginEventId,data.loginAudit.eventKey);assert.ok(!JSON.stringify(audits).includes('passwordHash'));});
test('failed credentials never create login history; audit failure prevents a false-success response',async()=>{limits.clear();audits=[];account={passwordHash:await sha('admin','known-password')};assert.equal((await run('/login',{userId:'admin',password:'wrong'})).status,401);assert.equal(audits.length,0);auditFails=true;try{const r=await run('/login',{userId:'admin',password:'known-password'});assert.equal(r.status,503);assert.ok(!(await r.json()).token);}finally{auditFails=false;}});


test('admin reset requires another selected user and DSO 835 can sign in with the new password',async()=>{
 limits.clear();writes=[];
 account={passwordHash:await sha('admin','admin-secret')};
 for(const targetUser of ['','admin']){
  const response=await run('/admin/password',{userId:'admin',password:'admin-secret',targetUser,newPassword:'new-testing-password'});
  assert.equal(response.status,400);
 }
 assert.equal(writes.length,0);
 const response=await run('/admin/password',{userId:'admin',password:'admin-secret',targetUser:'835',newPassword:'new-testing-password'});
 assert.equal(response.status,200);
 assert.equal((await response.json()).userId,'01332517835');
 account=writes[0];
 const login=await run('/login',{userId:'835',password:'new-testing-password'});
 assert.equal(login.status,200);
 assert.equal((await login.json()).userId,'01332517835');
});

test('account read overlaps eligible rate-limit writes but audit waits for both',async()=>{
 limits.clear();audits=[];account={passwordHash:await sha('admin','known-password')};const events=[];
 const r=await run('/login',{userId:'admin',password:'known-password'},{limitPutDelay:50,onLimitPutDone:()=>events.push('limit-written'),onFetch:(url,opts)=>{if(url.includes('/user_auth/'))events.push('account-read');if(opts.method==='PATCH')events.push('audit')}});
 assert.equal(r.status,200);assert.equal(events.filter(x=>x==='limit-written').length,2);
 assert.ok(events.indexOf('account-read')<events.indexOf('limit-written'));
 assert.ok(events.indexOf('audit')>events.lastIndexOf('limit-written'));
 let reads=0;for(let i=0;i<9;i++)assert.equal((await run('/login',{userId:'admin',password:'wrong'})).status,401);
 const denied=await run('/login',{userId:'admin',password:'known-password'},{onFetch:url=>{if(url.includes('/user_auth/'))reads++}});
 assert.equal(denied.status,429);assert.equal(reads,0);assert.equal(audits.length,1);assert.ok(!(await denied.json()).token);
});
