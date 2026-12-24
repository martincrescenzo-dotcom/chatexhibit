// python3 test/make_email.py /tmp/cx_mail && node test/email.js
const P = require('../src/parsers.js'), fs = require('fs'), assert = require('assert'), crypto = require('crypto');
const d = '/tmp/cx_mail/', bin = f => fs.readFileSync(d + f).toString('latin1'), exp = JSON.parse(fs.readFileSync(d + 'expected.json'));
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const check = (r, label) => {
  assert.deepEqual(r.messages.map(m => m.text.match(/^Subject: (.*)/)[1].slice(0, 5)), ['Re: d', 'Dépôt', 'latin'], label);
  const [b, a, c] = r.messages;
  assert(a.text.includes('réponse demandée avant la fin du mois €€€'), label + a.text); assert(a.text.includes('Le dépôt de 800 € ?\nFrom here')); assert(!a.text.includes('HTML version'));
  assert(a.text.includes('To: Sam Lee <sam@example.com>, bob@example.com')); assert.equal(a.sender, 'Dupont, Zoé <zoe@example.com>');
  assert(c.sender === a.sender || c.sender === 'ZOE <zoe@example.com>'); assert.equal(r.senders.length, 2);
  assert.equal(a.date.toISOString(), '2024-03-06T04:30:00.000Z'); assert(c.text.endsWith('Été à Noël'));
  assert(b.text.endsWith('Hello & thanks Zoé\nLine two\nx < 3'), JSON.stringify(b.text));
  assert.deepEqual(a.files.map(f => [f.name, f.bytes.length, sha(f.bytes)]), exp[0].files, label);
};
const r = P.parseEmails([1, 2, 3, 4].map(i => ({ name: i + '.eml', raw: bin(i + '.eml') }))); check(r, 'eml'); assert.equal(r.skipped, 1);
check(P.parseEmails([{ name: 'all.mbox', raw: bin('all.mbox') }]), 'mbox');
assert(P.isEmail(bin('1.eml'))); for (const f of fs.readdirSync(__dirname).filter(f => /\.(txt|csv|json)$/.test(f))) assert(!P.isEmail(fs.readFileSync(__dirname + '/' + f).toString('latin1')), f);
console.log('email tests pass');
