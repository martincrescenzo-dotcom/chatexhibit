// ChatExhibit app. Everything runs locally in the browser.
const CONFIG = { PAYMENT_LINK: 'https://buy.stripe.com/9B628s14N8d70e3ffd8EM05', PREVIEW_ROWS: 15, PRICE: '€9' };
const T = window.I18N; const LANG = document.documentElement.lang;
const $ = s => document.querySelector(s);
let chat = null, media = new Map(), mediaHash = new Map(), file = { name: '', size: 0, sha: '' };
const isPro = () => localStorage.getItem('cx_pro') === '1';
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const tf = (k, v) => T[k].replace(/\{(\w+)\}/g, (_, n) => v[n]);
const dfmt = d => d.toLocaleDateString(LANG, { year: 'numeric', month: '2-digit', day: '2-digit' });
const tfmt = d => d.toLocaleTimeString(LANG, { hour: '2-digit', minute: '2-digit' });
async function sha256(buf) { const h = await crypto.subtle.digest('SHA-256', buf); return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join(''); }

function toBin(buf) { const u = new Uint8Array(buf), out = []; for (let i = 0; i < u.length; i += 32768) out.push(String.fromCharCode.apply(null, u.subarray(i, i + 32768))); return out.join(''); }
async function loadEmails(list) { // list: [{ name, buf }]
  let parsed; try { parsed = ChatParsers.parseEmails(list.map(x => ({ name: x.name, raw: toBin(x.buf) }))); } catch (e) { parsed = null; }
  if (!parsed || !parsed.messages.length) return alert(T.notChat);
  const shas = new Map(); if (list.length > 1) for (const x of list) shas.set(x.name, { size: x.buf.byteLength, sha: await sha256(x.buf) });
  for (const m of parsed.messages) {
    if (shas.has(m.srcFile)) m.srcHash = shas.get(m.srcFile);
    for (const a of m.files) { a.size = a.bytes.length; a.sha = await sha256(a.bytes); if (/^image\/(jpeg|png|gif|webp)$/.test(a.type)) a.url = URL.createObjectURL(new Blob([a.bytes], { type: a.type })); a.bytes = null; }
  }
  setChat(null, '', parsed);
}
async function loadSms(text) { // Android SMS Backup & Restore XML: photos are base64 inside the file
  let parsed; try { parsed = ChatParsers.parseSmsBackup(text); } catch (e) { parsed = null; }
  if (!parsed || !parsed.messages.length) return alert(T.notChat);
  for (const c of parsed.conversations || [{ chat: parsed }]) for (const m of c.chat.messages) for (const a of m.files) {
    let bin; try { bin = atob(a.b64.replace(/\s+/g, '')); } catch (e) { a.b64 = null; a.size = 0; a.sha = '(unreadable data)'; continue; }
    const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    a.b64 = null; a.size = u.length; a.sha = await sha256(u);
    if (/^image\/(jpeg|png|gif|webp)$/.test(a.type)) a.url = URL.createObjectURL(new Blob([u], { type: a.type }));
  }
  setChat(null, '', parsed);
}
async function loadMeta(jsons, files) { // every conversation in the zip, with its message_1, message_2... files joined
  const list = []; for (const z of jsons) list.push({ name: z.name, text: await z.async('string') });
  const parsed = ChatParsers.parseMetaSet(list);
  if (parsed.badFiles) alert(LANG === 'fr' ? parsed.badFiles + ' fichier(s) de messages illisible(s) dans ce zip : leurs messages manquent.' : parsed.badFiles + ' message file(s) in this zip could not be read: their messages are missing.');
  for (const z of files) { // full paths as keys: file names repeat across conversations
    if (!/(^|\/)messages\//.test(z.name) || /\.(json|html)$/i.test(z.name)) continue;
    const ab = await z.async('arraybuffer');
    mediaHash.set(z.name, { size: ab.byteLength, sha: await sha256(ab) });
    if (/\.(jpe?g|png|gif|webp)$/i.test(z.name)) media.set(z.name, URL.createObjectURL(new Blob([ab])));
  }
  setChat(null, '', parsed);
}
async function loadFile(f) {
  media.clear(); mediaHash.clear();
  const buf = await f.arrayBuffer();
  file = { name: f.name, size: f.size, sha: await sha256(buf) };
  let text, name = f.name;
  if (/\.(eml|mbox|mbx)$/i.test(f.name) || (!/\.(zip|json|jsonl|csv)$/i.test(f.name) && ChatParsers.isEmail(toBin(buf.slice(0, 200000))))) return loadEmails([{ name: f.name, buf }]);
  if (/\.xml$/i.test(f.name)) { const x = new TextDecoder().decode(buf); return ChatParsers.isSmsBackup(x) ? loadSms(x) : alert(T.notChat); }
  if (/\.zip$/i.test(f.name)) {
    const zip = await JSZip.loadAsync(buf);
    const files = Object.values(zip.files).filter(z => !z.dir); let main_ = null;
    const mails = files.filter(z => !/(^|\/)(__MACOSX\/|\._)/.test(z.name) && (/\.(eml|mbx|mbox)$/i.test(z.name) || /(^|\/)mbox$/.test(z.name)));
    if (mails.length && (mails.some(z => /mbo?x$/i.test(z.name)) || !files.some(z => /\.(jsonl?|txt|csv)$/i.test(z.name)))) {
      const list = []; for (const z of mails) list.push({ name: z.name, buf: await z.async('arraybuffer') });
      return loadEmails(list);
    }
    const xmlZ = files.find(z => /\.xml$/i.test(z.name) && !/(^|\/)(__MACOSX\/|\._)/.test(z.name));
    if (xmlZ && !files.some(z => /\.(jsonl?|txt|csv)$/i.test(z.name))) { const x = await xmlZ.async('string'); if (ChatParsers.isSmsBackup(x)) return loadSms(x); }
    const metaZ = files.filter(z => /(^|\/)message_\d+\.json$/i.test(z.name) && !/__MACOSX\/|\/\._/.test(z.name)); // Instagram / Messenger data download
    if (metaZ.length) return loadMeta(metaZ, files);
    if (files.some(z => /(^|\/)message_\d+\.html$/i.test(z.name))) return alert(LANG === 'fr' ? 'Ce fichier est la version HTML du téléchargement Instagram/Messenger. Refaites la demande à Meta en choisissant le format JSON.' : 'This is the HTML version of the Instagram/Messenger download. Ask Meta for it again and choose the JSON format.');
    const convZ = files.find(z => /(^|\/)conversations\.json$/i.test(z.name)); // ChatGPT / Claude data export
    const slackMeta = /(^|\/)((org_)?users|channels|groups|dms|mpims|lists|file_conversations|canvases|huddle_transcripts|integration_logs|content_flags)\.json$/i;
    const dayZ = files.filter(z => /[^\/]\/\d{4}-\d{2}-\d{2}\.json$/.test(z.name) && !/__MACOSX\//.test(z.name)); // Slack: channel/2024-03-15.json
    if (dayZ.length && !convZ) {
      const list = []; for (const z of files) if (dayZ.includes(z) || slackMeta.test(z.name)) list.push({ name: z.name, text: await z.async('string') });
      const parsed = ChatParsers.parseSlackSet(list);
      if (parsed.badFiles) alert(LANG === 'fr' ? parsed.badFiles + ' fichier(s) illisible(s) dans ce zip : des messages ou des noms peuvent manquer.' : parsed.badFiles + ' file(s) in this zip could not be read: messages or names may be missing.');
      return setChat(null, '', parsed);
    }
    if (convZ) {
      text = await convZ.async('string'); name = convZ.name; main_ = convZ;
    } else {
      const main = files.find(z => /result\.json$/i.test(z.name)) || files.find(z => /message_1\.json$/i.test(z.name)) || files.find(z => /messages\.json$/i.test(z.name)) || files.find(z => /\.json$/i.test(z.name) && !slackMeta.test(z.name)) || files.find(z => /\.json$/i.test(z.name)) || files.find(z => /\.(jsonl|txt|csv)$/i.test(z.name));
      if (!main) return alert(T.notChat);
      text = await main.async('string'); name = main.name; main_ = main;
    }
    for (const z of files) {
      if (z === main_ || /\.(jsonl?|txt|csv)$/i.test(z.name)) continue;
      const ab = await z.async('arraybuffer'); const base = z.name.split('/').pop();
      mediaHash.set(base, { size: ab.byteLength, sha: await sha256(ab) });
      if (/\.(jpe?g|png|gif|webp)$/i.test(z.name)) { const u = URL.createObjectURL(new Blob([ab]));
        media.set(base, u); media.set(z.name.replace(/^[^/]*\//, ''), u); }
    }
  } else text = new TextDecoder().decode(buf);
  setChat(text, name);
}
function setChat(text, name, parsed) {
  try { chat = parsed || ChatParsers.detect(text, name); } catch (e) { chat = null; }
  if (!chat || !chat.messages.length) return alert(T.notChat);
  $('#opts').hidden = false;
  setupConversations(chat);
  fillSenders();
  $('#opts').scrollIntoView({ behavior: 'smooth' });
}
function fillSenders() {
  $('#me').innerHTML = chat.senders.map(s => `<option>${esc(s)}</option>`).join('');
  $('#me').selectedIndex = Math.max(0, chat.sms && chat.senders.includes('Me') ? chat.senders.indexOf('Me') : chat.senders.length - 1);
  $('#who').innerHTML = `<option value="">${esc(T.all)}</option>` + chat.senders.map(s => `<option>${esc(s)}</option>`).join('');
  $('#stats').textContent = tf('stats', { src: chat.source, n: chat.messages.length, p: chat.senders.length, m: isMail() || chat.sms ? chat.messages.reduce((s, m) => s + m.files.filter(a => a.url).length, 0) : new Set(media.values()).size });
  if (chat.skipped && isMail()) $('#stats').textContent += ' · ' + tf2('mailSkipped', { n: chat.skipped });
  render();
}
// ChatGPT / Claude exports contain many conversations: default = most recent, optional picker.
let convList = null;
function setupConversations(parsed) {
  convList = parsed.conversations && parsed.conversations.length > 1 ? parsed.conversations : null;
  let box = $('#convPick');
  if (!convList) { if (box) box.hidden = true; return; }
  if (!box) {
    box = document.createElement('div'); box.id = 'convPick'; box.className = 'row';
    box.innerHTML = `<label>${esc(T.conversation || 'Conversation')} <select id="conv"></select></label>`;
    $('#stats').after(box);
    $('#conv').onchange = () => { const keep = convList; chat = keep[+$('#conv').value].chat; convList = keep; ['#from', '#to', '#kw'].forEach(s => $(s).value = ''); fillSenders(); };
  }
  box.hidden = false;
  $('#conv').innerHTML = convList.map((c, i) => `<option value="${i}">${esc(c.title)}${c.date ? ' · ' + dfmt(c.date) : ''}</option>`).join('');
}
const smsNote = () => { const z = Intl.DateTimeFormat().resolvedOptions().timeZone; return LANG === 'fr'
  ? `Ce document reproduit une conversation (${chat.title}) lue dans la sauvegarde Android identifiée ci-dessus par son empreinte SHA-256. Les messages sont numérotés par ordre de date dans cette conversation : les passages omis restent visibles. Les heures utilisent le fuseau horaire de l'appareil qui a créé ce document (${z}). Ce n'est ni une certification d'authenticité ni un conseil juridique.`
  : `This document reproduces one conversation (${chat.title}) read from the Android backup file identified above by its SHA-256 fingerprint. Messages are numbered in date order within that conversation, so omitted ranges are visible. Times use the time zone of the device that made this document (${z}). It is not a certification of authenticity and not legal advice.`; };
const metaNote = () => { const z = Intl.DateTimeFormat().resolvedOptions().timeZone; return LANG === 'fr'
  ? `Ce document reproduit une conversation (${chat.title}) lue dans le téléchargement de données Meta identifié ci-dessus par son empreinte SHA-256. Les messages sont numérotés par ordre de date dans cette conversation : les passages omis restent visibles. Les réactions ne sont pas reproduites. Les heures utilisent le fuseau horaire de l'appareil qui a créé ce document (${z}). Ce n'est ni une certification d'authenticité ni un conseil juridique.`
  : `This document reproduces one conversation (${chat.title}) read from the Meta data download identified above by its SHA-256 fingerprint. Messages are numbered in date order within that conversation, so omitted ranges are visible. Reactions are not reproduced. Times use the time zone of the device that made this document (${z}). It is not a certification of authenticity and not legal advice.`; };
const slackNote = () => { const z = Intl.DateTimeFormat().resolvedOptions().timeZone; return LANG === 'fr'
  ? `Ce document reproduit une conversation (${chat.title}) lue dans l'export Slack identifié ci-dessus par son empreinte SHA-256. Les messages sont numérotés par ordre de date dans cette conversation : les passages omis restent visibles. [edited] signale un message modifié ; l'ancien texte n'apparaît que si l'export le contient. Les fichiers partagés sont cités par leur nom, car l'export Slack ne contient que des liens. Les réactions ne sont pas reproduites. Les heures utilisent le fuseau horaire de l'appareil qui a créé ce document (${z}). Ce n'est ni une certification d'authenticité ni un conseil juridique.`
  : `This document reproduces one conversation (${chat.title}) read from the Slack export identified above by its SHA-256 fingerprint. Messages are numbered in date order within that conversation, so omitted ranges are visible. [edited] marks a message that was changed; its earlier wording appears only if the export contains it. Shared files are listed by name, because a Slack export holds links, not the files. Reactions are not reproduced. Times use the time zone of the device that made this document (${z}). It is not a certification of authenticity and not legal advice.`; };
const isMail = () => chat && chat.source === 'Email';
const MAIL_T = { en: { mailSkipped: 'Emails left out because they have no readable date: {n}', mailNote: 'This document reproduces emails read from the file identified above by its SHA-256 fingerprint. Emails are numbered in date order across that file, so omitted ranges are visible. Date and Time columns use the time zone of the device that made this document ({z}); each email also shows its own Date header. HTML emails are shown as text. It is not a certification of authenticity and not legal advice.', mailOf: 'Transcript of', mailSrc: 'emails' },
  fr: { mailSkipped: 'E-mails laissés de côté, faute de date lisible : {n}', mailNote: "Ce document reproduit des e-mails lus dans le fichier identifié ci-dessus par son empreinte SHA-256. Les e-mails sont numérotés par ordre de date dans ce fichier : les passages omis restent visibles. Les colonnes Date et Heure utilisent le fuseau horaire de l'appareil qui a créé ce document ({z}) ; chaque e-mail affiche aussi son propre en-tête Date. Les e-mails HTML sont affichés en texte. Ce n'est ni une certification d'authenticité ni un conseil juridique.", mailOf: 'Transcription de', mailSrc: "e-mails" } };
const tf2 = (k, v) => (MAIL_T[LANG] || MAIL_T.en)[k].replace(/\{(\w+)\}/g, (_, n) => v[n]);
const atts = m => m.attachment ? [m.attachment, ...(m.moreAtt || [])] : [];
function attHtml(m, small) {
  let b = '';
  for (const a of m.files || []) b += (a.url ? `<img src="${a.url}" alt="" class="${small ? 'sm' : ''}">` : '') + `<div class="att">[${esc(T.attachment)}: ${esc(a.name)}]</div>`;
  for (const a of atts(m)) { const u = media.get(a) || media.get(a.split('/').pop());
    b += u ? `<img src="${u}" alt="" class="${small ? 'sm' : ''}">` : `<div class="att">[${esc(T.attachment)}: ${esc(a)}]</div>`; }
  if (m.omitted) b += `<div class="att">[${esc(T.mediaOmitted)}]</div>`;
  return b;
}
function selection() {
  const from = $('#from').value ? new Date($('#from').value + 'T00:00') : null, to = $('#to').value ? new Date($('#to').value + 'T23:59:59') : null;
  const kw = $('#kw').value.trim().toLowerCase(), who = $('#who').value, sys = $('#showSystem').checked;
  return chat.messages.map((m, i) => ({ m, n: i + 1 })).filter(({ m }) =>
    (sys || !m.system) && (!from || m.date >= from) && (!to || m.date <= to) && (!who || m.sender === who) && (!kw || (m.text + ' ' + (m.attachment || '') + ' ' + (m.files || []).map(a => a.name).join(' ')).toLowerCase().includes(kw)));
}
function render() {
  if (!chat) return;
  const pro = isPro(), mode = document.querySelector('input[name=mode]:checked').value;
  document.body.classList.toggle('pro', pro);
  $('#paywall').hidden = pro || mode !== 'exhibit'; $('#planNote').textContent = pro ? T.unlocked : '';
  $('#exOpts').hidden = mode !== 'exhibit';
  $('#out').innerHTML = mode === 'exhibit' ? renderExhibit(pro) : renderChat();
}
function renderChat() {
  const me = $('#me').value, sys = $('#showSystem').checked;
  const msgs = chat.messages.filter(m => sys || !m.system);
  const first = chat.messages[0].date, last = chat.messages[chat.messages.length - 1].date;
  let h = `<div class="cover"><h2>${esc(chat.senders.join(' & ').slice(0, 140))}</h2><p>${chat.source} · ${dfmt(first)} – ${dfmt(last)} · ${msgs.length} ${esc(T.messages)}</p></div>`;
  let lastDay = '';
  for (const m of msgs) {
    const day = m.date.toDateString();
    if (day !== lastDay) { h += `<div class="day"><span>${m.date.toLocaleDateString(LANG, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</span></div>`; lastDay = day; }
    if (m.system) { h += `<div class="sys">${esc(m.text)}</div>`; continue; }
    h += `<div class="msg ${m.sender === me ? 'me' : ''}">${m.sender === me ? '' : `<div class="who">${esc(m.sender)}</div>`}${attHtml(m)}${esc(m.text)}<time>${tfmt(m.date)}</time></div>`;
  }
  if (!isPro()) h += `<div class="wm">${esc(T.brand)} · martincrescenzo-dotcom.github.io/chatexhibit</div>`;
  return h;
}
function renderExhibit(pro) {
  const label = ($('#label').value.trim() || 'A').replace(/[^\w\-.]/g, '').slice(0, 12) || 'A';
  const sel = selection(); const total = chat.messages.length;
  const first = sel.length ? sel[0].m.date : chat.messages[0].date, last = sel.length ? sel[sel.length - 1].m.date : chat.messages[total - 1].date;
  const counts = new Map(); sel.forEach(({ m }) => m.sender && counts.set(m.sender, (counts.get(m.sender) || 0) + 1));
  const ref = n => `${label}-${String(n).padStart(4, '0')}`;
  let h = `<div class="excover"><div class="exlabel">${esc(T.exhibit)} ${esc(label)}</div><h2>${isMail() ? esc(tf2('mailOf', {})) + ' ' + esc(tf2('mailSrc', {})) : esc(T.transcriptOf) + ' ' + esc(chat.source)}</h2><table class="meta">
   <tr><th>${esc(T.participants)}</th><td>${[...counts].map(([s, c]) => `${esc(s)} (${c})`).join('<br>') || '-'}</td></tr>
   <tr><th>${esc(T.period)}</th><td>${dfmt(first)} ${tfmt(first)} – ${dfmt(last)} ${tfmt(last)}</td></tr>
   <tr><th>${esc(T.messages)}</th><td>${tf('selOf', { n: sel.length, t: total })}${sel.length ? ` · ${ref(sel[0].n)} – ${ref(sel[sel.length - 1].n)}` : ''}</td></tr>
   <tr><th>${esc(T.sourceFile)}</th><td>${esc(file.name || 'sample')} (${file.size.toLocaleString(LANG)} bytes)</td></tr>
   <tr><th>SHA-256</th><td class="mono">${file.sha || '-'}</td></tr>
   <tr><th>${esc(T.verify || 'Verify')}</th><td>martincrescenzo-dotcom.github.io/chatexhibit/verify.html</td></tr>
   <tr><th>${esc(T.generated)}</th><td>${new Date().toLocaleString(LANG)}</td></tr></table>
   <p class="note">${esc(isMail() ? tf2('mailNote', { z: Intl.DateTimeFormat().resolvedOptions().timeZone }) + (chat.skipped ? ' ' + tf2('mailSkipped', { n: chat.skipped }) + '.' : '') : chat.sms ? smsNote() : chat.metaZip ? metaNote() : chat.slackZip ? slackNote() : T.coverNote)}</p></div>
  <table class="tx"><thead><tr><th>${esc(T.ref)}</th><th>${esc(T.date)}</th><th>${esc(T.time)}</th><th>${esc(T.sender)}</th><th>${esc(T.message)}</th></tr></thead><tbody>`;
  const rows = pro ? sel : sel.slice(0, CONFIG.PREVIEW_ROWS);
  let prev = 0;
  for (const { m, n } of rows) {
    if (n - prev > 1 && prev !== 0 || (prev === 0 && n > 1)) h += `<tr class="gap"><td colspan="5">${esc(tf('gap', { a: ref(prev + 1), b: ref(n - 1), n: n - prev - 1 }))}</td></tr>`;
    prev = n;
    h += `<tr class="${m.system ? 'sysrow' : ''}"><td class="mono">${ref(n)}</td><td>${dfmt(m.date)}</td><td>${m.date.toLocaleTimeString(LANG, { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</td><td>${esc(m.sender || T.system)}</td><td class="body">${attHtml(m, true)}${esc(m.text)}</td></tr>`;
  }
  if (pro && prev && prev < total) h += `<tr class="gap"><td colspan="5">${esc(tf('gap', { a: ref(prev + 1), b: ref(total), n: total - prev }))}</td></tr>`;
  h += `</tbody></table>`;
  const att = new Map(); for (const { m, n } of sel) for (const a of atts(m)) { const k = mediaHash.has(a) ? a : a.split('/').pop(); const hh = mediaHash.get(k); if (hh && !att.has(k)) att.set(k, { n, ...hh }); }
  sel.forEach(({ m, n }) => { if (m.srcHash) att.set('s' + n, { n, name: m.srcFile, ...m.srcHash }); (m.files || []).forEach((a, i) => att.set('f' + n + '/' + i, { n, name: a.name, size: a.size, sha: a.sha })); });
  if (att.size) {
    h += `<div class="annex"><h3>${esc(T.annex || 'Annex: attachment files and SHA-256')}</h3><table class="tx"><thead><tr><th>${esc(T.ref)}</th><th>${esc(T.annexFile || 'File')}</th><th>${esc(T.annexSize || 'Bytes')}</th><th>SHA-256</th></tr></thead><tbody>`;
    for (const [k, a] of [...att].slice(0, pro ? Infinity : 2)) h += `<tr><td class="mono">${ref(a.n)}</td><td>${esc(a.name || k)}</td><td>${a.size.toLocaleString(LANG)}</td><td class="mono">${a.sha}</td></tr>`;
    h += `</tbody></table></div>`;
  }
  if (!pro && sel.length > rows.length) h += `<div class="locked">${esc(tf('more', { n: sel.length - rows.length }))}</div>`;
  if (!pro) h += `<div class="wm">${esc(T.brand)} · martincrescenzo-dotcom.github.io/chatexhibit</div>`;
  return h;
}
function downloadMarkdown() {
  if (!chat) return;
  const sel = selection();
  const lines = [
    '# ' + chat.source + ' Transcript',
    '',
    '- **Source file:** ' + (file.name || 'sample'),
    '- **SHA-256:** `' + (file.sha || '-') + '`',
    '- **Messages:** ' + sel.length + ' of ' + chat.messages.length,
    '',
    '---',
    '',
  ];
  for (const { m, n } of sel) {
    const ts = dfmt(m.date) + ' ' + tfmt(m.date);
    const who = m.sender || T.system || 'System';
    lines.push('### #' + n + ' · ' + who + ' (' + ts + ')', '', [m.text, ...(m.text && !m.moreAtt ? [] : atts(m).map(a => '[' + a + ']'))].filter(Boolean).join('\n'), '', ...(m.files || []).map(a => '- ' + a.name + ' (' + a.size + ' bytes, SHA-256 `' + a.sha + '`)'), '');
  }
  const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
  const u = URL.createObjectURL(blob);
  const el = document.createElement('a');
  el.href = u;
  el.download = (file.name || 'transcript').replace(/\.[^.]+$/, '') + '.md';
  el.click();
  setTimeout(() => URL.revokeObjectURL(u), 1000);
}
const SAMPLE = `15/03/2024 09:41 - Alex: Hi, can you confirm the deposit of 800 EUR was received?\n15/03/2024 09:52 - Sam: Yes, received yesterday.\n18/03/2024 18:02 - Alex: The heater is still broken, see photo\n18/03/2024 18:02 - Alex: <Media omitted>\n19/03/2024 08:15 - Sam: I will send someone on Friday.\n22/03/2024 19:40 - Alex: Nobody came today.\n25/03/2024 10:03 - Sam: Sorry, next week then.`;
(() => {
  $('#file').accept += ',.eml,.mbox,.mbx,.xml';
  $('#file').onchange = e => e.target.files[0] && loadFile(e.target.files[0]);
  const dz = $('#dz');
  dz.ondragover = e => { e.preventDefault(); dz.classList.add('over'); };
  dz.ondragleave = () => dz.classList.remove('over');
  dz.ondrop = e => { e.preventDefault(); dz.classList.remove('over'); e.dataTransfer.files[0] && loadFile(e.dataTransfer.files[0]); };
  $('#sample').onclick = () => { file = { name: 'sample.txt', size: SAMPLE.length, sha: '' }; sha256(new TextEncoder().encode(SAMPLE)).then(s => { file.sha = s; setChat(SAMPLE, 'sample.txt'); }); };
  ['#me', '#showSystem', '#from', '#to', '#kw', '#who', '#label'].forEach(s => { $(s).oninput = render; $(s).onchange = render; });
  document.querySelectorAll('input[name=mode]').forEach(r => r.onchange = render);
  $('#buy').href = CONFIG.PAYMENT_LINK;
  $('#buy').onclick = () => localStorage.setItem('cx_ret', location.pathname);
  $('#print').onclick = () => { if (!isPro() && document.querySelector('input[name=mode]:checked').value === 'exhibit') { $('#paywall').scrollIntoView({ behavior: 'smooth' }); } window.print(); };
  if ($('#print') && !$('#dlMd')) { const b = document.createElement('button'); b.id = 'dlMd'; b.type = 'button'; b.className = 'btn'; b.textContent = 'Download Markdown (.md)'; b.style.marginLeft = '8px'; b.onclick = downloadMarkdown; $('#print').after(b); }
  if (isPro()) $('#planNote').textContent = T.unlocked;
})();
