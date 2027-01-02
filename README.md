# ChatExhibit: chat export to evidence PDF (WhatsApp, Telegram, LINE, KakaoTalk, Slack, iMessage, …)

**Live: https://martincrescenzo-dotcom.github.io/chatexhibit/**

Turn a chat export into a numbered, exhibit-labelled transcript PDF with the SHA-256 fingerprint of the original export file and clearly marked excerpt gaps. Runs 100% in the browser: no upload, no account, no server.

- WhatsApp chat to PDF (iPhone/Android .txt or .zip with photos)
- Telegram chat export (result.json) to PDF
- LINE chat history (.txt, Japanese/English) to PDF
- KakaoTalk chat export (.txt mobile/PC, .csv Mac) to PDF
- WeChat ([Moect JSON/JSONL/CSV to PDF](https://martincrescenzo-dotcom.github.io/chatexhibit/wechat-chat-to-pdf/))
- Facebook Messenger / Instagram DMs (whole Meta zip or message_1.json, JSON format) to PDF ([Python script](https://github.com/martincrescenzo-dotcom/instagram-chat-to-pdf))
- Discord DMs or channels (DiscordChatExporter JSON/CSV) to PDF
- Google Chat (Google Takeout messages.json) to PDF
- Slack workspace / channel export (JSON or zip) to PDF
- iPhone iMessage / SMS (imessage-exporter .txt or iMazing .csv) to PDF
- Android SMS/MMS ([SMS Backup & Restore .xml to PDF](https://martincrescenzo-dotcom.github.io/chatexhibit/android-sms-backup-to-pdf/)), photos and group messages included
- ChatGPT data export ([ChatGPT conversation to PDF](https://martincrescenzo-dotcom.github.io/chatexhibit/chatgpt-conversation-to-pdf/)) and Claude data export ([Claude conversation to PDF](https://martincrescenzo-dotcom.github.io/chatexhibit/claude-conversation-to-pdf/)): conversations.json or the export zip
- iPhone iMessage / SMS ([iMessage to PDF](https://martincrescenzo-dotcom.github.io/chatexhibit/imessage-to-pdf/))
- For AI agents: [llms.txt](https://martincrescenzo-dotcom.github.io/chatexhibit/llms.txt), [llms-full.txt](https://martincrescenzo-dotcom.github.io/chatexhibit/llms-full.txt), [agent card](https://martincrescenzo-dotcom.github.io/chatexhibit/.well-known/agent-card.json), [SKILL.md](https://martincrescenzo-dotcom.github.io/chatexhibit/skills/chatexhibit/SKILL.md)
- French evidence pages: [WhatsApp PDF preuve](https://martincrescenzo-dotcom.github.io/chatexhibit/whatsapp-conversation-pdf-preuve/), [exporter WhatsApp PDF](https://martincrescenzo-dotcom.github.io/chatexhibit/exporter-conversation-whatsapp-pdf/), [exporter ChatGPT/Claude PDF](https://martincrescenzo-dotcom.github.io/chatexhibit/exporter-conversation-chatgpt-pdf/), [Telegram PDF preuve](https://martincrescenzo-dotcom.github.io/chatexhibit/telegram-export-pdf-preuve/)
- Free: chat-style PDF, unlimited. Exhibit edition (numbered transcript, date/keyword/sender excerpts, no branding): €9 one-time.

Languages: [English](https://martincrescenzo-dotcom.github.io/chatexhibit/) · [Français](https://martincrescenzo-dotcom.github.io/chatexhibit/fr/) · [Español](https://martincrescenzo-dotcom.github.io/chatexhibit/es/) · [Português](https://martincrescenzo-dotcom.github.io/chatexhibit/pt/) · [Deutsch](https://martincrescenzo-dotcom.github.io/chatexhibit/de/) · [Italiano](https://martincrescenzo-dotcom.github.io/chatexhibit/it/) · [한국어 카카오톡 대화 PDF](https://martincrescenzo-dotcom.github.io/chatexhibit/ko/) · [日本語 LINEトーク履歴 PDF](https://martincrescenzo-dotcom.github.io/chatexhibit/ja/)

Not legal advice and not a certification of authenticity. Not affiliated with WhatsApp, Meta, Telegram, LINE, Kakao, Discord, Google or Slack.

Source layout: `src/` (parsers, app, styles), `i18n.js`, `build.js` (generates `docs/`), `test/` (`node test/test.js`). Publisher: EI Crescenzo Martin (French Frogs), Paris.

## Free offline script

[`tools/whatsapp_to_html.py`](tools/) converts a WhatsApp export to printable HTML with Python only, no upload.
