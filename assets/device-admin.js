(function(g){
'use strict';
const get=id=>document.getElementById(id);
let scope=0;
function secret(){
 const key='dms_device_proof_v1';
 try{let value=localStorage.getItem(key);if(!/^[a-f0-9]{64}$/.test(value||'')){
  value=Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');
  localStorage.setItem(key,value);
 }return value;}catch(_){throw Error('Enable browser storage before requesting device approval.');}
}
async function api(path,data={}){
 if(typeof currentUser==='undefined'||currentUser!=='admin'||getRoleInfo().role!=='Admin')throw Error('Admin permission required');
 const account=firebase.auth().currentUser;if(!account)throw Error('Sign in again');
 const generation=appSessionGeneration;
 const result=await authServerRequest(path,{...data,idToken:await account.getIdToken()});
 if(currentUser!=='admin'||appSessionGeneration!==generation)throw Error('Login session changed');
 return result;
}
function status(text){const n=get('device-admin-status');if(n)n.textContent=text;}
function userStatus(text){const n=get('device-user-status');if(n)n.textContent=text;}
function button(label,fn){const b=document.createElement('button');b.type='button';b.className='btn btn-sm btn-sec';b.textContent=label;b.addEventListener('click',fn);return b;}
async function loadDevices(){
 if(currentUser!=='admin'||!get('view-device-approval')?.classList.contains('active'))return false;
 const token=++scope;status('Loading…');const body=get('device-admin-rows');if(!body)return false;body.replaceChildren();
 try{
  const data=await api('/admin/devices/list',{targetUser:get('device-admin-user').value.trim()});
  if(token!==scope)return false;
  for(const row of (data.devices||[]).sort((a,b)=>Number(b.requestedAt||0)-Number(a.requestedAt||0))){
   const tr=document.createElement('tr');
   for(const v of [row.userId,row.label,row.status,row.requestedAt?new Date(row.requestedAt).toLocaleString('en-GB',{timeZone:'Asia/Dhaka'}):'—']){const td=document.createElement('td');td.textContent=v;tr.append(td);}
   const actions=document.createElement('td');const choices=row.status==='pending'?['approve','reject']:row.status==='approved'?['revoke']:[];
   for(const decision of choices)actions.append(button(decision[0].toUpperCase()+decision.slice(1),async()=>{
    if(!confirm(decision+' device for '+row.userId+'?'))return;
    try{await api('/admin/devices/decide',{targetUser:row.userId,deviceKey:row.deviceKey,decision});await loadDevices();}catch(e){status(e.message);}
   }));tr.append(actions);body.append(tr);
  }
  status((data.devices||[]).length+' device(s)');return true;
 }catch(e){if(token===scope)status(e.message);return false;}
}
async function createUser(event){
 event.preventDefault();const pass=get('device-admin-new-password'),btn=get('device-admin-create');btn.disabled=true;
 try{const result=await api('/admin/users/create',{wallet:get('new-dso-wallet').value,name:get('new-dso-name').value,team:get('new-dso-team').value,initialPassword:pass.value});
  event.target.reset();userStatus('New DSO created. First password change required: '+result.userId);
  try{await firebaseValueOnce('dss_dso_assignments_common').then(applyCommonDssDsoAssignments);}catch(_){}
 }catch(e){userStatus(e.message);}
 finally{pass.value='';btn.disabled=false;}
}
function mount(){
 const view=get('view-admin'),deviceView=get('view-device-approval');if(!view||!deviceView||get('dms-device-management'))return;
 const panel=document.createElement('section');panel.id='dms-device-management';panel.className='card';panel.style.textAlign='left';
 panel.innerHTML='<h3>User Management</h3><form id="device-admin-form"><div class="morning-actions"><label>DSO Wallet<input id="new-dso-wallet" inputmode="numeric" required placeholder="848"></label><label>DSO Name<input id="new-dso-name" required maxlength="100"></label><label>DSS Team<select id="new-dso-team" required><option value="">Select DSS</option><option value="alamin">Alamin</option><option value="sohag">Sohag</option><option value="rubel">Rubel</option><option value="shofiq">Shofiq</option></select></label><label>Temporary password<input id="device-admin-new-password" type="password" minlength="8" maxlength="256" autocomplete="new-password" required></label></div><button id="device-admin-create" class="btn" type="submit">Add DSO</button></form><div class="morning-actions" style="margin-top:18px"><label>DSO User ID<input id="device-user-disable-id" placeholder="DSO User ID"></label><div id="device-user-actions"></div></div><p id="device-user-status" role="status"></p>';
 const devicePanel=document.createElement('section');devicePanel.id='dms-device-approval';devicePanel.className='card';devicePanel.style.textAlign='left';
 devicePanel.innerHTML='<div class="morning-actions"><label>User ID<input id="device-admin-user" placeholder="All users or specific ID"></label><div id="device-admin-actions"></div></div><div class="table-wrap"><table class="reports-table"><thead><tr><th>User ID</th><th>Device</th><th>Status</th><th>Requested</th><th>Action</th></tr></thead><tbody id="device-admin-rows"></tbody></table></div><p id="device-admin-status" role="status"></p>';
 view.querySelector('h2').after(panel);deviceView.append(devicePanel);get('device-admin-form').addEventListener('submit',createUser);
 get('device-admin-actions').append(button('Refresh devices',loadDevices));
 get('device-user-actions').append(button('Disable selected DSO',async()=>{
  const targetUser=get('device-user-disable-id').value.trim();if(!targetUser||!confirm('Disable this DSO account?'))return;
  try{await api('/admin/users/disable',{targetUser});userStatus('DSO disabled.');}catch(e){userStatus(e.message);}
 }));
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
g.DmsDeviceAdmin={secret,open:loadDevices,clear:()=>{scope++;get('device-admin-form')?.reset();for(const id of ['device-admin-user','device-user-disable-id']){const el=get(id);if(el)el.value='';}get('device-admin-rows')?.replaceChildren();status('');userStatus('');}};
})(globalThis);

