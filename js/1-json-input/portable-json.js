function emptySchema(name = "Untitled schema") {
  return { name, notation: "crows", entities: [], relationships: [] };
}

function makeAttribute(name, extra = {}) {
  return { id: newId("a"), name, type: "", pk: false, fk: null, confidence: 1, checked: false, ack: [], ...extra };
}
function makeEntity(name, extra = {}) {
  return { id: newId("e"), name, weak: false, x: null, y: null, confidence: 1, checked: false, ack: [], attributes: [], ...extra };
}
function makeRelationship(a, b, extra = {}) {
  return { id: newId("r"), a, b, endA: "1..1", endB: "0..N", label: "", confidence: 1, checked: false, ack: [], ...extra };
}

const PortableJSON = {
  toSchema(json) {
    const s = emptySchema(json.name || "Imported schema");
    s.notation = json.notation || "crows";
    const byName = new Map();

    for (const e of json.entities || []) {
      const ent = makeEntity(e.name, { weak: !!e.weak, x: e.x ?? null, y: e.y ?? null });
      for (const a of e.attributes || []) {
        const att = makeAttribute(a.name, { type: a.type || "", pk: !!a.pk });
        att.fkText = a.fk || null;
        ent.attributes.push(att);
      }
      s.entities.push(ent);
      byName.set(Names.norm(e.name), ent);
    }

    for (const ent of s.entities) {
      for (const att of ent.attributes) {
        if (att.fkText) {
          const [entName, attrName] = att.fkText.split(".");
          const target = byName.get(Names.norm(entName));
          const targetAttr = target && (target.attributes.find(x => Names.norm(x.name) === Names.norm(attrName)) || target.attributes.find(x => x.pk));
          att.fk = { entity: target?.id ?? null, attr: targetAttr?.id ?? null };
        }
        delete att.fkText;
      }
    }

    for (const r of json.relationships || []) {
      s.relationships.push(makeRelationship(byName.get(Names.norm(r.a))?.id ?? null, byName.get(Names.norm(r.b))?.id ?? null,
        { aText: r.a, bText: r.b, endA: r.endA ?? null, endB: r.endB ?? null, label: r.label || "" }));
    }
    return s;
  },
  fromSchema(s) {
    const entityName = id => s.entities.find(e => e.id === id)?.name ?? "?";
    return {
      format: "schemasnap/v1",
      name: s.name,
      notation: s.notation,
      entities: s.entities.map(e => ({
        name: e.name,
        ...(e.weak ? { weak: true } : {}),
        x: Math.round(e.x), y: Math.round(e.y),
        attributes: e.attributes.map(a => {
          const out = { name: a.name };
          if (a.type) out.type = a.type;
          if (a.pk) out.pk = true;
          if (a.fk) {
            const target = s.entities.find(x => x.id === a.fk.entity);
            const targetAttr = target?.attributes.find(x => x.id === a.fk.attr);
            out.fk = `${target?.name ?? "?"}.${targetAttr?.name ?? "?"}`;
          }
          return out;
        }),
      })),
      relationships: s.relationships.map(r => ({
        a: entityName(r.a), b: entityName(r.b), endA: r.endA, endB: r.endB,
        ...(r.label ? { label: r.label } : {}),
      })),
    };
  },
};
