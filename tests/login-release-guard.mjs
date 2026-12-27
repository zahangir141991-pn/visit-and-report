// Run in the repository root with node tests/login-release-guard.mjs
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {Script} from 'node:vm';
import assert from 'node:assert/strict';
const html=fs.readFileSync('index.html','utf8').replace(/\r\n?/g,'\n');
const policy=html.match(/script-src-elem ([^;]+)/)[1].split(/\s+/);
assert(policy.includes("'self'") && !policy.includes("'unsafe-inline'"));
const scripts=[...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
const app=scripts.filter(([,attrs])=>attrs.includes('id="dms-app-bundle"'));
assert.equal(app.length,1);
const src=app[0][1].match(/src="([^"]+)"/)?.[1];
assert.equal(src,'dms-app.js?build={{ site.github.build_revision }}');
assert(html.includes('href="'+src+'"'));
for (const [,attrs,body] of scripts) {
  if (/\bsrc=/.test(attrs)) continue;
  new Script(body);
  const hash=createHash('sha256').update(body).digest('base64');
  assert(policy.includes("'sha256-"+hash+"'"),'CSP would block inline script '+hash);
}
const js=fs.readFileSync('dms-app.js','utf8');
new Script(js);
assert.match(js,/async function login\(/);
assert.match(js,/async function signInWithDmsPasskey\(/);
assert.match(js,/function openFilteredWhatsApp\(/);
for(const id of ['login-user','login-pass','login-button','wa-morning','wa-afternoon'])
  assert(html.includes('id="'+id+'"'),id);
console.log('Login bundle, CSP, passkeys and WhatsApp controls OK');
