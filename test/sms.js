const P = require('../src/parsers.js'), fs = require('fs'), assert = require('assert');
const t = fs.readFileSync(__dirname + '/sms_backup.xml', 'utf8');
const r = P.detect(t, 'sms-20240301.xml'); assert.equal(r.source, 'Android SMS/MMS');
const c = r.conversations; assert.equal(c.length, 3);
const zoe = c.find(x => x.title === 'Zoé "Z" <3 (+33612345678)'); assert(zoe, c.map(x => x.title).join('|'));
assert.equal(zoe.chat.messages.length, 5); // +33 and 0 formats of one number are one conversation
assert.deepEqual(zoe.chat.messages.map(m => m.sender), ['Me', zoe.title, zoe.title, 'Me', 'Me']);
assert.equal(zoe.chat.messages[1].text, 'Line one\nLine two \u{1F600} & more');
assert.equal(zoe.chat.messages[2].text, 'See photo'); assert.equal(zoe.chat.messages[2].files[0].name, 'heater.png'); assert.equal(zoe.chat.messages[2].files[0].type, 'image/png');
assert(zoe.chat.messages[3].text.startsWith('[sending failed]')); assert(zoe.chat.messages[4].text.startsWith('[draft, not sent]'));
assert.equal(zoe.chat.messages[0].date.toISOString(), '2024-03-01T08:00:00.000Z');
const g = c.find(x => /,/.test(x.title)); assert.equal(g.chat.messages[0].sender, zoe.title); assert.equal(g.chat.messages[0].text, 'Subject: Rent\nHi both');
const b = c.find(x => x.title === 'BANK'); assert.equal(b.chat.messages[0].text, 'null and void > ok');
for (const f of fs.readdirSync(__dirname).filter(f => /\.(txt|csv|json)$/.test(f))) assert(!P.isSmsBackup(fs.readFileSync(__dirname + '/' + f, 'utf8')), f);
const big = '<smses count="1"><mms date="1709280000000" msg_box="1" address="+15550001111" contact_name="A"><parts><part seq="0" ct="image/jpeg" cl="a.jpg" data="' + 'A'.repeat(6e7) + '" /></parts></mms></smses>';
const s = Date.now(); assert.equal(P.detect(big).messages[0].files[0].b64.length, 6e7); assert(Date.now() - s < 3000);
console.log('sms backup tests pass');
