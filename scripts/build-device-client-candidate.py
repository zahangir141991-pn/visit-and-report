#!/usr/bin/env python3
"""Generate a staging client and enforcement rules from the current Git checkout.
Does not deploy, overwrite repo files or enable enforcement."""
import argparse, pathlib, json, re, shutil
p=argparse.ArgumentParser();p.add_argument('checkout',type=pathlib.Path);p.add_argument('output',type=pathlib.Path);a=p.parse_args()
root=a.checkout
if a.output.exists():raise SystemExit('Choose an unused output directory')
a.output.mkdir(parents=True)
def output(path,text):
 f=a.output/path;f.parent.mkdir(parents=True,exist_ok=True);f.write_text(text)
def src(path):return (root/path).read_text()
def replace_once(s,x,y):
 if s.count(x)!=1:raise ValueError('Unexpected source occurrence: '+x[:60])
 return s.replace(x,y,1)
def widen(s):
 return s.replace(r'0[1-9]|[1-3]\d|4[0-7]',r'0[1-9]|[1-9]\d').replace('0[1-9]|[1-3][0-9]|4[0-7]','0[1-9]|[1-9][0-9]')
app=widen(src('dms-app.js'))
app=replace_once(app,'        async function authServerRequest(path,input){','''        async function authServerRequest(path,input){
            if(['/login','/passkey/login/finish','/password','/admin/password'].includes(path)&&window.DmsDeviceAdmin)
                input={...input,deviceSecret:window.DmsDeviceAdmin.secret()};''')
app=replace_once(app,'        let commonDssDsoAssignmentsLoaded = false;','''        let commonDssDsoAssignmentsLoaded = false;
        function configuredDsoWallets(){
            const ids=new Set(Array.from({length:47},(_,i)=>String(801+i)));
            for(const wallets of dssDsoAssignmentIndex.values())for(const id of wallets)if(normalizeScopeWallet(id))ids.add(normalizeScopeWallet(id));
            return Array.from(ids).sort((a,b)=>Number(a)-Number(b));
        }
        function refreshConfiguredPasswordUsers(){
            if(currentUser!=='admin')return;
            for(const id of ['admin-password-user','reset-user-select']){
                const group=document.getElementById(id)?.querySelector('optgroup[label="DSO"]');
                if(!group)continue;
                const known=new Set(Array.from(group.options,o=>o.value));
                for(const wallet of configuredDsoWallets()){const user='01332517'+wallet;if(known.has(user))continue;
                    const opt=document.createElement('option');opt.value=user;opt.textContent='DSO - '+wallet;group.append(opt);}
            }
        }''')
app=replace_once(app,'commonDssDsoAssignmentsLoaded=true;dssDsoAssignmentIndex=next;rescopeExcelReports();','commonDssDsoAssignmentsLoaded=true;dssDsoAssignmentIndex=next;rescopeExcelReports();refreshConfiguredPasswordUsers();')
app=replace_once(app,'for(let n=801;n<=847;n++) set.add(String(n));','for(const wallet of configuredDsoWallets()) set.add(wallet);')
app,n=re.subn(r"for \(let i = 801; i <= 847; i\+\+\) \{\s*wallets\.push\('13325178' \+ String\(i - 800\)\.padStart\(2, '0'\)\);\s*\}","for (const wallet of configuredDsoWallets()) wallets.push('1332517'+wallet);",app)
if n!=2:raise ValueError('DSO selectors changed')
app=replace_once(app,"for(let n=801;n<=847;n++)wallets.push('01332517'+String(n));","for(const wallet of configuredDsoWallets())wallets.push('01332517'+wallet);")
app=replace_once(app,' window.clearMtdDegrowthReport?.();',' window.DmsDeviceAdmin?.clear();window.clearMtdDegrowthReport?.();')
output('dms-app.js',app)
index=src('index.html')
index=replace_once(index,'<script id="dms-app-bundle"','<script defer src="assets/device-admin.js?build={{ site.github.build_revision }}"></script><script id="dms-app-bundle"')
output('index.html',index)
output('assets/device-admin.js',src('assets/device-admin.js'))
for path in ('performance/targets.js','performance/analytics.js'):
 output(path,widen(src(path)))
rules=json.loads(src('server/DMS_DATABASE_RULES.json'))
marker='auth.token.dmsAuthenticated === true'
gate="(auth.token.dmsDeviceKey != null && auth.token.dmsDeviceEpoch != null && root.child('dms_device_approval').child(auth.token.dmsUserId).child(auth.token.dmsDeviceKey).child('status').val() === 'approved' && root.child('dms_device_approval').child(auth.token.dmsUserId).child(auth.token.dmsDeviceKey).child('epoch').val() === auth.token.dmsDeviceEpoch)"
count=0
def enforce(v):
 global count
 if isinstance(v,dict):return {k:enforce(x) for k,x in v.items()}
 if isinstance(v,str) and marker in v:
  count+=v.count(marker);return v.replace(marker,marker+' && '+gate)
 return v
rules=enforce(rules)
if count<10:raise ValueError('Not enough DMS rules matched')
if 'dms_device_approval' in rules['rules']:raise ValueError('Device registry existing rules require review')
rules['rules']['dms_device_approval']={'.read':False,'.write':False}
output('server/DMS_DATABASE_RULES_ENFORCE_CANDIDATE.json',json.dumps(rules,ensure_ascii=False,indent=2)+'\n')
print('Candidate only. Matched',count,'existing authenticated checks. Do not publish before owner bootstrap and live rules comparison.')
