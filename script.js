/* =====================================================================
   SchemaSnap prototype
   Modules (each block below is one module of the Chapter 3 architecture):
     U            utilities
     Types        datatype canonicalisation + inference
     Names        identifiers, reserved words, fuzzy matching
     Portable     SchemaSnap JSON v1 <-> internal schema
     Samples      built-in demo diagrams (gold + scripted recognition output)
     Recognition  stage 1 – visual and textual recognition (Claude vision / scripted)
     Reconstruct  stage 2 – relationship & cardinality reconstruction, attribute parsing
     Builder      stage 3 – structured schema formation
     Validator    stage 4 – confidence and schema validation (+ suggested repairs)
     Store        single source of truth, undo/redo, review status (stage 5 loop)
     Render       ERD renderer (Crow's Foot / Chen / UML), editor + print theme
     SQLGen       SQL generator (PostgreSQL / MySQL)
     DDL          SQL parser (static checks, SQL -> schema)
     Exec         executability check on real PostgreSQL (PGlite) + introspection
     UI           views and wiring
   ===================================================================== */

/* ---------------------------- U: utilities ---------------------------- */
const U = {
  _n: 0,
  uid(p = "x") { return p + Date.now().toString(36).slice(-4) + (++U._n).toString(36); },
  $(s, r = document) { return r.querySelector(s); },
  $$(s, r = document) { return [...r.querySelectorAll(s)]; },
  esc(s) { return String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); },
  /* small line icons (16px grid, stroke = currentColor) */
  icon(name, size = 16) {
    const p = {
      error: '<circle cx="8" cy="8" r="6.25"/><path d="M8 4.75v3.75M8 10.9v.1"/>',
      warning: '<path d="M8 2.25 14.25 13.5H1.75z"/><path d="M8 6.5v3M8 11.4v.1"/>',
      info: '<circle cx="8" cy="8" r="6.25"/><path d="M8 7.25v4M8 4.9v.1"/>',
      check: '<path d="m3.25 8.5 3 3 6.5-7"/>',
      x: '<path d="m4 4 8 8M12 4l-8 8"/>',
      sun: '<circle cx="8" cy="8" r="2.75"/><path d="M8 1.25v1.5M8 13.25v1.5M1.25 8h1.5M13.25 8h1.5M3.2 3.2l1.06 1.06M11.74 11.74l1.06 1.06M3.2 12.8l1.06-1.06M11.74 4.26l1.06-1.06"/>',
      moon: '<path d="M13.25 9.6A5.5 5.5 0 0 1 6.4 2.75a5.5 5.5 0 1 0 6.85 6.85z"/>',
      help: '<circle cx="8" cy="8" r="6.25"/><path d="M6.2 6.3a1.85 1.85 0 1 1 2.55 1.7c-.5.22-.75.6-.75 1.1v.3M8 11.4v.1"/>',
    }[name] || "";
    return `<svg class="ico" width="${size}" height="${size}" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  },
  clone(o) { return JSON.parse(JSON.stringify(o)); },
  clamp(v, a, b) { return Math.max(a, Math.min(b, v)); },
  round(v, d = 3) { const k = 10 ** d; return Math.round(v * k) / k; },
  fmt(v, d = 3) { return v == null || Number.isNaN(v) ? "–" : Number(v).toFixed(d); },
  pct(v) { return v == null ? "–" : Math.round(v * 100) + "%"; },
  now() { return performance.now(); },
  ms(t) { return (performance.now() - t).toFixed(0) + " ms"; },
  seeded(seed) { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; },
  /* one toast at a time; optional action button (e.g. Undo) */
  toast(msg, ms = 2600, action = null) {
    U.$$(".toast").forEach(x => x.remove());
    const t = document.createElement("div"); t.className = "toast"; t.setAttribute("role", "status"); t.setAttribute("aria-live", "polite");
    const span = document.createElement("span"); span.textContent = msg; t.append(span);
    if (action) {
      const b = document.createElement("button"); b.textContent = action.label;
      b.onclick = () => { t.remove(); action.fn(); }; t.append(b); ms = Math.max(ms, 5000);
    }
    document.body.append(t);
    setTimeout(() => t.remove(), ms);
  },
  lsGet(k, d) { try { const v = localStorage.getItem("schemasnap:" + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  lsSet(k, v) { try { localStorage.setItem("schemasnap:" + k, JSON.stringify(v)); } catch { /* storage unavailable */ } },
  modal(html, { wide = false } = {}) {
    const bg = document.createElement("div"); bg.className = "modal-bg";
    bg.innerHTML = `<div class="modal ${wide ? "wide" : ""}" role="dialog" aria-modal="true" tabindex="-1">${html}</div>`;
    const prev = document.activeElement;
    const focusables = () => U.$$('button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])', bg);
    const k = e => {
      if (e.key === "Escape") { e.stopPropagation(); close(); }
      else if (e.key === "Tab") { /* keep focus inside the dialog */
        const f = focusables(); if (!f.length) return;
        if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      }
    };
    const close = () => { bg.remove(); document.removeEventListener("keydown", k, true); if (prev && prev.focus) prev.focus(); };
    bg.addEventListener("click", e => { if (e.target === bg || e.target.closest("[data-close]")) close(); });
    document.addEventListener("keydown", k, true);
    document.body.append(bg);
    const h = bg.querySelector("h2, h3"); if (h) { h.id = h.id || U.uid("mh"); bg.firstElementChild.setAttribute("aria-labelledby", h.id); }
    setTimeout(() => bg.firstElementChild.focus(), 0);
    return { el: bg.firstElementChild, close };
  },
  async copy(text) {
    try { await navigator.clipboard.writeText(text); U.toast("Copied to clipboard"); return true; }
    catch { U.toast("Copy blocked here — select the text and copy it manually"); return false; }
  },
  /* downloads go through the artifact's `downloads` capability (plain <a download> is inert in the viewer) */
  _dl: undefined,
  async save(filename, data) {
    if (U._dl === undefined) { try { U._dl = window.claude ? await window.claude.use("downloads") : null; } catch { U._dl = null; } }
    if (U._dl) {
      try { await U._dl.save({ filename, data }); return true; }
      catch (e) { if (e && e.code === "declined") return false; U.toast("Download unavailable here (" + (e?.code || "error") + ")"); }
    } else {
      // outside a Claude viewer (e.g. opened as a local file) a normal link works
      try {
        const blob = data instanceof Blob ? data : new Blob([data]);
        const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = filename; a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000); return true;
      } catch { U.toast("Download unavailable in this view"); }
    }
    if (typeof data === "string") U.modal(`<h3>${U.esc(filename)}</h3><p class="muted small">Downloads are blocked in this view. Select and copy the text below.</p><textarea rows="16" readonly>${U.esc(data)}</textarea><div class="row"><button class="btn" data-close>Close</button></div>`);
    return false;
  },
  csv(rows) {
    const q = v => { const s = v == null ? "" : String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    return rows.map(r => r.map(q).join(",")).join("\n");
  },
  measure: (() => { let c; return (text, font) => { c = c || document.createElement("canvas").getContext("2d"); c.font = font; return c.measureText(String(text)).width; }; })(),
  blobToImage(blob) { return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(blob); }); },
};

/* ---------------------------- Names ---------------------------- */
const Names = {
  /* reserved in PostgreSQL and/or MySQL – an unquoted table/column with these names fails */
  RESERVED: new Set(("all analyse analyze and any array as asc asymmetric both case cast check collate column constraint create current_catalog current_date current_role current_time current_timestamp current_user default deferrable desc distinct do else end except false fetch for foreign from grant group having in initially intersect into lateral leading limit localtime localtimestamp not null offset on only or order placing primary references returning select session_user some symmetric table then to trailing true union unique user using variadic when where window with " +
    "authorization binary collation concurrently cross freeze full ilike inner is isnull join left like natural notnull outer overlaps right similar tablesample verbose " +
    "accessible add alter before between bigint blob by call cascade change char character condition continue convert database databases dec decimal declare delete describe div double drop dual each elseif enclosed escaped exists exit explain float generated get if ignore index infile insert int integer interval iterate key keys kill lead leave linear lines load lock long loop match modifies natural numeric option optionally out outfile precision procedure purge range rank read reads real recursive regexp release rename repeat replace require resignal restrict return revoke rlike row rows schema schemas second_microsecond separator set show signal smallint spatial specific sql sqlexception sqlstate sqlwarning starting stored straight_join terminated tinyint trigger undo unlock unsigned update usage use utc_date values varchar varying virtual while write xor year_month zerofill groups").split(/\s+/)),
  snake(s) {
    return String(s ?? "").trim()
      .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
      .replace(/[^A-Za-z0-9]+/g, "_").replace(/^_+|_+$/g, "").replace(/_+/g, "_").toLowerCase();
  },
  /* key used to compare names: case/spacing-insensitive, simple singular form */
  norm(s) {
    let t = String(s ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
    if (t.length > 3 && t.endsWith("ies")) t = t.slice(0, -3) + "y";
    else if (t.length > 3 && t.endsWith("s") && !t.endsWith("ss")) t = t.slice(0, -1);
    return t;
  },
  validIdent(s) { const x = Names.snake(s); return x.length > 0 && /^[a-z_]/.test(x) && x.length <= 63; },
  isReserved(s) { return Names.RESERVED.has(Names.snake(s)); },
  safeRename(s) {
    const x = Names.snake(s);
    const special = { user: "app_user", order: "orders", group: "user_group", table: "data_table", key: "item_key", index: "item_index", rank: "rank_value", year: "year_value", desc: "description", check: "check_record", condition: "condition_value", references: "reference_list", range: "range_value", release: "release_info", match: "match_record", option: "option_value", row: "row_value", grant: "grant_record", window: "window_value" };
    return special[x] || (x.endsWith("s") ? x + "_tbl" : x + "s");
  },
  lev(a, b) {
    a = a.toLowerCase(); b = b.toLowerCase();
    const m = a.length, n = b.length; if (!m) return n; if (!n) return m;
    let prev = Array.from({ length: n + 1 }, (_, i) => i);
    for (let i = 1; i <= m; i++) {
      const cur = [i];
      for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
    return prev[n];
  },
  sim(a, b) { const x = Names.norm(a), y = Names.norm(b); if (!x && !y) return 1; return 1 - Names.lev(x, y) / Math.max(x.length, y.length); },
  best(label, candidates, key = c => c) {
    let best = null, score = -1;
    for (const c of candidates) { const s = Names.sim(label, key(c)); if (s > score) { score = s; best = c; } }
    return { item: best, score };
  },
};

/* ---------------------------- Types ---------------------------- */
const Types = {
  /* returns {base, args, ok} – base is a canonical type name */
  canon(text) {
    const raw = String(text ?? "").trim();
    if (!raw) return { base: null, args: null, ok: true, empty: true };
    const t = raw.toUpperCase().replace(/\s+/g, " ");
    const m = t.match(/^([A-Z][A-Z0-9 _]*?)\s*(?:\(\s*([0-9]+)\s*(?:,\s*([0-9]+)\s*)?\))?\s*(UNSIGNED)?$/);
    if (!m) return { base: null, args: null, ok: false, raw };
    const name = m[1].trim(), a1 = m[2] ? +m[2] : null, a2 = m[3] ? +m[3] : null;
    const map = {
      INT: "INTEGER", INTEGER: "INTEGER", INT4: "INTEGER", MEDIUMINT: "INTEGER", NUMBER: a2 ? "NUMERIC" : "INTEGER", LONG: "BIGINT",
      BIGINT: "BIGINT", INT8: "BIGINT", SMALLINT: "SMALLINT", TINYINT: a1 === 1 ? "BOOLEAN" : "SMALLINT", INT2: "SMALLINT",
      SERIAL: "SERIAL", AUTOINCREMENT: "SERIAL", "AUTO INCREMENT": "SERIAL", BIGSERIAL: "SERIAL",
      VARCHAR: "VARCHAR", VARCHAR2: "VARCHAR", NVARCHAR: "VARCHAR", "CHARACTER VARYING": "VARCHAR", STRING: "VARCHAR",
      CHAR: "CHAR", CHARACTER: "CHAR", NCHAR: "CHAR", TEXT: "TEXT", CLOB: "TEXT", LONGTEXT: "TEXT", MEDIUMTEXT: "TEXT",
      DECIMAL: "NUMERIC", NUMERIC: "NUMERIC", MONEY: "NUMERIC", CURRENCY: "NUMERIC",
      FLOAT: "DOUBLE", DOUBLE: "DOUBLE", "DOUBLE PRECISION": "DOUBLE", REAL: "DOUBLE", FLOAT8: "DOUBLE",
      DATE: "DATE", DATETIME: "TIMESTAMP", TIMESTAMP: "TIMESTAMP", TIMESTAMPTZ: "TIMESTAMP", TIME: "TIME", YEAR: "INTEGER",
      BOOLEAN: "BOOLEAN", BOOL: "BOOLEAN", BIT: "BOOLEAN", BLOB: "BLOB", BYTEA: "BLOB", BINARY: "BLOB", VARBINARY: "BLOB", IMAGE: "BLOB",
      UUID: "UUID", JSON: "JSON", JSONB: "JSON",
    };
    const base = map[name];
    if (!base) return { base: null, args: null, ok: false, raw };
    let args = null;
    if (base === "VARCHAR" || base === "CHAR") args = [a1 || (base === "CHAR" ? 1 : 255)];
    if (base === "NUMERIC") args = a1 ? [a1, a2 ?? 0] : [10, 2];
    return { base, args, ok: true };
  },
  /* closest legal type for an unreadable type text (validator suggestion) */
  guessFix(text, attrName) {
    const t = String(text || "").toUpperCase();
    const fixed = t.replace(/(\d)\.(\d)/g, "$1,$2").replace(/[^A-Z0-9(),]/g, "");
    const c = Types.canon(fixed); if (c.ok && !c.empty) return Types.show(c);
    const words = ["INTEGER", "VARCHAR", "STRING", "DECIMAL", "NUMERIC", "DATE", "DATETIME", "TIMESTAMP", "BOOLEAN", "TEXT", "CHAR", "FLOAT", "DOUBLE", "BIGINT"];
    const head = fixed.replace(/\(.*/, "");
    const b = Names.best(head, words);
    if (b.score >= 0.5) { const args = (fixed.match(/\(.*\)/) || [""])[0]; const c2 = Types.canon(b.item + args); if (c2.ok) return Types.show(c2); }
    return Types.show(Types.infer(attrName));
  },
  show(c) { if (!c || !c.base) return ""; return c.args ? `${c.base}(${c.args.join(",")})` : c.base; },
  /* type inferred from an attribute name when the diagram shows none */
  infer(name) {
    const n = Names.snake(name);
    if (n === "id" || /(_id|_no|_num|_code_id)$/.test(n)) return { base: "INTEGER", args: null, ok: true };
    if (/(^is_|^has_|_flag$|^active$|^enabled$)/.test(n)) return { base: "BOOLEAN", args: null, ok: true };
    if (/(_at$|timestamp|datetime|_time$)/.test(n)) return { base: "TIMESTAMP", args: null, ok: true };
    if (/(date|_on$|birthday|dob)/.test(n)) return { base: "DATE", args: null, ok: true };
    if (/(price|amount|cost|total|salary|fee|balance|rate|gpa|grade_point)/.test(n)) return { base: "NUMERIC", args: [10, 2], ok: true };
    if (/(qty|quantity|count|age|year|units|number|stock|level|capacity|credits|rank|score|pages)/.test(n)) return { base: "INTEGER", args: null, ok: true };
    if (/(email|url|address|website)/.test(n)) return { base: "VARCHAR", args: [255], ok: true };
    if (/(description|notes|comment|bio|content|body)/.test(n)) return { base: "TEXT", args: null, ok: true };
    if (/(isbn)/.test(n)) return { base: "VARCHAR", args: [13], ok: true };
    if (/(code)/.test(n)) return { base: "VARCHAR", args: [20], ok: true };
    return { base: "VARCHAR", args: [100], ok: true };
  },
  sql(c, dialect) {
    if (!c || !c.base) return null;
    const pg = dialect === "postgres";
    switch (c.base) {
      case "INTEGER": return pg ? "INTEGER" : "INT";
      case "BIGINT": return "BIGINT";
      case "SMALLINT": return "SMALLINT";
      case "SERIAL": return pg ? "SERIAL" : "INT AUTO_INCREMENT";
      case "VARCHAR": return `VARCHAR(${c.args?.[0] ?? 255})`;
      case "CHAR": return `CHAR(${c.args?.[0] ?? 1})`;
      case "TEXT": return "TEXT";
      case "NUMERIC": return pg ? `NUMERIC(${c.args?.[0] ?? 10},${c.args?.[1] ?? 2})` : `DECIMAL(${c.args?.[0] ?? 10},${c.args?.[1] ?? 2})`;
      case "DOUBLE": return pg ? "DOUBLE PRECISION" : "DOUBLE";
      case "DATE": return "DATE";
      case "TIMESTAMP": return pg ? "TIMESTAMP" : "DATETIME";
      case "TIME": return "TIME";
      case "BOOLEAN": return "BOOLEAN";
      case "BLOB": return pg ? "BYTEA" : "BLOB";
      case "UUID": return pg ? "UUID" : "CHAR(36)";
      case "JSON": return pg ? "JSONB" : "JSON";
    }
    return null;
  },
};

/* ---------------------------- cardinality ends ----------------------------
   A relationship has two ends. end A is the symbol drawn at entity A and says
   how many A's relate to ONE B (Crow's Foot, Chen and UML all read this way).
   Values: "0..1" "1..1" "0..N" "1..N" or null (missing). */
const Card = {
  ENDS: ["1..1", "0..1", "1..N", "0..N"],
  label: { "1..1": "exactly one", "0..1": "zero or one", "1..N": "one or many", "0..N": "zero or many" },
  max(e) { return e ? (e.endsWith("N") ? "N" : "1") : null; },
  min(e) { return e ? e[0] : null; },
  /* "1:1" | "1:N" | "N:1" | "M:N" | null (as A:B maxima) */
  kind(r) { const a = Card.max(r.endA), b = Card.max(r.endB); if (!a || !b) return null; if (a === "1" && b === "1") return "1:1"; if (a === "N" && b === "N") return "M:N"; return a === "1" ? "1:N" : "N:1"; },
  /* symbol text (any notation) -> end value */
  fromSymbol(sym) {
    if (sym == null) return null;
    const s = String(sym).trim().toLowerCase().replace(/\s+/g, " ");
    if (!s || s === "?" || s === "unknown") return null;
    const table = {
      "||": "1..1", "|": "1..1", "1": "1..1", "1..1": "1..1", "one": "1..1", "one and only one": "1..1", "one-and-only-one": "1..1", "exactly one": "1..1", "-||": "1..1", "||-": "1..1",
      "o|": "0..1", "|o": "0..1", "0..1": "0..1", "zero or one": "0..1", "zero-or-one": "0..1", "0|": "0..1", "o||": "0..1",
      "|<": "1..N", ">|": "1..N", "1..*": "1..N", "1..n": "1..N", "1..m": "1..N", "one or many": "1..N", "one-or-many": "1..N", "+": "1..N", "|{": "1..N", "}|": "1..N",
      "o<": "0..N", ">o": "0..N", "0..*": "0..N", "*": "0..N", "0..n": "0..N", "0..m": "0..N", "zero or many": "0..N", "zero-or-many": "0..N", "many": "0..N", "<": "0..N", ">": "0..N", "o{": "0..N", "}o": "0..N",
      "n": "0..N", "m": "0..N", "p": "0..N",
    };
    if (table[s]) return table[s];
    if (/^\d+\.\.\*$/.test(s)) return s.startsWith("0") ? "0..N" : "1..N";
    if (/^\d+$/.test(s)) return +s > 1 ? "1..N" : "1..1";
    if (/^(0|1)\s*\.\.\s*(\*|n|m)$/.test(s)) return s.startsWith("0") ? "0..N" : "1..N";
    return null;
  },
};

/* ---------------------------- Portable (SchemaSnap JSON v1) ----------------------------
   {
     "format": "schemasnap/v1", "name": "...", "notation": "crows|chen|uml",
     "entities": [{ "name", "weak"?, "x"?, "y"?, "attributes": [{ "name", "type"?, "pk"?, "fk"?: "Entity.attr" }] }],
     "relationships": [{ "a", "b", "endA", "endB", "label"? }]
   }  */
const Portable = {
  toInternal(p, { source = "import" } = {}) {
    const s = Store.empty(p.name || "Imported schema", source);
    s.meta.notation = p.notation || "crows";
    const byName = new Map();
    for (const e of p.entities || []) {
      const ent = { id: U.uid("e"), name: e.name, kind: e.weak ? "weak" : "regular", x: e.x ?? null, y: e.y ?? null, confidence: e.confidence ?? 1, reviewed: null, ack: [],
        attributes: (e.attributes || []).map(a => ({ id: U.uid("a"), name: a.name, type: a.type || "", pk: !!a.pk, fk: null, _fk: a.fk || null, confidence: a.confidence ?? 1, reviewed: null, ack: [] })) };
      s.entities.push(ent); byName.set(Names.norm(e.name), ent);
    }
    for (const e of s.entities) for (const a of e.attributes) {
      if (a._fk) {
        const [en, an] = String(a._fk).split(".");
        const te = byName.get(Names.norm(en));
        const ta = te && (te.attributes.find(x => Names.norm(x.name) === Names.norm(an || "")) || te.attributes.find(x => x.pk));
        a.fk = { entity: te ? te.id : null, attr: ta ? ta.id : null, text: a._fk };
      }
      delete a._fk;
    }
    for (const r of p.relationships || []) {
      const A = byName.get(Names.norm(r.a)), B = byName.get(Names.norm(r.b));
      s.relationships.push({ id: U.uid("r"), a: A ? A.id : null, b: B ? B.id : null, aText: r.a, bText: r.b, endA: r.endA ?? null, endB: r.endB ?? null, label: r.label || "", confidence: r.confidence ?? 1, reviewed: null, ack: [] });
    }
    return s;
  },
  fromInternal(s, { positions = true, confidence = false } = {}) {
    const ent = id => s.entities.find(e => e.id === id);
    return {
      format: "schemasnap/v1", name: s.meta.name, notation: s.meta.notation,
      entities: s.entities.map(e => ({
        name: e.name, ...(e.kind === "weak" ? { weak: true } : {}), ...(positions && e.x != null ? { x: Math.round(e.x), y: Math.round(e.y) } : {}), ...(confidence ? { confidence: e.confidence } : {}),
        attributes: e.attributes.map(a => {
          const o = { name: a.name }; if (a.type) o.type = a.type; if (a.pk) o.pk = true;
          if (a.fk) { const te = ent(a.fk.entity); const ta = te && te.attributes.find(x => x.id === a.fk.attr); o.fk = te ? `${te.name}.${ta ? ta.name : "?"}` : (a.fk.text || "?"); }
          if (confidence) o.confidence = a.confidence; return o;
        }),
      })),
      relationships: s.relationships.map(r => ({ a: ent(r.a)?.name ?? r.aText ?? "?", b: ent(r.b)?.name ?? r.bText ?? "?", endA: r.endA, endB: r.endB, ...(r.label ? { label: r.label } : {}), ...(confidence ? { confidence: r.confidence } : {}) })),
    };
  },
};

/* ---------------------------- Samples ----------------------------
   gold      = the correct answer (SchemaSnap JSON v1) – also what the image is drawn from
   recorded  = a scripted recognition output in the same raw format the Claude engine returns,
               written by hand to contain the error types reported by Ansari et al. [2]
               (misread labels, missed key markers, wrong/missing cardinality, a hallucinated link).
   The scripted output exists so the pipeline can be demonstrated offline; it is not a measurement. */
const Samples = [
  {
    id: "store", title: "Online store", notation: "crows", note: "Crow's Foot · 5 entities",
    degrade: { rot: -1.2, blur: 0.5, noise: 0.03 },
    gold: {
      format: "schemasnap/v1", name: "Online store", notation: "crows",
      entities: [
        { name: "Customer", x: 40, y: 40, attributes: [{ name: "customer_id", type: "INT", pk: true }, { name: "first_name", type: "VARCHAR(50)" }, { name: "last_name", type: "VARCHAR(50)" }, { name: "email", type: "VARCHAR(100)" }] },
        { name: "Order", x: 390, y: 40, attributes: [{ name: "order_id", type: "INT", pk: true }, { name: "order_date", type: "DATE" }, { name: "status", type: "VARCHAR(20)" }, { name: "customer_id", type: "INT", fk: "Customer.customer_id" }] },
        { name: "Category", x: 760, y: 40, attributes: [{ name: "category_id", type: "INT", pk: true }, { name: "name", type: "VARCHAR(50)" }] },
        { name: "Order Item", x: 390, y: 300, attributes: [{ name: "order_id", type: "INT", pk: true, fk: "Order.order_id" }, { name: "product_id", type: "INT", pk: true, fk: "Product.product_id" }, { name: "quantity", type: "INT" }, { name: "unit_price", type: "DECIMAL(10,2)" }] },
        { name: "Product", x: 760, y: 300, attributes: [{ name: "product_id", type: "INT", pk: true }, { name: "name", type: "VARCHAR(100)" }, { name: "price", type: "DECIMAL(10,2)" }, { name: "category_id", type: "INT", fk: "Category.category_id" }] },
      ],
      relationships: [
        { a: "Customer", b: "Order", endA: "1..1", endB: "0..N", label: "places" },
        { a: "Order", b: "Order Item", endA: "1..1", endB: "1..N", label: "contains" },
        { a: "Product", b: "Order Item", endA: "1..1", endB: "0..N", label: "appears in" },
        { a: "Category", b: "Product", endA: "1..1", endB: "0..N", label: "groups" },
      ],
    },
    recorded: {
      notation: "crows_foot",
      entities: [
        { label: "Customer", confidence: 0.97, attributes: [{ text: "customer_id", type_text: "INT", markers: ["PK"], confidence: 0.98 }, { text: "first_name", type_text: "VARCHAR(50)", markers: [], confidence: 0.95 }, { text: "last_name", type_text: "VARCHAR(50)", markers: [], confidence: 0.95 }, { text: "email", type_text: "VARCHAR(100)", markers: [], confidence: 0.93 }] },
        { label: "Order", confidence: 0.95, attributes: [{ text: "order_id", type_text: "INT", markers: ["PK"], confidence: 0.97 }, { text: "order_date", type_text: "DATE", markers: [], confidence: 0.94 }, { text: "status", type_text: "VARCHAR(20)", markers: [], confidence: 0.9 }, { text: "customer_id", type_text: "INT", markers: ["FK"], confidence: 0.92 }] },
        { label: "Category", confidence: 0.93, attributes: [{ text: "category_id", type_text: "INT", markers: [], confidence: 0.7 }, { text: "name", type_text: "VARCHAR(50)", markers: [], confidence: 0.94 }] },
        { label: "Order Item", confidence: 0.9, attributes: [{ text: "order_id", type_text: "INT", markers: ["PK", "FK"], confidence: 0.9 }, { text: "product_id", type_text: "INT", markers: ["PK"], confidence: 0.82 }, { text: "quantity", type_text: "INT", markers: [], confidence: 0.93 }, { text: "unit_price", type_text: "DECIMAL(10,2)", markers: [], confidence: 0.9 }] },
        { label: "Product", confidence: 0.96, attributes: [{ text: "product_id", type_text: "INT", markers: ["PK"], confidence: 0.96 }, { text: "name", type_text: "VARCHAR(100)", markers: [], confidence: 0.95 }, { text: "price", type_text: "DECIMAL(10.2)", markers: [], confidence: 0.7 }, { text: "category_id", type_text: "INT", markers: ["FK"], confidence: 0.9 }] },
      ],
      connectors: [
        { end1_entity: "Customer", end1_symbol: "||", end2_entity: "Order", end2_symbol: "|", label: "places", confidence: 0.58 },
        { end1_entity: "Order", end1_symbol: "||", end2_entity: "Order Item", end2_symbol: "|<", label: "contains", confidence: 0.9 },
        { end1_entity: "Product", end1_symbol: "||", end2_entity: "Order Item", end2_symbol: "o<", label: "appears in", confidence: 0.88 },
        { end1_entity: "Category", end1_symbol: "||", end2_entity: "Prodct", end2_symbol: "o<", label: "groups", confidence: 0.83 },
      ],
    },
  },
  {
    id: "uni", title: "University enrollment", notation: "chen", note: "Chen · 3 entities, M:N",
    degrade: { rot: 0.8, blur: 0.7, noise: 0.04 },
    gold: {
      format: "schemasnap/v1", name: "University enrollment", notation: "chen",
      entities: [
        { name: "Student", x: 80, y: 190, attributes: [{ name: "student_id", type: "INT", pk: true }, { name: "name", type: "VARCHAR(100)" }, { name: "email", type: "VARCHAR(100)" }, { name: "year_level", type: "INT" }] },
        { name: "Course", x: 640, y: 190, attributes: [{ name: "course_code", type: "VARCHAR(10)", pk: true }, { name: "title", type: "VARCHAR(100)" }, { name: "units", type: "INT" }] },
        { name: "Instructor", x: 640, y: 560, attributes: [{ name: "instructor_id", type: "INT", pk: true }, { name: "name", type: "VARCHAR(100)" }, { name: "department", type: "VARCHAR(50)" }] },
      ],
      relationships: [
        { a: "Student", b: "Course", endA: "0..N", endB: "0..N", label: "enrolls" },
        { a: "Instructor", b: "Course", endA: "1..1", endB: "0..N", label: "teaches" },
      ],
    },
    recorded: {
      notation: "chen",
      entities: [
        { label: "Student", confidence: 0.96, attributes: [{ text: "student_id", type_text: "", markers: ["underline"], confidence: 0.9 }, { text: "name", type_text: "", markers: [], confidence: 0.95 }, { text: "email", type_text: "", markers: [], confidence: 0.9 }, { text: "year_level", type_text: "", markers: [], confidence: 0.85 }] },
        { label: "Course", confidence: 0.95, attributes: [{ text: "course_code", type_text: "", markers: ["underline"], confidence: 0.88 }, { text: "title", type_text: "", markers: [], confidence: 0.93 }, { text: "unit5", type_text: "", markers: [], confidence: 0.6 }] },
        { label: "Instructor", confidence: 0.94, attributes: [{ text: "instructor_id", type_text: "", markers: [], confidence: 0.72 }, { text: "name", type_text: "", markers: [], confidence: 0.93 }, { text: "department", type_text: "", markers: [], confidence: 0.9 }] },
      ],
      connectors: [
        { end1_entity: "Student", end1_symbol: "M", end2_entity: "Course", end2_symbol: "N", label: "enrolls", confidence: 0.9 },
        { end1_entity: "Instructor", end1_symbol: "1", end2_entity: "Course", end2_symbol: "", label: "teaches", confidence: 0.8 },
        { end1_entity: "Student", end1_symbol: "1", end2_entity: "Instructor", end2_symbol: "N", label: "advises", confidence: 0.41 },
      ],
    },
  },
  {
    id: "lib", title: "Library loans", notation: "uml", note: "UML-style · 4 entities",
    degrade: { rot: 1.6, blur: 0.6, noise: 0.03 },
    gold: {
      format: "schemasnap/v1", name: "Library loans", notation: "uml",
      entities: [
        { name: "Member", x: 40, y: 50, attributes: [{ name: "member_id", type: "INT", pk: true }, { name: "full_name", type: "VARCHAR(100)" }, { name: "joined_on", type: "DATE" }] },
        { name: "Loan", x: 400, y: 50, attributes: [{ name: "loan_id", type: "INT", pk: true }, { name: "loan_date", type: "DATE" }, { name: "due_date", type: "DATE" }, { name: "return_date", type: "DATE" }, { name: "member_id", type: "INT", fk: "Member.member_id" }, { name: "isbn", type: "VARCHAR(13)", fk: "Book.isbn" }] },
        { name: "Book", x: 400, y: 330, attributes: [{ name: "isbn", type: "VARCHAR(13)", pk: true }, { name: "title", type: "VARCHAR(200)" }, { name: "published_year", type: "INT" }] },
        { name: "Author", x: 760, y: 330, attributes: [{ name: "author_id", type: "INT", pk: true }, { name: "name", type: "VARCHAR(100)" }] },
      ],
      relationships: [
        { a: "Member", b: "Loan", endA: "1..1", endB: "0..N", label: "borrows" },
        { a: "Book", b: "Loan", endA: "1..1", endB: "0..N", label: "is loaned in" },
        { a: "Book", b: "Author", endA: "1..N", endB: "1..N", label: "written by" },
      ],
    },
    recorded: {
      notation: "uml",
      entities: [
        { label: "Member", confidence: 0.95, attributes: [{ text: "member_id", type_text: "int", markers: ["PK"], confidence: 0.95 }, { text: "full_name", type_text: "String", markers: [], confidence: 0.93 }, { text: "joined_on", type_text: "Date", markers: [], confidence: 0.92 }] },
        { label: "Loan", confidence: 0.93, attributes: [{ text: "loan_id", type_text: "int", markers: ["PK"], confidence: 0.95 }, { text: "loan_date", type_text: "Date", markers: [], confidence: 0.94 }, { text: "due_date", type_text: "Date", markers: [], confidence: 0.93 }, { text: "retum_date", type_text: "Date", markers: [], confidence: 0.62 }, { text: "member_id", type_text: "int", markers: ["FK"], confidence: 0.9 }, { text: "isbn", type_text: "String", markers: ["FK"], confidence: 0.88 }] },
        { label: "Book", confidence: 0.96, attributes: [{ text: "isbn", type_text: "String", markers: ["PK"], confidence: 0.93 }, { text: "title", type_text: "String", markers: [], confidence: 0.95 }, { text: "published_year", type_text: "int", markers: [], confidence: 0.92 }] },
        { label: "Autor", confidence: 0.64, attributes: [{ text: "author_id", type_text: "int", markers: ["PK"], confidence: 0.9 }, { text: "name", type_text: "String", markers: [], confidence: 0.93 }] },
      ],
      connectors: [
        { end1_entity: "Member", end1_symbol: "1", end2_entity: "Loan", end2_symbol: "0..1", label: "borrows", confidence: 0.6 },
        { end1_entity: "Book", end1_symbol: "1", end2_entity: "Loan", end2_symbol: "*", label: "is loaned in", confidence: 0.9 },
        { end1_entity: "Book", end1_symbol: "1..*", end2_entity: "Autor", end2_symbol: "1..*", label: "written by", confidence: 0.87 },
      ],
    },
  },
];

/* =====================================================================
   Recognition — stage 1 (FR-01, FR-02)
   Every engine returns the same RAW RECOGNITION format:
   { notation, entities:[{label, weak?, bbox?:[x,y,w,h] (0–1), confidence,
       attributes:[{text, type_text, markers:[...], confidence}]}],
     connectors:[{end1_entity, end1_symbol, end2_entity, end2_symbol, label, confidence}] }
   ===================================================================== */
const Recognition = {
  sample: null,       // Claude `sample` capability (null outside a Claude viewer)
  imagesOK: false,
  async init() {
    try { Recognition.sample = window.claude ? await window.claude.use("sample") : null; } catch { Recognition.sample = null; }
    if (Recognition.sample) {
      try { const lim = await Recognition.sample.limits(); Recognition.imagesOK = !!lim.images; Recognition.limits = lim; } catch { Recognition.imagesOK = false; }
    }
    return Recognition.available();
  },
  available() { return !!(Recognition.sample && Recognition.imagesOK); },

  PROMPT: `You are the recognition stage of SchemaSnap, a tool that rebuilds an entity-relationship diagram (ERD) from an image.
Look at the attached ERD image and report ONLY what is visibly drawn. Do not add entities, attributes or relationships that are not drawn, and do not fix spelling — copy text exactly as it appears.

Reply with only one JSON object of this shape:
{
  "notation": "crows_foot" | "chen" | "uml" | "other",
  "entities": [
    { "label": "exact entity name text",
      "weak": false,
      "bbox": [x, y, w, h],
      "confidence": 0.0-1.0,
      "attributes": [
        { "text": "exact attribute name", "type_text": "datatype text if drawn, else empty string",
          "markers": ["PK" | "FK" | "underline" | "dashed-underline"], "confidence": 0.0-1.0 } ] } ],
  "connectors": [
    { "end1_entity": "label of the entity at one end", "end1_symbol": "symbol drawn at that end",
      "end2_entity": "label of the entity at the other end", "end2_symbol": "symbol drawn at that end",
      "label": "relationship name or diamond text, else empty string", "confidence": 0.0-1.0 } ]
}

Rules:
- bbox is the entity box position as fractions of the image width/height (top-left x, y, width, height).
- Chen notation: attributes are ovals connected to an entity; list them under that entity. Underlined attribute text = marker "underline". A relationship diamond between two entities is ONE connector whose label is the diamond text.
- Write each end symbol in the notation's own terms. Crow's Foot: "||" one and only one, "o|" zero or one, "|<" one or many, "o<" zero or many. Chen: "1", "N", "M". UML: "1", "0..1", "*", "0..*", "1..*". The symbol at end1 is the one drawn next to end1_entity. Use "" if an end symbol cannot be read.
- Associative/junction entities drawn as boxes are entities, not connectors.
- confidence is your probability that the element was read correctly. Give lower values to small, blurred, overlapping or ambiguous text, to connectors whose endpoints are unclear, and to any connector you are not sure is actually drawn.`,

  /* shrink large photos before sending (keeps text sharp, respects the per-file cap) */
  async prepare(blob) {
    const img = await U.blobToImage(blob);
    const maxSide = 2000, k = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
    if (k === 1 && blob.size < 4.5e6 && /png|jpe?g|webp/.test(blob.type)) return blob;
    const c = document.createElement("canvas"); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
    return await new Promise(r => c.toBlob(r, "image/png"));
  },
  async claude(blob, { tier = "default", signal } = {}) {
    if (!Recognition.available()) throw { code: "unavailable", message: "Claude vision is only available when this page is opened in Claude." };
    const img = await Recognition.prepare(blob);
    const out = await Recognition.sample.json(Recognition.PROMPT, { images: [img], modelTier: tier, signal });
    return Recognition.normalizeRaw(out);
  },
  demo(sampleId) {
    const s = Samples.find(x => x.id === sampleId);
    if (!s) throw { code: "no_sample", message: "The scripted demo output exists only for the built-in samples. Use the Claude engine for your own images." };
    return Recognition.normalizeRaw(U.clone(s.recorded));
  },
  /* defensive clean-up of whatever the engine returned */
  normalizeRaw(o) {
    const num = (v, d) => { const n = Number(v); return Number.isFinite(n) ? U.clamp(n, 0, 1) : d; };
    const str = v => (v == null ? "" : String(v));
    const raw = { notation: str(o?.notation || "other"), entities: [], connectors: [] };
    for (const e of Array.isArray(o?.entities) ? o.entities : []) {
      if (!str(e.label).trim()) continue;
      raw.entities.push({
        label: str(e.label).trim(), weak: !!e.weak,
        bbox: Array.isArray(e.bbox) && e.bbox.length === 4 && e.bbox.every(v => Number.isFinite(+v)) ? e.bbox.map(Number) : null,
        confidence: num(e.confidence, 0.8),
        attributes: (Array.isArray(e.attributes) ? e.attributes : []).filter(a => str(a.text).trim()).map(a => ({
          text: str(a.text).trim(), type_text: str(a.type_text).trim(), markers: (Array.isArray(a.markers) ? a.markers : []).map(m => str(m)), confidence: num(a.confidence, 0.8),
        })),
      });
    }
    for (const c of Array.isArray(o?.connectors) ? o.connectors : []) {
      raw.connectors.push({ end1_entity: str(c.end1_entity).trim(), end1_symbol: str(c.end1_symbol).trim(), end2_entity: str(c.end2_entity).trim(), end2_symbol: str(c.end2_symbol).trim(), label: str(c.label).trim(), confidence: num(c.confidence, 0.8) });
    }
    return raw;
  },
};

/* =====================================================================
   Reconstruct — stage 2 (FR-03)
   - parses attribute text into name / datatype / key markers
   - resolves connector endpoints to recognised entities (fuzzy label match)
   - interprets cardinality symbols for the detected notation
   - infers the target of each FK-marked attribute
   ===================================================================== */
const Reconstruct = {
  notation(n) { n = String(n || "").toLowerCase(); if (n.includes("chen")) return "chen"; if (n.includes("uml") || n.includes("class")) return "uml"; return "crows"; },
  parseAttr(a, notation) {
    let text = a.text, typeText = a.type_text || "";
    const markers = new Set((a.markers || []).map(m => m.toUpperCase().replace(/[^A-Z-]/g, "")));
    // markers embedded in the text: "PK id", "id (PK)", "id {PK}", "<<FK>> id", "🔑 id", "PK,FK id"
    text = text.replace(/🔑/g, () => { markers.add("PK"); return " "; });
    text = text.replace(/[{(<«]{1,2}\s*(PK|FK|PK\s*,\s*FK|FK\s*,\s*PK)\s*[})>»]{1,2}/gi, (_, k) => { k.toUpperCase().split(/\s*,\s*/).forEach(x => markers.add(x)); return " "; });
    text = text.replace(/^\s*((?:PK|FK)(?:\s*[,/]\s*(?:PK|FK))?)\b\s*/i, (_, k) => { k.toUpperCase().split(/\s*[,/]\s*/).forEach(x => markers.add(x)); return ""; });
    text = text.replace(/\s+\b(PK|FK)\s*$/i, (_, k) => { markers.add(k.toUpperCase()); return ""; });
    text = text.replace(/^\s*[+\-~]\s*/, ""); // UML visibility
    // "name : TYPE" or "name TYPE"
    const colon = text.match(/^(.+?)\s*:\s*(.+)$/);
    if (colon) { text = colon[1]; if (!typeText) typeText = colon[2]; }
    else if (!typeText) {
      const sp = text.trim().match(/^(\S+)\s+([A-Za-z]+(?:\s*\([^)]*\))?)$/);
      if (sp && Types.canon(sp[2]).ok) { text = sp[1]; typeText = sp[2]; }
    }
    const name = text.trim().replace(/\s+/g, " ");
    const pk = markers.has("PK") || (notation === "chen" && markers.has("UNDERLINE"));
    const partial = markers.has("DASHED-UNDERLINE");
    return { name, typeText: typeText.trim(), pk: pk || partial, fkMarker: markers.has("FK"), confidence: a.confidence ?? 0.8 };
  },
  run(raw) {
    const notation = Reconstruct.notation(raw.notation);
    const ents = raw.entities.map(e => ({ label: e.label, weak: e.weak, bbox: e.bbox, confidence: e.confidence, attrs: e.attributes.map(a => Reconstruct.parseAttr(a, notation)) }));
    const notes = [];
    // FK targets
    for (const e of ents) for (const a of e.attrs) {
      if (!a.fkMarker) continue;
      const others = ents.filter(o => o !== e);
      let target = null, how = "";
      // 1) same name as another entity's primary key  (Loan.isbn -> Book.isbn)
      for (const o of others) { const pk = o.attrs.find(x => x.pk && Names.norm(x.name) === Names.norm(a.name)); if (pk) { target = { e: o, a: pk }; how = "matching key name"; break; } }
      // 2) "<entity>_id" style name (customer_id -> Customer)
      if (!target) {
        const stem = Names.snake(a.name).replace(/_?(id|no|num|code|key)$/, "");
        const b = Names.best(stem, others, o => Names.snake(o.label));
        if (b.item && b.score >= 0.75) { const pk = b.item.attrs.find(x => x.pk); target = { e: b.item, a: pk || null }; how = "entity name in attribute"; }
      }
      a.fkTarget = target; a.fkHow = how;
      if (!target) notes.push(`FK "${e.label}.${a.name}": no target found`);
    }
    // connectors
    const rels = [];
    for (const c of raw.connectors) {
      const r = { aText: c.end1_entity, bText: c.end2_entity, a: null, b: null, endA: Card.fromSymbol(c.end1_symbol), endB: Card.fromSymbol(c.end2_symbol), symA: c.end1_symbol, symB: c.end2_symbol, label: c.label, confidence: c.confidence };
      for (const side of ["a", "b"]) {
        const text = side === "a" ? c.end1_entity : c.end2_entity;
        const m = Names.best(text, ents, e => e.label);
        if (m.item && m.score >= 0.6) {
          r[side] = m.item;
          if (m.score < 1) { r.confidence = Math.min(r.confidence, U.round(r.confidence * (0.5 + m.score / 2), 2)); notes.push(`Endpoint "${text}" matched to "${m.item.label}" (similarity ${m.score.toFixed(2)})`); }
        } else notes.push(`Endpoint "${text}" not matched to any entity`);
      }
      if (c.end1_symbol && !r.endA) notes.push(`Symbol "${c.end1_symbol}" not understood`);
      if (c.end2_symbol && !r.endB) notes.push(`Symbol "${c.end2_symbol}" not understood`);
      rels.push(r);
    }
    return { notation, ents, rels, notes };
  },
};

/* =====================================================================
   Builder — stage 3 (FR-04): the structured schema representation
   schema = { meta, entities:[{id,name,kind,x,y,confidence,reviewed,ack,
                attributes:[{id,name,type,pk,fk:{entity,attr}|null,confidence,reviewed,ack}]}],
              relationships:[{id,a,b,endA,endB,label,confidence,reviewed,ack}] }
   ===================================================================== */
const Builder = {
  build(rec, { name = "Reconstructed ERD", source = "claude", positions = null } = {}) {
    const s = Store.empty(name, source);
    s.meta.notation = rec.notation;
    const map = new Map();
    const W = 1150, H = 760;
    for (const e of rec.ents) {
      let pos = positions?.[Names.norm(e.label)] || null;
      if (!pos && positions) { const b = Names.best(e.label, Object.keys(positions)); if (b.score >= 0.6) pos = positions[b.item]; }
      if (!pos && e.bbox) pos = [e.bbox[0] * W, e.bbox[1] * H];
      const ent = { id: U.uid("e"), name: e.label, kind: e.weak ? "weak" : "regular", x: pos ? pos[0] : null, y: pos ? pos[1] : null, confidence: e.confidence, reviewed: null, ack: [], attributes: [] };
      for (const a of e.attrs) { const at = { id: U.uid("a"), name: a.name, type: a.typeText, pk: a.pk, fk: null, confidence: a.confidence, reviewed: null, ack: [], _rec: a }; ent.attributes.push(at); a._id = at.id; }
      map.set(e, ent); s.entities.push(ent);
    }
    for (const e of rec.ents) for (const a of e.attrs) {
      if (!a.fkMarker) continue;
      const at = map.get(e).attributes.find(x => x.id === a._id);
      at.fk = a.fkTarget ? { entity: map.get(a.fkTarget.e).id, attr: a.fkTarget.a ? a.fkTarget.a._id : null } : { entity: null, attr: null, text: "" };
    }
    for (const ent of s.entities) for (const at of ent.attributes) delete at._rec;
    for (const r of rec.rels) {
      s.relationships.push({ id: U.uid("r"), a: r.a ? map.get(r.a).id : null, b: r.b ? map.get(r.b).id : null, aText: r.aText, bText: r.bText, endA: r.endA, endB: r.endB, label: r.label, confidence: r.confidence, reviewed: null, ack: [] });
    }
    const placed = s.entities.filter(e => e.x != null);
    if (!placed.length) Layout.auto(s, { notation: s.meta.notation });
    else { // keep the image's layout; put any entity without a position in a row underneath
      let x = Math.min(...placed.map(e => e.x)); const y = Math.max(...placed.map(e => e.y)) + 320;
      for (const e of s.entities) if (e.x == null) { e.x = x; e.y = y; x += 300; }
    }
    return s;
  },
};

/* =====================================================================
   Validator — stage 4 (FR-05): confidence + schema rules, with suggested repairs.
   Severities: error   = breaks a rule; must be corrected (cannot be confirmed as-is)
               warning = uncertain or suspicious; the user confirms or corrects
               info    = note only; does not block generation
   A suggested repair is never applied automatically (Section 3.6, Step 5).
   ===================================================================== */
const Validator = {
  RULES: {
    ENT_DUP: "Entity names must be unique",
    ENT_NAME: "Entity name must be a valid SQL identifier",
    ENT_RESERVED: "Entity name is an SQL reserved word",
    ENT_NO_PK: "Every regular entity needs a primary key",
    ENT_NO_ATTR: "Entity has no attributes",
    ATTR_DUP: "Attribute names must be unique within an entity",
    ATTR_NAME: "Attribute name must be a valid SQL identifier",
    ATTR_RESERVED: "Attribute name is an SQL reserved word",
    TYPE_UNKNOWN: "Datatype is not recognised",
    TYPE_MISSING: "Datatype not shown (will be inferred)",
    FK_BAD: "Foreign key must refer to an existing primary key",
    FK_NO_REL: "Foreign key has no matching relationship",
    FK_UNMARKED: "Relationship implies a foreign key that is not marked",
    FK_DIRECTION: "Foreign key is on the 'one' side of the relationship",
    REL_ENTITY: "Relationship must connect existing entities",
    REL_CARD: "Relationship needs a cardinality at each end",
    REL_DUP: "Duplicate relationship",
    LOW_CONF: "Low recognition confidence",
  },
  run(s, threshold = 0.75) {
    const out = [];
    const E = id => s.entities.find(e => e.id === id);
    const push = (code, sev, target, msg, fix) => out.push({ id: code + ":" + (target.aid || target.rid || target.eid), code, sev, ...target, title: Validator.RULES[code], msg, fix });
    const markFixed = el => { el.reviewed = "corrected"; };

    // ---- entities
    const groups = new Map();
    for (const e of s.entities) { const k = Names.snake(e.name); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(e); }
    for (const e of s.entities) {
      const t = { kind: "entity", eid: e.id };
      const g = groups.get(Names.snake(e.name));
      if (g.length > 1 && g.indexOf(e) > 0) {
        const nn = `${e.name}_${g.indexOf(e) + 1}`;
        push("ENT_DUP", "error", t, `"${e.name}" appears ${g.length} times. Rename or delete the extra one.`, { label: `Rename to ${nn}`, fn: s2 => { const x = s2.entities.find(y => y.id === e.id); x.name = nn; markFixed(x); } });
      }
      if (!Names.validIdent(e.name)) {
        const nn = Names.snake(e.name).replace(/^(\d)/, "t_$1") || "entity_" + (s.entities.indexOf(e) + 1);
        push("ENT_NAME", "error", t, `"${e.name || "(empty)"}" cannot be used as a table name.`, { label: `Rename to ${nn}`, fn: s2 => { const x = s2.entities.find(y => y.id === e.id); x.name = nn; markFixed(x); } });
      } else if (Names.isReserved(e.name)) {
        const nn = Names.safeRename(e.name);
        push("ENT_RESERVED", "error", t, `"${Names.snake(e.name)}" is reserved in PostgreSQL/MySQL, so CREATE TABLE ${Names.snake(e.name)} fails.`, { label: `Rename to ${nn}`, fn: s2 => { const x = s2.entities.find(y => y.id === e.id); x.name = nn; markFixed(x); } });
      }
      if (!e.attributes.length) push("ENT_NO_ATTR", "warning", t, `"${e.name}" has no attributes. Check whether any were missed.`);
      if (e.kind === "regular" && e.attributes.length && !e.attributes.some(a => a.pk)) {
        const sn = Names.snake(e.name);
        const cand = e.attributes.find(a => ["id", sn + "_id", sn + "_no", sn + "_code", sn + "id"].includes(Names.snake(a.name))) || e.attributes.find(a => /_?(id|code|no)$/.test(Names.snake(a.name)) && !a.fk);
        const fix = cand
          ? { label: `Mark ${cand.name} as PK`, fn: s2 => { const x = s2.entities.find(y => y.id === e.id); const a = x.attributes.find(y => y.id === cand.id); a.pk = true; markFixed(a); markFixed(x); } }
          : { label: `Add ${sn}_id as PK`, fn: s2 => { const x = s2.entities.find(y => y.id === e.id); x.attributes.unshift({ id: U.uid("a"), name: sn + "_id", type: "INT", pk: true, fk: null, confidence: 1, reviewed: "corrected", ack: [] }); markFixed(x); } };
        push("ENT_NO_PK", "error", t, `No primary-key marker was found on "${e.name}". A key marker may have been missed.`, fix);
      }
      if (e.reviewed == null && e.confidence < threshold)
        push("LOW_CONF", "warning", t, `Entity label read as "${e.name}" with confidence ${U.pct(e.confidence)}. Check the spelling against the image.`, null);

      // ---- attributes
      const seen = new Map();
      for (const a of e.attributes) {
        const ta = { kind: "attr", eid: e.id, aid: a.id };
        const k = Names.snake(a.name);
        if (seen.has(k)) push("ATTR_DUP", "error", ta, `"${e.name}" already has an attribute "${a.name}". Rename this one if it was misread, or remove it.`, { label: "Remove duplicate", fn: s2 => { const x = s2.entities.find(y => y.id === e.id); x.attributes = x.attributes.filter(y => y.id !== a.id); markFixed(x); } });
        seen.set(k, a);
        if (!Names.validIdent(a.name)) {
          const nn = Names.snake(a.name).replace(/^(\d)/, "c_$1") || "column_" + (e.attributes.indexOf(a) + 1);
          push("ATTR_NAME", "error", ta, `"${a.name || "(empty)"}" cannot be used as a column name.`, { label: `Rename to ${nn}`, fn: s2 => { const x = s2.entities.find(y => y.id === e.id).attributes.find(y => y.id === a.id); x.name = nn; markFixed(x); } });
        } else if (Names.isReserved(a.name)) {
          const nn = Names.snake(e.name) + "_" + Names.snake(a.name);
          push("ATTR_RESERVED", "error", ta, `"${Names.snake(a.name)}" is a reserved word and breaks the CREATE TABLE statement.`, { label: `Rename to ${nn}`, fn: s2 => { const x = s2.entities.find(y => y.id === e.id).attributes.find(y => y.id === a.id); x.name = nn; markFixed(x); } });
        }
        const c = Types.canon(a.type);
        if (a.type && !c.ok) {
          const g = Types.guessFix(a.type, a.name);
          push("TYPE_UNKNOWN", "warning", ta, `Datatype "${a.type}" is not a known SQL type.`, { label: `Set to ${g}`, fn: s2 => { const x = s2.entities.find(y => y.id === e.id).attributes.find(y => y.id === a.id); x.type = g; markFixed(x); } });
        } else if (!a.type && !a.fk) {
          const g = Types.show(Types.infer(a.name));
          push("TYPE_MISSING", "info", ta, `No datatype in the diagram; ${g} will be used.`, { label: `Set to ${g}`, fn: s2 => { const x = s2.entities.find(y => y.id === e.id).attributes.find(y => y.id === a.id); x.type = g; markFixed(x); } });
        }
        if (a.fk) {
          const te = E(a.fk.entity);
          if (!te) {
            const stem = Names.snake(a.name).replace(/_?(id|no|code|key)$/, "");
            const b = Names.best(a.fk.text || stem, s.entities.filter(x => x.id !== e.id), x => x.name);
            const pk = b.item && b.item.attributes.find(x => x.pk);
            push("FK_BAD", "error", ta, `"${e.name}.${a.name}" is marked FK but its target entity is unknown.`, b.item && b.score >= 0.4 && pk
              ? { label: `Point to ${b.item.name}.${pk.name}`, fn: s2 => { const x = s2.entities.find(y => y.id === e.id).attributes.find(y => y.id === a.id); x.fk = { entity: b.item.id, attr: pk.id }; markFixed(x); } }
              : { label: "Remove FK marker", fn: s2 => { const x = s2.entities.find(y => y.id === e.id).attributes.find(y => y.id === a.id); x.fk = null; markFixed(x); } });
          } else {
            const tat = te.attributes.find(x => x.id === a.fk.attr);
            if (!tat || !tat.pk) {
              const pk = te.attributes.find(x => x.pk);
              push("FK_BAD", "error", ta, `"${e.name}.${a.name}" refers to ${te.name}${tat ? "." + tat.name + ", which is not a primary key" : ", which has no primary key yet"}.`, pk
                ? { label: `Point to ${te.name}.${pk.name}`, fn: s2 => { const x = s2.entities.find(y => y.id === e.id).attributes.find(y => y.id === a.id); x.fk = { entity: te.id, attr: pk.id }; markFixed(x); } }
                : null);
            }
            const related = s.relationships.some(r => (r.a === e.id && r.b === te.id) || (r.b === e.id && r.a === te.id));
            if (!related && te.id !== e.id) push("FK_NO_REL", "warning", ta, `"${e.name}.${a.name}" references ${te.name}, but no relationship line connects them. A connector may have been missed.`,
              { label: `Add ${te.name} 1 — N ${e.name}`, fn: s2 => { s2.relationships.push({ id: U.uid("r"), a: te.id, b: e.id, endA: "1..1", endB: "0..N", label: "", confidence: 1, reviewed: "corrected", ack: [] }); } });
          }
        }
        if (a.reviewed == null && a.confidence < threshold)
          push("LOW_CONF", "warning", ta, `"${e.name}.${a.name}" read with confidence ${U.pct(a.confidence)}. Check the name, type and key marker.`, null);
      }
    }

    // ---- relationships
    const pairSeen = new Map();
    for (const r of s.relationships) {
      const t = { kind: "rel", rid: r.id };
      const A = E(r.a), B = E(r.b);
      if (!A || !B) {
        const missing = !A ? r.aText : r.bText;
        const b = Names.best(missing || "", s.entities, x => x.name);
        push("REL_ENTITY", "error", t, `One end ("${missing || "?"}") is not attached to any entity.`, b.item && b.score >= 0.5
          ? { label: `Attach to ${b.item.name}`, fn: s2 => { const x = s2.relationships.find(y => y.id === r.id); if (!A) x.a = b.item.id; else x.b = b.item.id; markFixed(x); } }
          : { label: "Delete relationship", fn: s2 => { s2.relationships = s2.relationships.filter(y => y.id !== r.id); } });
      }
      if (A && B && (!r.endA || !r.endB)) {
        let endA = r.endA, endB = r.endB;
        const bHasFk = B.attributes.some(x => x.fk?.entity === A.id), aHasFk = A.attributes.some(x => x.fk?.entity === B.id);
        if (bHasFk) { endA = endA || "1..1"; endB = endB || "0..N"; }
        else if (aHasFk) { endA = endA || "0..N"; endB = endB || "1..1"; }
        else { if (!endA) endA = Card.max(endB) === "1" ? "0..N" : "1..1"; if (!endB) endB = Card.max(endA) === "1" ? "0..N" : "1..1"; }
        push("REL_CARD", "error", t, `The cardinality symbol at the ${!r.endA ? A.name : B.name} end could not be read.`,
          { label: `Set ${A.name} ${endA} — ${endB} ${B.name}`, fn: s2 => { const x = s2.relationships.find(y => y.id === r.id); x.endA = endA; x.endB = endB; markFixed(x); } });
      }
      if (A && B) {
        const key = [A.id, B.id].sort().join("|") + "|" + Names.norm(r.label);
        if (pairSeen.has(key)) push("REL_DUP", "warning", t, `Same relationship between ${A.name} and ${B.name} appears twice.`, { label: "Delete duplicate", fn: s2 => { s2.relationships = s2.relationships.filter(y => y.id !== r.id); } });
        pairSeen.set(key, r);
        const kind = Card.kind(r);
        if (kind === "1:N" || kind === "N:1") {
          const one = kind === "1:N" ? A : B, many = kind === "1:N" ? B : A;
          const onePk = one.attributes.filter(x => x.pk);
          const hasFk = many.attributes.some(x => x.fk?.entity === one.id);
          const reverse = one.attributes.some(x => x.fk?.entity === many.id);
          if (!hasFk && reverse) {
            push("FK_DIRECTION", "warning", t, `${one.name} holds a foreign key to ${many.name}, but the cardinality says ${one.name} is the "one" side. The two end symbols may be swapped.`,
              { label: "Swap the two ends", fn: s2 => { const x = s2.relationships.find(y => y.id === r.id); [x.endA, x.endB] = [x.endB, x.endA]; markFixed(x); } });
          } else if (!hasFk && onePk.length === 1) {
            const want = [Names.norm(onePk[0].name), Names.norm(Names.snake(one.name) + "_" + Names.snake(onePk[0].name))];
            const cand = many.attributes.find(x => !x.fk && want.includes(Names.norm(x.name)));
            if (cand) push("FK_UNMARKED", "warning", t, `${many.name}.${cand.name} looks like the foreign key for this relationship but has no FK marker.`,
              { label: `Mark ${cand.name} as FK → ${one.name}`, fn: s2 => { const x = s2.entities.find(y => y.id === many.id).attributes.find(y => y.id === cand.id); x.fk = { entity: one.id, attr: onePk[0].id }; markFixed(x); const rr = s2.relationships.find(y => y.id === r.id); rr.reviewed = rr.reviewed || "confirmed"; } });
          }
        }
      }
      if (r.reviewed == null && r.confidence < threshold)
        push("LOW_CONF", "warning", t, `Connector ${A?.name ?? "?"} — ${B?.name ?? "?"}${r.label ? ` ("${r.label}")` : ""} read with confidence ${U.pct(r.confidence)}. Check that it is really drawn and that both end symbols are right.`, null);
    }
    return out;
  },
};

/* =====================================================================
   Layout — automatic placement when the image gave no positions
   ===================================================================== */
const Layout = {
  auto(s, { notation = "crows", seed = 7, jitter = 0 } = {}) {
    const n = s.entities.length; if (!n) return;
    const rnd = U.seeded(seed);
    const deg = new Map(s.entities.map(e => [e.id, 0]));
    for (const r of s.relationships) { if (deg.has(r.a)) deg.set(r.a, deg.get(r.a) + 1); if (deg.has(r.b)) deg.set(r.b, deg.get(r.b) + 1); }
    // BFS order from the most connected entity keeps related tables near each other
    const adj = new Map(s.entities.map(e => [e.id, []]));
    for (const r of s.relationships) if (adj.has(r.a) && adj.has(r.b)) { adj.get(r.a).push(r.b); adj.get(r.b).push(r.a); }
    const order = [], seen = new Set();
    const starts = [...s.entities].sort((x, y) => deg.get(y.id) - deg.get(x.id));
    for (const st of starts) {
      if (seen.has(st.id)) continue; const q = [st.id]; seen.add(st.id);
      while (q.length) { const id = q.shift(); order.push(id); for (const nb of adj.get(id)) if (!seen.has(nb)) { seen.add(nb); q.push(nb); } }
    }
    const cols = Math.max(1, Math.ceil(Math.sqrt(n * 1.4)));
    const gx = notation === "chen" ? 520 : 340, gy = notation === "chen" ? 400 : 300;
    // snake grid so BFS neighbours stay adjacent
    order.forEach((id, i) => {
      const e = s.entities.find(x => x.id === id);
      const row = Math.floor(i / cols), c = i % cols, col = row % 2 ? cols - 1 - c : c;
      e.x = 60 + col * gx + (jitter ? (rnd() - .5) * jitter : 0);
      e.y = 60 + row * gy + (jitter ? (rnd() - .5) * jitter : 0);
    });
  },
};

/* =====================================================================
   Store — single source of truth (NFR-02) + review loop (FR-06, FR-07)
   ===================================================================== */
const Store = {
  schema: null,      // working schema (user corrections are written here)
  raw: null,         // snapshot straight after stage 3, before any review
  gold: null,        // correct answer for a built-in sample, if known
  image: null,       // {blob, url, name, sampleId}
  rec: null,         // {engine, raw, notes, timings}
  issues: [],
  threshold: 0.75,
  sel: null,         // {kind:'entity'|'rel', id}
  undo: [], redo: [],
  listeners: [],
  empty(name = "Untitled schema", source = "manual") { return { meta: { name, source, notation: "crows", created: new Date().toISOString() }, entities: [], relationships: [] }; },
  on(fn) { Store.listeners.push(fn); },
  emit(why) { Store.issues = Store.schema ? Validator.run(Store.schema, Store.threshold) : []; for (const f of Store.listeners) f(why); Store.autosave(); },
  load(schema, { raw = true } = {}) {
    Store.schema = schema; Store.raw = raw ? U.clone(schema) : null; Store.undo = []; Store.redo = []; Store.sel = null; Store.emit("load");
  },
  commit(fn, why = "edit") {
    if (!Store.schema) return;
    Store.undo.push(JSON.stringify(Store.schema)); if (Store.undo.length > 100) Store.undo.shift(); Store.redo = [];
    fn(Store.schema); Store.emit(why);
  },
  undoOnce() { if (!Store.undo.length) return; Store.redo.push(JSON.stringify(Store.schema)); Store.schema = JSON.parse(Store.undo.pop()); Store.emit("undo"); },
  redoOnce() { if (!Store.redo.length) return; Store.undo.push(JSON.stringify(Store.schema)); Store.schema = JSON.parse(Store.redo.pop()); Store.emit("redo"); },
  ent(id) { return Store.schema?.entities.find(e => e.id === id); },
  rel(id) { return Store.schema?.relationships.find(r => r.id === id); },
  /* issues that still block output: every error, and warnings the user has not confirmed */
  open() { return Store.issues.filter(i => i.sev === "error" || (i.sev === "warning" && !Store.acked(i))); },
  target(i) { if (i.kind === "rel") return Store.rel(i.rid); const e = Store.ent(i.eid); return i.kind === "attr" ? e?.attributes.find(a => a.id === i.aid) : e; },
  acked(i) { const t = Store.target(i); return !!t && (t.ack || []).includes(i.code); },
  confirm(i) {
    Store.commit(s => {
      const t = i.kind === "rel" ? s.relationships.find(r => r.id === i.rid) : (i.kind === "attr" ? s.entities.find(e => e.id === i.eid).attributes.find(a => a.id === i.aid) : s.entities.find(e => e.id === i.eid));
      if (!t) return; t.ack = [...new Set([...(t.ack || []), i.code])]; if (i.code === "LOW_CONF" || !t.reviewed) t.reviewed = t.reviewed || "confirmed";
    }, "confirm");
  },
  applyFix(i) { if (i.fix) Store.commit(s => i.fix.fn(s), "fix"); },
  statusOf(kind, id, eid) {
    const mine = Store.issues.filter(i => (kind === "rel" ? i.rid === id : kind === "attr" ? i.aid === id : (i.kind === "entity" && i.eid === id)));
    const openI = mine.filter(i => i.sev === "error" || (i.sev === "warning" && !Store.acked(i)));
    if (openI.some(i => i.sev === "error")) return "error";
    if (openI.length) return "flagged";
    const t = kind === "rel" ? Store.rel(id) : kind === "attr" ? Store.ent(eid)?.attributes.find(a => a.id === id) : Store.ent(id);
    return t?.reviewed || "unreviewed";
  },
  ready() { return !!Store.schema && Store.schema.entities.length > 0 && Store.open().length === 0; },
  autosave() {
    if (!Store.schema) return;
    U.lsSet("draft", { schema: Store.schema, raw: Store.raw, gold: Store.gold, threshold: Store.threshold, imageName: Store.image?.name, sampleId: Store.image?.sampleId || null, savedAt: Date.now() });
  },
};

/* =====================================================================
   Render — ERD renderer (FR-08). One renderer, three notations, two themes:
     theme "ui"    – the editable diagram (colours follow the page theme, review status shown)
     theme "print" – black-on-white image, used for exports and the synthetic test set
   ===================================================================== */
const Render = {
  theme(name) {
    if (name === "print") return {
      font: "Arial, Helvetica, sans-serif", fontPx: 13, ink: "#111", muted: "#555", bg: "#fff", head: "#f1f1f1", line: "#111", status: () => "#111", accent: "#111", flag: "#111", error: "#111", ok: "#111",
    };
    return {
      font: '"IBM Plex Sans", system-ui, sans-serif', fontPx: 13, ink: "var(--ink)", muted: "var(--muted)", bg: "var(--surface)", head: "var(--surface-2)", line: "var(--ink)",
      accent: "var(--accent)", flag: "var(--flag)", error: "var(--error)", ok: "var(--ok)",
      status: st => st === "error" ? "var(--error)" : st === "flagged" ? "var(--flag)" : (st === "confirmed" || st === "corrected") ? "var(--ok)" : "var(--ink)",
    };
  },
  keyText(a) { return a.pk && a.fk ? "PK,FK" : a.pk ? "PK" : a.fk ? "FK" : ""; },
  /* geometry for every entity (and Chen attribute ovals) */
  layout(s, notation, T) {
    const m = (t, bold) => U.measure(t, `${bold ? "600 " : ""}${T.fontPx}px ${T.font}`);
    const box = new Map();
    for (const e of s.entities) {
      const x = e.x ?? 0, y = e.y ?? 0;
      if (notation === "crows") {
        const keyW = e.attributes.some(a => a.pk && a.fk) ? 44 : 30;
        const rowsW = e.attributes.map(a => keyW + m(a.name) + 18 + m(a.type || "") + 12);
        const w = Math.max(150, m(e.name, true) + 40, ...rowsW);
        box.set(e.id, { x, y, w, h: 30 + Math.max(1, e.attributes.length) * 22 + 4, keyW });
      } else if (notation === "uml") {
        const lines = e.attributes.map(a => Render.umlLine(a));
        const w = Math.max(130, m(e.name, true) + 30, ...lines.map(l => m(l) + 22));
        box.set(e.id, { x, y, w, h: 30 + Math.max(1, e.attributes.length) * 20 + 8, lines });
      } else {
        const w = Math.max(110, m(e.name, true) + 34);
        box.set(e.id, { x, y, w, h: 44 });
      }
    }
    if (notation === "chen") {
      for (const e of s.entities) {
        const b = box.get(e.id), cx = b.x + b.w / 2, cy = b.y + b.h / 2;
        const dirs = s.relationships.filter(r => r.a === e.id || r.b === e.id).map(r => {
          const o = box.get(r.a === e.id ? r.b : r.a); if (!o) return null;
          return Math.atan2(o.y + o.h / 2 - cy, o.x + o.w / 2 - cx);
        }).filter(v => v != null);
        const cands = Array.from({ length: 24 }, (_, i) => -Math.PI / 2 + i * Math.PI / 12);
        const angDist = (a, b) => { let d = Math.abs(a - b) % (2 * Math.PI); return d > Math.PI ? 2 * Math.PI - d : d; };
        const score = a => dirs.length ? Math.min(...dirs.map(d => angDist(a, d))) : Math.PI;
        const sorted = cands.map(a => ({ a, s: score(a) - (Math.abs(Math.sin(a)) < 0.3 ? 0.25 : 0) })).sort((p, q) => q.s - p.s);
        const picked = [];
        const need = e.attributes.length;
        for (const minGap of [0.62, 0.5, 0.38, 0.26, 0]) {
          for (const c of sorted) { if (picked.length >= need) break; if (picked.every(p => angDist(p, c.a) >= minGap) && !picked.includes(c.a)) picked.push(c.a); }
          if (picked.length >= need) break;
        }
        picked.sort((p, q) => p - q);
        b.ovals = e.attributes.map((a, i) => {
          const ang = picked[i] ?? (i * 2 * Math.PI / need);
          const ow = m(a.name) + 24, oh = 28;
          const rx = b.w / 2 + 40 + ow / 2, ry = b.h / 2 + 46;
          return { a, cx: cx + Math.cos(ang) * rx, cy: cy + Math.sin(ang) * ry, w: ow, h: oh };
        });
      }
    }
    return box;
  },
  umlLine(a) { const k = a.pk && a.fk ? " {PK,FK}" : a.pk ? " {PK}" : a.fk ? " {FK}" : ""; return `${a.name}${a.type ? ": " + a.type : ""}${k}`; },
  border(b, px, py) {
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2, dx = px - cx, dy = py - cy;
    if (!dx && !dy) return [cx, cy];
    const k = Math.min(dx ? (b.w / 2) / Math.abs(dx) : Infinity, dy ? (b.h / 2) / Math.abs(dy) : Infinity);
    return [cx + dx * k, cy + dy * k];
  },
  diamondBorder(c, hw, hh, px, py) { const dx = px - c[0], dy = py - c[1]; const k = 1 / (Math.abs(dx) / hw + Math.abs(dy) / hh || 1); return [c[0] + dx * k, c[1] + dy * k]; },
  bounds(s, box) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const b of box.values()) {
      x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h);
      for (const o of b.ovals || []) { x0 = Math.min(x0, o.cx - o.w / 2); x1 = Math.max(x1, o.cx + o.w / 2); y0 = Math.min(y0, o.cy - o.h / 2); y1 = Math.max(y1, o.cy + o.h / 2); }
    }
    if (!Number.isFinite(x0)) return { x: 0, y: 0, w: 400, h: 300 };
    return { x: x0 - 40, y: y0 - 40, w: x1 - x0 + 80, h: y1 - y0 + 80 };
  },

  /* returns {markup, bounds} – markup is the inner SVG */
  draw(s, { notation = "crows", theme = "ui", showConf = false, sel = null, status = () => "unreviewed", threshold = 0.75 } = {}) {
    const T = Render.theme(theme), ui = theme === "ui";
    const box = Render.layout(s, notation, T);
    const E = id => s.entities.find(e => e.id === id);
    const esc = U.esc, f = n => (Math.round(n * 10) / 10);
    const txt = (x, y, t, { size = T.fontPx, weight = 400, fill = T.ink, anchor = "start", italic = false, halo = false, deco = "" } = {}) =>
      `<text x="${f(x)}" y="${f(y)}" font-family='${T.font}' font-size="${size}" font-weight="${weight}" text-anchor="${anchor}" ${italic ? 'font-style="italic"' : ""} ${deco ? `text-decoration="${deco}"` : ""} style="fill:${fill}${halo ? `;paint-order:stroke;stroke:${T.bg};stroke-width:4px;stroke-linejoin:round` : ""}">${esc(t)}</text>`;
    const line = (x1, y1, x2, y2, st = T.line, w = 1.4, dash = "") => `<line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" style="stroke:${st};stroke-width:${w}px${dash ? ";stroke-dasharray:" + dash : ""}"/>`;
    let relOut = "", entOut = "", over = "";

    // ---------- relationships
    const pairCount = new Map(), pairIdx = new Map();
    for (const r of s.relationships) { const k = [r.a, r.b].sort().join("|"); pairCount.set(k, (pairCount.get(k) || 0) + 1); }
    for (const r of s.relationships) {
      const A = box.get(r.a), B = box.get(r.b);
      const st = ui ? status("rel", r.id) : "unreviewed";
      const col = ui ? T.status(st) : T.line;
      const dash = ui && st === "flagged" ? "6 4" : "";
      const isSel = ui && sel?.kind === "rel" && sel.id === r.id;
      if (!A || !B) {
        // dangling connector: draw a stub from the end we know
        const K = A || B; if (!K) continue;
        const sx = K.x + K.w + 10, sy = K.y + 14;
        relOut += `<g data-rid="${r.id}">${line(sx - 10, sy, sx + 70, sy, col, 1.6, "4 3")}${txt(sx + 74, sy + 4, "? " + (A ? r.bText : r.aText), { size: 11, fill: T.error, italic: true })}<line class="r-hit" x1="${sx}" y1="${sy}" x2="${sx + 70}" y2="${sy}"/></g>`;
        continue;
      }
      const k = [r.a, r.b].sort().join("|"), n = pairCount.get(k), i = pairIdx.get(k) || 0; pairIdx.set(k, i + 1);
      let ca = [A.x + A.w / 2, A.y + A.h / 2], cb = [B.x + B.w / 2, B.y + B.h / 2];
      let g = `<g data-rid="${r.id}">`;
      if (r.a === r.b) { // self relationship loop
        const x = A.x + A.w, y = A.y + A.h / 2;
        g += `<path d="M${f(x)},${f(y - 12)} C${f(x + 60)},${f(y - 50)} ${f(x + 60)},${f(y + 50)} ${f(x)},${f(y + 12)}" style="fill:none;stroke:${col};stroke-width:1.4px"/>`;
        g += txt(x + 52, y + 4, (r.label || "") + " " + (r.endA || "?") + "/" + (r.endB || "?"), { size: 11, fill: T.muted, halo: true });
        g += `<path class="r-hit" d="M${f(x)},${f(y - 12)} C${f(x + 60)},${f(y - 50)} ${f(x + 60)},${f(y + 50)} ${f(x)},${f(y + 12)}"/></g>`;
        relOut += g; continue;
      }
      const off = (i - (n - 1) / 2) * 22;
      const dx = cb[0] - ca[0], dy = cb[1] - ca[1], L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
      ca = [ca[0] + nx * off, ca[1] + ny * off]; cb = [cb[0] + nx * off, cb[1] + ny * off];
      const pa = Render.border(A, cb[0], cb[1]), pb = Render.border(B, ca[0], ca[1]);
      const pA = Render.border({ ...A, x: A.x + nx * off, y: A.y + ny * off }, cb[0], cb[1]);
      const pB = Render.border({ ...B, x: B.x + nx * off, y: B.y + ny * off }, ca[0], ca[1]);
      const P1 = off ? pA : pa, P2 = off ? pB : pb;
      const u = [(P2[0] - P1[0]) / (Math.hypot(P2[0] - P1[0], P2[1] - P1[1]) || 1), (P2[1] - P1[1]) / (Math.hypot(P2[0] - P1[0], P2[1] - P1[1]) || 1)];
      const sw = isSel ? 2.6 : 1.4;
      if (isSel) g += line(P1[0], P1[1], P2[0], P2[1], T.accent, 7, "").replace("/>", ' opacity="0.25"/>');
      if (notation === "chen") {
        const mid = [(P1[0] + P2[0]) / 2, (P1[1] + P2[1]) / 2];
        const lab = r.label || "";
        const hw = Math.max(46, U.measure(lab, `${T.fontPx}px ${T.font}`) / 2 + 26), hh = 24;
        const d1 = Render.diamondBorder(mid, hw, hh, P1[0], P1[1]), d2 = Render.diamondBorder(mid, hw, hh, P2[0], P2[1]);
        g += line(P1[0], P1[1], d1[0], d1[1], col, sw, dash) + line(d2[0], d2[1], P2[0], P2[1], col, sw, dash);
        g += `<polygon points="${f(mid[0])},${f(mid[1] - hh)} ${f(mid[0] + hw)},${f(mid[1])} ${f(mid[0])},${f(mid[1] + hh)} ${f(mid[0] - hw)},${f(mid[1])}" style="fill:${T.bg};stroke:${col};stroke-width:${sw}px${dash ? ";stroke-dasharray:" + dash : ""}"/>`;
        g += txt(mid[0], mid[1] + 4, lab, { anchor: "middle", size: 12 });
        const kind = Card.kind(r);
        const chenLab = (end, first) => !end ? "?" : Card.max(end) === "1" ? "1" : (kind === "M:N" && first ? "M" : "N");
        const put = (P, uu, end, first) => { const q = [P[0] + uu[0] * 16 + -uu[1] * 11, P[1] + uu[1] * 16 + uu[0] * 11]; return txt(q[0], q[1] + 4, chenLab(end, first), { anchor: "middle", weight: 600, fill: end ? T.ink : T.error, halo: true }); };
        g += put(P1, u, r.endA, true) + put(P2, [-u[0], -u[1]], r.endB, false);
        g += `<line class="r-hit" x1="${f(P1[0])}" y1="${f(P1[1])}" x2="${f(P2[0])}" y2="${f(P2[1])}"/>`;
      } else {
        g += line(P1[0], P1[1], P2[0], P2[1], col, sw, dash);
        if (notation === "crows") { g += Render.crow(P1, u, r.endA, col, T, sw); g += Render.crow(P2, [-u[0], -u[1]], r.endB, col, T, sw); }
        else {
          const um = e => !e ? "?" : ({ "1..1": "1", "0..1": "0..1", "1..N": "1..*", "0..N": "0..*" })[e];
          const put = (P, uu, end) => { const q = [P[0] + uu[0] * 18 + -uu[1] * 12, P[1] + uu[1] * 18 + uu[0] * 12]; return txt(q[0], q[1] + 4, um(end), { anchor: "middle", size: 12, fill: end ? T.ink : T.error, halo: true }); };
          g += put(P1, u, r.endA) + put(P2, [-u[0], -u[1]], r.endB);
        }
        if (r.label) { const mid = [(P1[0] + P2[0]) / 2 + nx * 10, (P1[1] + P2[1]) / 2 + ny * 10 - 3]; g += txt(mid[0], mid[1], r.label, { anchor: "middle", size: 11.5, fill: T.muted, italic: true, halo: true }); }
        g += `<line class="r-hit" x1="${f(P1[0])}" y1="${f(P1[1])}" x2="${f(P2[0])}" y2="${f(P2[1])}"/>`;
      }
      if (ui && showConf && r.confidence < 1) {
        const mid = [P1[0] + (P2[0] - P1[0]) * 0.3 - nx * 14, P1[1] + (P2[1] - P1[1]) * 0.3 - ny * 14 + 4];
        over += txt(mid[0], mid[1], U.pct(r.confidence), { anchor: "middle", size: 10.5, weight: 600, fill: r.confidence < threshold ? T.flag : T.muted, halo: true });
      }
      relOut += g + "</g>";
    }

    // ---------- entities
    for (const e of s.entities) {
      const b = box.get(e.id); if (!b) continue;
      const st = ui ? status("entity", e.id) : "unreviewed";
      const col = ui ? T.status(st) : T.line;
      const dash = ui && st === "flagged" ? "6 4" : "";
      const isSel = ui && sel?.kind === "entity" && sel.id === e.id;
      let g = `<g class="e-g" data-eid="${e.id}">`;
      if (notation === "chen") {
        for (const o of b.ovals || []) g += line(b.x + b.w / 2, b.y + b.h / 2, o.cx, o.cy, ui ? T.muted : T.line, 1.1);
        for (const o of b.ovals || []) {
          const ast = ui ? status("attr", o.a.id, e.id) : "unreviewed";
          const ac = ui ? (ast === "unreviewed" ? T.line : T.status(ast)) : T.line;
          g += `<ellipse cx="${f(o.cx)}" cy="${f(o.cy)}" rx="${f(o.w / 2)}" ry="${o.h / 2}" style="fill:${T.bg};stroke:${ac};stroke-width:1.3px${ui && ast === "flagged" ? ";stroke-dasharray:4 3" : ""}"/>`;
          g += txt(o.cx, o.cy + 4.5, o.a.name, { anchor: "middle", size: 12, deco: o.a.pk ? "underline" : "" });
        }
        if (isSel) g += `<rect x="${f(b.x - 5)}" y="${f(b.y - 5)}" width="${f(b.w + 10)}" height="${b.h + 10}" rx="4" style="fill:none;stroke:${T.accent};stroke-width:2.5px"/>`;
        g += `<rect x="${f(b.x)}" y="${f(b.y)}" width="${f(b.w)}" height="${b.h}" style="fill:${T.bg};stroke:${col};stroke-width:${st === "unreviewed" || !ui ? 1.5 : 2.2}px${dash ? ";stroke-dasharray:" + dash : ""}"/>`;
        if (e.kind === "weak") g += `<rect x="${f(b.x + 4)}" y="${f(b.y + 4)}" width="${f(b.w - 8)}" height="${b.h - 8}" style="fill:none;stroke:${col};stroke-width:1.2px"/>`;
        g += txt(b.x + b.w / 2, b.y + b.h / 2 + 5, e.name, { anchor: "middle", weight: 600 });
      } else {
        if (isSel) g += `<rect x="${f(b.x - 5)}" y="${f(b.y - 5)}" width="${f(b.w + 10)}" height="${b.h + 10}" rx="8" style="fill:none;stroke:${T.accent};stroke-width:2.5px"/>`;
        const rx = notation === "crows" ? 5 : 0;
        g += `<rect x="${f(b.x)}" y="${f(b.y)}" width="${f(b.w)}" height="${b.h}" rx="${rx}" style="fill:${T.bg};stroke:${col};stroke-width:${st === "unreviewed" || !ui ? 1.5 : 2.2}px${dash ? ";stroke-dasharray:" + dash : ""}"/>`;
        g += `<path d="M${f(b.x + 1)},${f(b.y + 29)} V${f(b.y + rx + 1)} Q${f(b.x + 1)},${f(b.y + 1)} ${f(b.x + rx + 1)},${f(b.y + 1)} H${f(b.x + b.w - rx - 1)} Q${f(b.x + b.w - 1)},${f(b.y + 1)} ${f(b.x + b.w - 1)},${f(b.y + rx + 1)} V${f(b.y + 29)} Z" style="fill:${T.head}"/>`;
        g += line(b.x, b.y + 30, b.x + b.w, b.y + 30, col, 1.2);
        g += txt(b.x + b.w / 2, b.y + 20, e.name, { anchor: "middle", weight: 600 });
        if (ui && showConf && e.confidence < 1) g += txt(b.x + b.w - 6, b.y + 19, U.pct(e.confidence), { anchor: "end", size: 10.5, weight: 600, fill: e.confidence < threshold ? T.flag : T.muted });
        e.attributes.forEach((a, i) => {
          const ast = ui ? status("attr", a.id, e.id) : "unreviewed";
          if (notation === "crows") {
            const y = b.y + 30 + 16 + i * 22;
            if (ui && ast !== "unreviewed") g += `<rect x="${f(b.x + 2)}" y="${f(y - 13)}" width="3" height="16" style="fill:${T.status(ast)}"/>`;
            g += txt(b.x + 9, y, Render.keyText(a), { size: 11, weight: 600, fill: T.muted });
            g += txt(b.x + b.keyW + 4, y, a.name, { weight: a.pk ? 600 : 400, deco: a.pk ? "underline" : "" });
            g += txt(b.x + b.w - 8, y, a.type || "", { anchor: "end", size: 11.5, fill: T.muted });
          } else {
            const y = b.y + 30 + 16 + i * 20;
            if (ui && ast !== "unreviewed") g += `<rect x="${f(b.x + 2)}" y="${f(y - 12)}" width="3" height="15" style="fill:${T.status(ast)}"/>`;
            g += txt(b.x + 10, y, Render.umlLine(a), { size: 12.5 });
          }
        });
        if (!e.attributes.length) g += txt(b.x + 10, b.y + 47, ui ? "no attributes" : "", { size: 11, fill: T.muted, italic: true });
      }
      if (ui && (st === "error" || st === "flagged")) {
        const n = Store.issues.filter(i => i.eid === e.id && (i.sev === "error" || (i.sev === "warning" && !Store.acked(i)))).length;
        g += `<g transform="translate(${f(b.x + b.w - 2)},${f(b.y - 2)})"><circle r="9" style="fill:${st === "error" ? T.error : T.flag}"/><text y="4" text-anchor="middle" font-size="11" font-weight="700" font-family='${T.font}' style="fill:#fff">${n}</text></g>`;
      } else if (ui && (st === "confirmed" || st === "corrected")) {
        g += `<g transform="translate(${f(b.x + b.w - 2)},${f(b.y - 2)})"><circle r="8" style="fill:${T.ok}"/><path d="M-3.5,0 l2.5,2.6 l4.5,-5" style="fill:none;stroke:#fff;stroke-width:1.8px"/></g>`;
      }
      entOut += g + "</g>";
    }
    return { markup: relOut + entOut + over, bounds: Render.bounds(s, box), box };
  },
  /* Crow's Foot end: P on the entity border, u pointing away from the entity */
  crow(P, u, end, col, T, sw) {
    const f = n => Math.round(n * 10) / 10, n = [-u[1], u[0]];
    const at = d => [P[0] + u[0] * d, P[1] + u[1] * d];
    const bar = d => { const c = at(d); return `<line x1="${f(c[0] + n[0] * 7)}" y1="${f(c[1] + n[1] * 7)}" x2="${f(c[0] - n[0] * 7)}" y2="${f(c[1] - n[1] * 7)}" style="stroke:${col};stroke-width:${sw}px"/>`; };
    const circ = d => { const c = at(d); return `<circle cx="${f(c[0])}" cy="${f(c[1])}" r="5" style="fill:${T.bg};stroke:${col};stroke-width:${sw}px"/>`; };
    const foot = () => { const c = at(14); return [[P[0] + n[0] * 8, P[1] + n[1] * 8], [P[0], P[1]], [P[0] - n[0] * 8, P[1] - n[1] * 8]].map(p => `<line x1="${f(c[0])}" y1="${f(c[1])}" x2="${f(p[0])}" y2="${f(p[1])}" style="stroke:${col};stroke-width:${sw}px"/>`).join(""); };
    if (!end) { const c = at(16); return `<text x="${f(c[0] + n[0] * 10)}" y="${f(c[1] + n[1] * 10 + 4)}" text-anchor="middle" font-size="13" font-weight="700" font-family='${T.font}' style="fill:${T.error}">?</text>`; }
    let o = "";
    if (Card.max(end) === "N") o += foot(); else o += bar(9);
    if (Card.min(end) === "0") o += circ(Card.max(end) === "N" ? 22 : 21); else o += bar(Card.max(end) === "N" ? 19 : 16);
    return o;
  },
  /* stand-alone SVG document (print theme) */
  svgDoc(s, notation, { pad = 20 } = {}) {
    const d = Render.draw(s, { notation, theme: "print" });
    const b = d.bounds;
    return { svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.ceil(b.w + pad)}" height="${Math.ceil(b.h + pad)}" viewBox="${b.x - pad / 2} ${b.y - pad / 2} ${b.w + pad} ${b.h + pad}"><rect x="${b.x - pad}" y="${b.y - pad}" width="${b.w + pad * 2}" height="${b.h + pad * 2}" fill="#fff"/>${d.markup}</svg>`, w: Math.ceil(b.w + pad), h: Math.ceil(b.h + pad) };
  },
  /* rasterise + degrade (rotation, blur, noise, JPEG) — used for samples and the synthetic test set */
  async raster(s, notation, { scale = 1.6, rot = 0, blur = 0, noise = 0, jpeg = 0, seed = 1 } = {}) {
    const { svg, w, h } = Render.svgDoc(s, notation);
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("SVG rasterisation failed")); i.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg); });
    const W = Math.round(w * scale), H = Math.round(h * scale);
    const rad = rot * Math.PI / 180, cw = Math.ceil(Math.abs(W * Math.cos(rad)) + Math.abs(H * Math.sin(rad))), ch = Math.ceil(Math.abs(W * Math.sin(rad)) + Math.abs(H * Math.cos(rad)));
    const c = document.createElement("canvas"); c.width = cw; c.height = ch;
    const g = c.getContext("2d");
    g.fillStyle = "#fff"; g.fillRect(0, 0, cw, ch);
    g.translate(cw / 2, ch / 2); g.rotate(rad);
    if (blur > 0 && "filter" in g) g.filter = `blur(${blur * scale}px)`;
    g.drawImage(img, -W / 2, -H / 2, W, H);
    g.setTransform(1, 0, 0, 1, 0, 0); g.filter = "none";
    if (blur > 0 && !("filter" in g)) { // fallback blur: down/up-sample
      const k = 1 / (1 + blur), t = document.createElement("canvas"); t.width = Math.round(cw * k); t.height = Math.round(ch * k);
      t.getContext("2d").drawImage(c, 0, 0, t.width, t.height); g.drawImage(t, 0, 0, cw, ch);
    }
    if (noise > 0) {
      const rnd = U.seeded(seed), id = g.getImageData(0, 0, cw, ch), p = id.data;
      for (let i = 0; i < p.length; i += 4) { if (rnd() < noise) { const v = rnd() * 255 * 0.55; p[i] = p[i + 1] = p[i + 2] = Math.min(p[i], 120 + v); } else { const j = (rnd() - .5) * 18 * noise * 4; p[i] += j; p[i + 1] += j; p[i + 2] += j; } }
      g.putImageData(id, 0, 0);
    }
    const blob = await new Promise(r => c.toBlob(r, jpeg ? "image/jpeg" : "image/png", jpeg || undefined));
    return { blob, width: cw, height: ch };
  },
};

/* =====================================================================
   SQLGen — SQL generator (FR-09). ER-to-relational mapping (Section 3.5):
     entity -> table, attribute -> column, PK/FK markers -> constraints,
     1:N -> FK on the N side, 1:1 -> FK + UNIQUE on the side with total participation,
     M:N -> junction table with a composite primary key.
   The generator is deliberately literal: it does not quote reserved words or repair
   types. Catching those is the validator's job, so the "without repair" variant shows
   what happens when nobody checks.
   ===================================================================== */
const SQLGen = {
  generate(s, dialect = "postgres") {
    const notes = [];
    const id = n => Names.snake(n) || "unnamed";
    const T = new Map();
    const colType = (a, ent) => {
      if (a.fk) {
        const te = s.entities.find(e => e.id === a.fk.entity), ta = te?.attributes.find(x => x.id === a.fk.attr);
        if (ta) { const c = SQLGen.attrType(ta, dialect); return c === "SERIAL" ? "INTEGER" : (c.startsWith("INT AUTO") ? "INT" : c); }
      }
      return SQLGen.attrType(a, dialect);
    };
    for (const e of s.entities) {
      const t = { ent: e, name: id(e.name), cols: [], pk: [], fks: [], uniques: [] };
      for (const a of e.attributes) {
        let ty = colType(a, e);
        if (ty === "SERIAL" && dialect !== "postgres") ty = "INT AUTO_INCREMENT";
        t.cols.push({ name: id(a.name), type: ty, notNull: false, attr: a });
        if (a.pk) t.pk.push(id(a.name));
      }
      // FKs written on attributes
      const byTarget = new Map();
      for (const a of e.attributes) if (a.fk) { if (!byTarget.has(a.fk.entity)) byTarget.set(a.fk.entity, []); byTarget.get(a.fk.entity).push(a); }
      for (const [teId, attrs] of byTarget) {
        const te = s.entities.find(x => x.id === teId);
        if (!te) { notes.push(`${t.name}: FK on ${attrs.map(a => id(a.name)).join(", ")} has no target table — constraint skipped`); continue; }
        const refCols = attrs.map(a => { const ta = te.attributes.find(x => x.id === a.fk.attr); return ta ? id(ta.name) : null; });
        t.fks.push({ cols: attrs.map(a => id(a.name)), ref: te.id, refCols: refCols.every(Boolean) ? refCols : null });
      }
      T.set(e.id, t);
    }
    const tables = [...T.values()];
    const pkCols = e => e.attributes.filter(a => a.pk);
    const addFK = (holder, one, { unique = false, notNull = false, why = "" } = {}) => {
      const th = T.get(holder.id), to = T.get(one.id);
      if (th.fks.some(fk => fk.ref === one.id)) { // already modelled by an FK attribute
        if (notNull) th.fks.filter(fk => fk.ref === one.id).forEach(fk => fk.cols.forEach(c => { const col = th.cols.find(x => x.name === c); if (col) col.notNull = true; }));
        if (unique) { const fk = th.fks.find(f => f.ref === one.id); if (!th.uniques.some(u => u.join() === fk.cols.join())) th.uniques.push(fk.cols); }
        return;
      }
      const pks = pkCols(one);
      if (!pks.length) {
        const cn = id(one.name) + "_id";
        if (!th.cols.some(c => c.name === cn)) th.cols.push({ name: cn, type: dialect === "postgres" ? "INTEGER" : "INT", notNull });
        th.fks.push({ cols: [cn], ref: one.id, refCols: null });
        notes.push(`${th.name}.${cn} references ${to.name}, which has no primary key`);
        return;
      }
      const cols = pks.map(p => {
        const pn = id(p.name), base = id(one.name);
        const cands = pn === "id" ? [base + "_id"] : pn.startsWith(base) ? [pn] : [base + "_" + pn, pn];
        const soloPk = th.pk.length === 1 ? th.pk[0] : null;
        const hit = cands.find(c => th.cols.some(x => x.name === c && !x.attr?.fk && x.name !== soloPk));
        const cn = hit || cands[0];
        const existing = th.cols.find(c => c.name === cn);
        let ty = SQLGen.attrType(p, dialect); if (ty === "SERIAL") ty = "INTEGER"; if (ty.startsWith("INT AUTO")) ty = "INT";
        if (existing) { if (notNull) existing.notNull = true; }
        else th.cols.push({ name: cn, type: ty, notNull, added: why });
        return cn;
      });
      th.fks.push({ cols, ref: one.id, refCols: pks.map(p => id(p.name)) });
      if (unique) th.uniques.push(cols);
    };
    const usedNames = new Set(tables.map(t => t.name));
    for (const r of s.relationships) {
      const A = s.entities.find(e => e.id === r.a), B = s.entities.find(e => e.id === r.b);
      const what = `${A?.name ?? r.aText ?? "?"} — ${B?.name ?? r.bText ?? "?"}${r.label ? ` (${r.label})` : ""}`;
      if (!A || !B) { notes.push(`Relationship ${what} skipped: an end is not attached to an entity`); continue; }
      const kind = Card.kind(r);
      if (!kind) { notes.push(`Relationship ${what} skipped: cardinality missing`); continue; }
      if (kind === "1:N") addFK(B, A, { notNull: Card.min(r.endA) === "1", why: what });
      else if (kind === "N:1") addFK(A, B, { notNull: Card.min(r.endB) === "1", why: what });
      else if (kind === "1:1") {
        // FK goes in the entity whose every row must have a partner (total participation)
        const holder = Card.min(r.endA) === "1" ? B : (Card.min(r.endB) === "1" ? A : B);
        const other = holder === A ? B : A;
        addFK(holder, other, { unique: true, notNull: Card.min(holder === B ? r.endA : r.endB) === "1", why: what });
      } else {
        let jn = Names.validIdent(r.label) && !Names.isReserved(r.label) && !usedNames.has(id(r.label)) ? id(r.label) : id(A.name) + "_" + id(B.name);
        while (usedNames.has(jn)) jn += "_link";
        usedNames.add(jn);
        const jt = { ent: null, name: jn, cols: [], pk: [], fks: [], uniques: [], junction: true, rel: r };
        for (const [side, E] of [["a", A], ["b", B]]) {
          const pks = pkCols(E);
          if (!pks.length) { const cn = id(E.name) + "_id"; jt.cols.push({ name: cn, type: dialect === "postgres" ? "INTEGER" : "INT", notNull: true }); jt.pk.push(cn); jt.fks.push({ cols: [cn], ref: E.id, refCols: null }); notes.push(`${jn}.${cn} references ${id(E.name)}, which has no primary key`); continue; }
          const cols = pks.map(p => {
            let cn = id(p.name).startsWith(id(E.name)) ? id(p.name) : id(E.name) + "_" + id(p.name);
            if (A === B) cn += side === "a" ? "_1" : "_2";
            while (jt.cols.some(c => c.name === cn)) cn += "_2";
            let ty = SQLGen.attrType(p, dialect); if (ty === "SERIAL") ty = "INTEGER"; if (ty.startsWith("INT AUTO")) ty = "INT";
            jt.cols.push({ name: cn, type: ty, notNull: true }); jt.pk.push(cn); return cn;
          });
          jt.fks.push({ cols, ref: E.id, refCols: pks.map(p => id(p.name)) });
        }
        tables.push(jt);
      }
    }
    // order tables so referenced tables come first; back-references become ALTER TABLE
    const name = tid => T.get(tid)?.name;
    const placed = new Set(), order = [], deferred = [];
    const pending = [...tables];
    let guard = 0;
    while (pending.length && guard++ < 1000) {
      const i = pending.findIndex(t => t.fks.every(fk => !T.get(fk.ref) || placed.has(fk.ref) || (t.ent && fk.ref === t.ent.id)));
      if (i < 0) { // cycle: place the first table and defer its unresolved FKs
        const t = pending.shift();
        t.fks = t.fks.filter(fk => { if (!placed.has(fk.ref) && !(t.ent && fk.ref === t.ent.id) && T.get(fk.ref)) { deferred.push({ t, fk }); return false; } return true; });
        order.push(t); if (t.ent) placed.add(t.ent.id); continue;
      }
      const t = pending.splice(i, 1)[0]; order.push(t); if (t.ent) placed.add(t.ent.id);
    }
    const pg = dialect === "postgres";
    const stmts = [];
    for (const t of order) {
      const lines = t.cols.map(c => `  ${c.name} ${c.type}${c.notNull && !t.pk.includes(c.name) ? " NOT NULL" : ""}`);
      if (t.pk.length) lines.push(`  PRIMARY KEY (${t.pk.join(", ")})`);
      for (const u of t.uniques) lines.push(`  UNIQUE (${u.join(", ")})`);
      for (const fk of t.fks) lines.push(`  FOREIGN KEY (${fk.cols.join(", ")}) REFERENCES ${name(fk.ref)}${fk.refCols ? ` (${fk.refCols.join(", ")})` : ""}`);
      stmts.push(`CREATE TABLE ${t.name} (\n${lines.join(",\n")}\n)${pg ? "" : " ENGINE=InnoDB"};`);
    }
    for (const { t, fk } of deferred) stmts.push(`ALTER TABLE ${t.name} ADD FOREIGN KEY (${fk.cols.join(", ")}) REFERENCES ${name(fk.ref)}${fk.refCols ? ` (${fk.refCols.join(", ")})` : ""};`);
    const head = `-- Generated by SchemaSnap from schema "${s.meta.name}"\n-- Dialect: ${pg ? "PostgreSQL" : "MySQL"} · ${order.length} tables · ${new Date().toISOString().slice(0, 10)}\n`;
    return { sql: head + "\n" + stmts.join("\n\n") + "\n", statements: stmts, notes, tables: order };
  },
  attrType(a, dialect = "postgres") {
    const c = Types.canon(a.type);
    if (c.empty) return Types.sql(Types.infer(a.name), dialect);
    if (!c.ok) return String(a.type).trim(); // unreadable type is passed through as-is
    return Types.sql(c, dialect);
  },
  highlight(sql) {
    return U.esc(sql)
      .replace(/(--[^\n]*)/g, '<span class="cm">$1</span>')
      .replace(/\b(CREATE|TABLE|PRIMARY|FOREIGN|KEY|REFERENCES|NOT|NULL|UNIQUE|ALTER|ADD|ENGINE|InnoDB)\b(?![^<]*<\/span>)/g, '<span class="kw">$1</span>')
      .replace(/\b(INTEGER|INT|BIGINT|SMALLINT|SERIAL|VARCHAR|CHAR|TEXT|NUMERIC|DECIMAL|DOUBLE PRECISION|DOUBLE|DATE|TIMESTAMP|DATETIME|TIME|BOOLEAN|BYTEA|BLOB|UUID|JSONB|JSON|AUTO_INCREMENT)\b(?![^<]*<\/span>)/g, '<span class="ty">$1</span>');
  },
};

/* =====================================================================
   DDL — small SQL parser. Splits generated SQL into statements and runs
   the static checks (MySQL output, or when the PostgreSQL engine cannot load).
   ===================================================================== */
const DDL = {
  strip(sql) { return sql.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/--[^\n]*/g, " "); },
  split(sql, sep = ";") {
    const out = []; let cur = "", depth = 0, q = null;
    for (let i = 0; i < sql.length; i++) {
      const ch = sql[i];
      if (q) { cur += ch; if (ch === q) q = null; continue; }
      if (ch === "'" || ch === '"' || ch === "`") { q = ch; cur += ch; continue; }
      if (ch === "[" && sep === ",") { q = "]"; cur += ch; continue; }
      if (ch === "(") depth++; if (ch === ")") depth--;
      if (ch === sep && depth === 0) { if (cur.trim()) out.push(cur.trim()); cur = ""; continue; }
      cur += ch;
    }
    if (cur.trim()) out.push(cur.trim());
    return out;
  },
  ident(t) { t = String(t || "").trim(); const m = t.match(/^["`\[](.*)["`\]]$/); return { name: m ? m[1] : t, quoted: !!m }; },
  identList(t) { return DDL.split(t.replace(/^\(|\)$/g, ""), ",").map(x => DDL.ident(x).name); },
  STOP: /\b(NOT\s+NULL|NULL|PRIMARY\s+KEY|REFERENCES|UNIQUE|DEFAULT|CHECK|CONSTRAINT|AUTO_INCREMENT|AUTOINCREMENT|COLLATE|GENERATED|IDENTITY|ON\s+UPDATE|COMMENT)\b/i,
  parse(sql) {
    const tables = [], problems = [], stmts = DDL.split(DDL.strip(sql));
    const tByName = n => tables.find(t => t.name.toLowerCase() === n.toLowerCase());
    for (const st of stmts) {
      const ct = st.match(/^create\s+(?:temporary\s+|temp\s+)?table\s+(?:if\s+not\s+exists\s+)?((?:"[^"]+"|`[^`]+`|\[[^\]]+\]|[^\s(]+))\s*\(([\s\S]*)\)\s*[^)]*$/i);
      if (ct) {
        const tn = DDL.ident(ct[1].replace(/^.*\./, ""));
        const t = { name: tn.name, cols: [], pk: [], fks: [], uniques: [] };
        if (!tn.quoted && Names.RESERVED.has(tn.name.toLowerCase())) problems.push({ stmt: st, msg: `syntax error at or near "${tn.name}" (reserved word used as table name)` });
        if (tByName(tn.name)) problems.push({ stmt: st, msg: `relation "${tn.name}" already exists` });
        for (let item of DDL.split(ct[2], ",")) {
          item = item.trim(); let m;
          item = item.replace(/^constraint\s+\S+\s+/i, "");
          if ((m = item.match(/^primary\s+key\s*\(([^)]*)\)/i))) { t.pk = DDL.identList(m[1]); continue; }
          if ((m = item.match(/^foreign\s+key\s*\(([^)]*)\)\s*references\s+((?:"[^"]+"|`[^`]+`|\[[^\]]+\]|[^\s(]+))\s*(?:\(([^)]*)\))?/i))) { t.fks.push({ cols: DDL.identList(m[1]), ref: DDL.ident(m[2]).name, refCols: m[3] ? DDL.identList(m[3]) : null }); continue; }
          if ((m = item.match(/^unique\s*(?:key\s*\S*\s*)?\(([^)]*)\)/i))) { t.uniques.push(DDL.identList(m[1])); continue; }
          if (/^(check|index|key)\b/i.test(item)) continue;
          const cm = item.match(/^((?:"[^"]+"|`[^`]+`|\[[^\]]+\]|\S+))\s*([\s\S]*)$/);
          if (!cm) continue;
          const cn = DDL.ident(cm[1]); let rest = cm[2] || "";
          const stop = rest.search(DDL.STOP);
          const type = (stop >= 0 ? rest.slice(0, stop) : rest).trim();
          const cons = stop >= 0 ? rest.slice(stop) : "";
          const col = { name: cn.name, type, notNull: /not\s+null/i.test(cons) || /primary\s+key/i.test(cons), pk: /primary\s+key/i.test(cons), unique: /\bunique\b/i.test(cons) };
          if (!cn.quoted && Names.RESERVED.has(cn.name.toLowerCase())) problems.push({ stmt: st, msg: `syntax error at or near "${cn.name}" (reserved word used as column name)` });
          if (t.cols.some(c => c.name.toLowerCase() === cn.name.toLowerCase())) problems.push({ stmt: st, msg: `column "${cn.name}" specified more than once` });
          if (type && !Types.canon(type).ok) problems.push({ stmt: st, msg: `type "${type}" does not exist` });
          if (!type) problems.push({ stmt: st, msg: `column "${cn.name}" has no type` });
          t.cols.push(col); if (col.pk) t.pk.push(col.name);
          if ((m = cons.match(/references\s+((?:"[^"]+"|`[^`]+`|\[[^\]]+\]|[^\s(]+))\s*(?:\(([^)]*)\))?/i))) t.fks.push({ cols: [cn.name], ref: DDL.ident(m[1]).name, refCols: m[2] ? DDL.identList(m[2]) : null });
          if (col.unique) t.uniques.push([cn.name]);
        }
        // references must point at a table that already exists, and at its key
        for (const fk of t.fks) {
          const rt = fk.ref.toLowerCase() === t.name.toLowerCase() ? t : tByName(fk.ref);
          if (!rt) { problems.push({ stmt: st, msg: `relation "${fk.ref}" does not exist` }); continue; }
          const target = fk.refCols || rt.pk;
          if (!target.length) problems.push({ stmt: st, msg: `there is no primary key for referenced table "${fk.ref}"` });
          else if (!(rt.pk.join() === target.join() || rt.uniques.some(u => u.join() === target.join()))) problems.push({ stmt: st, msg: `there is no unique constraint matching given keys for referenced table "${fk.ref}"` });
          for (const c of fk.cols) if (!t.cols.some(x => x.name.toLowerCase() === c.toLowerCase())) problems.push({ stmt: st, msg: `column "${c}" referenced in foreign key constraint does not exist` });
        }
        for (const c of t.pk) if (!t.cols.some(x => x.name.toLowerCase() === c.toLowerCase())) problems.push({ stmt: st, msg: `column "${c}" named in key does not exist` });
        tables.push(t); continue;
      }
      const at = st.match(/^alter\s+table\s+(?:only\s+)?((?:"[^"]+"|`[^`]+`|\S+))\s+add\s+(?:constraint\s+\S+\s+)?foreign\s+key\s*\(([^)]*)\)\s*references\s+((?:"[^"]+"|`[^`]+`|[^\s(]+))\s*(?:\(([^)]*)\))?/i);
      if (at) { const t = tByName(DDL.ident(at[1]).name); if (t) t.fks.push({ cols: DDL.identList(at[2]), ref: DDL.ident(at[3]).name, refCols: at[4] ? DDL.identList(at[4]) : null }); else problems.push({ stmt: st, msg: `relation "${at[1]}" does not exist` }); continue; }
      if (/^(pragma|insert|begin|commit|set|use|drop|create\s+(unique\s+)?index|create\s+database|create\s+schema)\b/i.test(st)) continue;
      if (/^create\s+table/i.test(st)) problems.push({ stmt: st, msg: "could not parse CREATE TABLE statement" });
    }
    return { tables, problems, statements: stmts };
  },
};

/* =====================================================================
   Exec — executability check (RQ2) on real PostgreSQL compiled to WebAssembly (PGlite).
   Each run gets a fresh schema that is dropped afterwards. If the engine cannot load
   in this browser, the static checks of DDL.parse are used and the result is labelled.
   ===================================================================== */
const Exec = {
  pg: null, loading: null, failed: null, queue: Promise.resolve(),
  PGLITE: "https://cdn.jsdelivr.net/npm/@electric-sql/pglite@0.2.17/dist/index.js",
  async load(onStatus = () => {}) {
    if (Exec.pg) return Exec.pg;
    if (Exec.failed) throw Exec.failed;
    if (!Exec.loading) Exec.loading = (async () => {
      try {
        onStatus("Loading PostgreSQL engine (about 13 MB, first time only)…");
        const [mod, wasmBuf, data] = await Promise.all([
          import(Exec.PGLITE),
          fetch("pglite/postgres.wasm").then(r => { if (!r.ok) throw new Error("postgres.wasm " + r.status); return r.arrayBuffer(); }),
          // the file-system bundle is published base64-encoded as text (binary .data files are not served)
          fetch("pglite/postgres-data.b64.txt").then(r => { if (!r.ok) throw new Error("postgres data " + r.status); return r.text(); })
            .then(t => { const bin = atob(t.trim()), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); return new Blob([u8]); }),
        ]);
        onStatus("Starting PostgreSQL…");
        const wasmModule = await WebAssembly.compile(wasmBuf);
        const pg = await mod.PGlite.create({ wasmModule, fsBundle: data });
        const v = await pg.query("select version()");
        Exec.version = (v.rows[0]?.version || "PostgreSQL").split(" on ")[0];
        Exec.pg = pg; return pg;
      } catch (e) { Exec.failed = e; throw e; }
    })();
    return Exec.loading;
  },
  run(sql, { dialect = "postgres", onStatus } = {}) {
    const job = Exec.queue.then(() => Exec._run(sql, dialect, onStatus));
    Exec.queue = job.catch(() => {});
    return job;
  },
  async _run(sql, dialect, onStatus) {
    const t0 = U.now();
    const stmts = DDL.split(DDL.strip(sql));
    if (dialect === "postgres") {
      try {
        const pg = await Exec.load(onStatus);
        const sn = "run_" + Math.random().toString(36).slice(2, 9);
        await pg.exec(`CREATE SCHEMA ${sn}; SET search_path TO ${sn};`);
        const results = [];
        for (const st of stmts) {
          const t = U.now();
          try { await pg.exec(st); results.push({ stmt: st, ok: true, ms: U.now() - t }); }
          catch (e) { results.push({ stmt: st, ok: false, error: e.message || String(e), ms: U.now() - t }); }
        }
        let tables = 0; try { const r = await pg.query(`select count(*)::int n from pg_tables where schemaname = $1`, [sn]); tables = r.rows[0].n; } catch { /* ignore */ }
        await pg.exec(`DROP SCHEMA ${sn} CASCADE; SET search_path TO public;`);
        return { engine: Exec.version || "PostgreSQL (PGlite)", real: true, ok: results.length > 0 && results.every(r => r.ok), results, tables, ms: U.now() - t0 };
      } catch (e) {
        const r = Exec.static(sql); r.fallbackReason = (e && e.message) || String(e); r.ms = U.now() - t0; return r;
      }
    }
    const r = Exec.static(sql); r.ms = U.now() - t0; return r;
  },
  static(sql) {
    const p = DDL.parse(sql);
    const results = p.statements.map(st => { const pr = p.problems.filter(x => x.stmt === st); return pr.length ? { stmt: st, ok: false, error: pr.map(x => x.msg).join("; ") } : { stmt: st, ok: true }; });
    return { engine: "Static checker (approximation)", real: false, ok: results.length > 0 && results.every(r => r.ok), results, tables: p.tables.length };
  },
};

/* =====================================================================
   UI — workspace: pipeline strip, source panel, ERD editor, review queue, inspector
   ===================================================================== */
const Editor = {
  svg: null, view: { x: 0, y: 0, k: 1 }, notation: "crows", showConf: true, mode: null, relFirst: null, drag: null, last: null,
  init() {
    Editor.svg = U.$("#erd");
    const svg = Editor.svg;
    svg.addEventListener("pointerdown", Editor.down);
    svg.addEventListener("pointermove", Editor.move);
    svg.addEventListener("pointerup", Editor.up);
    svg.addEventListener("pointercancel", Editor.up);
    svg.addEventListener("wheel", e => {
      e.preventDefault();
      const r = svg.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
      const k2 = U.clamp(Editor.view.k * Math.exp(-e.deltaY * 0.0015), 0.2, 3);
      Editor.view.x = mx - (mx - Editor.view.x) * (k2 / Editor.view.k); Editor.view.y = my - (my - Editor.view.y) * (k2 / Editor.view.k); Editor.view.k = k2;
      Editor.applyView();
    }, { passive: false });
    U.$("#tb-notation").addEventListener("change", e => { Editor.notation = e.target.value; Editor.render(); });
    U.$("#tb-conf").addEventListener("change", e => { Editor.showConf = e.target.checked; Editor.render(); });
    U.$("#tb-fit").onclick = () => Editor.fit();
    U.$("#tb-layout").onclick = () => { if (!Store.schema) return; Store.commit(s => Layout.auto(s, { notation: Editor.notation }), "layout"); Editor.fit(); };
    U.$("#tb-undo").onclick = () => Store.undoOnce();
    U.$("#tb-redo").onclick = () => Store.redoOnce();
    U.$("#tb-add-ent").onclick = () => Editor.addEntity();
    U.$("#tb-add-rel").onclick = () => Editor.setMode(Editor.mode === "rel" ? null : "rel");
    U.$("#tb-export").onclick = () => Editor.exportDialog();
    U.$("#tb-zoom-in").onclick = () => Editor.zoomBy(1.2);
    U.$("#tb-zoom-out").onclick = () => Editor.zoomBy(1 / 1.2);
    U.$("#tb-zoom-val").onclick = () => Editor.zoomBy(1 / Editor.view.k);
    document.addEventListener("keydown", e => {
      if (!U.$("#view-workspace").classList.contains("active") || document.querySelector(".modal-bg")) return;
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName);
      const plain = !typing && !e.ctrlKey && !e.metaKey && !e.altKey;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !typing) { e.preventDefault(); e.shiftKey ? Store.redoOnce() : Store.undoOnce(); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y" && !typing) { e.preventDefault(); Store.redoOnce(); }
      else if ((e.key === "Delete" || e.key === "Backspace") && !typing && Store.sel) { e.preventDefault(); Editor.deleteSel(); }
      else if (e.key === "Escape") { if (Editor.mode) Editor.setMode(null); else if (Store.sel && !typing) UI.select(null); }
      else if (plain && (e.key === "e" || e.key === "E")) { e.preventDefault(); Editor.addEntity(); }
      else if (plain && (e.key === "r" || e.key === "R") && Store.schema?.entities.length) { e.preventDefault(); Editor.setMode(Editor.mode === "rel" ? null : "rel"); }
      else if (plain && (e.key === "f" || e.key === "F")) { e.preventDefault(); Editor.fit(); }
      else if (plain && (e.key === "+" || e.key === "=")) { e.preventDefault(); Editor.zoomBy(1.2); }
      else if (plain && (e.key === "-" || e.key === "_")) { e.preventDefault(); Editor.zoomBy(1 / 1.2); }
      else if (plain && e.key === "0") { e.preventDefault(); Editor.zoomBy(1 / Editor.view.k); }
      else if (plain && Store.sel?.kind === "entity" && e.key.startsWith("Arrow")) {
        /* nudge the selected entity; Shift moves further */
        e.preventDefault(); const st = e.shiftKey ? 20 : 4, id = Store.sel.id;
        const dx = e.key === "ArrowLeft" ? -st : e.key === "ArrowRight" ? st : 0, dy = e.key === "ArrowUp" ? -st : e.key === "ArrowDown" ? st : 0;
        Store.commit(s => { const en = s.entities.find(x => x.id === id); if (en) { en.x += dx; en.y += dy; } }, "move");
      }
    });
    const tip = U.$("#canvas-tip");
    tip.hidden = !!U.lsGet("tipDismissed", false);
    U.$("#canvas-tip-x").onclick = () => { tip.hidden = true; U.lsSet("tipDismissed", true); };
    new ResizeObserver(() => Editor.applyView()).observe(U.$("#canvas-wrap"));
  },
  setMode(m) {
    Editor.mode = m; Editor.relFirst = null;
    const h = U.$("#mode-hint"); h.hidden = !m; h.textContent = m === "rel" ? "Click the first entity, then the second. Esc to cancel." : "";
    U.$("#tb-add-rel").classList.toggle("primary", m === "rel");
  },
  pt(e) { const r = Editor.svg.getBoundingClientRect(); return { x: (e.clientX - r.left - Editor.view.x) / Editor.view.k, y: (e.clientY - r.top - Editor.view.y) / Editor.view.k, sx: e.clientX, sy: e.clientY }; },
  down(e) {
    if (!Store.schema) return;
    const eg = e.target.closest("[data-eid]"), rg = e.target.closest("[data-rid]");
    const p = Editor.pt(e);
    Editor.svg.setPointerCapture(e.pointerId);
    if (eg) {
      const ent = Store.ent(eg.dataset.eid);
      if (Editor.mode === "rel") { Editor.relClick(ent); return; }
      Editor.drag = { kind: "ent", ent, dx: p.x - ent.x, dy: p.y - ent.y, sx: p.sx, sy: p.sy, moved: false, snap: JSON.stringify(Store.schema) };
    } else if (rg) {
      Editor.drag = { kind: "click", rid: rg.dataset.rid, sx: p.sx, sy: p.sy };
    } else {
      Editor.drag = { kind: "pan", x0: Editor.view.x, y0: Editor.view.y, sx: p.sx, sy: p.sy, moved: false };
      Editor.svg.classList.add("panning");
    }
  },
  move(e) {
    const d = Editor.drag; if (!d) return;
    const p = Editor.pt(e);
    if (Math.hypot(p.sx - d.sx, p.sy - d.sy) > 3) d.moved = true;
    if (d.kind === "ent" && d.moved) { d.ent.x = Math.round(p.x - d.dx); d.ent.y = Math.round(p.y - d.dy); Editor.render(); }
    if (d.kind === "pan") { Editor.view.x = d.x0 + (p.sx - d.sx); Editor.view.y = d.y0 + (p.sy - d.sy); Editor.applyView(); }
  },
  up(e) {
    const d = Editor.drag; Editor.drag = null; Editor.svg.classList.remove("panning");
    if (!d) return;
    if (d.kind === "ent") {
      if (d.moved) { Store.undo.push(d.snap); Store.redo = []; Store.emit("move"); }
      else UI.select({ kind: "entity", id: d.ent.id });
    } else if (d.kind === "click") UI.select({ kind: "rel", id: d.rid });
    else if (d.kind === "pan" && !d.moved) UI.select(null);
  },
  relClick(ent) {
    if (!Editor.relFirst) { Editor.relFirst = ent; U.$("#mode-hint").textContent = `From ${ent.name} — now click the second entity.`; return; }
    const a = Editor.relFirst, b = ent, id = U.uid("r");
    Store.commit(s => s.relationships.push({ id, a: a.id, b: b.id, endA: "1..1", endB: "0..N", label: "", confidence: 1, reviewed: "corrected", ack: [] }), "add-rel");
    Editor.setMode(null); UI.select({ kind: "rel", id });
  },
  addEntity() {
    if (!Store.schema) Store.load(Store.empty("Hand-drawn schema", "manual"), { raw: false });
    const r = Editor.svg.getBoundingClientRect();
    const x = Math.round((r.width / 2 - Editor.view.x) / Editor.view.k - 75), y = Math.round((r.height / 2 - Editor.view.y) / Editor.view.k - 40);
    const id = U.uid("e"), n = Store.schema.entities.length + 1;
    Store.commit(s => s.entities.push({ id, name: "Entity" + n, kind: "regular", x, y, confidence: 1, reviewed: "corrected", ack: [], attributes: [{ id: U.uid("a"), name: "entity" + n + "_id", type: "INT", pk: true, fk: null, confidence: 1, reviewed: "corrected", ack: [] }] }), "add-ent");
    UI.select({ kind: "entity", id }); UI.rightTab("insp");
    setTimeout(() => { const i = U.$("#in-ent-name"); if (i) { i.focus(); i.select(); } }, 30);
  },
  zoomBy(f) {
    const r = Editor.svg.getBoundingClientRect(), mx = r.width / 2, my = r.height / 2;
    const k2 = U.clamp(Editor.view.k * f, 0.2, 3);
    Editor.view.x = mx - (mx - Editor.view.x) * (k2 / Editor.view.k); Editor.view.y = my - (my - Editor.view.y) * (k2 / Editor.view.k); Editor.view.k = k2;
    Editor.applyView();
  },
  deleteSel() {
    const sel = Store.sel; if (!sel) return;
    const what = sel.kind === "entity" ? `entity “${Store.ent(sel.id)?.name ?? ""}”` : "relationship";
    setTimeout(() => U.toast(`Deleted ${what}`, 5000, { label: "Undo", fn: () => Store.undoOnce() }), 0);
    if (sel.kind === "entity") Store.commit(s => { s.entities = s.entities.filter(e => e.id !== sel.id); s.relationships = s.relationships.filter(r => r.a !== sel.id && r.b !== sel.id); s.entities.forEach(e => e.attributes.forEach(a => { if (a.fk?.entity === sel.id) a.fk = { entity: null, attr: null, text: "" }; })); }, "delete");
    else Store.commit(s => { s.relationships = s.relationships.filter(r => r.id !== sel.id); }, "delete");
    UI.select(null);
  },
  render() {
    const has = !!Store.schema && (Store.schema.entities.length > 0);
    U.$("#empty-canvas").hidden = has;
    if (!Store.schema) { Editor.svg.innerHTML = ""; return; }
    const d = Render.draw(Store.schema, { notation: Editor.notation, theme: "ui", showConf: Editor.showConf, sel: Store.sel, status: (k, id, eid) => Store.statusOf(k, id, eid), threshold: Store.threshold });
    Editor.last = d;
    Editor.svg.innerHTML = `<g id="vp">${d.markup}</g>`;
    Editor.applyView();
  },
  applyView() {
    const g = U.$("#vp", Editor.svg); if (g) g.setAttribute("transform", `translate(${Editor.view.x},${Editor.view.y}) scale(${Editor.view.k})`);
    const z = U.$("#tb-zoom-val"); if (z) z.textContent = Math.round(Editor.view.k * 100) + "%";
  },
  fit() {
    if (!Editor.last) Editor.render(); if (!Editor.last) return;
    const b = Editor.last.bounds, r = Editor.svg.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const top = 56, k = U.clamp(Math.min(r.width / b.w, (r.height - top - 36) / b.h), 0.25, 1.3);
    Editor.view = { k, x: (r.width - b.w * k) / 2 - b.x * k, y: top + (r.height - top - 36 - b.h * k) / 2 - b.y * k };
    Editor.applyView();
  },
  exportDialog() {
    if (!Store.schema?.entities.length) { U.toast("Nothing to export yet"); return; }
    const ready = Store.ready();
    const m = U.modal(`<h3>Export the ERD</h3>
      ${ready ? "" : `<div class="note flag">${Store.open().length} flagged item(s) are still open. Exports are marked DRAFT until review is finished.</div>`}
      <div class="row"><label class="field" style="width:auto"><span>Notation</span><select id="ex-not"><option value="crows">Crow's Foot</option><option value="chen">Chen</option><option value="uml">UML</option></select></label></div>
      <div class="row">
        <button class="btn" id="ex-png">Image (.png)</button>
        <button class="btn" id="ex-svg">Vector (.svg)</button>
        <button class="btn" id="ex-json">Editable schema (.json)</button>
      </div>
      <p class="small muted">The .json file stores the confirmed schema with entity positions.</p>
      <div class="row"><button class="btn ghost" data-close>Close</button></div>`);
    U.$("#ex-not", m.el).value = Editor.notation;
    const base = Names.snake(Store.schema.meta.name || "erd") + (ready ? "" : "_DRAFT");
    U.$("#ex-png", m.el).onclick = async () => { const r = await Render.raster(Store.schema, U.$("#ex-not", m.el).value, { scale: 2 }); U.save(base + ".png", r.blob); };
    U.$("#ex-svg", m.el).onclick = () => U.save(base + ".svg", Render.svgDoc(Store.schema, U.$("#ex-not", m.el).value).svg);
    U.$("#ex-json", m.el).onclick = () => U.save(base + ".json", JSON.stringify(Portable.fromInternal(Store.schema), null, 2));
  },
};

const UI = {
  sampleBlobs: {},
  select(sel) { Store.sel = sel; Editor.render(); UI.renderReview(); UI.renderInspector(); if (sel) UI.rightTab("insp"); },
  rightTab(which) {
    U.$("#tab-review").setAttribute("aria-selected", which === "review"); U.$("#tab-insp").setAttribute("aria-selected", which === "insp");
    U.$("#tb-review").hidden = which !== "review"; U.$("#tb-insp").hidden = which !== "insp";
    U.$("#tab-review").tabIndex = which === "review" ? 0 : -1; U.$("#tab-insp").tabIndex = which === "insp" ? 0 : -1;
  },
  helpDialog() {
    const k = (...keys) => keys.map(x => `<kbd>${x}</kbd>`).join(" ");
    U.modal(`<div class="modal-head"><h3>Quick start</h3><button class="btn sm ghost icon" data-close aria-label="Close">${U.icon("x")}</button></div>
      <ol class="stack" style="padding-left:20px;margin:0;gap:6px">
        <li><b>Add an image.</b> Drop, paste (<kbd>Ctrl</kbd> <kbd>V</kbd>) or choose an ERD image, or pick a sample.</li>
        <li><b>Reconstruct.</b> Press <b>Reconstruct schema</b> to read entities, attributes and relationships.</li>
        <li><b>Review.</b> Work through the <b>Review</b> tab: fix errors, confirm warnings, or edit items in the Inspector.</li>
        <li><b>Use the output.</b> When the queue is empty, open <b>SQL</b> or export the ERD.</li>
      </ol>
      <h4>Keyboard shortcuts (Workspace)</h4>
      <dl class="shortcuts">
        <dt>${k("E")}</dt><dd>Add entity</dd>
        <dt>${k("R")}</dt><dd>Add relationship (click two entities)</dd>
        <dt>${k("Ctrl", "Z")} / ${k("Ctrl", "Y")}</dt><dd>Undo / redo</dd>
        <dt>${k("Delete")}</dt><dd>Delete selected element</dd>
        <dt>${k("←", "↑", "→", "↓")}</dt><dd>Nudge selected entity (hold <kbd>Shift</kbd> for larger steps)</dd>
        <dt>${k("+")} / ${k("−")} / ${k("0")}</dt><dd>Zoom in / out / reset to 100%</dd>
        <dt>${k("F")}</dt><dd>Fit diagram to view</dd>
        <dt>${k("Esc")}</dt><dd>Cancel relationship mode, or clear selection</dd>
        <dt>${k("?")}</dt><dd>Show this help</dd>
      </dl>
      <p class="small muted">Your work is saved automatically in this browser.</p>`);
  },
  log(lines) {
    U.$("#log").innerHTML = lines.map(l => `<div><span>${U.esc(l[0])}</span><span class="t">${U.esc(l[1] || "")}</span></div>`).join("");
  },

  /* ---------------- pipeline strip ---------------- */
  renderPipeline() {
    const s = Store.schema, open = Store.open();
    const hasImg = !!Store.image, rec = !!Store.rec;
    const errors = Store.issues.filter(i => i.sev === "error").length, warn = Store.issues.filter(i => i.sev === "warning" && !Store.acked(i)).length;
    const steps = [
      ["Image", hasImg ? "done" : "active", hasImg ? (Store.image.name.length > 22 ? Store.image.name.slice(0, 20) + "…" : Store.image.name) : "upload"],
      ["Recognition", rec ? "done" : hasImg ? "active" : "", rec ? Store.rec.engineLabel : ""],
      ["Reconstruction", rec ? "done" : "", rec ? `${s?.relationships.length ?? 0} links` : ""],
      ["Schema", s?.entities.length ? "done" : "", s ? `${s.entities.length} entities` : ""],
      ["Validation", s ? "done" : "", s ? `${errors} errors · ${warn} warnings` : ""],
      ["Review", s ? (open.length ? "blocked" : "done") : "", s ? (open.length ? `${open.length} open` : "complete") : ""],
      ["ERD + SQL", Store.ready() ? "done" : "", Store.ready() ? "unlocked" : "locked"],
    ];
    U.$("#pipeline").innerHTML = steps.map((st, i) => `<div class="step ${st[1]}"><span class="dot">${st[1] === "done" ? U.icon("check", 12) : i + 1}</span><span><b>${st[0]}</b>${st[2] ? ` <span class="muted">${U.esc(st[2])}</span>` : ""}</span></div>`).join("");
  },

  /* ---------------- review queue ---------------- */
  renderReview() {
    const box = U.$("#tb-review");
    const s = Store.schema;
    U.$("#q-count").textContent = Store.open().length;
    U.$("#q-count").className = "chip " + (Store.open().length ? (Store.open().some(i => i.sev === "error") ? "error" : "flag") : "ok");
    if (!s) { box.innerHTML = `<div class="queue-empty"><p>The review queue lists every element the validator flags after recognition.</p></div>`; return; }
    const open = Store.open(), errors = open.filter(i => i.sev === "error"), warns = open.filter(i => i.sev === "warning");
    const confirmed = Store.issues.filter(i => i.sev === "warning" && Store.acked(i)), infos = Store.issues.filter(i => i.sev === "info");
    const init = Store.initialOpen || open.length || 1;
    const prog = s.entities.length ? U.clamp(1 - open.length / init, 0, 1) : 0;
    const name = i => { const e = Store.ent(i.eid); if (i.kind === "rel") { const r = Store.rel(i.rid); return `${Store.ent(r?.a)?.name ?? r?.aText ?? "?"} — ${Store.ent(r?.b)?.name ?? r?.bText ?? "?"}${r?.label ? " · " + r.label : ""}`; } return i.kind === "attr" ? `${e?.name}.${e?.attributes.find(a => a.id === i.aid)?.name}` : e?.name; };
    /* problems-panel row: severity icon | element + rule, message, actions */
    const item = (i, done = false) => `<div class="issue sev-${done ? "done" : i.sev} ${Store.sel && (Store.sel.id === i.eid || Store.sel.id === i.rid) ? "sel" : ""}" data-iss="${U.esc(i.id)}">
        <span class="issue-ico" title="${done ? "Confirmed" : i.sev === "error" ? "Error" : i.sev === "warning" ? "Needs review" : "Note"}">${U.icon(done ? "check" : i.sev)}</span>
        <div class="issue-main">
          <div class="issue-top"><code class="issue-el">${U.esc(name(i) || "?")}</code><span class="issue-rule">${U.esc(i.title)}</span></div>
          <p>${U.esc(i.msg)}</p>
          ${done ? "" : `<div class="issue-acts">${i.fix ? `<button class="btn sm ${i.sev === "error" ? "primary" : ""}" data-act="fix">${U.esc(i.fix.label)}</button>` : ""}${i.sev === "warning" ? `<button class="btn sm" data-act="confirm" title="The element is correct as recognised">Correct as is</button>` : ""}<button class="btn link" data-act="show">${i.kind === "rel" && i.code === "LOW_CONF" ? "Show / edit" : "Edit"}</button>${i.kind === "rel" && i.code === "LOW_CONF" ? `<button class="btn link danger" data-act="delrel" title="Remove a connector that is not in the image">Not in image</button>` : ""}</div>`}
        </div>
      </div>`;
    const group = (label, list, sev) => list.length ? `<div class="q-group sev-${sev}"><span>${label}</span><span class="tnum">${list.length}</span></div>${list.map(i => item(i)).join("")}` : "";
    box.innerHTML = `
      <div class="q-head">
        <div class="row" style="justify-content:space-between"><b>${open.length ? `${open.length} item${open.length > 1 ? "s" : ""} to review` : "Review complete"}</b><span class="small muted tnum">${errors.length} errors · ${warns.length} warnings</span></div>
        <div class="meter" aria-label="Review progress"><div style="width:${Math.round(prog * 100)}%"></div></div>
        <label class="range-row small"><span>Flag elements below <b class="tnum" id="thr-val">${Math.round(Store.threshold * 100)}%</b> confidence</span><input type="range" id="thr" min="0.3" max="0.99" step="0.01" value="${Store.threshold}" aria-label="Confidence threshold"></label>
      </div>
      ${!open.length ? `<div class="queue-empty"><svg width="34" height="34" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="none" stroke="var(--ok)" stroke-width="1.8"/><path d="M7 12.5l3.2 3.2L17 9" fill="none" stroke="var(--ok)" stroke-width="2"/></svg><p>No flagged elements remain. The ERD and the SQL are generated from this confirmed schema.</p><div class="row"><button class="btn primary" data-go="sql">Open SQL</button></div></div>` : ""}
      ${group("Errors", errors, "error")}${group("Needs review", warns, "warning")}
      ${confirmed.length ? `<details class="q-more"><summary>Confirmed by you <span class="tnum">${confirmed.length}</span></summary>${confirmed.map(i => item(i, true)).join("")}</details>` : ""}
      ${infos.length ? `<details class="q-more"><summary>Notes, do not block output <span class="tnum">${infos.length}</span></summary>${infos.map(i => item(i)).join("")}</details>` : ""}`;
    U.$("#thr", box).oninput = e => { U.$("#thr-val").textContent = Math.round(e.target.value * 100) + "%"; };
    U.$("#thr", box).onchange = e => { Store.threshold = +e.target.value; Store.emit("threshold"); };
    box.onclick = e => {
      const go = e.target.closest("[data-go]"); if (go) { UI.show(go.dataset.go); return; }
      const b = e.target.closest("[data-act]"); if (!b) return;
      const iss = Store.issues.find(x => x.id === b.closest("[data-iss]").dataset.iss); if (!iss) return;
      if (b.dataset.act === "fix") Store.applyFix(iss);
      if (b.dataset.act === "confirm") Store.confirm(iss);
      if (b.dataset.act === "delrel") { Store.commit(s => { s.relationships = s.relationships.filter(r => r.id !== iss.rid); }, "delete"); }
      if (b.dataset.act === "show") { UI.select(iss.kind === "rel" ? { kind: "rel", id: iss.rid } : { kind: "entity", id: iss.eid }); }
    };
  },

  /* ---------------- inspector ---------------- */
  renderInspector() {
    const box = U.$("#tb-insp"), s = Store.schema;
    const focus = document.activeElement && box.contains(document.activeElement) ? document.activeElement.id : null;
    if (!s) { box.innerHTML = `<div class="insp"><p class="muted">Select an entity or a relationship on the diagram to edit it.</p></div>`; return; }
    const sel = Store.sel;
    const chip = st => { const c = st === "error" ? "error" : st === "flagged" ? "flag" : st === "unreviewed" ? "" : "ok"; return `<span class="status ${c}">${c ? U.icon(c === "error" ? "error" : c === "flag" ? "warning" : "check", 14) : ""}${({ error: "Error", flagged: "Needs review", unreviewed: "Unreviewed", corrected: "Edited", confirmed: "Verified" })[st] || st}</span>`; };
    const issuesFor = pred => Store.issues.filter(pred).filter(i => i.sev !== "info").map(i => { const c = i.sev === "error" ? "error" : Store.acked(i) ? "ok" : "flag"; return `<div class="note ${c}">${U.icon(c === "error" ? "error" : c === "ok" ? "check" : "warning")}<div>${U.esc(i.msg)}${i.fix && !Store.acked(i) ? `<div style="margin-top:6px"><button class="btn sm" data-fix="${U.esc(i.id)}">${U.esc(i.fix.label)}</button></div>` : ""}</div></div>`; }).join("");
    const entOpts = (cur, allowNone) => (allowNone ? `<option value="">— none —</option>` : "") + s.entities.map(e => `<option value="${e.id}" ${e.id === cur ? "selected" : ""}>${U.esc(e.name)}</option>`).join("");
    if (!sel) {
      box.innerHTML = `<div class="insp">
        <label class="field"><span>Schema name</span><input type="text" id="in-schema-name" value="${U.esc(s.meta.name)}"></label>
        <dl class="kv"><dt>Entities</dt><dd class="tnum">${s.entities.length}</dd><dt>Attributes</dt><dd class="tnum">${s.entities.reduce((n, e) => n + e.attributes.length, 0)}</dd><dt>Relationships</dt><dd class="tnum">${s.relationships.length}</dd><dt>Source</dt><dd>${U.esc(Store.rec?.engineLabel || s.meta.source)}</dd></dl>
        <h4>Entities</h4>
        <div class="stack" style="gap:4px">${s.entities.map(e => `<button class="btn sm ghost" style="justify-content:space-between" data-pick="${e.id}"><span>${U.esc(e.name)}</span>${chip(Store.statusOf("entity", e.id))}</button>`).join("") || `<p class="muted small">None yet. Use “+ Entity”.</p>`}</div>
        <p class="small muted">Tip: drag entities to arrange them, scroll to zoom, drag the background to pan. Delete removes the selected element.</p></div>`;
      U.$("#in-schema-name", box).onchange = e => Store.commit(x => { x.meta.name = e.target.value.trim() || "Untitled schema"; });
    } else if (sel.kind === "entity") {
      const e = Store.ent(sel.id); if (!e) { Store.sel = null; return UI.renderInspector(); }
      const st = Store.statusOf("entity", e.id);
      box.innerHTML = `<div class="insp">
        <div class="row" style="justify-content:space-between"><h3>Entity</h3>${chip(st)}</div>
        <label class="field"><span>Name</span><input type="text" id="in-ent-name" value="${U.esc(e.name)}"></label>
        <div class="row">
          <label class="field" style="flex:1"><span>Type</span><select id="in-ent-kind"><option value="regular">Regular</option><option value="weak" ${e.kind === "weak" ? "selected" : ""}>Weak</option></select></label>
          <div class="field"><span>Recognition confidence</span><b class="tnum">${U.pct(e.confidence)}</b></div>
        </div>
        ${issuesFor(i => i.kind === "entity" && i.eid === e.id)}
        <h4>Attributes</h4>
        <div class="scroll-x"><table class="attr-table"><colgroup><col><col class="c-type"><col class="c-pk"><col class="c-fk"><col class="c-del"></colgroup><thead><tr><th>Name</th><th>Type</th><th class="c" title="Primary key">PK</th><th title="Foreign key: the entity this attribute references">References</th><th><span hidden>Remove</span></th></tr></thead><tbody>
        ${e.attributes.map(a => { const ast = Store.statusOf("attr", a.id, e.id); return `<tr class="st-${ast}" data-aid="${a.id}">
          <td><input type="text" id="in-a-name-${a.id}" data-f="name" value="${U.esc(a.name)}" title="Confidence ${U.pct(a.confidence)}" aria-label="Attribute name"></td>
          <td><input type="text" id="in-a-type-${a.id}" data-f="type" value="${U.esc(a.type)}" list="type-list" aria-label="Data type of ${U.esc(a.name)}" placeholder="${U.esc(Types.show(Types.infer(a.name)))}"></td>
          <td class="c"><input type="checkbox" id="in-a-pk-${a.id}" data-f="pk" ${a.pk ? "checked" : ""} aria-label="Primary key"></td>
          <td><select id="in-a-fk-${a.id}" data-f="fk" aria-label="${U.esc(a.name)} references">${entOpts(a.fk?.entity, true)}${a.fk && !a.fk.entity ? `<option value="__unknown" selected>? unknown</option>` : ""}</select></td>
          <td><button class="btn sm ghost danger icon" data-del="${a.id}" aria-label="Remove attribute ${U.esc(a.name)}" title="Remove attribute">${U.icon("x", 14)}</button></td></tr>`; }).join("")}
        </tbody></table></div>
        ${issuesFor(i => i.kind === "attr" && i.eid === e.id)}
        <div class="row"><button class="btn sm" id="in-add-attr">+ Attribute</button></div>
        <div class="row" style="justify-content:space-between;border-top:1px solid var(--line);padding-top:12px">
          <button class="btn sm" id="in-verify" title="Mark this entity and its attributes as checked against the image">Mark verified</button>
          <button class="btn sm danger" id="in-del-ent">Delete entity</button>
        </div>
        <button class="btn sm ghost" id="in-back">← All entities</button></div>`;
      const set = (fn) => Store.commit(x => { const en = x.entities.find(y => y.id === e.id); fn(en); en.reviewed = "corrected"; });
      U.$("#in-ent-name", box).onchange = ev => set(en => { en.name = ev.target.value.trim(); });
      U.$("#in-ent-kind", box).onchange = ev => set(en => { en.kind = ev.target.value; });
      U.$$("tr[data-aid]", box).forEach(tr => {
        const aid = tr.dataset.aid;
        tr.addEventListener("change", ev => {
          const f = ev.target.dataset.f; if (!f) return;
          Store.commit(x => {
            const en = x.entities.find(y => y.id === e.id), a = en.attributes.find(y => y.id === aid); if (!a) return;
            if (f === "name") a.name = ev.target.value.trim();
            if (f === "type") a.type = ev.target.value.trim();
            if (f === "pk") a.pk = ev.target.checked;
            if (f === "fk") { const t = x.entities.find(y => y.id === ev.target.value); a.fk = t ? { entity: t.id, attr: (t.attributes.find(y => y.pk) || {}).id || null } : null; }
            a.reviewed = "corrected";
          });
        });
      });
      U.$$("[data-del]", box).forEach(b => b.onclick = () => set(en => { en.attributes = en.attributes.filter(a => a.id !== b.dataset.del); }));
      U.$("#in-add-attr", box).onclick = () => { const id = U.uid("a"); set(en => en.attributes.push({ id, name: "new_attribute", type: "", pk: false, fk: null, confidence: 1, reviewed: "corrected", ack: [] })); setTimeout(() => { const i = U.$("#in-a-name-" + id); if (i) { i.focus(); i.select(); } }, 30); };
      U.$("#in-del-ent", box).onclick = () => Editor.deleteSel();
      U.$("#in-back", box).onclick = () => UI.select(null);
      U.$("#in-verify", box).onclick = () => Store.commit(x => {
        const en = x.entities.find(y => y.id === e.id);
        const codes = id => Store.issues.filter(i => i.sev === "warning" && (i.aid === id || (i.kind === "entity" && i.eid === id))).map(i => i.code);
        en.reviewed = en.reviewed || "confirmed"; en.ack = [...new Set([...(en.ack || []), ...codes(en.id)])];
        en.attributes.forEach(a => { a.reviewed = a.reviewed || "confirmed"; a.ack = [...new Set([...(a.ack || []), ...codes(a.id)])]; });
      }, "verify");
    } else {
      const r = Store.rel(sel.id); if (!r) { Store.sel = null; return UI.renderInspector(); }
      const st = Store.statusOf("rel", r.id);
      const endSel = (idn, v) => `<select id="${idn}"><option value="" ${!v ? "selected" : ""}>? missing</option>${Card.ENDS.map(x => `<option value="${x}" ${x === v ? "selected" : ""}>${x} · ${Card.label[x]}</option>`).join("")}</select>`;
      const A = Store.ent(r.a), B = Store.ent(r.b);
      box.innerHTML = `<div class="insp">
        <div class="row" style="justify-content:space-between"><h3>Relationship</h3>${chip(st)}</div>
        <label class="field"><span>Label</span><input type="text" id="in-r-label" value="${U.esc(r.label)}" placeholder="e.g. places"></label>
        <div class="stack" style="gap:6px">
          <label class="field"><span>Entity A</span><select id="in-r-a">${entOpts(r.a, !A)}</select></label>
          <label class="field"><span>How many A for one B (symbol at A)</span>${endSel("in-r-ea", r.endA)}</label>
          <label class="field"><span>Entity B</span><select id="in-r-b">${entOpts(r.b, !B)}</select></label>
          <label class="field"><span>How many B for one A (symbol at B)</span>${endSel("in-r-eb", r.endB)}</label>
        </div>
        <p class="small muted">${A && B && Card.kind(r) ? `Reads as: each ${U.esc(B.name)} has <b>${Card.label[r.endA]}</b> ${U.esc(A.name)}; each ${U.esc(A.name)} has <b>${Card.label[r.endB]}</b> ${U.esc(B.name)} (${Card.kind(r).replace("N:1", "N:1")}).` : "Set both entities and both ends."}</p>
        <dl class="kv"><dt>Recognition confidence</dt><dd class="tnum">${U.pct(r.confidence)}</dd>${Store.rec?.raw ? `<dt>Symbols read</dt><dd class="mono">${U.esc(UI.symbolsFor(r))}</dd>` : ""}</dl>
        ${issuesFor(i => i.rid === r.id)}
        <div class="row" style="justify-content:space-between;border-top:1px solid var(--line);padding-top:12px">
          <div class="row"><button class="btn sm" id="in-r-swap">Swap ends</button><button class="btn sm" id="in-verify">Mark verified</button></div>
          <button class="btn sm danger" id="in-del-rel">Delete</button>
        </div>
        <button class="btn sm ghost" id="in-back">← All entities</button></div>`;
      const set = fn => Store.commit(x => { const rr = x.relationships.find(y => y.id === r.id); fn(rr); rr.reviewed = "corrected"; });
      U.$("#in-r-label", box).onchange = e => set(rr => rr.label = e.target.value.trim());
      U.$("#in-r-a", box).onchange = e => set(rr => rr.a = e.target.value || null);
      U.$("#in-r-b", box).onchange = e => set(rr => rr.b = e.target.value || null);
      U.$("#in-r-ea", box).onchange = e => set(rr => rr.endA = e.target.value || null);
      U.$("#in-r-eb", box).onchange = e => set(rr => rr.endB = e.target.value || null);
      U.$("#in-r-swap", box).onclick = () => set(rr => { [rr.endA, rr.endB] = [rr.endB, rr.endA]; });
      U.$("#in-del-rel", box).onclick = () => Editor.deleteSel();
      U.$("#in-back", box).onclick = () => UI.select(null);
      U.$("#in-verify", box).onclick = () => Store.commit(x => { const rr = x.relationships.find(y => y.id === r.id); rr.reviewed = rr.reviewed || "confirmed"; rr.ack = [...new Set([...(rr.ack || []), ...Store.issues.filter(i => i.rid === r.id && i.sev === "warning").map(i => i.code)])]; }, "verify");
    }
    U.$$("[data-pick]", box).forEach(b => b.onclick = () => UI.select({ kind: "entity", id: b.dataset.pick }));
    U.$$("[data-fix]", box).forEach(b => b.onclick = () => { const i = Store.issues.find(x => x.id === b.dataset.fix); if (i) Store.applyFix(i); });
    if (focus) { const f = document.getElementById(focus); if (f) f.focus(); }
  },
  symbolsFor(r) {
    const raw = Store.rec?.raw; if (!raw) return "";
    const c = raw.connectors.find(c => Names.norm(c.label) === Names.norm(r.label) && (Names.sim(c.end1_entity, r.aText || Store.ent(r.a)?.name || "") > 0.5));
    return c ? `"${c.end1_symbol || "∅"}" … "${c.end2_symbol || "∅"}"` : "—";
  },

  /* ---------------- source panel ---------------- */
  async initSources() {
    const box = U.$("#samples");
    box.innerHTML = Samples.map(s => `<button class="sample" data-sample="${s.id}" aria-pressed="false"><img alt="" data-thumb="${s.id}"><div><b>${U.esc(s.title)}</b><span>${U.esc(s.note)}</span></div></button>`).join("");
    for (const s of Samples) {
      try {
        const g = Portable.toInternal(s.gold, { source: "gold" });
        const r = await Render.raster(g, s.notation, { ...s.degrade, scale: 1.5, seed: 11 });
        UI.sampleBlobs[s.id] = r.blob;
        U.$(`[data-thumb="${s.id}"]`).src = URL.createObjectURL(r.blob);
      } catch (e) { console.warn("sample render failed", e); }
    }
    box.onclick = e => { const b = e.target.closest("[data-sample]"); if (b) UI.pickSample(b.dataset.sample); };
    const drop = U.$("#drop"), fin = U.$("#file-in");
    drop.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fin.click(); } });
    fin.onchange = () => { if (fin.files[0]) UI.setImage(fin.files[0], fin.files[0].name, null); fin.value = ""; };
    ["dragenter", "dragover"].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add("over"); }));
    ["dragleave", "drop"].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.remove("over"); }));
    drop.addEventListener("drop", e => { const f = e.dataTransfer.files[0]; if (f && f.type.startsWith("image/")) UI.setImage(f, f.name, null); else U.toast("Drop an image file (PNG, JPG or WebP)"); });
    document.addEventListener("paste", e => { const f = [...(e.clipboardData?.files || [])].find(x => x.type.startsWith("image/")); if (f && U.$("#view-workspace").classList.contains("active")) UI.setImage(f, "pasted-image.png", null); });
    U.$("#engine").onchange = () => UI.updateEngine();
    U.$("#run-btn").onclick = () => UI.runPipeline();
    U.$("#blank-btn").onclick = () => { Store.rec = null; Store.load(Store.empty("Hand-drawn schema", "manual"), { raw: false }); Store.initialOpen = 0; Editor.addEntity(); };
    U.$("#src-img").onclick = () => { if (Store.image) U.modal(`<img src="${Store.image.url}" alt="ERD image" style="width:100%;background:#fff"><div class="row"><button class="btn" data-close>Close</button></div>`, { wide: true }); };
  },
  pickSample(id) {
    const s = Samples.find(x => x.id === id), blob = UI.sampleBlobs[id];
    if (!blob) { U.toast("Sample image is still rendering"); return; }
    UI.setImage(blob, `${s.title} (${({ crows: "Crow's Foot", chen: "Chen", uml: "UML" })[s.notation]}).png`, id);
    Store.gold = U.clone(s.gold);
    U.$("#engine").value = Recognition.available() && Store.engineChoice === "claude" ? "claude" : "demo";
    UI.updateEngine();
  },
  setImage(blob, name, sampleId) {
    if (Store.image?.url) URL.revokeObjectURL(Store.image.url);
    Store.image = { blob, url: URL.createObjectURL(blob), name, sampleId };
    if (!sampleId) { Store.gold = null; if (U.$("#engine").value === "demo") U.$("#engine").value = "claude"; }
    U.$$("[data-sample]").forEach(b => b.setAttribute("aria-pressed", b.dataset.sample === sampleId));
    U.$("#src-sec").hidden = false; U.$("#src-img").src = Store.image.url; U.$("#src-cap").textContent = name;
    UI.updateEngine(); UI.renderPipeline();
  },
  updateEngine() {
    const eng = U.$("#engine").value, note = U.$("#engine-note"), run = U.$("#run-btn");
    U.$("#tier-field").hidden = eng !== "claude";
    if (eng === "claude") {
      Store.engineChoice = "claude";
      if (Recognition.available()) { note.innerHTML = "Sends the image to Claude on your account. Elements come back with a confidence value."; run.disabled = !Store.image; }
      else { note.innerHTML = Recognition.sample ? "This view cannot send images to Claude. Use the scripted demo for the samples." : "Live recognition works when this page is opened in Claude. Offline, use the scripted demo for the samples."; run.disabled = true; }
    } else {
      note.innerHTML = Store.image?.sampleId ? "Replays a pre-written recognition result for this sample, with typical recognition errors. For demonstration, not measurement." : "The scripted demo exists only for the three samples.";
      run.disabled = !Store.image?.sampleId;
    }
  },
  async runPipeline() {
    if (!Store.image) return;
    const eng = U.$("#engine").value, tier = U.$("#tier").value, run = U.$("#run-btn");
    const lines = [], t0 = U.now(), timings = {};
    const tick = setInterval(() => { if (lines.length && lines[lines.length - 1][2]) { lines[lines.length - 1][1] = ((U.now() - lines[lines.length - 1][2]) / 1000).toFixed(1) + " s"; UI.log(lines); } }, 250);
    run.disabled = true; run.innerHTML = `<span class="spin"></span> Working…`;
    try {
      lines.push(["1 Recognition · " + (eng === "claude" ? "Claude vision" : "scripted demo"), "…", U.now()]); UI.log(lines);
      let t = U.now();
      const raw = eng === "claude" ? await Recognition.claude(Store.image.blob, { tier }) : Recognition.demo(Store.image.sampleId);
      timings.recognition = U.now() - t; lines[lines.length - 1] = [lines[lines.length - 1][0], timings.recognition.toFixed(0) + " ms"];
      lines.push([`   ${raw.entities.length} entities, ${raw.entities.reduce((n, e) => n + e.attributes.length, 0)} attributes, ${raw.connectors.length} connectors`, ""]);
      t = U.now(); const rec = Reconstruct.run(raw); timings.reconstruction = U.now() - t;
      lines.push(["2 Reconstruction · notation " + rec.notation, timings.reconstruction.toFixed(1) + " ms"]);
      rec.notes.slice(0, 6).forEach(n => lines.push(["   " + n, ""]));
      t = U.now();
      const sample = Samples.find(x => x.id === Store.image.sampleId);
      const positions = eng === "demo" && sample ? Object.fromEntries(sample.gold.entities.map(e => [Names.norm(e.name), [e.x, e.y]])) : null;
      const schema = Builder.build(rec, { name: sample ? sample.title : Store.image.name.replace(/\.[^.]+$/, ""), source: eng, positions });
      timings.schema = U.now() - t; lines.push(["3 Structured schema", timings.schema.toFixed(1) + " ms"]);
      Store.rec = { engine: eng, engineLabel: eng === "claude" ? "Claude vision (" + tier + ")" : "Scripted demo", raw, notes: rec.notes, timings };
      t = U.now(); Store.load(schema); timings.validation = U.now() - t;
      Store.initialOpen = Store.open().length;
      lines.push(["4 Validation · " + Store.issues.filter(i => i.sev !== "info").length + " flags", timings.validation.toFixed(1) + " ms"]);
      lines.push(["5 Review · " + Store.open().length + " items need you", ""]);
      lines.push(["Total", ((U.now() - t0) / 1000).toFixed(2) + " s"]);
      Store.rec.total = U.now() - t0;
      Editor.notation = rec.notation; U.$("#tb-notation").value = rec.notation;
        UI.rightTab("review"); Editor.render(); Editor.fit();
    } catch (e) {
      const msg = e?.code === "not_granted" ? "Claude access was not allowed for this page." : e?.code === "rate_limited" ? "Too many requests right now. Try again in a minute." : e?.code === "invalid_json" ? "Claude's reply could not be read as a schema. Try again or use a higher model tier." : (e?.message || String(e));
      lines.push(["Stopped: " + msg, ""]); U.toast(msg, 4000);
    } finally {
      clearInterval(tick); UI.log(lines.map(l => [l[0], l[1]])); run.innerHTML = "Reconstruct schema"; UI.updateEngine();
    }
  },
};

/* =====================================================================
   UI — SQL view; navigation; start-up
   ===================================================================== */
Object.assign(UI, {
  views: ["workspace", "sql"],
  show(v) {
    if (!UI.views.includes(v)) v = "workspace";
    UI.views.forEach(x => U.$("#view-" + x).classList.toggle("active", x === v));
    U.$$(".nav button").forEach(b => b.setAttribute("aria-current", b.dataset.view === v ? "page" : "false"));
    UI.current = v;
    try { history.replaceState(null, "", "#" + v); } catch { /* ignore */ }
    if (v === "sql") UI.renderSQL();
    if (v === "workspace") setTimeout(() => { Editor.render(); if (!UI._fitted) { Editor.fit(); UI._fitted = true; } }, 0);
  },

  /* ---------------- SQL ---------------- */
  lastExec: null,
  renderSQL() {
    const box = U.$("#sql-body"), s = Store.schema;
    if (!s || !s.entities.length) { box.innerHTML = `<div class="card locked"><h3>No schema yet</h3><p class="muted">Reconstruct an ERD in the Workspace first.</p><button class="btn primary" data-go="workspace">Go to Workspace</button></div>`; UI.bindGo(box); return; }
    if (!Store.ready()) {
      const open = Store.open();
      box.innerHTML = `<div class="card locked">
        <svg width="40" height="40" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10" width="14" height="10" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M8 10V7a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>
        <h3>SQL is locked until review is finished</h3>
        <p class="muted" style="max-width:56ch">${open.length} flagged element${open.length > 1 ? "s are" : " is"} still open (${open.filter(i => i.sev === "error").length} rule violations, ${open.filter(i => i.sev === "warning").length} uncertain readings). SchemaSnap only generates final SQL from a confirmed schema, so a wrong reading never reaches the code unnoticed.</p>
        <ul class="small" style="text-align:left;max-width:56ch;margin:0">${open.slice(0, 5).map(i => `<li>${U.esc(i.title)} — ${U.esc(i.msg)}</li>`).join("")}${open.length > 5 ? `<li>…and ${open.length - 5} more</li>` : ""}</ul>
        <button class="btn primary" data-go="workspace">Continue review</button></div>`;
      UI.bindGo(box); return;
    }
    const dialect = U.$("#dialect").value;
    const g = SQLGen.generate(s, dialect);
    const ex = UI.lastExec && UI.lastExec.sql === g.sql ? UI.lastExec.res : null;
    box.innerHTML = `<div class="sql-grid">
      <div style="min-width:0"><pre class="code" id="sql-code">${SQLGen.highlight(g.sql)}</pre></div>
      <div class="stack">
        <div class="card sec">
          <h3>Output</h3>
          <dl class="kv"><dt>Tables</dt><dd class="tnum">${g.tables.length} (${g.tables.filter(t => t.junction).length} junction)</dd><dt>Foreign keys</dt><dd class="tnum">${g.tables.reduce((n, t) => n + t.fks.length, 0)}</dd><dt>Schema</dt><dd>${U.esc(s.meta.name)}</dd></dl>
          <div class="row"><button class="btn" id="sql-copy">Copy</button><button class="btn" id="sql-dl">Download .sql</button></div>
          ${g.notes.length ? `<div class="note flag">${g.notes.map(U.esc).join("<br>")}</div>` : ""}
        </div>
        <div class="card sec">
          <h3>Executability check</h3>
          <p class="small muted">${dialect === "postgres" ? "Runs every statement on a real PostgreSQL server compiled to WebAssembly, inside a throw-away schema." : "MySQL cannot run in the browser, so MySQL output gets the static checks only. Switch to PostgreSQL for a real run."}</p>
          <button class="btn primary" id="sql-run">${dialect === "postgres" ? "Run on PostgreSQL" : "Run static checks"}</button>
          <div id="sql-res">${ex ? UI.execHTML(ex) : ""}</div>
        </div>
      </div></div>`;
    U.$("#sql-copy").onclick = () => U.copy(g.sql);
    U.$("#sql-dl").onclick = () => U.save(Names.snake(s.meta.name) + (dialect === "mysql" ? "_mysql" : "_postgres") + ".sql", g.sql);
    U.$("#sql-run").onclick = async () => {
      const b = U.$("#sql-run"); b.disabled = true; b.innerHTML = `<span class="spin"></span> Running…`;
      const res = await Exec.run(g.sql, { dialect, onStatus: t => { const r = U.$("#sql-res"); if (r) r.innerHTML = `<p class="small muted">${U.esc(t)}</p>`; } });
      UI.lastExec = { sql: g.sql, res };
      const r = U.$("#sql-res"); if (r) r.innerHTML = UI.execHTML(res); b.disabled = false; b.textContent = dialect === "postgres" ? "Run again" : "Run static checks";
    };
  },
  execHTML(ex) {
    return `<div class="stack" style="gap:8px;margin-top:8px">
      <div class="row"><span class="chip ${ex.ok ? "ok" : "error"}">${ex.ok ? "Executes without error" : "Fails"}</span><span class="small muted">${U.esc(ex.engine)} · ${(ex.ms || 0).toFixed(0)} ms${ex.tables != null ? ` · ${ex.tables} tables created` : ""}</span></div>
      ${ex.fallbackReason ? `<div class="note flag">PostgreSQL engine could not load here (${U.esc(ex.fallbackReason)}). Static checks were used instead.</div>` : ""}
      <div class="res-list">${ex.results.map(r => `<div class="res ${r.ok ? "good" : "bad"}">${U.icon(r.ok ? "check" : "x", 13)}${U.esc(r.stmt.split("\n")[0].replace(/\($/, "").slice(0, 60))}${r.ok ? "" : `<br>${U.esc(r.error)}`}</div>`).join("")}</div></div>`;
  },
  bindGo(box) { U.$$("[data-go]", box).forEach(b => b.onclick = () => UI.show(b.dataset.go)); },

  /* ---------------- start-up ---------------- */
  async init() {
    document.body.insertAdjacentHTML("beforeend", `<datalist id="type-list">${["INT", "BIGINT", "SERIAL", "VARCHAR(50)", "VARCHAR(100)", "VARCHAR(255)", "CHAR(10)", "TEXT", "DECIMAL(10,2)", "FLOAT", "DATE", "DATETIME", "TIMESTAMP", "TIME", "BOOLEAN", "BLOB"].map(t => `<option value="${t}">`).join("")}</datalist>`);
    U.$$(".nav button").forEach(b => b.onclick = () => UI.show(b.dataset.view));
    U.$("#tab-review").onclick = () => UI.rightTab("review");
    U.$("#tab-insp").onclick = () => UI.rightTab("insp");
    U.$(".tabs").addEventListener("keydown", e => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      const next = U.$("#tab-review").getAttribute("aria-selected") === "true" ? "insp" : "review";
      UI.rightTab(next); U.$(next === "insp" ? "#tab-insp" : "#tab-review").focus();
    });
    U.$("#help-btn").onclick = () => UI.helpDialog();
    const isDark = () => document.documentElement.dataset.theme ? document.documentElement.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
    const syncTheme = () => { const d = isDark(), b = U.$("#theme-btn"); b.innerHTML = d ? `${U.icon("sun")}Light` : `${U.icon("moon")}Dark`; b.setAttribute("aria-pressed", d); };
    U.$("#theme-btn").onclick = () => { const t = isDark() ? "light" : "dark"; document.documentElement.dataset.theme = t; U.lsSet("theme", t); syncTheme(); Editor.render(); };
    matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { syncTheme(); Editor.render(); });
    syncTheme();
    document.addEventListener("keydown", e => {
      if (e.key === "?" && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) && !document.querySelector(".modal-bg")) { e.preventDefault(); UI.helpDialog(); }
    });
    U.$("#dialect").onchange = () => UI.renderSQL();
    Editor.init();
    const syncHistory = () => { U.$("#tb-undo").disabled = !Store.undo.length; U.$("#tb-redo").disabled = !Store.redo.length; };
    syncHistory();
    Store.on(why => {
      syncHistory();
      if (why !== "load") { const ss = U.$("#save-state"); ss.hidden = false; ss.textContent = "Saved " + new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }); }
      UI.renderPipeline(); Editor.render(); UI.renderReview(); UI.renderInspector();
      if (UI.current === "sql") UI.renderSQL();
    });
    UI.renderPipeline(); UI.renderReview(); UI.renderInspector();
    const recP = Recognition.init().then(() => UI.updateEngine());
    await UI.initSources();
    await recP;
    // open in a working state: restore the last session, or run the first sample through the scripted demo
    const draft = U.lsGet("draft", null);
    if (draft?.schema?.entities?.length) {
      if (draft.sampleId && UI.sampleBlobs[draft.sampleId]) { const s = Samples.find(x => x.id === draft.sampleId); UI.setImage(UI.sampleBlobs[draft.sampleId], draft.imageName || s.title, draft.sampleId); }
      Store.threshold = draft.threshold ?? 0.75; Store.gold = draft.gold || Store.gold;
      Store.rec = { engine: "restored", engineLabel: "Restored session", raw: null, notes: [] };
      Store.load(draft.schema, { raw: false }); Store.raw = draft.raw || null; Store.initialOpen = Math.max(Store.open().length, 1);
      Editor.notation = draft.schema.meta.notation || "crows"; U.$("#tb-notation").value = Editor.notation;
      UI.log([["Restored your last session", new Date(draft.savedAt).toLocaleString()]]);
      U.$("#log").insertAdjacentHTML("beforeend", `<div><button class="btn sm" id="reset-session">Start over with a sample</button></div>`);
      U.$("#reset-session").onclick = () => { try { localStorage.removeItem("schemasnap:draft"); } catch { /* ignore */ } UI.pickSample("store"); U.$("#engine").value = "demo"; UI.updateEngine(); UI.runPipeline(); };
      UI.updateEngine();
    } else {
      UI.pickSample("store"); U.$("#engine").value = "demo"; UI.updateEngine();
      await UI.runPipeline();
      if (Recognition.available()) { U.$("#engine").value = "claude"; Store.engineChoice = "claude"; UI.updateEngine(); }
    }
    const h = (location.hash || "").slice(1);
    UI.show(UI.views.includes(h) ? h : "workspace");
  },
});

UI.init();
