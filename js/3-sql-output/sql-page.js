/* =====================================================================
   MEMBER 3 — sql-page.js
   The SQL page (locked until the review list is empty) and the Export dialog.
   ===================================================================== */
function renderSQL() {
  const box = $("#sql-body"), s = Store.schema;

  if (!s?.entities.length) {
    box.innerHTML = `<div class="card locked"><h3>No schema yet</h3><p class="muted">Reconstruct an ERD in the Workspace first.</p></div>`;
    return;
  }
  if (!Store.ready()) {
    const open = Store.openIssues();
    box.innerHTML = `<div class="card locked">
      <h3>SQL is locked until review is finished</h3>
      <p class="muted">${open.length} flagged element(s) are still open. SQL is only made from a confirmed schema, so a wrong reading never reaches the code unnoticed.</p>
      <ul class="small">${open.slice(0, 5).map(i => `<li>${esc(i.title)} — ${esc(i.msg)}</li>`).join("")}</ul>
      <button class="btn primary" id="go-review">Continue review</button></div>`;
    $("#go-review").onclick = () => showView("workspace");
    return;
  }

  const dialect = $("#dialect").value;
  const g = SQLGen.generate(s, dialect);
  box.innerHTML = `<div class="sql-grid">
    <pre class="code">${SQLGen.highlight(g.sql)}</pre>
    <div class="stack">
      <div class="card sec">
        <h3>Output</h3>
        <dl class="kv"><dt>Tables</dt><dd>${g.tables.length}</dd><dt>Foreign keys</dt><dd>${g.tables.reduce((n, t) => n + t.fks.length, 0)}</dd></dl>
        <div class="row"><button class="btn" id="sql-copy">Copy</button><button class="btn" id="sql-dl">Download .sql</button></div>
        ${g.notes.length ? `<div class="note flag">${g.notes.map(esc).join("<br>")}</div>` : ""}
      </div>
      <div class="card sec">
        <h3>Executability check</h3>
        ${dialect === "postgres"
          ? `<p class="small muted">Runs every statement on a real PostgreSQL inside your browser.</p><button class="btn primary" id="sql-run">Run on PostgreSQL</button>`
          : `<p class="small muted">MySQL cannot run in the browser. Switch to PostgreSQL to run the check.</p>`}
        <div id="sql-res"></div>
      </div>
    </div></div>`;

  $("#sql-copy").onclick = () => navigator.clipboard.writeText(g.sql).then(() => toast("Copied"), () => toast("Copy blocked here"));
  $("#sql-dl").onclick = () => downloadFile(Names.snake(s.name) + "_" + dialect + ".sql", g.sql);
  if (dialect !== "postgres") return;

  $("#sql-run").onclick = async () => {
    const out = $("#sql-res");
    const res = await PostgresCheck.run(g.statements, msg => { out.innerHTML = `<p class="small muted">${esc(msg)}</p>`; });
    if (res.loadError) { out.innerHTML = `<div class="note flag">PostgreSQL could not load here (${esc(res.loadError)}). Open the site through a web server, see README.</div>`; return; }
    out.innerHTML = `<p><span class="chip ${res.ok ? "ok" : "error"}">${res.ok ? "Executes without error" : "Fails"}</span></p>
      <div class="res-list">${res.results.map(r => `<div class="res ${r.ok ? "good" : "bad"}">${r.ok ? "✓" : "✕"} ${esc(r.stmt.split("\n")[0].slice(0, 60))}${r.ok ? "" : `<br>${esc(r.error)}`}</div>`).join("")}</div>`;
  };
}

/* turn a schema drawing into a PNG (also used to make the 3 sample pictures) */
async function schemaToPng(schema, notation, rotateDegrees = 0) {
  const svg = Render.svgFile(schema, notation);
  const img = await new Promise((ok, fail) => { const i = new Image(); i.onload = () => ok(i); i.onerror = fail; i.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg); });
  const scale = 1.6, w = img.width * scale, h = img.height * scale;
  const canvas = document.createElement("canvas");
  canvas.width = w + 40;
  canvas.height = h + 40;
  const g = canvas.getContext("2d");
  g.fillStyle = "#fff";
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.translate(canvas.width / 2, canvas.height / 2);
  g.rotate(rotateDegrees * Math.PI / 180);       // a slight tilt makes it look like a photo/scan
  if (rotateDegrees) g.filter = "blur(0.8px)";
  g.drawImage(img, -w / 2, -h / 2, w, h);
  return new Promise(ok => canvas.toBlob(ok, "image/png"));
}

function exportDialog() {
  if (!Store.schema?.entities.length) { toast("Nothing to export yet"); return; }
  const base = Names.snake(Store.schema.name) + (Store.ready() ? "" : "_DRAFT");
  const m = modal(`<h3>Export the ERD</h3>
    ${Store.ready() ? "" : `<div class="note flag">Some flagged items are still open, so files are marked DRAFT.</div>`}
    <div class="row">
      <button class="btn" id="ex-png">Image (.png)</button>
      <button class="btn" id="ex-svg">Vector (.svg)</button>
      <button class="btn" id="ex-json">Editable schema (.json)</button>
    </div>
    <div class="row"><button class="btn ghost" data-close>Close</button></div>`);
  $("#ex-png", m).onclick = async () => downloadFile(base + ".png", await schemaToPng(Store.schema, Editor.notation));
  $("#ex-svg", m).onclick = () => downloadFile(base + ".svg", Render.svgFile(Store.schema, Editor.notation));
  // internal schema -> SchemaSnap JSON v1 -> pretty JSON text (2-space indent)
  $("#ex-json", m).onclick = () => downloadFile(base + ".json", JSON.stringify(PortableJSON.fromSchema(Store.schema), null, 2));
}
