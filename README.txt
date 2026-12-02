SchemaSnap - ERD image -> editable ERD + SQL

index.html   page layout (HTML only)
style.css    colours, fonts, spacing, light/dark theme
pglite/      PostgreSQL engine files for the SQL tab's executability check

js/  the JavaScript, one folder per group member (loaded in this order by index.html)

  1-json-input/      MEMBER 1 - JSON in
    helpers.js         small shared tools, JSON save/load, name matching, cardinality
    samples.js         3 demo diagrams as JSON (correct answer + pretend Claude reply)
    portable-json.js   SchemaSnap JSON v1 (export file)  <->  internal schema
    recognition.js     sends the image to Claude, cleans the JSON reply
    reconstruct.js     Claude's JSON -> internal schema

  2-schema-editor/   MEMBER 2 - schema + diagram
    store.js           the current schema, undo/redo, autosave
    validator.js       rule checks + suggested fixes
    render.js          draws the ERD (Crow's Foot / Chen / UML) as SVG
    editor.js          drag, zoom, pan, add, delete
    panels.js          Review list + Inspector

  3-sql-output/      MEMBER 3 - SQL + app
    types.js           SQL datatypes
    sql-generator.js   schema -> CREATE TABLE
    postgres-check.js  runs the SQL on real PostgreSQL in the browser
    sql-page.js        SQL page + Export dialog
    app.js             image upload, "Reconstruct schema" pipeline, start-up

Flow:  image -> recognition.js (JSON) -> reconstruct.js (schema) -> store.js + validator.js
       -> editor.js / panels.js (review) -> sql-generator.js -> postgres-check.js

Live Claude vision only works when the page is opened inside Claude.
Opened from your computer, use the Scripted demo with the 3 built-in samples.

To run it locally with the PostgreSQL check working, serve the folder:
  python -m http.server 8000
then open http://localhost:8000
