import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
const app=fs.readFileSync(new URL('../dms-app.js',import.meta.url),'utf8');
const asset=fs.readFileSync(new URL('../assets/device-admin.js',import.meta.url),'utf8');
test('Device Approval starts hidden and has a separate navigation item and page',()=>{
 assert.match(html,/id="nav-device-approval" onclick="switchTab\('device-approval'\)"/);
 assert.match(html,/id="view-device-approval" class="page hidden" aria-hidden="true"/);
 assert.match(app,/getElementById\('nav-device-approval'\)\?\.classList\.toggle\('hidden', user !== 'admin'\)/);
 assert.match(asset,/deviceView\.append\(devicePanel\)/);
 assert.match(asset,/view\.querySelector\('h2'\)\.after\(panel\)/);
 assert.match(asset,/devicePanel\.innerHTML=.*id="device-admin-rows"/);
 assert.match(asset,/panel\.innerHTML=.*id="device-user-disable-id"/);
});
test('only Admin can open Device Approval; other pages close and old nav highlights clear',()=>{
 const start=app.indexOf('function switchTab(tab) {'),end=app.indexOf('function populateDsoFilter(){',start);
 const els=new Map(),node=(id)=>{if(!els.has(id)){let s=new Set(['hidden']);els.set(id,{classList:{add:(...v)=>v.forEach(x=>s.add(x)),remove:(...v)=>v.forEach(x=>s.delete(x)),contains:x=>s.has(x)},setAttribute(){}});}return els.get(id);};
 let calls=0;
 const ctx={currentUser:'admin',mustChangeDefaultPassword:false,getRoleInfo:()=>({role:ctx.currentUser==='admin'?'Admin':'DSO'}),document:{getElementById:node},closeVisitMenu(){},closeMobileNav(){},syncReportUploadClock(){},db:null,stopCamera(){},deferVisiblePageWork:(tab,f)=>{if(tab==='device-approval')f();},window:{DmsDeviceAdmin:{open:()=>calls++}},setTimeout(){},applyPasswordChangeRequirement(){}};
 vm.createContext(ctx);vm.runInContext(app.slice(start,end),ctx);
 node('view-admin').classList.add('active');node('nav-admin').classList.add('active');ctx.switchTab('device-approval');
 assert.equal(node('view-device-approval').classList.contains('active'),true);assert.equal(node('view-admin').classList.contains('active'),false);assert.equal(node('nav-admin').classList.contains('active'),false);assert.equal(node('nav-device-approval').classList.contains('active'),true);assert.equal(calls,1);
 ctx.switchTab('admin');assert.equal(node('view-device-approval').classList.contains('hidden'),true);assert.equal(node('nav-device-approval').classList.contains('active'),false);
 ctx.currentUser='801';ctx.switchTab('device-approval');assert.equal(node('view-device-approval').classList.contains('hidden'),true);assert.equal(calls,1);
 ctx.currentUser='admin';ctx.mustChangeDefaultPassword=true;ctx.switchTab('device-approval');assert.equal(node('view-device-approval').classList.contains('hidden'),true);assert.equal(node('view-change-pass').classList.contains('active'),true);assert.equal(calls,1);
});
