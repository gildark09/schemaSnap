/* =====================================================================
   MEMBER 1 — reconstruct.js
   Stages 2 + 3: turn the raw recognition JSON into the internal schema.
     - split attribute text into name / datatype / PK / FK
     - match each connector end to an entity (fuzzy, so "Prodct" finds "Product")
     - turn symbols ("||", "o<", "1..*") into cardinality ends
     - guess which entity each FK attribute points to
   ===================================================================== */
const Reconstruct = {
  /* "crows_foot" -> "crows", "chen" -> "chen", "uml" -> "uml" */
  notation(text) {
    const t = String(text).toLowerCase();
    if (t.includes("chen")) return "chen";
    if (t.includes("uml")) return "uml";
    return "crows";
  },

  /* { text: "PK id : INT", markers: [] } -> { name: "id", type: "INT", pk: true, fkMarker: false } */
  parseAttribute(a, notation) {
    let text = a.text, type = a.type_text;
    const markers = new Set(a.markers.map(m => m.toUpperCase()));

    // key markers written inside the text: "PK id", "id (PK)", "id {FK}"
    text = text.replace(/[{(<]+\s*(PK|FK)\s*[})>]+/gi, (_, k) => { markers.add(k.toUpperCase()); return " "; });
    text = text.replace(/^\s*(PK|FK)\b/i, (_, k) => { markers.add(k.toUpperCase()); return ""; });
    text = text.replace(/^\s*[+\-~]\s*/, ""); // UML visibility sign

    // "name : TYPE"
    const colon = text.match(/^(.+?)\s*:\s*(.+)$/);
    if (colon) { text = colon[1]; if (!type) type = colon[2]; }

    const isUnderlined = markers.has("UNDERLINE") || markers.has("DASHED-UNDERLINE");
    return {
      name: text.trim(),
      type: type.trim(),
      pk: markers.has("PK") || (notation === "chen" && isUnderlined),
      fkMarker: markers.has("FK"),
      confidence: a.confidence,
    };
  },

  /* raw recognition JSON -> internal schema */
  toSchema(raw, { name, positions = null }) {
    const notation = Reconstruct.notation(raw.notation);
    const s = emptySchema(name);
    s.notation = notation;

    // 1) entities + attributes
    for (const e of raw.entities) {
      const ent = makeEntity(e.label, { weak: e.weak, confidence: e.confidence });
      const pos = positions?.[Names.norm(e.label)] || (e.bbox ? [e.bbox[0] * 1150, e.bbox[1] * 760] : null);
      if (pos) { ent.x = pos[0]; ent.y = pos[1]; }
      for (const a of e.attributes) {
        const p = Reconstruct.parseAttribute(a, notation);
        const att = makeAttribute(p.name, { type: p.type, pk: p.pk, confidence: p.confidence });
        if (p.fkMarker) att.fk = { entity: null, attr: null }; // target found below
        ent.attributes.push(att);
      }
      s.entities.push(ent);
    }

    // 2) where does each FK point?
    for (const ent of s.entities) {
      for (const att of ent.attributes.filter(a => a.fk)) {
        att.fk = Reconstruct.findFkTarget(att, ent, s.entities);
      }
    }

    // 3) connectors -> relationships
    for (const c of raw.connectors) {
      const matchA = Names.best(c.end1_entity, s.entities, e => e.name);
      const matchB = Names.best(c.end2_entity, s.entities, e => e.name);
      const r = makeRelationship(
        matchA.score >= 0.6 ? matchA.item.id : null,
        matchB.score >= 0.6 ? matchB.item.id : null,
        { aText: c.end1_entity, bText: c.end2_entity, endA: symbolToEnd(c.end1_symbol), endB: symbolToEnd(c.end2_symbol), label: c.label, confidence: c.confidence },
      );
      // a fuzzy match ("Prodct" -> "Product") lowers our confidence in the connector
      const worst = Math.min(matchA.score, matchB.score);
      if (worst < 1) r.confidence = Math.round(r.confidence * (0.5 + worst / 2) * 100) / 100;
      s.relationships.push(r);
    }

    // 4) entities without a position go in a grid
    if (s.entities.some(e => e.x == null)) autoLayout(s);
    return s;
  },

  /* FK "customer_id" in Order -> Customer.customer_id */
  findFkTarget(att, ownEntity, entities) {
    const others = entities.filter(e => e !== ownEntity);
    // rule 1: another entity has a PK with exactly the same name (Loan.isbn -> Book.isbn)
    for (const o of others) {
      const pk = o.attributes.find(x => x.pk && Names.norm(x.name) === Names.norm(att.name));
      if (pk) return { entity: o.id, attr: pk.id };
    }
    // rule 2: the attribute name contains an entity name (customer_id -> Customer)
    const stem = Names.snake(att.name).replace(/_?(id|no|num|code|key)$/, "");
    const m = Names.best(stem, others, o => o.name);
    if (m.item && m.score >= 0.75) {
      return { entity: m.item.id, attr: m.item.attributes.find(x => x.pk)?.id ?? null };
    }
    return { entity: null, attr: null }; // unknown -> the validator will flag it
  },
};

/* simple grid layout used when the image gave no positions (also the "Arrange" button) */
function autoLayout(s) {
  const cols = Math.max(1, Math.ceil(Math.sqrt(s.entities.length * 1.4)));
  const gapX = s.notation === "chen" ? 520 : 340;
  const gapY = s.notation === "chen" ? 400 : 300;
  s.entities.forEach((e, i) => {
    e.x = 60 + (i % cols) * gapX;
    e.y = 60 + Math.floor(i / cols) * gapY;
  });
}
/* ======================== MEMBER 1 ENDS HERE ======================== */
