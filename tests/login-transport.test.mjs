import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
const code=source.slice(source.indexOf('async function authServerRequest('),source.indexOf('async function signInDmsServer('));
const official='https://zahangir141991-pn.github.io';
function fixture(origin,statuses){
 const calls=[];
 const context=vm.createContext({location:{origin},DMS_AUTH_SERVER:'https://example.invalid',AbortController,setTimeout,clearTimeout,dmsLoginTiming:null,addDmsLoginTiming(){},fetch:async (url,opts)=>{
   calls.push({url,opts});
   const [status,data]=statuses.shift()||[200,{ok:true}];
   return {status,ok:status===200,json:async()=>data};
 }});
 vm.runInContext(code,context);return {context,calls};
}
test('only three official-origin login routes use the compact JSON transport',async()=>{
 for(const path of ['/login','/passkey/login/start','/passkey/login/finish','/data','/password','/passkey/register/start']){
   const {context,calls}=fixture(official,[]);
   await context.authServerRequest(path,{example:'synthetic'});
   const opts=calls[0].opts;
   assert.equal(opts.headers['Content-Type'],['/login','/passkey/login/start','/passkey/login/finish'].includes(path)?'text/plain;charset=UTF-8':'application/json');
   assert.equal(opts.credentials,'omit');assert.equal(opts.mode,'cors');assert.equal(opts.cache,'no-store');
   assert.deepEqual(JSON.parse(opts.body),{example:'synthetic'});
 }
 const alternate=fixture('https://example.invalid',[]);await alternate.context.authServerRequest('/login',{});
 assert.equal(alternate.calls[0].opts.headers['Content-Type'],'application/json');
});
test('only a pre-auth JSON format rejection retries the older request format',async()=>{
 const {context,calls}=fixture(official,[[415,{error:'JSON required'}],[200,{ok:true}]]);
 await context.authServerRequest('/login',{example:'synthetic'});
 assert.equal(calls.length,2);
 assert.equal(calls[0].opts.headers['Content-Type'],'text/plain;charset=UTF-8');
 assert.equal(calls[1].opts.headers['Content-Type'],'application/json');
 assert.equal(calls[0].opts.body,calls[1].opts.body);assert.equal(calls[0].opts.signal,calls[1].opts.signal);
 for(const [status,error] of [[401,'Invalid credentials'],[403,'Denied'],[429,'Too many requests'],[503,'Unavailable'],[415,'Different error']]){
   const f=fixture(official,[[status,{error}]]);
   await assert.rejects(f.context.authServerRequest('/login',{}),e=>e.status===status);
   assert.equal(f.calls.length,1);
 }
});
