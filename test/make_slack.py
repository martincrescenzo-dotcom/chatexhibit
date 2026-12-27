"""Makes a small invented Slack workspace export for tests. Usage: make_slack.py out.zip"""
import json, sys, zipfile
z = zipfile.ZipFile(sys.argv[1], "w")
w = lambda n, d: z.writestr(n, json.dumps(d))
w("users.json", [{"id": "U1", "name": "alex", "profile": {"display_name": "Alex"}}, {"id": "U2", "name": "sam", "real_name": "Sam Lee", "profile": {"display_name": ""}}])
w("channels.json", [{"id": "C1", "name": "general", "members": ["U1", "U2"]}])
w("dms.json", [{"id": "D9", "members": ["U1", "U2"]}])
w("mpims.json", [{"id": "G1", "name": "mpdm-alex--sam-1", "members": ["U1", "U2"]}])
M = lambda ts, user, text, **k: dict(type="message", ts=ts, user=user, text=text, **k)
w("general/2024-03-15.json", [M("1710529320.000100", "U1", "<@U2> see <https://example.com/a?b=1&amp;c=2|the policy> in <#C1|general> &lt;b&gt; <!here>"),
  M("1710529500.000200", "U2", "Read it", thread_ts="1710529320.000100", edited={"user": "U2", "ts": "1710529600.000000"}),
  M("1710529700.000300", "U2", "", files=[{"id": "F1", "name": "bonus.pdf"}, {"id": "F2", "name": "rota.xlsx"}])])
w("general/2024-03-14.json", [M("1710400000.000100", "U1", "day before")])
w("D9/2024-04-01.json", [M("1711960000.000100", "U2", "private note"), M("1711960100.000100", "U1", "", subtype="message_changed", message={"user": "U1", "text": "new words"}, original={"user": "U1", "text": "old words"})])
w("mpdm-alex--sam-1/2024-02-01.json", [M("1706780000.000100", "U1", "group hello")])
z.close()
