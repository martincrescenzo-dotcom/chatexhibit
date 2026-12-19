// Chat export parsers: WhatsApp, Telegram (JSON), Messenger/Instagram (JSON), Discord, Google Chat (Takeout JSON), Slack (workspace export JSON), iMessage/SMS (imessage-exporter TXT, iMazing CSV), LINE (txt), KakaoTalk (txt/csv), ChatGPT / Claude data exports (conversations.json or zip). Pure, no DOM.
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
  function parseLine(text) {
    const out = []; let day = null;
    for (const line of norm(text).split('\n')) {
      const dm = line.match(LINE_DATE);
      if (dm) { day = [+dm[1], +dm[2], +dm[3]]; continue; }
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
    const list = (data.messages || []).slice();
    const out = [];
    for (const t of list) {
      const ts = t.timestamp_ms || t.timestamp; const date = new Date(+ts);
      const sender = fixMeta(t.sender_name || t.senderName) || 'Unknown';
      let text = fixMeta(t.content !== undefined ? t.content : t.text);
      const m = msg(date, sender, text);
      const media = [].concat(t.photos || [], t.videos || [], t.audio_files || [], t.files || [], t.gifs || [], t.media || [], t.sticker ? [t.sticker] : []);
      if (media.length) { const u = media[0].uri || media[0].url; if (u) m.attachment = u; else m.omitted = true; }
      if (t.share && t.share.link && !text.includes(t.share.link)) m.text = (text ? text + '\n' : '') + t.share.link;
      if (t.is_unsent || t.isUnsent) { m.system = true; m.text = m.text || '(message unsent)'; }
      out.push(m);
    }
    out.sort((a, b) => a.date - b.date);
    const src = /instagram/i.test(data.thread_path || '') ? 'Instagram' : 'Messenger';
    return finish(out, data.__src || src);
  }
  const isMeta = d => d && Array.isArray(d.messages) && d.messages.length && (d.messages[0].sender_name !== undefined || d.messages[0].senderName !== undefined) && (d.messages[0].timestamp_ms !== undefined || d.messages[0].timestamp !== undefined);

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
  function parseSlack(data) {
    let list, map = Object.create(null);
    if (Array.isArray(data)) list = data;
    else { list = data.messages || []; map = slackUsersMap(data.users); }
    const out = [];
    for (const t of list) {
      if (t.type && t.type !== 'message') continue;
      const date = new Date(parseFloat(t.ts) * 1000);
      const sub = t.subtype || '';
      const sys = SLACK_SYS.test(sub);
      let sender = slackUser(map[t.user]) || t.user || t.username || (t.bot_profile && t.bot_profile.name) || (t.bot_id ? 'Bot' : null);
      let text = t.text || '';
      const pref = t.__channel ? `[#${t.__channel}] ` : '';
      if (sys) { out.push(msg(date, null, (pref + (text || sub.replace(/_/g, ' '))).trim())); continue; }
      const m = msg(date, sender || 'Unknown', pref + text);
      const files = t.files || [];
      if (files.length) {
        m.attachment = files[0].name || files[0].title || files[0].id;
        if (!(text || '').trim()) m.text = pref + (m.attachment || '(file)');
      }
      if (!(m.text || '').replace(/^\[#[^\]]+\]\s*/, '').trim() && t.attachments && t.attachments.length)
        m.text = pref + t.attachments.map(a => a.title || a.fallback || a.text || '').filter(Boolean).join('\n');
      out.push(m);
    }
    out.sort((a, b) => a.date - b.date);
    return finish(out, 'Slack');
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

  function detect(text, name) {
    name = name || '';
    const t = norm(text).trimStart();
    if (/\.jsonl$/i.test(name)) { const cc = parseClaudeCode(t); if (cc.messages.length) return cc; }
    if (/\.json$/i.test(name) || t.startsWith('{') || (t.startsWith('[') && /\.json$/i.test(name)) || /^\[\s*\{/.test(t)) { let d; try { d = JSON.parse(t); } catch (e) { const cc = parseClaudeCode(t); if (cc.messages.length) return cc; throw e; } if (isChatGPT(d)) return parseChatGPT(d); if (isClaude(d)) return parseClaude(d); if (isSlack(d)) return parseSlack(d); if (isMeta(d)) { if (/instagram/i.test(name)) d.__src = 'Instagram'; return parseMeta(d); } if (isDiscord(d)) return parseDiscord(d); if (isGChat(d)) return parseGChat(d); return parseTelegram(d); }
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
  const api = { detect, parseIMessage, parseIMazingCsv, parseSlack, parseGChat, parseDiscord, parseMeta, parseWhatsApp, parseTelegram, parseLine, parseKakao, parseChatGPT, parseClaude, parseClaudeCode };
  if (typeof module !== 'undefined') module.exports = api; else root.ChatParsers = api;
})(this);
