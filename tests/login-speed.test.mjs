import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
const code=source.slice(source.indexOf('let dmsLoginTiming=null;'),source.indexOf('const DMS_AUTH_SERVER='));
function fixture(hash){
 let now=100;const frames=[],panels=[];
 const node=()=>({style:{},children:[],appendChild(v){this.children.push(v)},addEventListener(){},setAttribute(){}});
 const c=vm.createContext({location:{hash},document:{getElementById:()=>null,createElement:node,body:{appendChild:v=>panels.push(v)}},performance:{now:()=>now},requestAnimationFrame:fn=>frames.push(fn),currentUser:true,appSessionGeneration:1});
 vm.runInContext(code,c);return {c,panels,frames,advance:v=>{now+=v},flush:()=>{while(frames.length)frames.shift()()}};
}
test('login speed diagnostic is strictly opt in and shows duration only',()=>{
 const disabled=fixture('');assert.equal(disabled.c.beginDmsLoginTiming('Password'),null);
 const f=fixture('#login-speed'),t=f.c.beginDmsLoginTiming('Password');
 f.advance(800);f.c.addDmsLoginTiming(t,'Password server',t.start);
 f.advance(600);t.uiStarted=1500;f.advance(50);f.c.finishDmsLoginTiming(t);f.flush();
 assert.equal(f.panels.length,1);
 assert.match(f.panels[0].children[0].textContent,/Password Login: 1.45 s/);
 assert.match(f.panels[0].children[1].textContent,/Password server: 0.80 s/);
 assert.ok(!('userId' in t));assert.ok(!('token' in t));
});
test('a diagnostic never appears after logout or a new session',()=>{
 const f=fixture('#login-speed'),t=f.c.beginDmsLoginTiming('Fingerprint');
 f.c.finishDmsLoginTiming(t);f.c.appSessionGeneration++;f.flush();
 assert.equal(f.panels.length,0);
});
