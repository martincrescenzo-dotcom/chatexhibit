// python3 test/make_meta.py /tmp/meta.zip, then serve docs/ under /chatexhibit/ on port 8766
const p = require('/workspace/e2e/node_modules/puppeteer-core'), assert = require('assert');
(async () => {
  const b = await p.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }), pg = await b.newPage(), errs = [];
  pg.on('pageerror', e => errs.push(e.message)); pg.on('dialog', d => { errs.push('dialog:' + d.message()); d.dismiss(); });
  await pg.goto('http://localhost:8766/chatexhibit/instagram-dm-to-pdf/');
  await pg.evaluate(() => localStorage.setItem('cx_pro', '1')); await pg.reload();
  await (await pg.$('#file')).uploadFile('/tmp/meta.zip'); await pg.waitForSelector('#conv option');
  assert.deepEqual(await pg.$$eval('#conv option', o => o.map(x => x.textContent.split(' · ')[0])), ['Zoé <b>', 'Aaron']);
  await pg.click('input[value=exhibit]');
  const rows = await pg.$$eval('#out .tx tbody tr', t => t.map(x => x.textContent)); console.log(rows, await pg.$eval('#stats', e => e.textContent), await pg.$eval('.note', e => e.textContent));
  assert.equal(await pg.$$eval('#out .tx .body img', i => i.length), 2); assert(rows[0].includes('oldest, from file 2')); assert(rows[2].includes('first')); assert(rows[3].includes('second'));
  assert(await pg.$eval('.annex', e => e.textContent.includes('2.png')));
  await pg.select('#conv', '1'); assert.equal(await pg.$$eval('#out .tx tbody tr', t => t.length), 1);
  assert.deepEqual(errs, []); console.log('meta e2e pass'); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
