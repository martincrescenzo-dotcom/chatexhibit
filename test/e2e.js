const p=require('/workspace/e2e/node_modules/puppeteer-core');
(async()=>{const b=await p.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
const JSZipT = require('../src/jszip.min.js'), fsT = require('fs'), assertT = require('assert');
async function aiZip(fx) { const z = new JSZipT(); z.file('user.json', '{"id":"user-x"}'); z.file('conversations.json', fsT.readFileSync(__dirname + '/' + fx, 'utf8')); const out = '/tmp/cx_e2e_' + fx.replace('.json', '.zip'); fsT.writeFileSync(out, await z.generateAsync({ type: 'nodebuffer' })); return out; }
const B='http://localhost:8766/chatexhibit/';
for (const mode of ['free','pro']){
 const pg=await b.newPage(); const errs=[]; pg.on('pageerror',e=>errs.push(e.message)); pg.on('dialog',d=>{errs.push('dialog:'+d.message());d.dismiss()});
 if(mode==='pro'){await pg.goto(B+'thanks.html?session_id=cs_test_abc123');console.log(await pg.$eval('#m',e=>e.textContent));}
 await pg.goto(B+'fr/'); if(mode==='free') await pg.evaluate(()=>localStorage.clear()); await pg.reload();
 for (const f of ['long_fr.txt','sample_ios.zip','line_ja.txt','kakao_pc.txt','telegram.json']) {
  await (await pg.$('#file')).uploadFile(__dirname+'/'+f); await new Promise(r=>setTimeout(r,700));
  const r=await pg.evaluate(()=>({stats:document.querySelector('#stats').textContent,rows:document.querySelectorAll('#out .tx tbody tr').length,gap:document.querySelectorAll('.gap').length,sha:document.querySelector('.meta .mono').textContent.slice(0,12),locked:!!document.querySelector('.locked'),paywall:!document.querySelector('#paywall').hidden}));
  console.log(mode,f,JSON.stringify(r));
 }
 await (await pg.$('#file')).uploadFile(__dirname+'/long_fr.txt'); await new Promise(r=>setTimeout(r,500));
 await pg.type('#kw','deposit'); await new Promise(r=>setTimeout(r,300));
 console.log(mode,'kw', await pg.$$eval('#out .tx tbody tr',t=>t.map(x=>x.textContent.slice(0,90))));
 await pg.pdf({path:`/tmp/cx_${mode}.pdf`,format:'A4'});
 await pg.click('input[value=chat]'); console.log(mode,'chat msgs',await pg.$$eval('#out .msg',x=>x.length));
 await pg.click('input[value=exhibit]'); await pg.$eval('#kw', e => { e.value = ''; e.dispatchEvent(new Event('input')); });
 // ChatGPT / Claude data exports (conversations.json, or the export zip)
 for (const [label, up, src, first, second] of [
  ['chatgpt_conversations.json', __dirname + '/chatgpt_conversations.json', 'ChatGPT', 'Deposit dispute notes', 'Old answer'],
  ['claude_conversations.json', __dirname + '/claude_conversations.json', 'Claude', 'Lease question', 'The letter asks for payment by Friday.'],
  ['chatgpt zip', await aiZip('chatgpt_conversations.json'), 'ChatGPT', 'Deposit dispute notes', 'Old answer'],
  ['claude zip', await aiZip('claude_conversations.json'), 'Claude', 'Lease question', 'The letter asks for payment by Friday.']]) {
  await (await pg.$('#file')).uploadFile(up); await new Promise(r => setTimeout(r, 700));
  const a = await pg.evaluate(() => ({ stats: document.querySelector('#stats').textContent, opts: [...document.querySelectorAll('#conv option')].map(o => o.textContent), pick: !!document.querySelector('#convPick') && !document.querySelector('#convPick').hidden, rows: [...document.querySelectorAll('#out .tx tbody tr')].map(x => x.textContent) }));
  assertT(a.stats.includes(src + ' export') || a.stats.includes('Export ' + src), label + ' source: ' + a.stats); assertT.equal(a.opts.length, 2, label + ' picker'); assertT(a.pick, label + ' picker visible'); assertT(a.opts[0].startsWith(first), label + ' default most recent: ' + a.opts[0]);
  assertT.equal(a.rows.length, 2, label + ' rows'); assertT(!a.rows.join(' ').includes('discarded'), label + ' inactive branch hidden');
  await pg.select('#conv', '1'); await new Promise(r => setTimeout(r, 300));
  const b2 = await pg.$$eval('#out .tx tbody tr', t => t.map(x => x.textContent));
  assertT(b2.some(x => x.includes(second)), label + ' picked conversation: ' + b2.join(' | '));
  console.log(mode, label, JSON.stringify({ stats: a.stats, opts: a.opts, rows: a.rows.length, pickedRows: b2.length }));
 }
 await (await pg.$('#file')).uploadFile(__dirname + '/telegram.json'); await new Promise(r => setTimeout(r, 700));
 console.log(mode, 'picker hidden after non-AI file', await pg.$eval('#convPick', e => e.hidden));
 console.log(mode,'errors',errs); await pg.close();}
await b.close();})();
