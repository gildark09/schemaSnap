/* =====================================================================
   MEMBER 2 — panels.js
   The right-hand panel:
     Review tab    = every open issue from the validator, with Fix / Correct as is / Edit buttons
     Inspector tab = edit the selected entity or relationship (or the schema name)
   ===================================================================== */

/* select an entity / relationship (or null) and refresh the screen */
function select(sel) {
  Store.selected = sel;
  Editor.render();
  renderReview();
  renderInspector();
  if (sel) showTab("insp");
}

function showTab(which) {
  $("#tab-review").setAttribute("aria-selected", which === "review");
  $("#tab-insp").setAttribute("aria-selected", which === "insp");
  $("#tb-review").hidden = which !== "review";
  $("#tb-insp").hidden = which !== "insp";
}

/* readable name of what an issue is about: "Order", "Order.status" or "Customer — Order" */
function issueTargetName(i) {
  if (i.kind === "rel") {
    const r = Store.rel(i.rid);
    return `${Store.entity(r?.a)?.name ?? r?.aText ?? "?"} — ${Store.entity(r?.b)?.name ?? r?.bText ?? "?"}`;
  }
  const e = Store.entity(i.eid);
  return i.kind === "attr" ? `${e?.name}.${e?.attributes.find(a => a.id === i.aid)?.name}` : e?.name;
}

/* ---------------- Review tab ---------------- */
function renderReview() {
  const box = $("#tb-review");
  const open = Store.schema ? Store.openIssues() : [];
  $("#q-count").textContent = open.length;
  $("#q-count").className = "chip " + (open.some(i => i.sev === "error") ? "error" : open.length ? "flag" : "ok");

  if (!Store.schema) {
    box.innerHTML = `<div class="queue-empty"><p>The review list shows everything the validator flags after recognition.</p></div>`;
    return;
  }
  if (!open.length) {
    box.innerHTML = `<div class="queue-empty"><p>No flagged elements remain. The SQL is made from this confirmed schema.</p>
      <div class="row"><button class="btn primary" data-go="sql">Open SQL</button></div></div>`;
    box.querySelector("[data-go]").onclick = () => showView("sql");
    return;
  }

  const row = i => `
    <div class="issue sev-${i.sev}" data-iss="${esc(i.id)}">
      <div class="issue-main">
        <div class="issue-top"><code class="issue-el">${esc(issueTargetName(i))}</code><span class="issue-rule">${esc(i.title)}</span></div>
        <p>${esc(i.msg)}</p>
        <div class="issue-acts">
          ${i.fix ? `<button class="btn sm ${i.sev === "error" ? "primary" : ""}" data-act="fix">${esc(i.fix.label)}</button>` : ""}
          ${i.sev === "warning" ? `<button class="btn sm" data-act="confirm">Correct as is</button>` : ""}
          <button class="btn link" data-act="edit">Edit</button>
          ${i.kind === "rel" && i.code === "LOW_CONF" ? `<button class="btn link danger" data-act="delete">Not in image</button>` : ""}
        </div>
      </div>
    </div>`;
  const errors = open.filter(i => i.sev === "error"), warnings = open.filter(i => i.sev === "warning");
  box.innerHTML = `
    <div class="q-head"><b>${open.length} item${open.length > 1 ? "s" : ""} to review</b>
      <span class="small muted"> · ${errors.length} errors · ${warnings.length} warnings</span></div>
    ${errors.length ? `<div class="q-group sev-error"><span>Errors</span><span>${errors.length}</span></div>${errors.map(row).join("")}` : ""}
    ${warnings.length ? `<div class="q-group sev-warning"><span>Needs review</span><span>${warnings.length}</span></div>${warnings.map(row).join("")}` : ""}`;

  box.onclick = e => {
    const button = e.target.closest("[data-act]");
    if (!button) return;
    const issue = Store.issues.find(x => x.id === button.closest("[data-iss]").dataset.iss);
    const action = button.dataset.act;
    if (action === "fix") Store.applyFix(issue);
    if (action === "confirm") Store.confirm(issue);
    if (action === "delete") Store.edit(s => { s.relationships = s.relationships.filter(r => r.id !== issue.rid); });
    if (action === "edit") select(issue.kind === "rel" ? { kind: "rel", id: issue.rid } : { kind: "entity", id: issue.eid });
  };
}

/* ---------------- Inspector tab ---------------- */
function renderInspector() {
  const box = $("#tb-insp"), s = Store.schema, sel = Store.selected;
  if (!s) { box.innerHTML = `<div class="insp"><p class="muted">Select an entity or a relationship to edit it.</p></div>`; return; }
  const entityOptions = (current, allowNone) => (allowNone ? `<option value="">— none —</option>` : "")
    + s.entities.map(e => `<option value="${e.id}" ${e.id === current ? "selected" : ""}>${esc(e.name)}</option>`).join("");

  if (!sel) renderSchemaInfo(box, s);
  else if (sel.kind === "entity") renderEntityEditor(box, Store.entity(sel.id), entityOptions);
  else renderRelEditor(box, Store.rel(sel.id), entityOptions);
}

function renderSchemaInfo(box, s) {
  box.innerHTML = `<div class="insp">
    <label class="field"><span>Schema name</span><input type="text" id="in-schema-name" value="${esc(s.name)}"></label>
    <h4>Entities</h4>
    <div class="stack" style="gap:4px">${s.entities.map(e => `<button class="btn sm ghost" data-pick="${e.id}">${esc(e.name)}</button>`).join("") || `<p class="muted small">None yet. Use “+ Entity”.</p>`}</div></div>`;
  $("#in-schema-name").onchange = e => Store.edit(x => { x.name = e.target.value.trim() || "Untitled schema"; });
  $$("[data-pick]", box).forEach(b => b.onclick = () => select({ kind: "entity", id: b.dataset.pick }));
}

function renderEntityEditor(box, e, entityOptions) {
  if (!e) return select(null);
  box.innerHTML = `<div class="insp">
    <h3>Entity</h3>
    <label class="field"><span>Name</span><input type="text" id="in-ent-name" value="${esc(e.name)}"></label>
    <label class="small"><input type="checkbox" id="in-ent-weak" ${e.weak ? "checked" : ""}> Weak entity</label>
    <h4>Attributes</h4>
    <div class="scroll-x"><table class="attr-table"><thead><tr><th>Name</th><th>Type</th><th>PK</th><th>References</th><th></th></tr></thead><tbody>
    ${e.attributes.map(a => `<tr data-aid="${a.id}">
      <td><input type="text" data-field="name" value="${esc(a.name)}" title="Confidence ${pct(a.confidence)}"></td>
      <td><input type="text" data-field="type" value="${esc(a.type)}" placeholder="${esc(Types.show(Types.infer(a.name)))}"></td>
      <td><input type="checkbox" data-field="pk" ${a.pk ? "checked" : ""}></td>
      <td><select data-field="fk">${entityOptions(a.fk?.entity, true)}</select></td>
      <td><button class="btn sm ghost danger" data-del="${a.id}" title="Remove">✕</button></td></tr>`).join("")}
    </tbody></table></div>
    <div class="row"><button class="btn sm" id="in-add-attr">+ Attribute</button></div>
    <div class="row" style="justify-content:space-between">
      <button class="btn sm" id="in-verify">Mark verified</button>
      <button class="btn sm danger" id="in-delete">Delete entity</button>
    </div>
    <button class="btn sm ghost" id="in-back">← All entities</button></div>`;

  // every change edits the schema through the Store (so it can be undone) and marks it as checked
  const editEntity = fn => Store.edit(s => { const ent = s.entities.find(x => x.id === e.id); fn(ent, s); ent.checked = true; });
  $("#in-ent-name").onchange = ev => editEntity(ent => { ent.name = ev.target.value.trim(); });
  $("#in-ent-weak").onchange = ev => editEntity(ent => { ent.weak = ev.target.checked; });
  $$("tr[data-aid]", box).forEach(tr => tr.onchange = ev => editEntity((ent, s) => {
    const a = ent.attributes.find(x => x.id === tr.dataset.aid), field = ev.target.dataset.field;
    if (field === "name") a.name = ev.target.value.trim();
    if (field === "type") a.type = ev.target.value.trim();
    if (field === "pk") a.pk = ev.target.checked;
    if (field === "fk") {
      const target = s.entities.find(x => x.id === ev.target.value);
      a.fk = target ? { entity: target.id, attr: target.attributes.find(x => x.pk)?.id ?? null } : null;
    }
    a.checked = true;
  }));
  $$("[data-del]", box).forEach(b => b.onclick = () => editEntity(ent => { ent.attributes = ent.attributes.filter(a => a.id !== b.dataset.del); }));
  $("#in-add-attr").onclick = () => editEntity(ent => ent.attributes.push(makeAttribute("new_attribute", { checked: true })));
  $("#in-verify").onclick = () => editEntity(ent => ent.attributes.forEach(a => { a.checked = true; }));
  $("#in-delete").onclick = () => Editor.deleteSelected();
  $("#in-back").onclick = () => select(null);
}

function renderRelEditor(box, r, entityOptions) {
  if (!r) return select(null);
  const endSelect = (id, value) => `<select id="${id}"><option value="">? missing</option>${ENDS.map(x => `<option value="${x}" ${x === value ? "selected" : ""}>${x} · ${END_LABEL[x]}</option>`).join("")}</select>`;
  box.innerHTML = `<div class="insp">
    <h3>Relationship</h3>
    <label class="field"><span>Label</span><input type="text" id="in-r-label" value="${esc(r.label)}" placeholder="e.g. places"></label>
    <label class="field"><span>Entity A</span><select id="in-r-a">${entityOptions(r.a, !Store.entity(r.a))}</select></label>
    <label class="field"><span>How many A for one B</span>${endSelect("in-r-ea", r.endA)}</label>
    <label class="field"><span>Entity B</span><select id="in-r-b">${entityOptions(r.b, !Store.entity(r.b))}</select></label>
    <label class="field"><span>How many B for one A</span>${endSelect("in-r-eb", r.endB)}</label>
    <p class="small muted">Type: <b>${relKind(r) || "incomplete"}</b> · Recognition confidence ${pct(r.confidence)}</p>
    <div class="row" style="justify-content:space-between">
      <div class="row"><button class="btn sm" id="in-r-swap">Swap ends</button><button class="btn sm" id="in-verify">Mark verified</button></div>
      <button class="btn sm danger" id="in-delete">Delete</button>
    </div>
    <button class="btn sm ghost" id="in-back">← All entities</button></div>`;

  const editRel = fn => Store.edit(s => { const rel = s.relationships.find(x => x.id === r.id); fn(rel); rel.checked = true; });
  $("#in-r-label").onchange = e => editRel(rel => { rel.label = e.target.value.trim(); });
  $("#in-r-a").onchange = e => editRel(rel => { rel.a = e.target.value || null; });
  $("#in-r-b").onchange = e => editRel(rel => { rel.b = e.target.value || null; });
  $("#in-r-ea").onchange = e => editRel(rel => { rel.endA = e.target.value || null; });
  $("#in-r-eb").onchange = e => editRel(rel => { rel.endB = e.target.value || null; });
  $("#in-r-swap").onclick = () => editRel(rel => { [rel.endA, rel.endB] = [rel.endB, rel.endA]; });
  $("#in-verify").onclick = () => editRel(() => {});
  $("#in-delete").onclick = () => Editor.deleteSelected();
  $("#in-back").onclick = () => select(null);
}
/* ======================== MEMBER 2 ENDS HERE ======================== */
