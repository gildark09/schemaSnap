SchemaSnap - website code

index.html   The whole website (HTML, CSS and JavaScript in one file, 2,441 lines).
pglite/      The PostgreSQL engine files used by the SQL tab's executability check.
             Keep this folder next to index.html.

Live website (open while logged in to Claude):
https://claude.ai/artifact/V8Q396rafudQCWVoPVWarM

Live Claude vision recognition only works on the live link, because it needs the
page to be opened inside Claude. Opened from your computer, use the Scripted demo
with the 3 built-in samples.

To open it on your computer with the PostgreSQL check working, serve the folder:
  python -m http.server 8000
then open http://localhost:8000 in your browser.
