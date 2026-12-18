import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
const source=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
const between=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)));
test('login exchanges server token for matching Firebase identity with tab session persistence',async()=>{
 const calls=[];const auth={setPersistence:async v=>calls.push(v),signInWithCustomToken:async token=>{calls.push(token);return {user:{uid:'dms_admin'}}},signOut:async()=>calls.push('signOut')};
 const firebase={auth:Object.assign(()=>auth,{Auth:{Persistence:{SESSION:'SESSION'}}})};
 const context=vm.createContext({firebase,getDeviceId:()=> 'test-device',getDeviceLabel:()=> 'Test browser',navigator:{userAgent:'Test agent'},dmsSignOutPromise:Promise.resolve(),authServerRequest:async(path,input)=>{calls.push([path,input]);return {userId:'admin',token:'signed-token'}},ensureFirebaseSdk:async()=>{}});
 vm.runInContext(between('async function signInDmsServer(', 'async function authenticatedDatabaseUrl('),context);
 const result=await context.signInDmsServer('admin','test-password');assert.equal(result.userId,'admin');assert.equal(calls[0][0],'/login');assert.equal(calls[0][1].deviceId,'test-device');assert.equal(calls[0][1].deviceLabel,'Test browser');assert.equal(calls[0][1].userAgent,'Test agent');assert.equal(calls[1],'SESSION');assert.equal(calls[2],'signed-token');
 auth.signInWithCustomToken=async()=>({user:{uid:'dms_other'}});await assert.rejects(context.signInDmsServer('admin','test-password'),/identity/);assert.ok(calls.includes('signOut'));
});
test('database URLs require matching authenticated user and reject logout during token refresh',async()=>{
 let resolveToken;const auth={currentUser:{uid:'dms_admin',getIdToken:async()=>'id-token'}};
 const context=vm.createContext({URL,Error,currentUser:'admin',appSessionGeneration:1,firebaseConfig:{databaseURL:'https://visit-report-ea224-default-rtdb.firebaseio.com'},firebase:{auth:()=>auth}});context.window=context;
 vm.runInContext(between('async function authenticatedDatabaseUrl(', 'async function hashPassword('),context);
 const url='https://visit-report-ea224-default-rtdb.firebaseio.com/visit_reports.json?orderBy=%22date%22';
 const result=new URL(await context.authenticatedDatabaseUrl(url,'visit_reports'));assert.equal(result.searchParams.get('auth'),'id-token');assert.equal(result.searchParams.get('orderBy'),'"date"');
 auth.currentUser.uid='dms_other';await assert.rejects(context.authenticatedDatabaseUrl(url,'visit_reports'),/sign in/);auth.currentUser.uid='dms_admin';
 await assert.rejects(context.authenticatedDatabaseUrl('https://evil.example/data.json','visit_reports'),/Unexpected/);
 auth.currentUser.getIdToken=()=>new Promise(resolve=>{resolveToken=resolve});const pending=context.authenticatedDatabaseUrl(url,'visit_reports');context.currentUser=null;context.appSessionGeneration++;resolveToken('old-token');await assert.rejects(pending,/session changed/);
 const release=await context.authenticatedDatabaseUrl('https://visit-report-ea224-default-rtdb.firebaseio.com/dms_app_release.json','dms_app_release');assert.ok(!new URL(release).searchParams.has('auth'));
 await assert.rejects(context.authenticatedDatabaseUrl(url,'visit_reports'),/sign in/);
});
test('private subscriptions from previous login cannot repopulate next session',()=>{
 function Query(){}const attached=[];Query.prototype.on=function(event,callback){attached.push(callback);return callback};
 const context=vm.createContext({firebase:{database:{Query}},currentUser:'admin',appSessionGeneration:1,activeFirebaseSubscriptions:new Set()});
 vm.runInContext(between('function installFirebaseSubscriptionTracking(){','function stopPrivateFirebaseSubscriptions(){'),context);context.installFirebaseSubscriptionTracking();
 let hits=0;new Query().on('value',()=>hits++);attached[0]();assert.equal(hits,1);context.appSessionGeneration++;context.currentUser='01332517801';attached[0]();assert.equal(hits,1);
});
test('every REST transport obtains an auth URL and credential records are never fetched by the client',()=>{
 for(const [a,b] of [['async function fetchFirebaseRestFresh(', 'async function firebaseValueOnce('],['async function visitRestRequest(', 'const visitAttemptsInMemory'],['async function firebaseRestWrite(', 'const resolvedChunkReports']])assert.match(between(a,b),/await authenticatedDatabaseUrl/);
 assert.ok(!source.includes('readCloudAuth('));assert.match(source,/authServerRequest\('\/password'/);assert.match(source,/stopPrivateFirebaseSubscriptions\(\);clearPrivateSessionData/);
});
test('login preparation coalesces focus and login, retries after failure, and invalidates on logout',async()=>{
 let loads=0,sets=0,fail=false,release;
 const auth={setPersistence:async()=>{sets++;if(fail)throw Error('storage unavailable')}};
 const c=vm.createContext({firebase:{auth:Object.assign(()=>auth,{Auth:{Persistence:{SESSION:'SESSION'}}})},dmsSignOutPromise:Promise.resolve(),ensureFirebaseSdk:async()=>{loads++;}});
 vm.runInContext(between('let dmsAuthPreparation=null;', 'async function establishDmsFirebaseSession('),c);
 const warm=c.prepareDmsFirebaseSession();
 assert.equal(c.prepareDmsFirebaseSession(),warm);
 await warm;assert.equal(loads,1);assert.equal(sets,1);
 await c.prepareDmsFirebaseSession();assert.equal(sets,1);
 c.dmsSignOutPromise=new Promise(r=>{release=r});const pending=c.prepareDmsFirebaseSession();
 await Promise.resolve();assert.equal(sets,1);release();await pending;assert.equal(sets,2);
 c.dmsSignOutPromise=Promise.resolve();fail=true;await assert.rejects(c.prepareDmsFirebaseSession(),/storage unavailable/);
 fail=false;await c.prepareDmsFirebaseSession();assert.equal(sets,4);
});
test('a logout during auth prewarm cannot prepare the old session',async()=>{
 let release,sets=0;const c=vm.createContext({firebase:{auth:Object.assign(()=>({setPersistence:async()=>{sets++}}),{Auth:{Persistence:{SESSION:'SESSION'}}})},dmsSignOutPromise:new Promise(r=>{release=r}),ensureFirebaseSdk:async()=>{}});
 vm.runInContext(between('let dmsAuthPreparation=null;', 'async function establishDmsFirebaseSession('),c);
 const old=c.prepareDmsFirebaseSession();c.dmsSignOutPromise=Promise.resolve();release();
 await assert.rejects(old,/Login session changed/);assert.equal(sets,0);await c.prepareDmsFirebaseSession();assert.equal(sets,1);
});
test('session restore keeps fresh claims and expiry checks without waiting for database SDK',async()=>{
 const calls=[],saved={user:'admin',deadline:Date.now()+10000,forceChange:false};
 const account={uid:'dms_admin',getIdTokenResult:async fresh=>{calls.push(['claims',fresh]);return {claims:{dmsAuthenticated:true,dmsUserId:'admin',dmsPasswordChangeRequired:false}}}};
 const c=vm.createContext({sessionStorage:{getItem:()=>JSON.stringify(saved)},DMS_TAB_SESSION_KEY:'tab',loginInProgress:false,currentUser:null,document:{getElementById:()=>null,documentElement:{dataset:{dmsRestoring:'true'}}},firebase:{auth:()=>({onAuthStateChanged(cb){queueMicrotask(()=>cb(account));return ()=>{};}})},ensureFirebaseSdk:async opt=>{calls.push(['sdk',opt?.authOnly]);},isDmsTabSessionActive:()=>true,enterDmsSession:(...args)=>calls.push(['enter',...args]),queueMicrotask,Date});
 vm.runInContext(between('async function resumeDmsSession(){','function clearVisitFormForNewVisit()'),c);
 await c.resumeDmsSession();assert.deepEqual(calls.slice(0,2),[['sdk',true],['claims',true]]);assert.equal(calls[2][0],'enter');assert.equal(calls[2][5].deferStartup,true);assert.equal(calls.length,3);
});
