import test from 'node:test';
import assert from 'node:assert/strict';
import {createDeviceService,deviceKey,validateNewDso,createDsoProvisioner} from '../server/device-approval.mjs';
const secret=n=>String(n).padStart(64,'0');
function fixture(){
 const map=new Map();
 const service=createDeviceService({read:async p=>structuredClone(map.get(p)),transact:async(p,fn)=>{const next=fn(structuredClone(map.get(p)));map.set(p,structuredClone(next));return next}});
 return {map,service};
}
const approveBootstrap=async f=>{
 const x=await f.service.enrollVerifiedUser({userId:'admin',secret:secret(1),label:'Owner browser'});
 const p='dms_device_approval/admin',row=f.map.get(p)[x.deviceKey];row.status='approved'; // owner-only offline seed in test
 return {userId:'admin',deviceKey:x.deviceKey,deviceEpoch:row.epoch};
};
test('every account including admin begins pending; cannot approve itself',async()=>{
 const f=fixture();const x=await f.service.enrollVerifiedUser({userId:'admin',secret:secret(1)});
 assert.equal(x.status,'pending');await assert.rejects(()=>f.service.assertApproved({userId:'admin',deviceKey:x.deviceKey,deviceEpoch:x.epoch}),/approval required/);
 await assert.rejects(()=>f.service.decide({userId:'admin',deviceKey:x.deviceKey,deviceEpoch:x.epoch},{userId:'admin',deviceKey:x.deviceKey,decision:'approve'}),/approval required/);
});
test('approved admin can approve DSO; only matching proof and epoch work; revoke invalidates prior session',async()=>{
 const f=fixture(),admin=await approveBootstrap(f),userId='01332517848';
 const x=await f.service.enrollVerifiedUser({userId,secret:secret(2),label:'Phone'});
 await assert.rejects(()=>f.service.assertApproved({userId,deviceKey:x.deviceKey,deviceEpoch:x.epoch}));
 await f.service.decide(admin,{userId,deviceKey:x.deviceKey,decision:'approve'});
 const y=await f.service.enrollVerifiedUser({userId,secret:secret(2)});
 assert.equal(y.status,'approved');assert.notEqual(y.epoch,x.epoch);
 assert.equal(await f.service.assertApproved({userId,deviceKey:y.deviceKey,deviceEpoch:y.epoch}),true);
 await assert.rejects(()=>f.service.assertApproved({userId,deviceKey:awaitKeyPlaceholder(),deviceEpoch:y.epoch}));
 await assert.rejects(()=>f.service.decide({userId,deviceKey:y.deviceKey,deviceEpoch:y.epoch},{userId,deviceKey:y.deviceKey,decision:'revoke'}),/Admin permission/);
 await f.service.decide(admin,{userId,deviceKey:y.deviceKey,decision:'revoke'});
 await assert.rejects(()=>f.service.assertApproved({userId,deviceKey:y.deviceKey,deviceEpoch:y.epoch}));
 assert.equal((await f.service.enrollVerifiedUser({userId,secret:secret(2)})).status,'revoked');
});
function awaitKeyPlaceholder(){return 'f'.repeat(64);}
test('admin cannot revoke final approved owner device',async()=>{
 const f=fixture(),admin=await approveBootstrap(f);
 await assert.rejects(()=>f.service.decide(admin,{userId:'admin',deviceKey:admin.deviceKey,decision:'revoke'}),/last approved/);
});
test('device proofs are account bound and no secret stored in registry',async()=>{
 assert.notEqual(await deviceKey('admin',secret(6)),await deviceKey('01332517848',secret(6)));
 const f=fixture(),s=secret(7);await f.service.enrollVerifiedUser({userId:'01332517848',secret:s});
 assert.equal(JSON.stringify([...f.map]).includes(s),false);
 await assert.rejects(()=>deviceKey('admin','short'));
});
test('new DSO validation supports new wallets with an explicit team, not arbitrary roles',()=>{
 assert.deepEqual(validateNewDso({wallet:'848',name:'Test DSO',team:'alamin'}),{id:'01332517848',wallet:'848',name:'Test DSO',dss:'MD. ALAMIN',role:'DSO'});
 assert.throws(()=>validateNewDso({wallet:'800',name:'Test',team:'alamin'}));
 assert.throws(()=>validateNewDso({wallet:'849',name:'Test',team:'admin'}));
});

test('new DSO reservation is disabled until DSS association completes and duplicate fails',async()=>{
 const f=fixture(),admin=await approveBootstrap(f);
 const transact=async(p,fn)=>{const next=fn(structuredClone(f.map.get(p)));f.map.set(p,structuredClone(next));return next};
 const create=createDsoProvisioner({transact,authorize:async s=>{if(s.userId!=='admin')throw Error('Admin only');await f.service.assertApproved(s)},makePasswordRecord:async()=>({passwordHash:'test-only',updatedAt:10})});
 const input={wallet:'848',name:'New DSO',team:'alamin',initialPassword:'Test!Strong9'};
 await assert.rejects(()=>create({userId:'01332517848'},input),/Admin only/);
 const user=await create(admin,input);assert.equal(user.userId,'01332517848');
 assert.equal(f.map.get('user_auth/'+user.userId).enabled,true);
 assert.equal(f.map.get('user_auth/'+user.userId).forceChange,true);
 assert.equal(f.map.get('dss_dso_assignments_common').dso_848.dss,'MD. ALAMIN');
 await assert.rejects(()=>create(admin,input),/already exists/);
 f.map.set('dss_dso_assignments_common',{dso_849:{dso:'849',dss:'MD. SHOFIQ',dsoName:'Someone'}});
 await assert.rejects(()=>create(admin,{...input,wallet:'849'}),/different details/);
 assert.equal(f.map.get('user_auth/01332517849').enabled,false);
});
