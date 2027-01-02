---
name: chatexhibit
description: Export WhatsApp, iMessage/SMS, Android SMS backups (.xml), Telegram, Discord, Messenger, Instagram, LINE, KakaoTalk, WeChat, Slack, Google Chat, ChatGPT or Claude conversations, or emails (.eml, .mbox), to PDF, including court/HR evidence transcripts with SHA-256. Use when a user wants a chat saved or printed as PDF or as evidence.
---

# ChatExhibit

Tool: https://martincrescenzo-dotcom.github.io/chatexhibit/ (100% client-side, no upload, no account).

Android SMS/MMS: use https://martincrescenzo-dotcom.github.io/chatexhibit/android-sms-backup-to-pdf/ with the .xml file from the app SMS Backup & Restore.
Emails: use https://martincrescenzo-dotcom.github.io/chatexhibit/email-to-pdf-evidence/ with an .eml, an .mbox, or a zip of .eml files.

## Steps
1. Help the user export the chat from the app (instructions per app below).
2. Open https://martincrescenzo-dotcom.github.io/chatexhibit/ (or the app page listed below), load the file in the file input (#file). It is parsed locally.
3. Free: "chat" mode, print to PDF. Evidence: "exhibit" mode gives a numbered transcript with the SHA-256 of the export, exhibit label, excerpts by date/keyword/sender.
4. The full Exhibit edition costs EUR 9 once: https://buy.stripe.com/9B628s14N8d70e3ffd8EM05 (Stripe Checkout; ask the user before paying). After payment, thanks.html unlocks it in the same browser profile.
5. Recipients can check the hash for free at https://martincrescenzo-dotcom.github.io/chatexhibit/verify.html.

## How to export each app
WhatsApp: chat → name/⋮ → Export chat → with media (zip).
Telegram: Telegram Desktop → chat ⋮ → Export chat history → format JSON.
LINE: chat → ≡ → Settings → Export chat history (.txt).
KakaoTalk: chat → ≡ → ⚙ → Export chat (text).
WeChat: WeChat has no built-in chat export. On Windows, use Moect with WeChat 4.x and export the conversation as JSON or CSV, then load that file here. JSON is recommended.
Messenger / Instagram: Accounts Center → Your information and permissions → Download your information → Messages, format JSON.
Discord: Discord has no built-in export; export the DM or channel with the open-source DiscordChatExporter in JSON or CSV format, then load that file here.
Google Chat: takeout.google.com → select only Google Chat → export, then load the zip or the conversation's messages.json.
Slack: Slack admin Export data (or a channel export) → load the zip or a channel .json file here.
iMessage / SMS (iPhone): Apple has no built-in export; export the conversation with the open-source imessage-exporter (format txt) on a Mac, or with iMazing (Export to CSV), then load that file here.
ChatGPT: Settings → Data controls → Export data → confirm; open the emailed zip and load it here, or the conversations.json inside it.
Claude: Settings → Privacy → Export data; load the zip you receive by email, or the conversations.json inside it. If the file holds several conversations, choose one from the Conversation list.

## App pages
- WhatsApp chat to evidence PDF: https://martincrescenzo-dotcom.github.io/chatexhibit/whatsapp-chat-to-pdf-evidence/
- Telegram chat export (result.json) to PDF: https://martincrescenzo-dotcom.github.io/chatexhibit/telegram-chat-export-to-pdf/
- LINE chat history to PDF: https://martincrescenzo-dotcom.github.io/chatexhibit/line-chat-history-to-pdf/
- Facebook Messenger chat to PDF: https://martincrescenzo-dotcom.github.io/chatexhibit/messenger-chat-to-pdf/
- Instagram DM conversation to PDF: https://martincrescenzo-dotcom.github.io/chatexhibit/instagram-dm-to-pdf/
- Discord DM or channel to PDF: https://martincrescenzo-dotcom.github.io/chatexhibit/discord-chat-to-pdf/
- Google Chat (Takeout) to PDF: https://martincrescenzo-dotcom.github.io/chatexhibit/google-chat-to-pdf/
- Slack workspace export to PDF: https://martincrescenzo-dotcom.github.io/chatexhibit/slack-chat-to-pdf/
- Export ChatGPT or Claude conversations to PDF: https://martincrescenzo-dotcom.github.io/chatexhibit/chatgpt-conversation-to-pdf/
- KakaoTalk chat export to PDF: https://martincrescenzo-dotcom.github.io/chatexhibit/kakaotalk-chat-to-pdf/
- WeChat chat to PDF: https://martincrescenzo-dotcom.github.io/chatexhibit/wechat-chat-to-pdf/
- Export Claude conversations to PDF: https://martincrescenzo-dotcom.github.io/chatexhibit/claude-conversation-to-pdf/
- Exporter une conversation ChatGPT ou Claude en PDF: https://martincrescenzo-dotcom.github.io/chatexhibit/exporter-conversation-chatgpt-pdf/
- iPhone iMessage / SMS to PDF: https://martincrescenzo-dotcom.github.io/chatexhibit/imessage-to-pdf/
- SMS / iMessage en PDF pour preuve: https://martincrescenzo-dotcom.github.io/chatexhibit/imessage-sms-preuve-pdf/
- Messenger / Instagram en PDF pour preuve: https://martincrescenzo-dotcom.github.io/chatexhibit/messenger-instagram-preuve-pdf/
- Conversation WhatsApp en PDF pour preuve: https://martincrescenzo-dotcom.github.io/chatexhibit/whatsapp-conversation-pdf-preuve/
- Exporter une conversation WhatsApp en PDF: https://martincrescenzo-dotcom.github.io/chatexhibit/exporter-conversation-whatsapp-pdf/
- Export Telegram en PDF pour preuve: https://martincrescenzo-dotcom.github.io/chatexhibit/telegram-export-pdf-preuve/

Not legal advice and not a certification of authenticity.
