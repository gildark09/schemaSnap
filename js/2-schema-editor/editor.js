/* =====================================================================
   MEMBER 2 — editor.js
   The interactive diagram: drag boxes, scroll to zoom, drag the background
   to pan, click to select, "+ Entity", "+ Relationship", Delete, Ctrl+Z / Ctrl+Y.
   ===================================================================== */
const Editor = {
  svg: null,
  view: { x: 0, y: 0, zoom: 1 }, // pan and zoom of the canvas
  notation: "crows",
  addingRel: false,               // true while waiting for the user to click two entities
  firstEntity: null,
  drag: null,
  lastBounds: null,

  init() {
    Editor.svg = $("#erd");
    Editor.svg.addEventListener("pointerdown", Editor.pointerDown);
    Editor.svg.addEventListener("pointermove", Editor.pointerMove);
    Editor.svg.addEventListener("pointerup", Editor.pointerUp);
    Editor.svg.addEventListener("wheel", Editor.wheel, { passive: false });

    $("#tb-notation").onchange = e => { Editor.notation = e.target.value; Editor.render(); };
    $("#tb-layout").onclick = () => { Store.edit(s => autoLayout(s)); Editor.fit(); };
    $("#tb-fit").onclick = () => Editor.fit();
    $("#tb-undo").onclick = () => Store.undo();
    $("#tb-redo").onclick = () => Store.redo();
    $("#tb-add-ent").onclick = () => Editor.addEntity();
    $("#tb-add-rel").onclick = () => Editor.setAddingRel(!Editor.addingRel);
    $("#tb-export").onclick = () => exportDialog();

    document.addEventListener("keydown", e => {
      const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName);
      if (typing || !$("#view-workspace").classList.contains("active")) return;
      const ctrl = e.ctrlKey || e.metaKey;
      if (ctrl && e.key.toLowerCase() === "z") { e.preventDefault(); Store.undo(); }
      if (ctrl && e.key.toLowerCase() === "y") { e.preventDefault(); Store.redo(); }
      if ((e.key === "Delete" || e.key === "Backspace") && Store.selected) { e.preventDefault(); Editor.deleteSelected(); }
      if (e.key === "Escape") { Editor.setAddingRel(false); select(null); }
    });
    new ResizeObserver(() => Editor.applyView()).observe($("#canvas-wrap"));
  },

  /* screen position -> diagram position */
  toDiagram(e) {
    const r = Editor.svg.getBoundingClientRect();
    return { x: (e.clientX - r.left - Editor.view.x) / Editor.view.zoom, y: (e.clientY - r.top - Editor.view.y) / Editor.view.zoom };
  },

  pointerDown(e) {
    if (!Store.schema) return;
    const entityEl = e.target.closest("[data-eid]");
    const relEl = e.target.closest("[data-rid]");
    const p = Editor.toDiagram(e);
    Editor.svg.setPointerCapture(e.pointerId);

    if (entityEl) {
      const ent = Store.entity(entityEl.dataset.eid);
      if (Editor.addingRel) { Editor.pickForRel(ent); return; }
      Editor.drag = { type: "entity", ent, dx: p.x - ent.x, dy: p.y - ent.y, startX: e.clientX, startY: e.clientY, moved: false, before: JSON.stringify(Store.schema) };
    } else if (relEl) {
      select({ kind: "rel", id: relEl.dataset.rid });
    } else {
      Editor.drag = { type: "pan", viewX: Editor.view.x, viewY: Editor.view.y, startX: e.clientX, startY: e.clientY, moved: false };
    }
  },

  pointerMove(e) {
    const d = Editor.drag;
    if (!d) return;
    if (Math.hypot(e.clientX - d.startX, e.clientY - d.startY) > 3) d.moved = true;
    if (d.type === "entity" && d.moved) {
      const p = Editor.toDiagram(e);
      d.ent.x = Math.round(p.x - d.dx);
      d.ent.y = Math.round(p.y - d.dy);
      Editor.render();
    }
    if (d.type === "pan") {
      Editor.view.x = d.viewX + (e.clientX - d.startX);
      Editor.view.y = d.viewY + (e.clientY - d.startY);
      Editor.applyView();
    }
  },

  pointerUp() {
    const d = Editor.drag;
    Editor.drag = null;
    if (!d) return;
    if (d.type === "entity" && d.moved) {
      // the box was moved directly, so save the old version for undo here
      Store.undoStack.push(d.before);
      Store.redoStack = [];
      Store.changed();
    } else if (d.type === "entity") {
      select({ kind: "entity", id: d.ent.id });
    } else if (!d.moved) {
      select(null); // click on empty background
    }
  },

  wheel(e) {
    e.preventDefault();
    Editor.zoomAt(Math.exp(-e.deltaY * 0.0015), e.offsetX, e.offsetY);
  },
  zoomAt(factor, mx, my) {
    const v = Editor.view;
    const zoom = Math.min(3, Math.max(0.2, v.zoom * factor));
    v.x = mx - (mx - v.x) * (zoom / v.zoom);
    v.y = my - (my - v.y) * (zoom / v.zoom);
    v.zoom = zoom;
    Editor.applyView();
  },

  setAddingRel(on) {
    Editor.addingRel = on;
    Editor.firstEntity = null;
    $("#mode-hint").hidden = !on;
    $("#mode-hint").textContent = "Click the first entity, then the second. Esc to cancel.";
    $("#tb-add-rel").classList.toggle("primary", on);
  },
  pickForRel(ent) {
    if (!Editor.firstEntity) {
      Editor.firstEntity = ent;
      $("#mode-hint").textContent = `From ${ent.name} — now click the second entity.`;
      return;
    }
    const r = makeRelationship(Editor.firstEntity.id, ent.id, { checked: true });
    Store.edit(s => s.relationships.push(r));
    Editor.setAddingRel(false);
    select({ kind: "rel", id: r.id });
  },

  addEntity() {
    if (!Store.schema) Store.load(emptySchema("Hand-drawn schema"));
    const rect = Editor.svg.getBoundingClientRect();
    const n = Store.schema.entities.length + 1;
    const ent = makeEntity("Entity" + n, {
      checked: true,
      x: Math.round((rect.width / 2 - Editor.view.x) / Editor.view.zoom - 75),
      y: Math.round((rect.height / 2 - Editor.view.y) / Editor.view.zoom - 40),
    });
    ent.attributes.push(makeAttribute("entity" + n + "_id", { type: "INT", pk: true, checked: true }));
    Store.edit(s => s.entities.push(ent));
    select({ kind: "entity", id: ent.id });
  },

  deleteSelected() {
    const sel = Store.selected;
    if (!sel) return;
    Store.edit(s => {
      if (sel.kind === "rel") {
        s.relationships = s.relationships.filter(r => r.id !== sel.id);
        return;
      }
      s.entities = s.entities.filter(e => e.id !== sel.id);
      s.relationships = s.relationships.filter(r => r.a !== sel.id && r.b !== sel.id);
      s.entities.forEach(e => e.attributes.forEach(a => { if (a.fk?.entity === sel.id) a.fk = { entity: null, attr: null }; }));
    });
    select(null);
    toast("Deleted. Press Ctrl+Z to undo.");
  },

  render() {
    $("#empty-canvas").hidden = !!Store.schema?.entities.length;
    if (!Store.schema) { Editor.svg.innerHTML = ""; return; }
    const d = Render.draw(Store.schema, { notation: Editor.notation, selected: Store.selected });
    Editor.lastBounds = d.bounds;
    Editor.svg.innerHTML = `<g id="vp">${d.markup}</g>`;
    Editor.applyView();
  },
  applyView() {
    $("#vp")?.setAttribute("transform", `translate(${Editor.view.x},${Editor.view.y}) scale(${Editor.view.zoom})`);
  },
  /* zoom so the whole diagram fits on screen */
  fit() {
    Editor.render();
    const b = Editor.lastBounds, r = Editor.svg.getBoundingClientRect();
    if (!b || !r.width) return;
    const top = 56;
    const zoom = Math.min(1.3, Math.max(0.25, Math.min(r.width / b.w, (r.height - top - 36) / b.h)));
    Editor.view = { zoom, x: (r.width - b.w * zoom) / 2 - b.x * zoom, y: top + (r.height - top - 36 - b.h * zoom) / 2 - b.y * zoom };
    Editor.applyView();
  },
};
