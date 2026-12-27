// python3 test/make_slack.py /tmp/slack.zip, then serve docs/ under /chatexhibit/ on port 8766
const p = require('/workspace/e2e/node_modules/puppeteer-core'), assert = require('assert');
(async () => {
  const b = await p.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }), pg = await b.newPage(), errs = [];
  pg.on('pageerror', e => errs.push(e.message)); pg.on('dialog', d => { errs.push('dialog:' + d.message()); d.dismiss(); });
  await pg.goto((process.argv[2] || 'http://localhost:8766/chatexhibit') + '/slack-chat-to-pdf/');
  await pg.evaluate(() => localStorage.setItem('cx_pro', '1')); await pg.reload();
  await (await pg.$('#file')).uploadFile('/tmp/slack.zip'); await pg.waitForSelector('#conv option');
  assert.deepEqual(await pg.$$eval('#conv option', o => o.map(x => x.textContent.split(' · ')[0])), ['DM: Alex, Sam Lee', '#general', 'Group DM: Alex, Sam Lee']);
  await pg.click('input[value=exhibit]');
  const rows = () => pg.$$eval('#out .tx tbody tr', t => t.map(x => x.textContent));
  let r = await rows(); assert.equal(r.length, 2); assert(r[1].includes('before: old words') && r[1].includes('after: new words'));
  await pg.select('#conv', '1'); r = await rows(); console.log(r, await pg.$eval('.note', e => e.textContent));
  assert.equal(r.length, 4); assert(r[0].includes('day before'));
  assert(r[1].includes('@Sam Lee see the policy (https://example.com/a?b=1&c=2) in #general <b> @here'));
  assert(r[2].includes('[reply in thread] Read it [edited]')); assert(r[3].includes('bonus.pdf') && r[3].includes('rota.xlsx'));
  assert.deepEqual(errs, []); console.log('slack e2e pass'); await b.close();
})().catch(e => { console.error(e); process.exit(1); });
