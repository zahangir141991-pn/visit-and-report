import fs from 'node:fs';
import {createHash} from 'node:crypto';
const file = new URL('../index.html', import.meta.url);
const source = fs.readFileSync(file, 'utf8');
const hashes = [...source.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
  .filter(([,attrs,body]) => !/\bsrc\s*=/i.test(attrs) && body.trim())
  .map(([,attrs,body]) => {
    if (/{{\s*site\.|{%\s/.test(body)) throw Error('Inline scripts must remain stable after GitHub Pages rendering.');
    return "'sha256-"+createHash('sha256').update(body.replace(/\r\n?/g,'\n')).digest('base64')+"'";
  });
const updated = source.replace(/(script-src-elem [^;]*?)(?: __DMS_INLINE_HASHES__|(?: 'sha256-[^']+')+);/, (_,prefix)=>prefix+' '+hashes.join(' ')+';');
if (!updated.includes(hashes.join(' '))) throw Error('Missing script-src-elem policy');
if (process.argv.includes('--check')) {
  if(updated!==source) throw Error('CSP hashes stale. Run node scripts/update-dms-csp.mjs');
} else fs.writeFileSync(file,updated);
