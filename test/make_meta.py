"""Makes a small invented Instagram export for tests: 2 conversations, one split over 2 files. Usage: make_meta.py out.zip"""
import base64, json, sys, zipfile
m = lambda s: s.encode("utf-8").decode("latin-1")
B = "your_instagram_activity/messages/inbox/"
png = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==")
def th(title, msgs): return json.dumps({"participants": [{"name": m(title)}, {"name": "Sam"}], "title": m(title), "thread_path": "inbox/x", "messages": msgs})
z = zipfile.ZipFile(sys.argv[1], "w")
z.writestr(B + "aaron_1/message_1.json", th("Aaron", [{"sender_name": "Aaron", "timestamp_ms": 1700000000000, "content": "old chat"}]))
A = B + "zoe_2/"
z.writestr(A + "message_1.json", th("Zoé <b>", [
  {"sender_name": m("Zoé <b>"), "timestamp_ms": 1710000300000, "content": m("Voilà 😀"), "reactions": [{"reaction": m("❤"), "actor": "Sam"}]},
  {"sender_name": "Sam", "timestamp_ms": 1710000200000, "content": "second"},
  {"sender_name": "Sam", "timestamp_ms": 1710000200000, "content": "first"},
  {"sender_name": "Sam", "timestamp_ms": 1710000100000, "photos": [{"uri": A + "photos/1.png"}, {"uri": A + "photos/2.png"}, {"uri": A + "photos/gone.jpg"}]}]))
z.writestr(A + "message_2.json", th("Zoé <b>", [{"sender_name": "Sam", "timestamp_ms": 1709000000000, "content": "oldest, from file 2"}]))
z.writestr(A + "photos/1.png", png); z.writestr(A + "photos/2.png", png)
z.writestr("your_instagram_activity/media/posts/9.png", png)
z.close()
