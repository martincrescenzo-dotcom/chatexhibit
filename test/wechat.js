const P = require('../src/parsers.js'), fs = require('fs'), assert = require('assert');
const r = f => fs.readFileSync(__dirname + '/' + f, 'utf8');
const data = JSON.parse(r('wechat_moect.json'));
const j = P.detect(r('wechat_moect.json'), '周末出行_12345678.json');
assert.equal(j.source, 'WeChat');
assert.equal(j.title, '周末出行（虚构）');
assert.equal(j.messages.length, 11);
assert.deepEqual(j.senders, ['林间', '我', '陈一']);
assert.equal(j.messages[0].system, true);
assert.equal(j.messages[1].date.toISOString(), '2026-10-30T02:11:00.000Z');
assert.equal(j.messages[1].text, '周末去山里走走吧？\n带上相机, "和"热咖啡。');
assert.equal(j.messages[2].text, '- Yes, see you there.');
assert.deepEqual(j.messages.map(m => m.text).filter((_, i) => i !== 1 && i !== 2), [
  '[System message]', '[Image]', '[Voice message]', '我也带上水果。\n↳ 林间: 周末去山里走走吧？',
  '[Forwarded messages]', '[Link]', '[Video]', '[Sticker]', '[File]'
]);
assert(j.messages.every(m => !m.attachment));
assert.equal(P.detect('\ufeff' + r('wechat_moect.json')).source, 'WeChat');

const c = P.detect(r('wechat_moect.csv'), '周末出行_12345678.csv');
assert.equal(c.source, 'WeChat');
const summary = x => x.messages.map(m => [m.date.toISOString(), m.sender, m.text, m.system]);
assert.deepEqual(summary(c), summary(j));

const jsonl = [{ metadata: data.metadata }, ...data.messages].map(x => JSON.stringify(x)).join('\n') + '\n';
assert.deepEqual(summary(P.detect(jsonl, 'chat.jsonl')), summary(j));
assert.deepEqual(summary(P.detect(jsonl)), summary(j));

const fallback = JSON.parse(JSON.stringify(data));
fallback.messages[1].create_time = 0;
fallback.messages[1].sender = '';
fallback.messages[2].create_time = 0;
fallback.messages[2].time_str = '';
fallback.messages[3].kind = 'something-new';
fallback.messages[5].quote = null;
fallback.messages[5].extra = { reply: { sender: '我', type: 34, text: '[语音3"]' } };
const fb = P.detect(JSON.stringify(fallback), 'chat.json');
assert.equal(fb.messages.length, 10);
assert.equal(fb.messages[1].sender, 'demo_林间');
assert.equal(fb.messages[1].date.toISOString(), '2026-10-30T02:11:00.000Z');
assert.equal(fb.messages[2].text, '[Other message]');
assert.equal(fb.messages[4].text, '我也带上水果。\n↳ 我: [Voice message]');

const partialRows = [
  '时间,会话,发送者,类型,内容,消息ID,部分记录（来源数据不完整）',
  '2026-10-30 10:11:00,测试,林间,文本,你好,-123,是',
  '2026-02-30 10:11:00,测试,林间,文本,invalid date,2,是'
].join('\r\n');
assert.equal(P.detect(partialRows).messages.length, 1);

const excel = [
  '部分记录（来源数据不完整）,,,,,,,,,',
  '时间,会话,发送者,发送者 UID,消息类型,内容,消息 ID,附件路径,资源说明,内容分段',
  '2026-10-30 10:11:00,测试,林间,demo_a,文本,第一段,-123,,,1/2',
  '2026-10-30 10:11:00,测试,林间,demo_a,文本,第二段,-123,,,2/2',
  '2026-10-30 10:12:00,测试,我,demo_b,图片,[图片],124,demo_assets/photo.jpg,,1/1'
].join('\n');
const ex = P.detect(excel, 'excel.csv');
assert.equal(ex.source, 'WeChat');
assert.deepEqual(ex.messages.map(m => [m.sender, m.text]), [['林间', '第一段第二段'], ['我', '[Image]']]);

const multi = P.detect(r('wechat_moect.csv') + '2026-10-31 09:00:00,另一个会话,我,文本,另一段对话,99\r\n', 'multi.csv');
assert.equal(multi.conversations.length, 2);
assert.equal(multi.title, '另一个会话');

const other = JSON.parse(JSON.stringify(data));
other.metadata.application = 'Other';
other.messages = [{ date: '2026-10-30T10:00:00Z', from: 'Alex', text: 'Hello', type: 'message' }];
assert.equal(P.detect(JSON.stringify(other), 'result.json').source, 'Telegram');
console.log('wechat tests pass');
