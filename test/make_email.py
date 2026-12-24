# Makes test emails with Python's own email library (an independent encoder).
import os, sys, hashlib, json, mailbox, zipfile
from email.message import EmailMessage
from email import policy
d = sys.argv[1]; os.makedirs(d, exist_ok=True); exp = []
png = bytes.fromhex('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360f8cfc0f01f0005000180a2d3a5d80000000049454e44ae426082')
def mk(i, frm, to, subj, date, text, html=None, files=(), cte=None, charset='utf-8'):
    m = EmailMessage(policy=policy.SMTP); m['From'] = frm; m['To'] = to; m['Subject'] = subj; m['Message-ID'] = '<%d@example.com>' % i
    if date: m['Date'] = date
    if text is not None: m.set_content(text, charset=charset, **({'cte': cte} if cte else {}))
    if html: (m.add_alternative if text is not None else m.set_content)(html, subtype='html')
    for n, mt, b in files: a, s = mt.split('/'); m.add_attachment(b, maintype=a, subtype=s, filename=n)
    exp.append({'i': i, 'files': [[n, len(b), hashlib.sha256(b).hexdigest()] for n, mt, b in files]}); return m
blob = bytes(range(256)) * 50 + b'\r\n--x\n'
ms = [
 mk(1, '"Dupont, Zoé" <zoe@example.com>', 'Sam Lee <sam@example.com>, bob@example.com', 'Dépôt de garantie non rendu depuis très longtemps, réponse demandée avant la fin du mois €€€', 'Tue, 05 Mar 2024 23:30:00 -0500', 'Bonjour,\n\nLe dépôt de 800 € ?\nFrom here it is late.\n', '<html><body><p>HTML version</p></body></html>', [('état des lieux signé par les deux parties le premier janvier.pdf', 'application/pdf', blob), ('p.png', 'image/png', png)]),
 mk(2, 'sam@example.com', 'zoe@example.com', 'Re: deposit', 'Mon, 04 Mar 2024 10:00:00 +0000', None, '<style>p{color:red}</style><p>Hello &amp; thanks&nbsp;Zo&eacute;</p><div>Line <b>two</b><br>x &lt; 3</div>'),
 mk(3, 'ZOE <zoe@example.com>', 'sam@example.com', 'latin', 'Wed, 06 Mar 2024 09:00:00 +0100 (CET)', 'Été à Noël', cte='8bit', charset='iso-8859-1'),
 mk(4, 'x@example.com', 'y@example.com', 'no date', None, 'undated'),
]
for i, m in enumerate(ms, 1): open(f'{d}/{i}.eml', 'wb').write(m.as_bytes())
p = f'{d}/all.mbox'
if os.path.exists(p): os.remove(p)
b = mailbox.mbox(p)
for m in ms[:3]: b.add(m)
b.flush(); b.close()
z = zipfile.ZipFile(f'{d}/mails.zip', 'w')
for i in (1, 2, 3, 4): z.write(f'{d}/{i}.eml', f'case/{i}.eml')
z.close(); json.dump(exp, open(f'{d}/expected.json', 'w'))
