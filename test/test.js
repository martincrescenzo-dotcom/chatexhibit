const P = require('../src/parsers.js'), fs = require('fs'), assert = require('assert');
const r = f => fs.readFileSync(__dirname + '/' + f, 'utf8');
const f = d => `${d.getFullYear()}-${d.getMonth()+1}-${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2,'0')}`;
let x;
x = P.detect(r('android_fr.txt')); assert.equal(x.source,'WhatsApp'); assert(x.messages.length>=4); assert.equal(x.messages[2].text,"Oui ! J'ai hâte 😊\nJe ramène un dessert");
x = P.detect(r('ios_us.txt')); assert.equal(x.source,'WhatsApp'); assert.equal(f(x.messages[1].date),'2024-3-15 21:42'); assert.equal(f(x.messages[3].date),'2024-3-20 0:05'); assert(x.messages[2].attachment);
x = P.detect(r('line_ja.txt')); assert.equal(x.source,'LINE'); assert.equal(x.messages.length,4); assert.equal(x.messages[1].text,'明日は\nよろしく'); assert(x.messages[2].omitted); assert.equal(f(x.messages[3].date),'2024-1-16 9:00');
x = P.detect(r('line_en.txt')); assert.equal(x.source,'LINE'); assert.equal(f(x.messages[1].date),'2024-1-15 15:05'); assert.equal(x.messages[1].sender,'Hanako');
x = P.detect(r('kakao_mobile.txt')); assert.equal(x.source,'KakaoTalk'); assert.equal(x.messages.length,3); assert.equal(f(x.messages[0].date),'2024-1-15 15:20'); assert.equal(x.messages[1].text,'네 안녕하세요\n두번째 줄'); assert.equal(f(x.messages[2].date),'2024-1-16 0:05'); assert(x.messages[2].omitted);
x = P.detect(r('kakao_pc.txt')); assert.equal(x.source,'KakaoTalk'); assert.equal(x.messages.length,3); assert.equal(f(x.messages[2].date),'2024-1-16 9:05'); assert.equal(x.messages[0].sender,'홍길동');
x = P.detect(r('kakao.csv'),'kakao.csv'); assert.equal(x.source,'KakaoTalk'); assert.equal(x.messages[0].text,'안녕, 반가워');
x = P.detect(r('telegram.json'),'result.json'); assert.equal(x.source,'Telegram'); assert.equal(x.messages[1].text,'see https://x.y'); assert.equal(x.messages[2].attachment,'photos/photo_1.jpg'); assert(x.messages[3].system);
console.log('all parser tests pass');
x = P.detect(r('messenger.json'),'message_1.json'); assert.equal(x.source,'Messenger/Instagram'); assert.equal(x.messages.length,3); assert.equal(x.messages[0].text,'Hi'); assert.equal(x.messages[1].text,'Café demain ?'); assert.equal(x.messages[1].sender,'José Ruiz'); assert(x.messages[2].attachment);
x = P.detect(r('messenger.json'),'instagram-message_1.json'); assert.equal(x.source,'Instagram');
x = P.detect(r('telegram.json'),'result.json'); assert.equal(x.source,'Telegram');
console.log('meta tests pass');
x = P.detect(r('discord.json'),'Direct Messages - alex [2].json'); assert.equal(x.source,'Discord'); assert.equal(x.messages.length,4); assert.equal(x.messages[0].sender,'Alex'); assert.equal(x.messages[1].text,'stop messaging me (edited)'); assert(x.messages[2].attachment); assert(x.messages[3].system);
x = P.detect(r('discord.csv'),'alex.csv'); assert.equal(x.source,'Discord'); assert.equal(x.messages[0].text,'hey, you'); assert(x.messages[1].attachment);
x = P.detect(r('telegram.json'),'result.json'); assert.equal(x.source,'Telegram'); x = P.detect(r('messenger.json'),'message_1.json'); assert.equal(x.source,'Messenger/Instagram');
console.log('discord tests pass');
x = P.detect(r('gchat.json'),'messages.json'); assert.equal(x.source,'Google Chat'); assert.equal(x.messages.length,3); assert.equal(x.messages[0].sender,'Alex Martin'); assert.equal(x.messages[1].attachment,'File-invoice.pdf'); assert.equal(x.messages[0].date.toISOString(),'2023-01-09T15:04:05.000Z');
x = P.detect(r('discord.json'),'d.json'); assert.equal(x.source,'Discord'); x = P.detect(r('messenger.json'),'message_1.json'); assert.equal(x.source,'Messenger/Instagram');
console.log('gchat tests pass');

x = P.detect(r('slack.json'),'general/2024-03-15.json'); assert.equal(x.source,'Slack'); assert.equal(x.messages.length,4); assert.equal(x.messages[0].sender,'U001'); assert.equal(x.messages[0].text,'Can you confirm the Q3 bonus figures?'); assert.equal(x.messages[2].attachment,'bonus-sheet.pdf'); assert(x.messages[3].system); assert.equal(x.messages[0].date.toISOString(),'2024-03-15T19:02:00.000Z');
x = P.detect(r('slack_users.json'),'slack-export.json'); assert.equal(x.source,'Slack'); assert.equal(x.messages.length,3); assert.equal(x.messages[0].sender,'Alex'); assert.equal(x.messages[1].sender,'Sam'); assert(x.messages[2].system);
x = P.detect(r('gchat.json'),'messages.json'); assert.equal(x.source,'Google Chat'); x = P.detect(r('discord.json'),'d.json'); assert.equal(x.source,'Discord');
console.log('slack tests pass');

x = P.detect(r('imessage.txt'),'+15558675309.txt'); assert.equal(x.source,'iMessage'); assert.equal(x.messages.length,4); assert.equal(x.messages[0].sender,'+15558675309'); assert.equal(f(x.messages[0].date),'2022-5-17 17:29'); assert.equal(x.messages[1].text,'Hi!\n\nSecond paragraph'); assert.equal(f(x.messages[2].date),'2022-5-18 9:05'); assert.equal(x.messages[3].attachment,'IMG_0001.HEIC');
x = P.detect(r('imazing.csv'),'Messages - Alex.csv'); assert.equal(x.source,'iMessage'); assert.equal(x.messages.length,2); assert.equal(x.messages[0].sender,'Alex'); assert.equal(x.messages[1].sender,'Me'); assert.equal(x.messages[1].text,'ok, see you');
x = P.detect(r('ios_us.txt')); assert.equal(x.source,'WhatsApp'); x = P.detect(r('kakao.csv'),'kakao.csv'); assert.equal(x.source,'KakaoTalk');
console.log('imessage tests pass');


x = P.detect(r('chatgpt_conversations.json'),'conversations.json'); assert.equal(x.source,'ChatGPT'); assert.equal(x.conversations.length,2); assert.equal(x.title,'Deposit dispute notes'); assert.equal(x.messages.length,2); assert.equal(x.messages[0].sender,'You'); assert.equal(x.messages[0].text,'Did the landlord confirm the 800 EUR deposit?'); assert.equal(x.messages[0].attachment,'file-ABC123'); assert.equal(x.messages[1].sender,'ChatGPT'); assert(!x.messages.some(m => /discarded|edited away/.test(m.text))); assert.equal(x.messages[0].date.toISOString(),'2024-03-09T16:00:20.000Z'); assert.equal(x.conversations[1].chat.messages[1].text,'Old answer');
x = P.detect(r('claude_conversations.json'),'conversations.json'); assert.equal(x.source,'Claude'); assert.equal(x.conversations.length,2); assert.equal(x.title,'Lease question'); assert.equal(x.messages.length,2); assert.equal(x.messages[0].sender,'You'); assert.equal(x.messages[1].sender,'Claude'); assert.equal(x.messages[1].text,'Only for itemised damage or unpaid rent.\n\nAsk for the breakdown in writing.'); assert.equal(x.conversations[1].title,'Letter summary'); assert.equal(x.conversations[1].chat.messages.length,2); assert.equal(x.conversations[1].chat.messages[0].attachment,'letter.pdf');
x = P.detect(r('slack.json'),'general/2024-03-15.json'); assert.equal(x.source,'Slack'); x = P.detect(r('telegram.json'),'result.json'); assert.equal(x.source,'Telegram'); x = P.detect(r('messenger.json'),'message_1.json'); assert.equal(x.source,'Messenger/Instagram');
console.log('chatgpt/claude tests pass');
x = P.detect(r('line_en_prefix.txt')); assert.equal(x.source,'LINE'); assert.equal(f(x.messages[1].date),'2024-1-5 15:05'); assert.equal(f(x.messages[2].date),'2024-1-13 9:00'); console.log('line prefix tests pass');

require('./wechat.js');
