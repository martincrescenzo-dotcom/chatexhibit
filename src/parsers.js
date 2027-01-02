// Chat export parsers: WhatsApp, Telegram (JSON), Messenger/Instagram (JSON), Discord, Google Chat (Takeout JSON), Slack (workspace export JSON), iMessage/SMS (imessage-exporter TXT, iMazing CSV), Android SMS (SMS Backup & Restore XML), LINE (txt), KakaoTalk (txt/csv), ChatGPT / Claude data exports (conversations.json or zip). WeChat (Moect JSON/JSONL/CSV). Pure, no DOM.
(function (root) {
  const BIDI = /[\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g;
  const norm = t => t.replace(/\r\n?/g, '\n').replace(BIDI, '');
  const msg = (date, sender, text, extra) => Object.assign({ date, sender, text: text || '', attachment: null, omitted: false, system: !sender }, extra || {});
  function finish(messages, source) {
    messages = messages.filter(m => m.date && !isNaN(m.date));
    const counts = new Map();
    for (const m of messages) if (m.sender) counts.set(m.sender, (counts.get(m.sender) || 0) + 1);
    return { source, messages, senders: [...counts.keys()], counts };
  }
  const h24 = (h, ap) => { if (!ap) return h; const pm = /p|오후|午後|下午/i.test(ap); if (pm && h < 12) return h + 12; if (!pm && h === 12) return 0; return h; };

  // ---------- WhatsApp ----------
  const WA_HEAD = /^\[?(\d{1,4})[\/.\-](\d{1,2})[\/.\-](\d{1,4}),?\s+(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?\s*([AaPp]\.?\s?[Mm]\.?)?\]?\s*(?:[-–]\s)?\s*(.*)$/;
  const WA_ATTACH = [
    /<(?:attached|anexado|pièce jointe|adjunto|allegato|Anhang|anexo|joint)\s*:\s*([^>]+)>/i,
    /^(\S+\.\w{2,5})\s+\((?:file attached|fichier joint|archivo adjunto|file allegato|Datei angehängt|arquivo anexado|ficheiro anexado|bestand bijgevoegd)\)/i,
  ];
  const WA_OMIT = /^<?(Media omitted|Médias omis|Multimedia omitido|Media omessi|Medien ausgeschlossen|Mídia oculta|image omitted|video omitted|audio omitted|sticker omitted|GIF omitted|document omitted|imagem ocultada|image absente|vidéo absente|imagen omitida)>?$/i;
  function parseWhatsApp(text) {
    const raw = [];
    for (const line of norm(text).split('\n')) {
      const m = line.match(WA_HEAD);
      if (m) raw.push({ a: +m[1], b: +m[2], c: +m[3], h: +m[4], mi: +m[5], s: +(m[6] || 0), ap: m[7], rest: m[8] });
      else if (raw.length) raw[raw.length - 1].rest += '\n' + line;
    }
    let order = 'DMY';
    if (raw.some(r => r.a > 31)) order = 'YMD'; else if (raw.some(r => r.b > 12)) order = 'MDY'; else if (raw.some(r => r.a > 12)) order = 'DMY';
    else if (raw.some(r => r.ap)) order = 'MDY';
    const out = [];
    for (const r of raw) {
      let d, mo, y;
      if (order === 'YMD') { y = r.a; mo = r.b; d = r.c; } else if (order === 'MDY') { mo = r.a; d = r.b; y = r.c; } else { d = r.a; mo = r.b; y = r.c; }
      if (y < 100) y += 2000;
      const date = new Date(y, mo - 1, d, h24(r.h, r.ap), r.mi, r.s);
      let sender = null, body = r.rest;
      const sm = body.match(/^([^:\n]{1,60}?):\s([\s\S]*)$/) || body.match(/^([^:\n]{1,60}?):$/);
      if (sm) { sender = sm[1].trim(); body = sm[2] || ''; }
      const m = msg(date, sender, body);
      const bc = body.trim();
      for (const re of WA_ATTACH) { const am = bc.match(re); if (am) { m.attachment = am[1].trim(); m.text = bc.replace(am[0], '').trim(); break; } }
      if (WA_OMIT.test(bc)) { m.omitted = true; m.text = ''; }
      out.push(m);
    }
    return finish(out, 'WhatsApp');
  }

  // ---------- Telegram JSON (Telegram Desktop export) ----------
  function parseTelegram(json) {
    const data = typeof json === 'string' ? JSON.parse(json) : json;
    const list = data.messages || (data.chats && data.chats.list && data.chats.list[0] && data.chats.list[0].messages) || [];
    const out = [];
    for (const t of list) {
      const text = Array.isArray(t.text) ? t.text.map(p => typeof p === 'string' ? p : p.text).join('') : (t.text || '');
      const date = t.date_unixtime ? new Date(+t.date_unixtime * 1000) : new Date(t.date);
      if (t.type === 'service') { out.push(msg(date, null, [t.actor, t.action].filter(Boolean).join(' · ') + (text ? ': ' + text : ''))); continue; }
      const m = msg(date, t.from || t.actor || 'Unknown', text);
      const att = t.photo || t.file;
      if (att) { if (/not included|File not included/i.test(att)) m.omitted = true; else m.attachment = att; }
      if (t.sticker_emoji && !text) m.text = t.sticker_emoji;
      out.push(m);
    }
    return finish(out, 'Telegram');
  }

  // ---------- LINE ----------
  const LINE_DATE = /^(\d{4})[\/.\-](\d{1,2})[\/.\-](\d{1,2})(?:\s*\(?[^\t\d]{0,12}\)?)?\s*$/;
  const LINE_MSG = /^(午前|午後|AM|PM)?\s?(\d{1,2}):(\d{2})\s?(AM|PM)?\t([^\t]*)(?:\t([\s\S]*))?$/i;
  // English LINE exports can head each day with "Fri, 01/05/2024" (month/day); the weekday settles day/month order.
  const LINE_DATE_PREFIX = /^(Sun|Mon|Tue|Wed|Thu|Fri|Sat)[a-z]*\.?,?\s+(\d{1,2})\/(\d{1,2})\/(\d{4})\s*$/i;
  function linePrefixedDay(m) {
    const wd = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].indexOf(m[1].slice(0, 3).toLowerCase());
    const a = +m[2], b = +m[3], y = +m[4];
    const c = [[y, a, b]]; if (a !== b) c.push([y, b, a]);
    const ok = c.filter(([Y, M, D]) => { const d = new Date(Y, M - 1, D); return d.getMonth() === M - 1 && d.getDate() === D; });
    return ok.find(([Y, M, D]) => new Date(Y, M - 1, D).getDay() === wd) || ok[0] || c[0];
  }
  function parseLine(text) {
    const out = []; let day = null;
    for (const line of norm(text).split('\n')) {
      const dm = line.match(LINE_DATE);
      if (dm) { day = [+dm[1], +dm[2], +dm[3]]; continue; }
      const dp = line.match(LINE_DATE_PREFIX);
      if (dp) { day = linePrefixedDay(dp); continue; }
      const mm = day && line.match(LINE_MSG);
      if (mm) {
        const date = new Date(day[0], day[1] - 1, day[2], h24(+mm[2], mm[1] || mm[4]), +mm[3]);
        let body = mm[6], sender = mm[5];
        if (body === undefined) { body = sender; sender = null; }
        const m = msg(date, sender || null, body.replace(/^"([\s\S]*)$/, '$1'));
        if (/^\[(Photo|Sticker|Video|File|Voice message|写真|スタンプ|動画|ファイル|ボイスメッセージ|Album|アルバム)\]$/i.test(m.text)) { m.omitted = true; m.attachment = null; m.text = m.text; }
        out.push(m);
      } else if (out.length && day && !/^\[LINE\]|^Saved on|^保存日時/.test(line)) {
        const last = out[out.length - 1]; last.text += '\n' + line.replace(/"$/, '');
      }
    }
    out.forEach(m => m.text = m.text.replace(/"\s*$/, m.text.startsWith('"') ? '' : '"').replace(/\n+$/, ''));
    return finish(out, 'LINE');
  }

  // ---------- KakaoTalk ----------
  // Android/iOS: "2024년 1월 15일 오후 3:20, 홍길동 : 안녕"  or "2024. 1. 15. 오후 3:20, 홍길동 : 안녕"  or EN "January 15, 2024, 3:20 PM, Hong : Hi" / "2024-01-15 15:20, Hong : Hi"
  // PC: "--------------- 2024년 1월 15일 월요일 ---------------" + "[홍길동] [오후 3:20] 안녕"
  const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  const K_MOB_KO = /^(\d{4})(?:년|\.)\s*(\d{1,2})(?:월|\.)\s*(\d{1,2})(?:일|\.)\s*(오전|오후)?\s*(\d{1,2}):(\d{2})(?:\s*(AM|PM))?,\s(.*)$/i;
  const K_MOB_EN = /^([A-Za-z]{3})[a-z]*\.? (\d{1,2}), (\d{4}),? (?:at )?(\d{1,2}):(\d{2})\s*(AM|PM)?,\s(.*)$/i;
  const K_MOB_ISO = /^(\d{4})-(\d{2})-(\d{2}) (\d{1,2}):(\d{2})(?::\d{2})?,\s(.*)$/;
  const K_PC_DAY = /^-{3,}\s*(\d{4})년\s*(\d{1,2})월\s*(\d{1,2})일.*-{3,}\s*$|^-{3,}\s*[A-Za-z]+,\s*([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})\s*-{3,}\s*$/;
  const K_PC_MSG = /^\[([^\]]+)\] \[(오전|오후|AM|PM)?\s?(\d{1,2}):(\d{2})\s?(AM|PM)?\] ([\s\S]*)$/i;
  function kSplit(rest) { const i = rest.indexOf(' : '); return i > 0 && i < 80 ? [rest.slice(0, i).trim(), rest.slice(i + 3)] : [null, rest]; }
  function parseKakao(text) {
    text = norm(text);
    if (/^"?Date"?,"?User"?,"?Message"?/i.test(text)) return parseKakaoCsv(text);
    const out = []; let day = null;
    for (const line of text.split('\n')) {
      let m;
      if ((m = line.match(K_PC_DAY))) { day = m[1] ? [+m[1], +m[2], +m[3]] : [+m[6], MONTHS[m[4].slice(0, 3).toLowerCase()], +m[5]]; continue; }
      if (day && (m = line.match(K_PC_MSG))) { out.push(msg(new Date(day[0], day[1] - 1, day[2], h24(+m[3], m[2] || m[5]), +m[4]), m[1], m[6])); continue; }
      if ((m = line.match(K_MOB_KO))) { const [s, b] = kSplit(m[8]); out.push(msg(new Date(+m[1], +m[2] - 1, +m[3], h24(+m[5], m[4] || m[7]), +m[6]), s, b)); continue; }
      if ((m = line.match(K_MOB_EN)) && MONTHS[m[1].toLowerCase()]) { const [s, b] = kSplit(m[7]); out.push(msg(new Date(+m[3], MONTHS[m[1].toLowerCase()] - 1, +m[2], h24(+m[4], m[6]), +m[5]), s, b)); continue; }
      if ((m = line.match(K_MOB_ISO))) { const [s, b] = kSplit(m[6]); out.push(msg(new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]), s, b)); continue; }
      if (/^(\d{4})(년|\.)\s*\d{1,2}(월|\.)\s*\d{1,2}(일|\.)?\s*(오전|오후)?\s*\d{1,2}:\d{2}\s*$/.test(line)) continue; // date-only separator
      if (out.length && !/님과 카카오톡 대화|^저장한 날짜|^Date Saved|^Talk_|KakaoTalk Chats with/.test(line)) out[out.length - 1].text += '\n' + line;
    }
    out.forEach(m => { m.text = m.text.replace(/\n+$/, ''); if (/^(사진|동영상|이모티콘|Photo|Video|Emoticon|파일: .*|File: .*)$/.test(m.text)) m.omitted = true; });
    return finish(out, 'KakaoTalk');
  }
  function csvRows(t) {
    const rows = []; let row = [], f = '', q = false;
    for (let i = 0; i < t.length; i++) { const c = t[i];
      if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
      else if (c === '"') q = true; else if (c === ',') { row.push(f); f = ''; } else if (c === '\n') { row.push(f); rows.push(row); row = []; f = ''; } else f += c; }
    if (f || row.length) { row.push(f); rows.push(row); }
    return rows;
  }
  function parseKakaoCsv(text) {
    const out = [];
    for (const r of csvRows(text).slice(1)) { if (r.length < 3) continue; const d = new Date(r[0].replace(' ', 'T')); out.push(msg(d, r[1] || null, r.slice(2).join(','))); }
    return finish(out, 'KakaoTalk');
  }


  // ---------- iMessage / SMS (imessage-exporter TXT, iMazing CSV) ----------
  const MON = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
  const IM_HEAD = /^([A-Z][a-z]{2}) {1,2}(\d{1,2}), (\d{4}) {1,2}(\d{1,2}):(\d{2}):(\d{2}) ?([AP]M)(?:\s*\(.*\))?\s*$/;
  function parseIMessage(text) {
    const lines = norm(text).split('\n'), out = [];
    let cur = null;
    const flush = () => { if (cur) { const body = cur.body.join('\n').replace(/\n+$/, ''); const m = msg(cur.date, cur.sender, body); const at = body.trim().match(/^(?:\/|~\/).+\.(?:jpe?g|heic|png|gif|mov|mp4|m4a|caf|pdf|vcf)$/i); if (at) { m.attachment = at[0].split('/').pop(); m.text = ''; } out.push(m); } cur = null; };
    for (let i = 0; i < lines.length; i++) {
      const h = lines[i].match(IM_HEAD);
      if (h && MON[h[1].toLowerCase()] !== undefined && i + 1 < lines.length && lines[i + 1].trim()) {
        flush();
        cur = { date: new Date(+h[3], MON[h[1].toLowerCase()], +h[2], h24(+h[4], h[7]), +h[5], +h[6]), sender: lines[i + 1].trim(), body: [] };
        i++;
      } else if (cur) cur.body.push(lines[i]);
    }
    flush();
    return finish(out, 'iMessage');
  }
  function parseIMazingCsv(text) {
    const rows = csvRows(norm(text)); const hd = rows[0].map(x => x.trim().toLowerCase());
    const c = n => hd.indexOf(n), iD = c('message date'), iT = c('type'), iN = c('sender name'), iI = c('sender id'), iX = c('text'), iA = c('attachment');
    const out = [];
    for (const r of rows.slice(1)) { if (r.length < 3) continue;
      const d = new Date((r[iD] || '').trim().replace(' ', 'T'));
      const outgoing = /outgoing|sent/i.test(r[iT] || '');
      const sender = outgoing ? 'Me' : ((r[iN] || '').trim() || (r[iI] || '').trim() || 'Them');
      const m = msg(d, sender, r[iX] || ''); if (iA >= 0 && (r[iA] || '').trim()) m.attachment = r[iA].trim(); out.push(m); }
    return finish(out, 'iMessage');
  }

  // ---------- Facebook Messenger / Instagram (Meta "Download your information" JSON) ----------
  const fixMeta = t => { if (typeof t !== 'string') return ''; try { return /[\u00c0-\u00ff][\u0080-\u00bf]/.test(t) ? decodeURIComponent(escape(t)) : t; } catch (e) { return t; } };
  function parseMeta(data) {
    const list = (data.messages || []).slice().reverse(); // Meta lists newest first: keeps the order of messages with the same time
    const out = [];
    for (const t of list) {
      const ts = t.timestamp_ms || t.timestamp; const date = new Date(+ts);
      const sender = fixMeta(t.sender_name || t.senderName) || 'Unknown';
      let text = fixMeta(t.content !== undefined ? t.content : t.text);
      const m = msg(date, sender, text);
      const media = [].concat(t.photos || [], t.videos || [], t.audio_files || [], t.files || [], t.gifs || [], t.media || [], t.sticker ? [t.sticker] : []);
      if (media.length) { const u = media[0].uri || media[0].url; if (u) m.attachment = u; else m.omitted = true; m.moreAtt = media.slice(1).map(x => x.uri || x.url).filter(Boolean); }
      if (t.share && t.share.link && !text.includes(t.share.link)) m.text = (text ? text + '\n' : '') + t.share.link;
      if (t.is_unsent || t.isUnsent) { m.system = true; m.text = m.text || '(message unsent)'; }
      out.push(m);
    }
    out.sort((a, b) => a.date - b.date);
    const raw = JSON.stringify(list.slice(0, 2000)); // the two apps use the same format: name one only when the file shows which
    const src = /your_instagram_activity/.test(raw) ? 'Instagram' : /your_facebook_activity/.test(raw) || data.threadName ? 'Messenger' : 'Messenger/Instagram';
    return finish(out, data.__src || src);
  }
  const isMeta = d => d && Array.isArray(d.messages) && d.messages.length && (d.messages[0].sender_name !== undefined || d.messages[0].senderName !== undefined) && (d.messages[0].timestamp_ms !== undefined || d.messages[0].timestamp !== undefined);

  // Whole Meta zip: [{ name, text }]. message_1.json, message_2.json... in one folder are one conversation.
  function parseMetaSet(files) {
    const threads = new Map(); let bad = 0;
    for (const f of files) {
      const numbered = /(^|\/)message_\d+\.json$/i.test(f.name);
      let d; try { d = JSON.parse(f.text); } catch (e) { if (numbered) bad++; continue; }
      if (!isMeta(d)) continue;
      const id = numbered ? f.name.replace(/[^\/]*$/, '') : f.name;
      if (!threads.has(id)) threads.set(id, { title: '', path: f.name, messages: [], threadName: d.threadName });
      const t = threads.get(id);
      t.title = t.title || fixMeta(d.title || d.threadName) || (d.participants || []).map(p => fixMeta(p.name || p)).join(', ') || f.name;
      for (const m of d.messages) t.messages.push(m);
    }
    const all = files.map(f => f.name).join('\n'), src = /instagram/i.test(all) ? 'Instagram' : /facebook/i.test(all) ? 'Messenger' : undefined;
    const res = packConversations([...threads.values()].map(t => {
      const c = parseMeta({ messages: t.messages, threadName: t.threadName, __src: src });
      return { title: t.title, date: c.messages.length ? c.messages[c.messages.length - 1].date : null, chat: Object.assign(c, { title: t.title, metaZip: true }) };
    }), src || 'Messenger/Instagram');
    res.badFiles = bad; return res;
  }

  // ---------- Discord (DiscordChatExporter JSON / CSV) ----------
  function parseDiscord(data) {
    const out = [];
    for (const t of data.messages) {
      const a = t.author || {}; const sender = a.nickname || a.name || 'Unknown';
      const sys = t.type && !/^(Default|Reply)$/.test(t.type);
      const m = msg(new Date(t.timestamp), sys ? null : sender, t.content || '');
      if (t.timestampEdited) m.text += ' (edited)';
      const at = t.attachments || [];
      if (at.length) { const u = at[0].url || at[0].fileName; if (u) m.attachment = u; else m.omitted = true; if (!m.text) m.text = at.map(x => x.fileName || '').join(', '); }
      if (t.embeds && t.embeds.length && !m.text) m.text = t.embeds.map(x => x.url || x.title || '').filter(Boolean).join('\n');
      if (t.stickers && t.stickers.length && !m.text) { m.text = '(sticker)'; m.omitted = true; }
      out.push(m);
    }
    out.sort((x, y) => x.date - y.date);
    return finish(out, 'Discord');
  }
  const isDiscord = d => d && Array.isArray(d.messages) && (d.channel || d.guild || (d.messages[0] && d.messages[0].author && d.messages[0].timestamp !== undefined));
  function parseDiscordCsv(text) {
    const out = [];
    for (const r of csvRows(text).slice(1)) { if (r.length < 4) continue; const m = msg(new Date(r[2]), r[1] || null, r[3]); if (r[4]) { m.attachment = r[4].split(',')[0].trim(); if (!m.text) m.text = r[4]; } out.push(m); }
    return finish(out, 'Discord');
  }

  // ---------- Google Chat (Google Takeout messages.json) ----------
  function gDate(v) {
    if (!v) return null; if (typeof v === 'number') return new Date(v > 1e12 ? v : v * 1000);
    const c = String(v).replace(/[\u202f\u00a0]/g, ' ').replace(/^[A-Za-z]+,\s*/, '').replace(/\s+at\s+/, ' ');
    let d = new Date(c); if (isNaN(d)) d = new Date(c.replace(/\s+UTC$/, ' GMT')); return d;
  }
  function parseGChat(data) {
    const out = [];
    for (const t of data.messages) {
      const c = t.creator || {}; const sender = c.name || c.email || 'Unknown';
      const m = msg(gDate(t.created_date || t.created_time), sender, t.text || '');
      const af = t.attached_files || []; if (af.length) { m.attachment = af[0].export_name || af[0].original_name; if (!m.text) m.text = af.map(x => x.original_name || '').join(', '); }
      if (t.deleted_date || t.message_state === 'DELETED') { m.text = m.text || '(deleted message)'; m.omitted = !t.text; }
      out.push(m);
    }
    out.sort((x, y) => x.date - y.date);
    return finish(out, 'Google Chat');
  }
  const isGChat = d => d && Array.isArray(d.messages) && d.messages.length && d.messages[0].creator !== undefined && (d.messages[0].created_date !== undefined || d.messages[0].created_time !== undefined);


  // ---------- Slack (workspace / channel export JSON) ----------
  function slackUser(u) {
    if (!u) return null;
    if (typeof u === 'string') return u;
    return (u.profile && (u.profile.display_name || u.profile.real_name)) || u.real_name || u.name || u.id || null;
  }
  function slackUsersMap(users) {
    const map = Object.create(null);
    if (!users) return map;
    const arr = Array.isArray(users) ? users : Object.values(users);
    for (const u of arr) if (u && u.id) map[u.id] = u;
    return map;
  }
  const SLACK_SYS = /^(channel_join|channel_leave|channel_topic|channel_purpose|channel_name|channel_archive|channel_unarchive|pinned_item|unpinned_item|reminder_add|bot_add|bot_remove|group_join|group_leave)$/;
  // Slack writes mentions and links as <@U123>, <#C123|general>, <!here>, <https://..|label>, and escapes & < >
  function slackText(s, map) {
    return String(s || '').replace(/<([^<>]+)>/g, (_, x) => {
      const k = x.indexOf('|'), ref = k < 0 ? x : x.slice(0, k), label = k < 0 ? '' : x.slice(k + 1);
      if (ref[0] === '@') return '@' + (slackUser(map[ref.slice(1)]) || label || ref.slice(1));
      if (ref[0] === '#') return '#' + (label || ref.slice(1));
      if (ref[0] === '!') return label || '@' + ref.slice(1);
      const url = ref.replace(/^mailto:/, '');
      return label && label !== url ? label + ' (' + url + ')' : url;
    }).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  }
  function parseSlack(data) {
    let list, map = Object.create(null);
    if (Array.isArray(data)) list = data;
    else { list = data.messages || []; map = slackUsersMap(data.users); }
    const out = [];
    const named = (id, t) => slackUser(map[id]) || (t.user_profile && (t.user_profile.display_name || t.user_profile.real_name)) || id;
    for (const t of list.slice().sort((a, b) => a.ts - b.ts)) {
      if (t.type && t.type !== 'message') continue;
      const date = new Date(parseFloat(t.ts) * 1000);
      const sub = t.subtype || '';
      if (SLACK_SYS.test(sub)) { out.push(msg(date, null, slackText(t.text, map) || sub.replace(/_/g, ' '))); continue; }
      if (sub === 'message_changed' || sub === 'message_deleted') { // kept only when the workspace retains edits and deletions
        const now = t.message || {}, old = t.original || t.previous_message || {}, who = now.user || old.user || t.user;
        out.push(msg(date, who ? named(who, t) : 'Unknown', '[' + sub.replace('_', ' ') + '] ' + [old.text && 'before: ' + slackText(old.text, map), now.text && 'after: ' + slackText(now.text, map)].filter(Boolean).join('\n')));
        continue;
      }
      const sender = (t.user && named(t.user, t)) || t.username || (t.bot_profile && t.bot_profile.name) || (t.bot_id ? 'Bot' : 'Unknown');
      let text = slackText(t.text, map);
      if (!text.trim() && t.attachments) text = t.attachments.map(a => slackText(a.title || a.fallback || a.text, map)).filter(Boolean).join('\n');
      if (t.thread_ts && t.thread_ts !== t.ts) text = '[reply in thread] ' + text;
      if (t.edited) text += ' [edited]';
      const m = msg(date, sender, text.trim());
      const files = (t.files || []).filter(Boolean).map(x => x.name || x.title || x.id || 'file');
      if (files.length) { m.attachment = files[0]; m.moreAtt = files.slice(1); }
      out.push(m);
    }
    return finish(out, 'Slack');
  }
  // Whole Slack export zip: [{ name, text }]. One folder per channel or DM, one JSON file per day.
  function parseSlackSet(files) {
    let users = []; const titles = Object.create(null), convs = new Map(); let bad = 0;
    const base = n => n.split('/').pop().toLowerCase(), read = f => { try { return JSON.parse(f.text); } catch (e) { bad++; return null; } };
    for (const f of files) if (/^(org_)?users\.json$/.test(base(f.name))) users = users.concat(read(f) || []);
    const map = slackUsersMap(users);
    for (const f of files) {
      const kind = base(f.name).replace('.json', '');
      if (!/^(channels|groups|dms|mpims)$/.test(kind)) continue;
      for (const c of read(f) || []) {
        const who = (c.members || []).map(id => slackUser(map[id]) || id).join(', ');
        titles[kind === 'dms' ? c.id : c.name] = kind === 'dms' ? 'DM: ' + who : kind === 'mpims' ? 'Group DM: ' + who : '#' + c.name;
      }
    }
    for (const f of files) {
      if (!/^\d{4}-\d{2}-\d{2}\.json$/.test(base(f.name))) continue;
      const list = read(f); if (!Array.isArray(list)) continue;
      const dir = f.name.split('/').slice(-2, -1)[0] || 'Slack';
      if (!convs.has(dir)) convs.set(dir, []);
      for (const m of list) if (m && m.ts) convs.get(dir).push(m);
    }
    const res = packConversations([...convs].map(([dir, messages]) => {
      const c = parseSlack({ users, messages }), title = titles[dir] || dir;
      return { title, date: c.messages.length ? c.messages[c.messages.length - 1].date : null, chat: Object.assign(c, { title, slackZip: true }) };
    }), 'Slack');
    res.badFiles = bad; return res;
  }
  const isSlackMsg = m => m && m.ts !== undefined && (m.user !== undefined || m.bot_id !== undefined || m.subtype !== undefined || m.type === 'message') && m.timestamp_ms === undefined && m.sender_name === undefined && m.author === undefined && m.creator === undefined && m.from === undefined;
  const isSlack = d => {
    if (Array.isArray(d)) return d.length > 0 && isSlackMsg(d[0]);
    if (!d || !Array.isArray(d.messages)) return false;
    if (d.messages.length && isSlackMsg(d.messages[0])) return true;
    return Array.isArray(d.users) && d.messages.length === 0;
  };

  // ---------- ChatGPT / Claude data exports (conversations.json, or the export .zip) ----------
  // A conversations.json holds many conversations: each parsed result carries .conversations [{title, date, chat}],
  // the default being the most recent one; the app lets the user pick another.
  const tsDate = v => { if (v === null || v === undefined || v === '') return null; if (typeof v === 'number') return new Date(v > 1e12 ? v : v * 1000); const n = Number(v); if (!isNaN(n) && /^\d+(\.\d+)?$/.test(String(v))) return new Date(n > 1e12 ? n : n * 1000); const d = new Date(v); return isNaN(d) ? null : d; };
  function packConversations(convs, source) {
    convs = convs.filter(c => c.chat.messages.length);
    if (!convs.length) return finish([], source);
    convs.sort((a, b) => (b.date || 0) - (a.date || 0));
    const top = convs[0].chat;
    top.conversations = convs.map(c => ({ title: c.title, date: c.date, chat: c.chat }));
    top.title = convs[0].title;
    return top;
  }
  function gptText(c) {
    if (!c) return { text: '', att: null, ct: '' };
    const ct = c.content_type || 'text';
    let att = null; const t = [];
    if (Array.isArray(c.parts)) {
      for (const p of c.parts) {
        if (typeof p === 'string') { if (p) t.push(p); }
        else if (p && typeof p === 'object') {
          if (p.content_type === 'image_asset_pointer' || p.asset_pointer) att = String(p.asset_pointer || '').replace(/^.*:\/\//, '') || 'image';
          else if (typeof p.text === 'string' && p.text) t.push(p.text);
        }
      }
    } else if (typeof c.text === 'string') t.push(c.text);
    else if (typeof c.result === 'string') t.push(c.result);
    let text = t.join('\n');
    if (ct === 'user_editable_context') text = '';
    return { text, att, ct };
  }
  const isChatGPTConv = c => c && typeof c === 'object' && c.mapping && typeof c.mapping === 'object' && !Array.isArray(c.mapping);
  const isChatGPT = d => Array.isArray(d) ? d.length > 0 && d.some(isChatGPTConv) : isChatGPTConv(d);
  function parseChatGPT(data) {
    data = typeof data === 'string' ? JSON.parse(data) : data;
    const list = Array.isArray(data) ? data.filter(isChatGPTConv) : [data];
    return packConversations(list.map((c, i) => { const chat = parseChatGPTOne(c); return { title: c.title || ('Conversation ' + (i + 1)), date: tsDate(c.update_time || c.create_time) || (chat.messages.length ? chat.messages[chat.messages.length - 1].date : null), chat }; }), 'ChatGPT');
  }
  function parseChatGPTOne(conv) {
    const map = conv.mapping || {};
    // active branch: from current_node back to the root; fallback: follow the last child from the root
    const chain = [];
    if (conv.current_node && map[conv.current_node]) {
      let id = conv.current_node, guard = 0;
      while (id && map[id] && guard++ < 100000) { chain.push(map[id]); id = map[id].parent; }
      chain.reverse();
    } else {
      let id = Object.keys(map).find(k => !map[k].parent) || Object.keys(map)[0], guard = 0;
      while (id && map[id] && guard++ < 100000) { chain.push(map[id]); const ch = map[id].children || []; id = ch[ch.length - 1]; }
    }
    const out = []; let lastDate = tsDate(conv.create_time) || new Date(0);
    for (const node of chain) {
      const m0 = node.message; if (!m0) continue;
      const role = (m0.author && m0.author.role) || '';
      const md = m0.metadata || {};
      const { text, att, ct } = gptText(m0.content);
      if (md.is_visually_hidden_from_conversation) continue;
      if (role === 'system' || role === 'tool') continue;
      if (m0.recipient && m0.recipient !== 'all') continue; // tool calls (browser, python, ...)
      if (ct === 'thoughts' || ct === 'reasoning_recap' || ct === 'model_editable_context' || ct === 'user_editable_context') continue;
      let body = text;
      if (ct === 'code' && body) body = '```\n' + body + '\n```';
      if (!body.trim() && !att) continue;
      const d = tsDate(m0.create_time) || lastDate; lastDate = d;
      const sender = role === 'user' ? 'You' : role === 'assistant' ? 'ChatGPT' : (role || 'Unknown');
      const m = msg(d, sender, body);
      if (att) { m.attachment = att; }
      out.push(m);
    }
    return finish(out, 'ChatGPT');
  }

  const isClaudeConv = c => c && typeof c === 'object' && Array.isArray(c.chat_messages);
  const isClaude = d => Array.isArray(d) ? d.length > 0 && d.some(isClaudeConv) && !d.some(isChatGPTConv) : isClaudeConv(d);
  function parseClaude(data) {
    data = typeof data === 'string' ? JSON.parse(data) : data;
    const list = Array.isArray(data) ? data.filter(isClaudeConv) : [data];
    return packConversations(list.map((c, i) => { const chat = parseClaudeOne(c); return { title: c.name || ('Conversation ' + (i + 1)), date: tsDate(c.updated_at || c.created_at) || (chat.messages.length ? chat.messages[chat.messages.length - 1].date : null), chat }; }), 'Claude');
  }
  function parseClaudeOne(conv) {
    const out = []; let lastDate = tsDate(conv.created_at) || new Date(0);
    for (const t of conv.chat_messages || []) {
      let text = typeof t.text === 'string' ? t.text : '';
      const atts = [];
      if (Array.isArray(t.content)) {
        const parts = t.content.filter(p => p && p.type === 'text' && typeof p.text === 'string').map(p => p.text);
        if (parts.join('').trim() || !text) text = parts.join('\n\n');
      }
      for (const a of [].concat(t.attachments || [], t.files || [])) if (a) atts.push(a.file_name || a.name || 'attachment');
      if (!(text || '').trim() && !atts.length) continue;
      const d = tsDate(t.created_at) || lastDate; lastDate = d;
      const sender = t.sender === 'human' ? 'You' : t.sender === 'assistant' ? 'Claude' : (t.sender || 'Unknown');
      const m = msg(d, sender, text || '');
      if (atts.length) { m.attachment = atts[0]; if (!m.text) m.text = atts.join(', '); }
      out.push(m);
    }
    out.sort((a, b) => a.date - b.date);
    return finish(out, 'Claude');
  }


  // ---------- Claude Code & Codex CLI session transcripts (.jsonl) ----------
  function parseClaudeCode(text) {
    const out = [];
    let lastDate = new Date(0);
    let sawCodex = false;
    for (const rawLine of norm(text).split('\n')) {
      const line = rawLine.trim();
      if (!line || line[0] !== '{') continue;
      let obj;
      try { obj = JSON.parse(line); } catch (e) { continue; }
      const d0 = tsDate(obj.timestamp || (obj.payload && obj.payload.timestamp));
      if (d0) lastDate = d0;
      const d = d0 || lastDate;

      // OpenAI Codex CLI format: response_item / event_msg
      if (obj.type === 'session_meta') { sawCodex = true; continue; }
      if (obj.type === 'response_item' && obj.payload && obj.payload.type === 'message') {
        sawCodex = true;
        const role = obj.payload.role;
        if (role !== 'user' && role !== 'assistant') continue;
        const content = obj.payload.content;
        const parts = [];
        if (typeof content === 'string' && content.trim()) parts.push(content.trim());
        else if (Array.isArray(content)) {
          for (const blk of content) {
            if (typeof blk === 'string' && blk.trim()) parts.push(blk.trim());
            else if (blk && typeof blk === 'object' && typeof blk.text === 'string' && blk.text.trim()) parts.push(blk.text.trim());
          }
        }
        if (!parts.length) continue;
        out.push(msg(d, role === 'user' ? 'You' : 'Codex', parts.join('\n')));
        continue;
      }
      if (obj.type === 'event_msg' && obj.payload && (obj.payload.type === 'user_message' || obj.payload.type === 'agent_message')) {
        sawCodex = true;
        const t = (obj.payload.message || obj.payload.text || '').trim();
        if (!t) continue;
        out.push(msg(d, obj.payload.type === 'user_message' ? 'You' : 'Codex', t));
        continue;
      }

      // Claude Code format: { type: "user"|"assistant", timestamp, message: { role, content } }
      if (obj.type !== 'user' && obj.type !== 'assistant') continue;
      const m0 = obj.message || {};
      const role = m0.role || obj.type;
      const content = m0.content;
      const parts = [];
      if (typeof content === 'string') {
        if (content.trim()) parts.push(content.trim());
      } else if (Array.isArray(content)) {
        for (const blk of content) {
          if (typeof blk === 'string' && blk.trim()) parts.push(blk.trim());
          else if (blk && typeof blk === 'object') {
            if (blk.type === 'text' && typeof blk.text === 'string' && blk.text.trim()) parts.push(blk.text.trim());
            else if (blk.type === 'tool_use') {
              const tname = blk.name || 'tool';
              const inp = blk.input && typeof blk.input === 'object' ? (blk.input.command || blk.input.file_path || blk.input.path || blk.input.pattern || '') : '';
              const brief = typeof inp === 'string' && inp.trim() ? ': ' + inp.trim().replace(/\s+/g, ' ').slice(0, 80) : '';
              parts.push('[tool: ' + tname + brief + ']');
            }
          }
        }
      }
      if (!parts.length) continue;
      const sender = (role === 'user' || role === 'human') ? 'You' : 'Claude';
      out.push(msg(d, sender, parts.join('\n')));
    }
    return finish(out, sawCodex ? 'Codex' : 'Claude Code');
  }

  // ---------- Email (.eml, .mbox, zip of .eml). Input is a binary string: one char per byte. ----------
  const MAX_DEPTH = 20;
  const toBytes = s => { const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; };
  function decodeCharset(bytes, cs) {
    cs = (cs || '').trim().toLowerCase();
    if (!cs || cs === 'us-ascii' || cs === 'ascii' || cs === 'utf8') { try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch (e) { return new TextDecoder('windows-1252').decode(bytes); } }
    try { return new TextDecoder(cs).decode(bytes); } catch (e) { return new TextDecoder('utf-8').decode(bytes); }
  }
  const b64Bytes = s => { s = s.replace(/[^A-Za-z0-9+/]/g, ''); if (s.length % 4 === 1) s = s.slice(0, -1); return toBytes(atob(s)); };
  const qp = s => s.replace(/=([0-9A-Fa-f]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
  function decodeWords(s) {
    s = s.replace(/(=\?[^?\s]+\?[BbQq]\?[^?]*\?=)\s+(?==\?[^?\s]+\?[BbQq]\?)/g, '$1');
    let out = '', last = 0, run = null; const re = /=\?([^?\s*]+)(?:\*[^?\s]*)?\?([BbQq])\?([^?]*)\?=/g; let m;
    const flush = () => { if (run) { out += decodeCharset(toBytes(run.b), run.cs); run = null; } };
    while ((m = re.exec(s))) {
      if (m.index > last) { flush(); out += decodeCharset(toBytes(s.slice(last, m.index))); }
      const b = /b/i.test(m[2]) ? String.fromCharCode(...b64Bytes(m[3])) : qp(m[3].replace(/_/g, ' '));
      if (run && run.cs === m[1].toLowerCase()) run.b += b; else { flush(); run = { cs: m[1].toLowerCase(), b }; }
      last = re.lastIndex;
    }
    flush(); return out + (last < s.length ? decodeCharset(toBytes(s.slice(last))) : '');
  }
  function splitPart(raw) {
    const lead = raw.match(/^\r?\n/), e = lead ? null : raw.match(/\r?\n\r?\n/);
    const head = lead ? '' : e ? raw.slice(0, e.index) : raw, body = lead ? raw.slice(lead[0].length) : e ? raw.slice(e.index + e[0].length) : '';
    const h = {};
    for (const line of head.replace(/\r?\n[ \t]+/g, ' ').split(/\r?\n/)) { const m = line.match(/^([!-9;-~]+)[ \t]*:\s*(.*)$/); if (m) (h[m[1].toLowerCase()] = h[m[1].toLowerCase()] || []).push(m[2].trim()); }
    return { h, body };
  }
  function params(v) {
    const p = {}, multi = {};
    for (const m of (v || '').matchAll(/;\s*([^=;\s]+)\s*=\s*("(?:[^"\\]|\\.)*"|[^;]*)/g)) {
      const k = m[1].toLowerCase(); let val = m[2].trim(); if (val.startsWith('"')) val = val.slice(1, -1).replace(/\\(.)/g, '$1');
      const c = k.match(/^([^*]+)\*(\d+)?(\*)?$/);
      if (c) (multi[c[1]] = multi[c[1]] || []).push({ i: +(c[2] || 0), enc: !c[2] || !!c[3], val }); else p[k] = decodeWords(val);
    }
    for (const k in multi) {
      const segs = multi[k].sort((a, b) => a.i - b.i); let cs = '', bin = '';
      segs.forEach((s, i) => { let x = s.val; if (s.enc) { if (i === 0) { const q = x.match(/^([^']*)'[^']*'([\s\S]*)$/); if (q) { cs = q[1]; x = q[2]; } } x = x.replace(/%([0-9A-Fa-f]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))); } bin += x; });
      p[k] = decodeCharset(toBytes(bin), cs);
    }
    return p;
  }
  const ENT = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", euro: '€', eacute: 'é', egrave: 'è', ecirc: 'ê', agrave: 'à', acirc: 'â', ccedil: 'ç', ocirc: 'ô', ouml: 'ö', uuml: 'ü', auml: 'ä', szlig: 'ß', ugrave: 'ù', ucirc: 'û', icirc: 'î', iuml: 'ï', ntilde: 'ñ', oacute: 'ó', aacute: 'á', iacute: 'í', uacute: 'ú', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', laquo: '«', raquo: '»', ndash: '–', mdash: '—', hellip: '…', bull: '•', middot: '·', deg: '°', pound: '£', copy: '©', reg: '®', trade: '™', zwnj: '', shy: '' };
  const cp = n => { try { return String.fromCodePoint(n); } catch (e) { return '\ufffd'; } };
  function htmlText(h) {
    h = h.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style|head|title)\b[\s\S]*?<\/\1\s*>/gi, '').replace(/\s+/g, ' ')
      .replace(/<br\s*\/?>/gi, '\n').replace(/<li\b[^>]*>/gi, '\n- ').replace(/<\/(p|div|tr|h[1-6]|ul|ol|table|blockquote)\s*>/gi, '\n').replace(/<\/t[dh]\s*>/gi, ' ').replace(/<[a-z/!][^>]*>/gi, '');
    h = h.replace(/&(?:#x([0-9a-f]+)|#(\d+)|([a-z]+\d*));/gi, (a, x, d, n) => x ? cp(parseInt(x, 16)) : d ? cp(+d) : ENT[n] !== undefined ? ENT[n] : ENT[n.toLowerCase()] !== undefined ? (n[0] !== n[0].toLowerCase() ? ENT[n.toLowerCase()].toUpperCase() : ENT[n.toLowerCase()]) : a);
    return h.replace(/[ \t\u00a0]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  }
  function bodyBytes(p) {
    const te = ((p.h['content-transfer-encoding'] || [''])[0]).toLowerCase();
    if (/base64/.test(te)) return b64Bytes(p.body);
    if (/quoted-printable/.test(te)) return toBytes(qp(p.body.replace(/[ \t]+(?=\r?\n)/g, '').replace(/=\r?\n/g, '')));
    return toBytes(p.body);
  }
  function walk(p, depth) {
    const ct = (p.h['content-type'] || ['text/plain'])[0], type = ct.split(';')[0].trim().toLowerCase(), cp_ = params(ct);
    const disp = (p.h['content-disposition'] || [''])[0], fname = params(disp).filename || cp_.name;
    if (/^multipart\//.test(type) && cp_.boundary && depth < MAX_DEPTH) {
      const b = cp_.boundary.replace(/[.*+?^$()|[\]{}\\\/-]/g, '\\$&');
      const segs = p.body.split(new RegExp('(?:^|\\r?\\n)--' + b + '(?:--)?[ \\t]*(?=\\r?\\n|$)')).slice(1);
      const end = p.body.match(new RegExp('(?:^|\\r?\\n)--' + b + '--')); if (end && segs.length > 1) segs.pop();
      const kids = segs.map(s => walk(splitPart(s.replace(/^\r?\n/, '')), depth + 1)), files = kids.flatMap(k => k.files);
      if (type === 'multipart/alternative') { const withText = kids.filter(k => k.text.trim()); const best = withText.find(k => k.plain) || withText[withText.length - 1]; return { text: best ? best.text : '', plain: !!(best && best.plain), files }; }
      const t = kids.filter(k => k.text.trim()); return { text: t.map(k => k.text.trim()).join('\n\n'), plain: t.length > 0 && t.every(k => k.plain), files };
    }
    if (/^text\/(plain|html)$/.test(type) && !/^\s*attachment/i.test(disp) && !fname) {
      const t = decodeCharset(bodyBytes(p), cp_.charset).replace(/\r\n?/g, '\n'); return { text: type === 'text/html' ? htmlText(t) : t.trim(), plain: type !== 'text/html', files: [] };
    }
    const bytes = bodyBytes(p); if (!bytes.length && !fname) return { text: '', plain: false, files: [] };
    let name = fname; if (!name && type === 'message/rfc822') name = (decodeWords((splitPart(p.body).h.subject || ['forwarded message'])[0]).slice(0, 80) || 'forwarded message') + '.eml';
    return { text: '', plain: false, files: [{ name: (name || 'unnamed ' + type).replace(/[\r\n]+/g, ' '), type, bytes }] };
  }
  const goodDate = s => { const d = new Date((s || '').replace(/\s*\([^)]*\)\s*$/, '').replace(/^(\w{3}),?\s+/, '$1, ')); return isNaN(d) ? null : d; };
  function splitAddrs(s) { const out = []; let cur = '', q = false, a = 0; for (const c of s) { if (c === '"') q = !q; else if (!q && c === '<') a++; else if (!q && c === '>') a--; if (c === ',' && !q && a <= 0) { out.push(cur); cur = ''; } else cur += c; } out.push(cur); return out.map(x => x.trim()).filter(Boolean); }
  const showAddr = s => { const m = s.match(/^(.*?)\s*<([^>]*)>/); if (!m) return decodeWords(s); const n = decodeWords(m[1].trim().replace(/^"([\s\S]*)"$/, '$1').replace(/\\(.)/g, '$1')).trim(); return n && n !== m[2] ? n + ' <' + m[2] + '>' : m[2]; };
  const isEmail = raw => { const { h } = splitPart(raw.slice(0, 200000).replace(/^(?:\xef\xbb\xbf)?\s*(?:From [^\n]*\n)?/, '')); return !!(h.from && (h.date || h.received || h['message-id'] || h.subject)); };
  // files: [{ name, raw }]. Returns messages in date order; undated emails are counted in "skipped", never dropped silently.
  function parseEmails(files) {
    const out = [], byAddr = new Map(); let skipped = 0;
    for (const f of files) {
      const raw = f.raw.replace(/^\xef\xbb\xbf/, ''); const box = /^From [^\n]*\n/.test(raw);
      const list = box ? raw.split(/(?:^|\r?\n\r?\n)(?=From \S+[^\n]*\d{4}[^\n]*\r?\n[!-9;-~]+:)/).filter(s => s.trim()) : [raw];
      for (let one of list) {
        let envDate = null;
        if (box) { const l = one.match(/^From \S+\s+([^\n]*)\r?\n/); if (l) { envDate = goodDate(l[1].trim()); one = one.slice(l[0].length); } one = one.replace(/(^|\n)>(>*From )/g, '$1$2'); }
        const p = splitPart(one.replace(/^(?:\r?\n)+/, '')), g = k => (p.h[k] || [''])[0];
        if (!g('from') && !g('subject')) { skipped++; continue; }
        const hd = goodDate(g('date')), date = hd || goodDate((g('received').split(';').pop() || '').trim()) || envDate;
        if (!date) { skipped++; continue; }
        const w = walk(p, 0), from = showAddr(splitAddrs(g('from'))[0] || '(no sender)'), key = (from.match(/<([^>]*)>/) || [0, from])[1].toLowerCase();
        if (!byAddr.has(key)) byAddr.set(key, from);
        const lines = ['Subject: ' + (decodeWords(g('subject')) || '(none)')];
        for (const k of ['to', 'cc', 'bcc']) if (g(k)) lines.push(k[0].toUpperCase() + k.slice(1) + ': ' + splitAddrs(p.h[k].join(', ')).map(showAddr).join(', '));
        lines.push('Date header: ' + (g('date') || '(missing)') + (hd ? '' : ' (date taken from the mail server line)'));
        out.push(msg(date, byAddr.get(key), (lines.join('\n') + '\n\n' + w.text).trim(), { files: w.files, srcFile: f.name }));
      }
    }
    const r = finish(out.map((m, i) => [m, i]).sort((a, b) => a[0].date - b[0].date || a[1] - b[1]).map(x => x[0]), 'Email');
    r.skipped = skipped; return r;
  }

  // ---------- Android "SMS Backup & Restore" XML (SMS, MMS, RCS) ----------
  // The app writes emoji as two surrogate references (&#55357;&#56832;), which is not valid XML, and photos as huge
  // base64 attributes, so tags are scanned by hand instead of using an XML parser.
  const unXml = s => s.replace(/&(?:#(\d+)|#x([0-9a-f]+)|(amp|lt|gt|quot|apos));/gi, (_, d, x, n) => n ? { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[n.toLowerCase()] : (c => c > 0xffff ? String.fromCodePoint(Math.min(c, 0x10ffff)) : String.fromCharCode(c))(d ? +d : parseInt(x, 16)));
  function scanTags(t, want, cb) {
    let i = 0; const n = t.length;
    while ((i = t.indexOf('<', i)) >= 0) {
      if (t.startsWith('<!--', i)) { const e = t.indexOf('-->', i); if (e < 0) return; i = e + 3; continue; }
      let j = i + 1; const close = t[j] === '/'; if (close) j++;
      const s = j; while (j < n && /[\w:.-]/.test(t[j])) j++;
      const name = t.slice(s, j), keep = want.has(name), at = {};
      for (;;) {
        while (j < n && /\s/.test(t[j])) j++;
        if (j >= n || t[j] === '>') break;
        if (t[j] === '/' || t[j] === '?') { j++; continue; }
        const k = j; while (j < n && !/[\s=>\/]/.test(t[j])) j++;
        const key = t.slice(k, j); while (j < n && /\s/.test(t[j])) j++;
        if (t[j] !== '=') { if (j === k) j++; continue; }
        j++; while (j < n && /\s/.test(t[j])) j++;
        const q = t[j]; if (q !== '"' && q !== "'") continue;
        const e = t.indexOf(q, j + 1); if (e < 0) return; // cut-off file: keep what was read
        if (keep) at[key] = t.slice(j + 1, e); j = e + 1;
      }
      if (keep) cb(name, at, close);
      i = j + 1;
    }
  }
  const isSmsBackup = t => /<smses[\s>]/.test(t.slice(0, 5000)) || /<(?:sms|mms)\s[^>]*\baddress=/.test(t.slice(0, 5000));
  function parseSmsBackup(text) {
    const val = v => { v = v === undefined ? '' : unXml(v); return v === 'null' ? '' : v; };
    const key = a => { const d = a.replace(/\D/g, ''); return /[a-z@]/i.test(a) || !d ? a.trim().toLowerCase() : d.slice(-9); };
    const names = new Map(), nums = new Map(), rec = []; let mms = null, skipped = 0;
    const name = v => { v = val(v).trim(); return /^\(unknown\)$/i.test(v) ? '' : v; };
    scanTags(text, new Set(['sms', 'mms', 'part', 'addr']), (tag, a, close) => {
      if (close) { if (tag === 'mms') mms = null; return; }
      if (tag === 'sms') {
        const ad = val(a.address), nm = name(a.contact_name); if (nm && !names.has(key(ad))) names.set(key(ad), nm);
        rec.push({ date: a.date, box: a.type, to: [ad], nm, sub: val(a.subject), text: val(a.body), files: [] }); mms = null;
      } else if (tag === 'mms') {
        const to = val(a.address).split('~').map(x => x.trim()).filter(x => x && x !== 'insert-address-token'), nm = name(a.contact_name);
        if (to.length === 1 && nm && !names.has(key(to[0]))) names.set(key(to[0]), nm);
        mms = { date: a.date, box: a.msg_box, to, nm, sub: val(a.sub), text: '', files: [], from: '', mms: true }; rec.push(mms);
      } else if (tag === 'part' && mms) {
        const ct = (a.ct || '').toLowerCase(); if (ct === 'application/smil') return;
        if (ct === 'text/plain' && a.text !== undefined && !a.data) { const x = val(a.text); if (x) mms.text += (mms.text ? '\n' : '') + x; return; }
        const nm = [a.cl, a.name, a.fn].map(val).find(Boolean) || 'attachment-' + (mms.files.length + 1) + '.' + (ct.split('/')[1] || 'bin').replace(/[^a-z0-9]+.*$/, '');
        if (a.data) mms.files.push({ name: nm, type: ct === 'image/jpg' ? 'image/jpeg' : ct, b64: a.data }); else mms.missing = true;
      } else if (tag === 'addr' && mms && a.type === '137') { const f = val(a.address); if (f && f !== 'insert-address-token') mms.from = f; }
    });
    for (const r of rec) for (const x of r.to.concat(r.from || [])) if (x && !nums.has(key(x))) nums.set(key(x), x);
    const who = a => { const k = key(a), n = names.get(k), num = nums.get(k) || a; return n ? n + ' (' + num + ')' : (num || 'Unknown'); };
    const NOT = { 3: '[draft, not sent]', 4: '[in outbox, not confirmed sent]', 5: '[sending failed]', 6: '[queued, not confirmed sent]' };
    const threads = new Map();
    for (const r of rec) {
      const d = +r.date; if (!d) { skipped++; continue; }
      const id = [...new Set(r.to.map(key))].sort().join('~') || (r.from ? key(r.from) : '?');
      const inn = String(r.box) === '1', group = r.to.length > 1;
      const sender = !inn ? 'Me' : who(r.from || (group ? '' : r.to[0]) || '');
      const m = msg(new Date(d < 1e11 ? d * 1000 : d), sender, [NOT[r.box], r.sub && 'Subject: ' + r.sub, r.text].filter(Boolean).join('\n'), { files: r.files, omitted: !!r.missing });
      if (!threads.has(id)) threads.set(id, { to: r.to.length ? r.to : [r.from || ''], out: [] });
      threads.get(id).out.push(m);
    }
    const res = packConversations([...threads.values()].map(t => {
      t.out.sort((a, b) => a.date - b.date);
      const title = [...new Set(t.to.map(who))].join(', ');
      return { title, date: t.out[t.out.length - 1].date, chat: Object.assign(finish(t.out, 'Android SMS/MMS'), { title, sms: true }) };
    }), 'Android SMS/MMS');
    res.skipped = skipped; return res;
  }

  // ---------- WeChat: Moect 2.2.1 JSON / JSONL / CSV ----------
  // https://github.com/mofan6/Moect/blob/99d836a48befc7d500fe61a5a10da4ee2310e1e1/core/exporting.py
  const WX_LABELS = {
    image: '[Image]', voice: '[Voice message]', video: '[Video]', emoji: '[Sticker]',
    card: '[Contact card]', location: '[Location]', voip: '[Call]', system: '[System message]',
    file: '[File]', link: '[Link]', miniprogram: '[Mini program]', chatrecord: '[Forwarded messages]',
    transfer: '[Transfer]', hongbao: '[Red packet]', live: '[Live stream]', announce: '[Announcement]',
    appmsg: '[App message]', other: '[Other message]'
  };
  const wxObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  const wxStr = v => typeof v === 'string' ? v : '';
  const wxLabel = k => Object.prototype.hasOwnProperty.call(WX_LABELS, k) ? WX_LABELS[k] : '[Other message]';
  function wxDate(stamp, value) {
    if (typeof stamp === 'number' && Number.isFinite(stamp) && stamp !== 0) {
      const d = new Date(stamp * 1000);
      if (!isNaN(d)) return d;
    }
    const m = wxStr(value).trim().match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})$/);
    if (!m) return null;
    const [y, mo, d, h, mi, s] = m.slice(1).map(Number);
    // Moect writes time_str in Asia/Shanghai (UTC+8).
    const utc = new Date(0);
    utc.setUTCFullYear(y, mo - 1, d);
    utc.setUTCHours(h, mi, s, 0);
    if (utc.getUTCFullYear() !== y || utc.getUTCMonth() !== mo - 1 || utc.getUTCDate() !== d ||
        utc.getUTCHours() !== h || utc.getUTCMinutes() !== mi || utc.getUTCSeconds() !== s) return null;
    return new Date(utc.getTime() - 8 * 3600 * 1000);
  }
  const isWeChat = d => wxObj(d) && wxObj(d.metadata) && d.metadata.application === 'Moect' && Array.isArray(d.messages);
  function wxBody(t, depth = 0) {
    let kind = wxStr(t.kind);
    if (!kind) kind = t.type === 1 ? 'text' : t.type === 10000 || t.type === 10002 ? 'system' : 'other';
    if (kind === 'text') return wxStr(t.text);
    if (kind === 'quote') {
      const body = wxStr(t.text);
      const extra = wxObj(t.extra) ? t.extra : {};
      const q = wxObj(t.quote) ? t.quote : wxObj(extra.reply) ? extra.reply : null;
      if (!q || depth >= 6) return body;
      const types = { 1: 'text', 3: 'image', 34: 'voice', 42: 'card', 43: 'video', 47: 'emoji', 48: 'location', 50: 'voip', 62: 'video', 10000: 'system', 10002: 'system', 11000: 'emoji', 11001: 'quote', 11002: 'file' };
      const qKind = q.kind || types[Number(q.type)] || 'other';
      const quoted = wxBody(Object.assign({}, q, { kind: qKind }), depth + 1);
      return body + (body ? '\n' : '') + '↳ ' + (wxStr(q.sender) || wxStr(q.sender_wxid) || 'Unknown') + ': ' + quoted.replace(/\n/g, '\n  ');
    }
    return wxLabel(kind);
  }
  function parseWeChat(data) {
    if (typeof data === 'string') data = JSON.parse(norm(data));
    const out = [];
    for (const t of data.messages) {
      if (!wxObj(t)) continue;
      const system = t.kind === 'system' || t.type === 10000 || t.type === 10002;
      const sender = system ? null : (wxStr(t.sender) || wxStr(t.sender_wxid) || 'Unknown');
      out.push(msg(wxDate(t.create_time, t.time_str), sender, system ? '[System message]' : wxBody(t)));
    }
    out.sort((a, b) => (a.date ? +a.date : 0) - (b.date ? +b.date : 0));
    const res = finish(out, 'WeChat');
    if (data.metadata && wxStr(data.metadata.name)) res.title = data.metadata.name;
    return res;
  }

  const WX_CSV_HEADER = ['时间', '会话', '发送者', '类型', '内容', '消息ID'];
  const WX_XLSX_HEADER = ['时间', '会话', '发送者', '发送者 UID', '消息类型', '内容', '消息 ID', '附件路径', '资源说明', '内容分段'];
  const WX_PARTIAL = '部分记录（来源数据不完整）';
  function wxCsvLayout(text) {
    const first = text.indexOf('\n');
    if (first < 0 || first > 1000) return null;
    let offset = 0;
    if (text.slice(0, first).startsWith(WX_PARTIAL)) {
      const row = csvRows(text.slice(0, first))[0];
      if (row && row[0] === WX_PARTIAL) offset = first + 1;
    }
    const end = text.indexOf('\n', offset);
    const line = text.slice(offset, end < 0 ? undefined : end);
    if (line.length > 1000 || !line.includes('时间')) return null;
    const h = csvRows(line)[0] || [];
    const join = h.join('\u0000');
    if (join === WX_CSV_HEADER.join('\u0000') || join === [...WX_CSV_HEADER, WX_PARTIAL].join('\u0000')) return { excel: false, offset };
    if (join === WX_XLSX_HEADER.join('\u0000')) return { excel: true, offset };
    return null;
  }
  const WX_CSV_TYPES = {
    '文本': 'text', '图片': 'image', '语音': 'voice', '视频': 'video', '小视频': 'video',
    '动画表情': 'emoji', '名片': 'card', '位置': 'location', '音视频通话': 'voip',
    '系统消息': 'system', '文件': 'file', '引用消息': 'quote', '引用回复': 'quote',
    '应用消息': 'appmsg'
  };
  const WX_CSV_PREFIXES = [
    ['[语音通话]', 'voip'],
    ['[图片]', 'image'], ['[视频]', 'video'], ['[视频号]', 'appmsg'], ['[语音', 'voice'],
    ['[动画表情]', 'emoji'], ['[名片]', 'card'], ['[位置]', 'location'], ['[文件]', 'file'],
    ['[链接]', 'link'], ['[小程序]', 'miniprogram'], ['[聊天记录]', 'chatrecord'],
    ['[微信转账]', 'transfer'], ['[微信红包]', 'hongbao'], ['[转账]', 'transfer'], ['[红包]', 'hongbao'],
    ['[直播]', 'live'], ['[群公告]', 'announce'], ['[音视频通话]', 'voip'], ['[视频通话]', 'voip'],
    ['[系统消息', 'system'], ['[应用消息', 'appmsg']
  ];
  function wxCsvBody(type, text) {
    let kind = Object.prototype.hasOwnProperty.call(WX_CSV_TYPES, type) ? WX_CSV_TYPES[type] : '';
    if (!kind && (type === 'text' || Object.prototype.hasOwnProperty.call(WX_LABELS, type))) kind = type;
    if (kind === 'text' || kind === 'quote') return text;
    // CSV combines several application message types under 应用消息.
    if (kind === 'appmsg') {
      for (const [prefix, k] of WX_CSV_PREFIXES) if (text.startsWith(prefix)) return wxLabel(k);
      if (/\n↳ [^\n]*: /.test(text) || /^↳ [^\n]*: /.test(text)) return text;
    }
    return wxLabel(kind);
  }
  function parseWeChatCsv(text) {
    const t = norm(text).trimStart();
    const layout = wxCsvLayout(t);
    if (!layout) throw new Error('Not a Moect WeChat CSV export');
    const rows = csvRows(t.slice(layout.offset)).slice(1);
    const restore = v => !layout.excel && /^'(?=[\s\ufeff]*[=+\-@＝＋－＠])/.test(v || '') ? v.slice(1) : (v || '');
    const groups = new Map();
    let current = null;
    for (const r of rows) {
      if (r.length < 6) continue;
      const x = layout.excel;
      const row = x
        ? { time: r[0], chat: r[1], sender: r[2] || r[3], type: r[4], text: r[5], id: r[6], part: r[9] || '' }
        : { time: restore(r[0]), chat: restore(r[1]), sender: restore(r[2]), type: restore(r[3]), text: restore(r[4]), id: r[5], part: '' };
      if (x && /^([2-9]|[1-9]\d+)\/\d+$/.test(row.part) && current && current.id === row.id && current.chat === row.chat) {
        current.text += row.text;
        continue;
      }
      current = row;
      if (!groups.has(row.chat)) groups.set(row.chat, []);
      groups.get(row.chat).push(row);
    }
    const convs = [...groups.entries()].map(([title, list]) => {
      const out = list.map(r => {
        const system = r.type === '系统消息' || r.type === 'system';
        return msg(wxDate(null, r.time), system ? null : (r.sender || 'Unknown'), system ? '[System message]' : wxCsvBody(r.type, r.text));
      });
      out.sort((a, b) => (a.date ? +a.date : 0) - (b.date ? +b.date : 0));
      const chat = Object.assign(finish(out, 'WeChat'), { title });
      return { title, date: chat.messages.length ? chat.messages[chat.messages.length - 1].date : null, chat };
    });
    if (!convs.length) return finish([], 'WeChat');
    if (convs.length > 1) convs.sort((a, b) => (b.date ? +b.date : 0) - (a.date ? +a.date : 0));
    return convs.length > 1 ? Object.assign({}, convs[0].chat, { conversations: convs }) : convs[0].chat;
  }


  function detect(text, name) {
    name = name || '';
    if (isSmsBackup(text)) return parseSmsBackup(text);
    const t = norm(text).trimStart();
    if (wxCsvLayout(t)) return parseWeChatCsv(t);
    if (t.startsWith('{')) {
      const nl = t.indexOf('\n');
      const head = nl > 0 ? t.slice(0, nl) : '';
      if (head.includes('"Moect"')) {
        let first = null;
        try { first = JSON.parse(head); } catch (e) {}
        if (wxObj(first) && Object.keys(first).length === 1 && wxObj(first.metadata) && first.metadata.application === 'Moect') {
          const messages = t.slice(nl + 1).split('\n').filter(l => l.trim()).map(l => JSON.parse(l));
          return parseWeChat({ metadata: first.metadata, messages });
        }
      }
    }
    if (/\.jsonl$/i.test(name)) { const cc = parseClaudeCode(t); if (cc.messages.length) return cc; }
    if (/\.json$/i.test(name) || t.startsWith('{') || (t.startsWith('[') && /\.json$/i.test(name)) || /^\[\s*\{/.test(t)) { let d; try { d = JSON.parse(t); } catch (e) { const cc = parseClaudeCode(t); if (cc.messages.length) return cc; throw e; } if (isWeChat(d)) return parseWeChat(d); if (isChatGPT(d)) return parseChatGPT(d); if (isClaude(d)) return parseClaude(d); if (isSlack(d)) return parseSlack(d); if (isMeta(d)) { if (/instagram/i.test(name)) d.__src = 'Instagram'; return parseMeta(d); } if (isDiscord(d)) return parseDiscord(d); if (isGChat(d)) return parseGChat(d); return parseTelegram(d); }
    if (/^"?AuthorID"?,"?Author"?,"?Date"?,"?Content"?/i.test(t)) return parseDiscordCsv(t);
    const head = t.slice(0, 4000);
    if (/^\uFEFF?"?Chat Session"?,"?Message Date"?/i.test(t)) return parseIMazingCsv(t);
    if (head.split('\n').some(l => IM_HEAD.test(l))) { const im = parseIMessage(t); if (im.messages.length) return im; }
    if (/^\[LINE\]|^\uFEFF?\[LINE\]/m.test(head) || /^\d{1,2}:\d{2}\t/m.test(head)) return parseLine(t);
    if (/카카오톡 대화|KakaoTalk|^"?Date"?,"?User"?,"?Message"?|^-{5,} .*(\d{4}년|, \d{4}) .*-{5,}$|^\d{4}년 \d{1,2}월 \d{1,2}일 (오전|오후)/m.test(head)) return parseKakao(t);
    const wa = parseWhatsApp(t);
    if (wa.messages.length) return wa;
    for (const f of [parseKakao, parseLine]) { const r = f(t); if (r.messages.length) return r; }
    return wa;
  }
  const api = { detect, parseWeChat, parseWeChatCsv, parseIMessage, parseIMazingCsv, parseSlack, parseSlackSet, parseGChat, parseDiscord, parseMeta, parseMetaSet, parseWhatsApp, parseTelegram, parseLine, parseKakao, parseChatGPT, parseClaude, parseClaudeCode, parseEmails, isEmail, parseSmsBackup, isSmsBackup };
  if (typeof module !== 'undefined') module.exports = api; else root.ChatParsers = api;
})(this);
