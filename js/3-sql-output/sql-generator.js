/* =====================================================================
   MEMBER 3 — sql-generator.js
   ER-to-relational mapping:
     entity        -> table,   attribute -> column,   PK marker -> PRIMARY KEY
     FK marker     -> FOREIGN KEY
     1:N           -> foreign key in the "many" table
     1:1           -> foreign key + UNIQUE
     M:N           -> a new junction table whose primary key is both foreign keys
   Tables are ordered so a table is created before anything that references it.
   ===================================================================== */
const SQLGen = {
  generate(s, dialect = "postgres") {
    const name = n => Names.snake(n) || "unnamed";
    const entity = id => s.entities.find(e => e.id === id);
    const notes = [];
    const tables = [];
    const tableOf = new Map(); // entity id -> its table

    /* SQL type of an attribute (an FK column copies the type of the key it points to) */
    const columnType = a => {
      const target = a.fk && entity(a.fk.entity)?.attributes.find(x => x.id === a.fk.attr);
      const src = target || a;
      const t = src.type ? Types.parse(src.type) : Types.infer(src.name);
      if (!t) return src.type; // unknown type: passed through as written
      if (target && t.base === "SERIAL") return Types.toSQL({ base: "INTEGER" }, dialect);
      return Types.toSQL(t, dialect);
    };

    // 1) one table per entity, with the foreign keys marked on its attributes
    for (const e of s.entities) {
      const t = { name: name(e.name), entityId: e.id, cols: [], pk: [], fks: [], uniques: [] };
      for (const a of e.attributes) {
        t.cols.push({ name: name(a.name), type: columnType(a), notNull: false, isFk: !!a.fk });
        if (a.pk) t.pk.push(name(a.name));
      }
      const byTarget = new Map();
      for (const a of e.attributes.filter(x => x.fk)) {
        if (!byTarget.has(a.fk.entity)) byTarget.set(a.fk.entity, []);
        byTarget.get(a.fk.entity).push(a);
      }
      for (const [targetId, attrs] of byTarget) {
        const target = entity(targetId);
        if (!target) { notes.push(`${t.name}: foreign key has no target table, skipped`); continue; }
        const refCols = attrs.map(a => target.attributes.find(x => x.id === a.fk.attr)?.name);
        t.fks.push({ cols: attrs.map(a => name(a.name)), ref: targetId, refCols: refCols.every(Boolean) ? refCols.map(name) : null });
      }
      tables.push(t);
      tableOf.set(e.id, t);
    }

    /* put a foreign key in `holder` that points to `one` (unless the diagram already has it) */
    const addForeignKey = (holder, one, { notNull = false, unique = false } = {}) => {
      const t = tableOf.get(holder.id);
      const existing = t.fks.find(fk => fk.ref === one.id);
      if (existing) {
        if (notNull) existing.cols.forEach(c => { t.cols.find(x => x.name === c).notNull = true; });
        if (unique) t.uniques.push(existing.cols);
        return;
      }
      const pks = one.attributes.filter(a => a.pk);
      if (!pks.length) { notes.push(`${t.name} → ${name(one.name)}: ${name(one.name)} has no primary key, foreign key skipped`); return; }
      const cols = pks.map(pk => {
        const base = name(one.name), pkName = name(pk.name);
        const options = pkName.startsWith(base) ? [pkName] : [base + "_" + pkName, pkName];
        // reuse a matching column if the table already has one (e.g. Order Item.product_id)
        const reuse = options.find(c => t.cols.some(x => x.name === c && !x.isFk) && !(t.pk.length === 1 && t.pk[0] === c));
        const colName = reuse || options[0];
        if (!reuse) t.cols.push({ name: colName, type: columnType({ fk: { entity: one.id, attr: pk.id } }), notNull });
        else if (notNull) t.cols.find(x => x.name === colName).notNull = true;
        return colName;
      });
      t.fks.push({ cols, ref: one.id, refCols: pks.map(p => name(p.name)) });
      if (unique) t.uniques.push(cols);
    };

    // 2) relationships
    const usedNames = new Set(tables.map(t => t.name));
    for (const r of s.relationships) {
      const A = entity(r.a), B = entity(r.b), kind = relKind(r);
      if (!A || !B || !kind) { notes.push(`Relationship "${r.label || "?"}" skipped: it is incomplete`); continue; }
      if (kind === "1:N") addForeignKey(B, A, { notNull: isRequired(r.endA) });
      if (kind === "N:1") addForeignKey(A, B, { notNull: isRequired(r.endB) });
      if (kind === "1:1") {
        const holder = isRequired(r.endA) || !isRequired(r.endB) ? B : A; // the side that must always have a partner
        addForeignKey(holder, holder === A ? B : A, { unique: true, notNull: isRequired(holder === B ? r.endA : r.endB) });
      }
      if (kind === "M:N") {
        let jName = nameProblem(r.label) || usedNames.has(name(r.label)) ? name(A.name) + "_" + name(B.name) : name(r.label);
        while (usedNames.has(jName)) jName += "_link";
        usedNames.add(jName);
        const j = { name: jName, cols: [], pk: [], fks: [], uniques: [] };
        for (const E of [A, B]) {
          const pks = E.attributes.filter(a => a.pk);
          const cols = pks.map(pk => {
            let c = name(pk.name).startsWith(name(E.name)) ? name(pk.name) : name(E.name) + "_" + name(pk.name);
            while (j.cols.some(x => x.name === c)) c += "_2"; // self M:N
            j.cols.push({ name: c, type: columnType({ fk: { entity: E.id, attr: pk.id } }), notNull: true });
            j.pk.push(c);
            return c;
          });
          if (cols.length) j.fks.push({ cols, ref: E.id, refCols: pks.map(p => name(p.name)) });
        }
        tables.push(j);
      }
    }

    // 3) order: a table goes after the tables it references; a loop is broken with ALTER TABLE
    const ordered = [], done = new Set(), alters = [];
    const pending = [...tables];
    while (pending.length) {
      const isReady = t => t.fks.every(fk => fk.ref === t.entityId || done.has(fk.ref));
      let i = pending.findIndex(isReady);
      if (i < 0) {
        i = 0;
        const t = pending[0];
        t.fks = t.fks.filter(fk => { if (isReady({ ...t, fks: [fk] })) return true; alters.push({ t, fk }); return false; });
      }
      const t = pending.splice(i, 1)[0];
      ordered.push(t);
      if (t.entityId) done.add(t.entityId);
    }

    // 4) write the SQL text
    const fkText = fk => `FOREIGN KEY (${fk.cols.join(", ")}) REFERENCES ${tableOf.get(fk.ref).name}${fk.refCols ? ` (${fk.refCols.join(", ")})` : ""}`;
    const statements = ordered.map(t => {
      const lines = t.cols.map(c => `  ${c.name} ${c.type}${c.notNull && !t.pk.includes(c.name) ? " NOT NULL" : ""}`);
      if (t.pk.length) lines.push(`  PRIMARY KEY (${t.pk.join(", ")})`);
      t.uniques.forEach(u => lines.push(`  UNIQUE (${u.join(", ")})`));
      t.fks.forEach(fk => lines.push("  " + fkText(fk)));
      return `CREATE TABLE ${t.name} (\n${lines.join(",\n")}\n)${dialect === "postgres" ? "" : " ENGINE=InnoDB"};`;
    });
    alters.forEach(({ t, fk }) => statements.push(`ALTER TABLE ${t.name} ADD ${fkText(fk)};`));

    const header = `-- Generated by SchemaSnap from "${s.name}"\n-- ${dialect === "postgres" ? "PostgreSQL" : "MySQL"} · ${ordered.length} tables\n\n`;
    return { sql: header + statements.join("\n\n") + "\n", statements, notes, tables: ordered };
  },

  /* colour the SQL keywords and types for display */
  highlight(sql) {
    return esc(sql)
      .replace(/(--[^\n]*)/g, '<span class="cm">$1</span>')
      .replace(/\b(CREATE|TABLE|PRIMARY|FOREIGN|KEY|REFERENCES|NOT|NULL|UNIQUE|ALTER|ADD|ENGINE)\b(?![^<]*<\/span>)/g, '<span class="kw">$1</span>')
      .replace(/\b(INTEGER|INT|BIGINT|SMALLINT|SERIAL|VARCHAR|CHAR|TEXT|NUMERIC|DECIMAL|DOUBLE|DATE|TIMESTAMP|DATETIME|TIME|BOOLEAN|BYTEA|BLOB|UUID|JSONB?)\b(?![^<]*<\/span>)/g, '<span class="ty">$1</span>');
  },
};
