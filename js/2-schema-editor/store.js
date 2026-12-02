const Store = {
  schema: null,
  issues: [],
  selected: null,
  undoStack: [],
  redoStack: [],
  listeners: [],
  image: null,
  onChange(fn) { Store.listeners.push(fn); },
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
  targetOf(issue, s = Store.schema) {
    if (issue.kind === "rel") return s.relationships.find(r => r.id === issue.rid);
    const e = s.entities.find(x => x.id === issue.eid);
    return issue.kind === "attr" ? e?.attributes.find(a => a.id === issue.aid) : e;
  },
  isAcked(issue) { return !!Store.targetOf(issue)?.ack.includes(issue.code); },
  openIssues() { return Store.issues.filter(i => i.sev === "error" || !Store.isAcked(i)); },
  ready() { return !!Store.schema?.entities.length && Store.openIssues().length === 0; },
  confirm(issue) {
    Store.edit(s => {
      const t = Store.targetOf(issue, s);
      if (t) { t.ack.push(issue.code); t.checked = true; }
    });
  },
  applyFix(issue) {
    Store.edit(s => {
      const t = Store.targetOf(issue, s);
      if (t) { issue.fix.apply(t, s); t.checked = true; }
    });
  },
  statusOf(id) {
    const mine = Store.openIssues().filter(i => (i.aid || i.rid || i.eid) === id);
    if (mine.some(i => i.sev === "error")) return "error";
    if (mine.length) return "flagged";
    const el = Store.rel(id) || Store.entity(id) || Store.schema.entities.flatMap(e => e.attributes).find(a => a.id === id);
    return el?.checked ? "ok" : "none";
  },
};
