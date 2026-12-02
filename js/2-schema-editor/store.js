/* =====================================================================
   MEMBER 2 STARTS HERE  —  Part 2: the schema and the diagram editor
   Files in js/2-schema-editor/:
     store.js      the ONE place the current schema lives (+ undo/redo, autosave)
     validator.js  checks the schema and suggests fixes
     render.js     draws the ERD as SVG (Crow's Foot, Chen, UML)
     editor.js     drag, zoom, pan, add/delete on the diagram
     panels.js     the Review list and the Inspector on the right
   ===================================================================== */

/* Internal schema shape (all links use ids):
   { name, notation,
     entities:      [{ id, name, weak, x, y, confidence, checked, ack,
                       attributes: [{ id, name, type, pk, fk: {entity, attr} | null, confidence, checked, ack }] }],
     relationships: [{ id, a, b, endA, endB, label, confidence, checked, ack }] }
   checked = the user edited or verified it.  ack = warning codes the user said are fine. */
const Store = {
  schema: null,
  issues: [],         // result of Validator.run
  selected: null,     // { kind: "entity" | "rel", id }
  undoStack: [],      // older versions of the schema, saved as JSON text
  redoStack: [],
  listeners: [],
  image: null,        // { blob, url, name, sampleId }

  onChange(fn) { Store.listeners.push(fn); },

  /* call after every change: re-validate, redraw everything, save */
  changed() {
    Store.issues = Store.schema ? Validator.run(Store.schema) : [];
    Store.listeners.forEach(fn => fn());
    if (Store.schema) saveLocal("draft-v2", { schema: Store.schema, sampleId: Store.image?.sampleId ?? null });
  },

  load(schema) {
    Store.schema = schema;
    Store.undoStack = [];
    Store.redoStack = [];
    Store.selected = null;
    Store.changed();
  },

  /* every edit goes through here so it can be undone */
  edit(changeFn) {
    if (!Store.schema) return;
    Store.undoStack.push(JSON.stringify(Store.schema));
    Store.redoStack = [];
    changeFn(Store.schema);
    Store.changed();
  },
  undo() {
    if (!Store.undoStack.length) return;
    Store.redoStack.push(JSON.stringify(Store.schema));
    Store.schema = JSON.parse(Store.undoStack.pop());
    Store.changed();
  },
  redo() {
    if (!Store.redoStack.length) return;
    Store.undoStack.push(JSON.stringify(Store.schema));
    Store.schema = JSON.parse(Store.redoStack.pop());
    Store.changed();
  },

  entity(id) { return Store.schema?.entities.find(e => e.id === id); },
  rel(id) { return Store.schema?.relationships.find(r => r.id === id); },

  /* the entity / attribute / relationship an issue is about */
  targetOf(issue, s = Store.schema) {
    if (issue.kind === "rel") return s.relationships.find(r => r.id === issue.rid);
    const e = s.entities.find(x => x.id === issue.eid);
    return issue.kind === "attr" ? e?.attributes.find(a => a.id === issue.aid) : e;
  },
  isAcked(issue) { return !!Store.targetOf(issue)?.ack.includes(issue.code); },

  /* open issues block the SQL: every error + warnings the user has not confirmed */
  openIssues() { return Store.issues.filter(i => i.sev === "error" || !Store.isAcked(i)); },
  ready() { return !!Store.schema?.entities.length && Store.openIssues().length === 0; },

  /* "Correct as is" button */
  confirm(issue) {
    Store.edit(s => {
      const t = Store.targetOf(issue, s);
      if (t) { t.ack.push(issue.code); t.checked = true; }
    });
  },
  /* suggested-fix button */
  applyFix(issue) {
    Store.edit(s => {
      const t = Store.targetOf(issue, s);
      if (t) { issue.fix.apply(t, s); t.checked = true; }
    });
  },

  /* colour of an element on the diagram: "error", "flagged", "ok" or "none" */
  statusOf(id) {
    const mine = Store.openIssues().filter(i => (i.aid || i.rid || i.eid) === id);
    if (mine.some(i => i.sev === "error")) return "error";
    if (mine.length) return "flagged";
    const el = Store.rel(id) || Store.entity(id) || Store.schema.entities.flatMap(e => e.attributes).find(a => a.id === id);
    return el?.checked ? "ok" : "none";
  },
};
