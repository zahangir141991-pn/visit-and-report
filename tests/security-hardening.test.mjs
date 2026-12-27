import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
const source=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8')+'\n'+fs.readFileSync(new URL('../dms-app.js',import.meta.url),'utf8');
function block(from,to){const start=source.indexOf(from);assert(start>=0);return source.slice(start,source.indexOf(to,start));}
test('all inline script elements are covered by the Pages-stable SHA256 policy',()=>{
 const policy=source.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/)[1];
 const scriptPolicy=policy.match(/script-src-elem ([^;]+)/)[1];
 assert(!scriptPolicy.includes('unsafe-inline'));
 assert(source.indexOf('Content-Security-Policy')<source.indexOf('<script>'));
 for(const [,attrs,body] of source.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)){
  if(/\bsrc\s*=/i.test(attrs)||!body.trim())continue;
  assert(!/{{\s*site\.|{%\s/.test(body));
  const hash=createHash('sha256').update(body.replace(/\r\n?/g,'\n')).digest('base64');
  assert(scriptPolicy.includes("'sha256-"+hash+"'"));
 }
 assert(policy.includes('upgrade-insecure-requests'));
 assert(policy.includes("object-src 'none'"));
});
test('approved external scripts carry SRI; SheetJS is patched and still lazy loaded',()=>{
 assert(!source.includes('xlsx@0.18.5'));
 assert(source.includes('https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js'));
 const blockText=block('const runtimeScriptIntegrity','const firebaseSdkBase');
 for(const key of ['xlsx','chart','firebase-app','firebase-auth','firebase-database']){
  assert.match(blockText,new RegExp("'"+key+"': 'sha384-[A-Za-z0-9+/]{64}'"));
 }
 assert.match(blockText,/script\.integrity = runtimeScriptIntegrity\[key\]/);
 assert.match(blockText,/script\.crossOrigin = 'anonymous'/);
});
test('new password validation is stricter without forcing existing users to reset',()=>{
 const context=vm.createContext({});
 vm.runInContext(block('function isWeakDmsPassword(','async function changePassword()'),context);
 assert.equal(context.isWeakDmsPassword('existing-9'),false);
 assert.equal(context.isWeakNewDmsPassword('existing-9'),true);
 assert.equal(context.isWeakNewDmsPassword('123456789012'),true);
 assert.equal(context.isWeakNewDmsPassword('A-unique-phrase-82'),false);
 assert(!source.includes('userPasswords[user]=pass'));
 assert(!source.includes('let userPasswords'));
});
test('write renewal refreshes token, rejects changed account, and never handles a password',async()=>{
 const account={uid:'dms_801',getIdTokenResult:async flag=>{assert.equal(flag,true);return {claims:{dmsAuthenticated:true,dmsPasswordChangeRequired:false}}}};
 const c=vm.createContext({currentUser:'801',appSessionGeneration:5,firebase:{auth:()=>({currentUser:account})}});
 vm.runInContext(block('let dmsWriteSessionRenewal','async function retryDmsSessionWrite'),c);
 assert.equal(await c.renewDmsSessionForWrite('801',5),true);
 account.getIdTokenResult=async()=>({claims:{dmsAuthenticated:true,dmsPasswordChangeRequired:true}});
 await assert.rejects(c.renewDmsSessionForWrite('801',5));
});
test('unchanged scoped reads progressively back off and update signal resets the backoff',async()=>{
 const delays=[]; const context=vm.createContext({setTimeout:(fn,delay)=>{delays.push({fn,delay});return delays.length},clearTimeout(){}});
 vm.runInContext(fs.readFileSync(new URL('../assets/secure-data.js',import.meta.url),'utf8'),context);
 const api=context.DmsSecureData;
 let paints=0;const db=api.database({ref:()=>({toString:()=>''})},async()=>({row:'unchanged'}));
 db.ref('morning_report_current').on('value',()=>paints++);
 await new Promise(r=>setImmediate(r)); assert.equal(delays.at(-1).delay,300000);
 await delays.at(-1).fn();assert.equal(delays.at(-1).delay,600000);
 await delays.at(-1).fn();assert.equal(delays.at(-1).delay,900000);assert.equal(paints,1);
 db.refreshScopedReads('morning');assert(delays.at(-1).delay<=5000);
});
