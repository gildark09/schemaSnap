/* =====================================================================
   MEMBER 2 — validator.js
   Stage 4: check the schema. Each problem becomes an "issue":
     { id, code, sev, kind, eid?, aid?, rid?, title, msg, fix? }
   sev "error"   = breaks a rule, must be fixed before SQL is made
   sev "warning" = uncertain reading, the user fixes it or says "Correct as is"
   fix = { label, apply(target, schema) } — a suggestion, only applied when the user clicks it
   ===================================================================== */

/* words PostgreSQL / MySQL do not allow as plain table or column names */
const RESERVED = new Set(("all and any array as asc between both by case cast check column constraint create cross current_date current_time current_timestamp current_user default delete desc distinct do drop else end except false fetch for foreign from full grant group having in index inner insert int integer intersect into is join key left like limit natural not null offset on only or order outer primary range rank references right row rows select set table then to trailing true union unique update user using values when where window with year").split(" "));

const LOW_CONFIDENCE = 0.75;

const RULES = {
  ENT_DUP: "Entity names must be unique",
  ENT_NAME: "Entity name must be a valid SQL name",
  ENT_NO_PK: "Every entity needs a primary key",
  ATTR_DUP: "Attribute names must be unique",
  ATTR_NAME: "Attribute name must be a valid SQL name",
  TYPE_UNKNOWN: "Datatype is not recognised",
  FK_BAD: "Foreign key must point to a primary key",
  REL_ENTITY: "Relationship must connect two entities",
  REL_CARD: "Relationship needs a cardinality at each end",
  LOW_CONF: "Low recognition confidence",
};

/* a valid SQL name: starts with a letter or _, not a reserved word */
function nameProblem(name) {
  const n = Names.snake(name);
  if (!n || !/^[a-z_]/.test(n)) return "invalid";
  if (RESERVED.has(n)) return "reserved";
  return null;
}
function safeName(name, prefix) {
  const n = Names.snake(name);
  if (!n) return prefix + "_1";
  if (/^\d/.test(n)) return prefix + "_" + n;
  return RESERVED.has(n) ? n + "s" : n; // "order" -> "orders", "user" -> "users"
}

const Validator = {
  run(s) {
    const issues = [];
    const add = (code, sev, target, msg, fix = null) =>
      issues.push({ id: code + ":" + (target.aid || target.rid || target.eid), code, sev, ...target, title: RULES[code], msg, fix });
    const entityById = id => s.entities.find(e => e.id === id);

    /* ---------- entities ---------- */
    const seenEntities = new Set();
    for (const e of s.entities) {
      const t = { kind: "entity", eid: e.id };

      if (seenEntities.has(Names.snake(e.name))) {
        add("ENT_DUP", "error", t, `"${e.name}" appears more than once.`, { label: `Rename to ${e.name}_2`, apply: x => { x.name = e.name + "_2"; } });
      }
      seenEntities.add(Names.snake(e.name));

      const problem = nameProblem(e.name);
      if (problem) {
        const fixed = safeName(e.name, "table");
        add("ENT_NAME", "error", t, problem === "reserved" ? `"${e.name}" is a reserved SQL word, so CREATE TABLE fails.` : `"${e.name}" cannot be used as a table name.`,
          { label: `Rename to ${fixed}`, apply: x => { x.name = fixed; } });
      }

      if (!e.weak && !e.attributes.some(a => a.pk)) {
        // a likely key: "id", "<entity>_id", or anything ending in _id that is not an FK
        const key = Names.snake(e.name) + "_id";
        const guess = e.attributes.find(a => ["id", key].includes(Names.snake(a.name))) || e.attributes.find(a => /_id$/.test(Names.snake(a.name)) && !a.fk);
        add("ENT_NO_PK", "error", t, `No primary key was found on "${e.name}". A key marker may have been missed.`, guess
          ? { label: `Mark ${guess.name} as PK`, apply: x => { x.attributes.find(a => a.id === guess.id).pk = true; } }
          : { label: `Add ${key} as PK`, apply: x => { x.attributes.unshift(makeAttribute(key, { type: "INT", pk: true, checked: true })); } });
      }

      if (!e.checked && e.confidence < LOW_CONFIDENCE) {
        add("LOW_CONF", "warning", t, `Entity name read as "${e.name}" with ${pct(e.confidence)} confidence. Check the spelling.`);
      }

      /* ---------- attributes of this entity ---------- */
      const seenAttrs = new Set();
      for (const a of e.attributes) {
        const ta = { kind: "attr", eid: e.id, aid: a.id };

        if (seenAttrs.has(Names.snake(a.name))) {
          add("ATTR_DUP", "error", ta, `"${e.name}" already has an attribute "${a.name}".`, { label: "Remove duplicate", apply: (x, s2) => {
            const ent = s2.entities.find(y => y.id === e.id);
            ent.attributes = ent.attributes.filter(y => y.id !== a.id);
          } });
        }
        seenAttrs.add(Names.snake(a.name));

        const aProblem = nameProblem(a.name);
        if (aProblem) {
          const fixed = aProblem === "reserved" ? Names.snake(e.name) + "_" + Names.snake(a.name) : safeName(a.name, "col");
          add("ATTR_NAME", "error", ta, `"${a.name}" cannot be used as a column name${aProblem === "reserved" ? " (reserved word)" : ""}.`,
            { label: `Rename to ${fixed}`, apply: x => { x.name = fixed; } });
        }

        if (a.type && !Types.parse(a.type)) {
          const fixed = Types.guessFix(a.type, a.name);
          add("TYPE_UNKNOWN", "warning", ta, `Datatype "${a.type}" is not a known SQL type.`, { label: `Set to ${fixed}`, apply: x => { x.type = fixed; } });
        }

        if (a.fk) {
          const target = entityById(a.fk.entity);
          const targetPk = target?.attributes.find(x => x.pk);
          const pointsAtPk = target?.attributes.find(x => x.id === a.fk.attr)?.pk;
          if (!pointsAtPk) {
            add("FK_BAD", "error", ta, target ? `"${e.name}.${a.name}" does not point to the primary key of ${target.name}.` : `"${e.name}.${a.name}" is marked FK but its target is unknown.`,
              targetPk
                ? { label: `Point to ${target.name}.${targetPk.name}`, apply: x => { x.fk = { entity: target.id, attr: targetPk.id }; } }
                : { label: "Remove FK marker", apply: x => { x.fk = null; } });
          }
        }

        if (!a.checked && a.confidence < LOW_CONFIDENCE) {
          add("LOW_CONF", "warning", ta, `"${e.name}.${a.name}" read with ${pct(a.confidence)} confidence. Check name, type and key.`);
        }
      }
    }

    /* ---------- relationships ---------- */
    for (const r of s.relationships) {
      const t = { kind: "rel", rid: r.id };
      const A = entityById(r.a), B = entityById(r.b);
      const deleteIt = { label: "Delete relationship", apply: (x, s2) => { s2.relationships = s2.relationships.filter(y => y.id !== r.id); } };

      if (!A || !B) {
        const missing = !A ? r.aText : r.bText;
        const m = Names.best(missing || "", s.entities, e => e.name);
        add("REL_ENTITY", "error", t, `One end ("${missing || "?"}") is not attached to any entity.`, m.score >= 0.5
          ? { label: `Attach to ${m.item.name}`, apply: x => { if (!A) x.a = m.item.id; else x.b = m.item.id; } }
          : deleteIt);
      } else if (!r.endA || !r.endB) {
        // suggest the usual 1 — N, keeping the end that was read
        const endA = r.endA || (isMany(r.endB) ? "1..1" : "0..N");
        const endB = r.endB || (isMany(r.endA) ? "1..1" : "0..N");
        add("REL_CARD", "error", t, `The cardinality symbol at the ${!r.endA ? A.name : B.name} end could not be read.`,
          { label: `Set ${A.name} ${endA} — ${endB} ${B.name}`, apply: x => { x.endA = endA; x.endB = endB; } });
      }

      if (!r.checked && r.confidence < LOW_CONFIDENCE) {
        add("LOW_CONF", "warning", t, `Connector ${A?.name ?? "?"} — ${B?.name ?? "?"}${r.label ? ` ("${r.label}")` : ""} read with ${pct(r.confidence)} confidence. Check it is really drawn and both ends are right.`);
      }
    }
    return issues;
  },
};
