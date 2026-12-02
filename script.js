const U = {
  counter: 0,

  uid: (prefix) => {
    U.counter = U.counter + 1;
    return prefix + Date.now().toString(36).slice(-4) + U.counter.toString(36);
  },

  get: (selector) => {
    return document.querySelector(selector);
  },

  getAll: (selector, root) => {
    if (!root) {
      root = document;
    }
    return Array.from(root.querySelectorAll(selector));
  },

  esc: (value) => {
    if (value === null || value === undefined) {
      return "";
    }
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  },

  icon: (name, size) => {
    if (!size) {
      size = 16;
    }
    const icons = {
      error: '<circle cx="8" cy="8" r="6.25"/><path d="M8 4.75v3.75M8 10.9v.1"/>',
      warning: '<path d="M8 2.25 14.25 13.5H1.75z"/><path d="M8 6.5v3M8 11.4v.1"/>',
      info: '<circle cx="8" cy="8" r="6.25"/><path d="M8 7.25v4M8 4.9v.1"/>',
      check: '<path d="m3.25 8.5 3 3 6.5-7"/>',
      x: '<path d="m4 4 8 8M12 4l-8 8"/>',
      sun: '<circle cx="8" cy="8" r="2.75"/><path d="M8 1.25v1.5M8 13.25v1.5M1.25 8h1.5M13.25 8h1.5M3.2 3.2l1.06 1.06M11.74 11.74l1.06 1.06M3.2 12.8l1.06-1.06M11.74 4.26l1.06-1.06"/>',
      moon: '<path d="M13.25 9.6A5.5 5.5 0 0 1 6.4 2.75a5.5 5.5 0 1 0 6.85 6.85z"/>',
    };
    const paths = icons[name] || "";
    return `<svg class="ico" width="${size}" height="${size}" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
  },

  clone: (object) => {
    return JSON.parse(JSON.stringify(object));
  },

  clamp: (value, min, max) => {
    return Math.max(min, Math.min(max, value));
  },

  pct: (value) => {
    if (value === null || value === undefined) {
      return "–";
    }
    return Math.round(value * 100) + "%";
  },

  now: () => {
    return performance.now();
  },

  addUnique: (list, item) => {
    if (!list.includes(item)) {
      list.push(item);
    }
  },

  entity: (schema, entityId) => {
    return schema.entities.find((e) => e.id === entityId);
  },

  attr: (schema, entityId, attrId) => {
    const entity = U.entity(schema, entityId);
    if (!entity) {
      return undefined;
    }
    return entity.attributes.find((a) => a.id === attrId);
  },

  rel: (schema, relId) => {
    return schema.relationships.find((r) => r.id === relId);
  },

  toast: (message, time, action) => {
    if (!time) {
      time = 2600;
    }
    U.getAll(".toast").forEach((old) => old.remove());

    const toast = document.createElement("div");
    toast.className = "toast";
    toast.setAttribute("role", "status");

    const text = document.createElement("span");
    text.textContent = message;
    toast.append(text);

    if (action) {
      const button = document.createElement("button");
      button.textContent = action.label;
      button.onclick = () => {
        toast.remove();
        action.fn();
      };
      toast.append(button);
      time = Math.max(time, 5000);
    }

    document.body.append(toast);
    setTimeout(() => toast.remove(), time);
  },

  loadSaved: (key, fallback) => {
    try {
      const text = localStorage.getItem("schemasnap:" + key);
      if (text) {
        return JSON.parse(text);
      }
      return fallback;
    } catch (error) {
      return fallback;
    }
  },

  saveLocal: (key, value) => {
    try {
      localStorage.setItem("schemasnap:" + key, JSON.stringify(value));
    } catch (error) {
      console.warn("Could not save to this browser");
    }
  },

  modal: (html, wide) => {
    const background = document.createElement("div");
    background.className = "modal-bg";
    let className = "modal";
    if (wide) {
      className = "modal wide";
    }
    background.innerHTML = `<div class="${className}" role="dialog" aria-modal="true" tabindex="-1">${html}</div>`;

    const onKey = (event) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        close();
      }
    };

    const close = () => {
      background.remove();
      document.removeEventListener("keydown", onKey, true);
    };

    background.addEventListener("click", (event) => {
      if (event.target === background || event.target.closest("[data-close]")) {
        close();
      }
    });
    document.addEventListener("keydown", onKey, true);
    document.body.append(background);
    setTimeout(() => background.firstElementChild.focus(), 0);

    return { el: background.firstElementChild, close: close };
  },

  copy: async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      U.toast("Copied to clipboard");
    } catch (error) {
      U.toast("Copy blocked here — select the text and copy it manually");
    }
  },

  downloader: undefined,

  save: async (filename, data) => {
    if (U.downloader === undefined) {
      U.downloader = null;
      if (window.claude) {
        try {
          U.downloader = await window.claude.use("downloads");
        } catch (error) {
          U.downloader = null;
        }
      }
    }

    if (U.downloader) {
      try {
        await U.downloader.save({ filename: filename, data: data });
        return;
      } catch (error) {
        if (error && error.code === "declined") {
          return;
        }
        U.toast("Download unavailable here");
      }
    } else {
      try {
        let blob = data;
        if (!(data instanceof Blob)) {
          blob = new Blob([data]);
        }
        const link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        link.download = filename;
        link.click();
        return;
      } catch (error) {
        U.toast("Download unavailable in this view");
      }
    }

    if (typeof data === "string") {
      U.modal(`<h3>${U.esc(filename)}</h3><p class="muted small">Downloads are blocked in this view. Select and copy the text below.</p><textarea rows="16" readonly>${U.esc(data)}</textarea><div class="row"><button class="btn" data-close>Close</button></div>`);
    }
  },

  canvas: null,

  measure: (text, font) => {
    if (U.canvas === null) {
      U.canvas = document.createElement("canvas").getContext("2d");
    }
    U.canvas.font = font;
    return U.canvas.measureText(String(text)).width;
  },

  blobToImage: (blob) => {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = reject;
      image.src = URL.createObjectURL(blob);
    });
  },
};

const Names = {
  RESERVED: (
    "all analyse analyze and any array as asc asymmetric both case cast check collate column constraint create current_catalog current_date current_role current_time current_timestamp current_user default deferrable desc distinct do else end except false fetch for foreign from grant group having in initially intersect into lateral leading limit localtime localtimestamp not null offset on only or order placing primary references returning select session_user some symmetric table then to trailing true union unique user using variadic when where window with " +
    "authorization binary collation concurrently cross freeze full ilike inner is isnull join left like natural notnull outer overlaps right similar tablesample verbose " +
    "accessible add alter before between bigint blob by call cascade change char character condition continue convert database databases dec decimal declare delete describe div double drop dual each elseif enclosed escaped exists exit explain float generated get if ignore index infile insert int integer interval iterate key keys kill lead leave linear lines load lock long loop match modifies natural numeric option optionally out outfile precision procedure purge range rank read reads real recursive regexp release rename repeat replace require resignal restrict return revoke rlike row rows schema schemas second_microsecond separator set show signal smallint spatial specific sql sqlexception sqlstate sqlwarning starting stored straight_join terminated tinyint trigger undo unlock unsigned update usage use utc_date values varchar varying virtual while write xor year_month zerofill groups"
  ).split(" "),

  snake: (text) => {
    if (text === null || text === undefined) {
      text = "";
    }
    return String(text)
      .trim()
      .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
      .replace(/[^A-Za-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .replace(/_+/g, "_")
      .toLowerCase();
  },

  norm: (text) => {
    if (text === null || text === undefined) {
      text = "";
    }
    let result = String(text).toLowerCase().replace(/[^a-z0-9]/g, "");
    if (result.length > 3 && result.endsWith("ies")) {
      result = result.slice(0, -3) + "y";
    } else if (result.length > 3 && result.endsWith("s") && !result.endsWith("ss")) {
      result = result.slice(0, -1);
    }
    return result;
  },

  validIdent: (text) => {
    const name = Names.snake(text);
    return name.length > 0 && /^[a-z_]/.test(name) && name.length <= 63;
  },

  isReserved: (text) => {
    return Names.RESERVED.includes(Names.snake(text));
  },

  safeRename: (text) => {
    const name = Names.snake(text);
    const special = {
      user: "app_user", order: "orders", group: "user_group", table: "data_table", key: "item_key",
      index: "item_index", rank: "rank_value", year: "year_value", desc: "description", check: "check_record",
      condition: "condition_value", references: "reference_list", range: "range_value", release: "release_info",
      match: "match_record", option: "option_value", row: "row_value", grant: "grant_record", window: "window_value",
    };
    if (special[name]) {
      return special[name];
    }
    if (name.endsWith("s")) {
      return name + "_tbl";
    }
    return name + "s";
  },

  lev: (a, b) => {
    a = a.toLowerCase();
    b = b.toLowerCase();
    if (a.length === 0) {
      return b.length;
    }
    if (b.length === 0) {
      return a.length;
    }
    let previous = [];
    for (let j = 0; j <= b.length; j++) {
      previous.push(j);
    }
    for (let i = 1; i <= a.length; i++) {
      const current = [i];
      for (let j = 1; j <= b.length; j++) {
        let cost = 1;
        if (a[i - 1] === b[j - 1]) {
          cost = 0;
        }
        current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + cost);
      }
      previous = current;
    }
    return previous[b.length];
  },

  sim: (a, b) => {
    const x = Names.norm(a);
    const y = Names.norm(b);
    if (!x && !y) {
      return 1;
    }
    return 1 - Names.lev(x, y) / Math.max(x.length, y.length);
  },

  best: (label, candidates, getName) => {
    if (!getName) {
      getName = (c) => c;
    }
    let bestItem = null;
    let bestScore = -1;
    for (const candidate of candidates) {
      const score = Names.sim(label, getName(candidate));
      if (score > bestScore) {
        bestScore = score;
        bestItem = candidate;
      }
    }
    return { item: bestItem, score: bestScore };
  },
};

const Types = {
  canon: (text) => {
    if (text === null || text === undefined) {
      text = "";
    }
    const raw = String(text).trim();
    if (!raw) {
      return { base: null, args: null, ok: true, empty: true };
    }
    const upper = raw.toUpperCase().replace(/\s+/g, " ");
    const match = upper.match(/^([A-Z][A-Z0-9 _]*?)\s*(?:\(\s*([0-9]+)\s*(?:,\s*([0-9]+)\s*)?\))?\s*(UNSIGNED)?$/);
    if (!match) {
      return { base: null, args: null, ok: false, raw: raw };
    }
    const name = match[1].trim();
    let size1 = null;
    let size2 = null;
    if (match[2]) {
      size1 = Number(match[2]);
    }
    if (match[3]) {
      size2 = Number(match[3]);
    }

    let numberType = "INTEGER";
    if (size2) {
      numberType = "NUMERIC";
    }
    let tinyType = "SMALLINT";
    if (size1 === 1) {
      tinyType = "BOOLEAN";
    }
    const known = {
      INT: "INTEGER", INTEGER: "INTEGER", INT4: "INTEGER", MEDIUMINT: "INTEGER", NUMBER: numberType, LONG: "BIGINT",
      BIGINT: "BIGINT", INT8: "BIGINT", SMALLINT: "SMALLINT", TINYINT: tinyType, INT2: "SMALLINT",
      SERIAL: "SERIAL", AUTOINCREMENT: "SERIAL", "AUTO INCREMENT": "SERIAL", BIGSERIAL: "SERIAL",
      VARCHAR: "VARCHAR", VARCHAR2: "VARCHAR", NVARCHAR: "VARCHAR", "CHARACTER VARYING": "VARCHAR", STRING: "VARCHAR",
      CHAR: "CHAR", CHARACTER: "CHAR", NCHAR: "CHAR", TEXT: "TEXT", CLOB: "TEXT", LONGTEXT: "TEXT", MEDIUMTEXT: "TEXT",
      DECIMAL: "NUMERIC", NUMERIC: "NUMERIC", MONEY: "NUMERIC", CURRENCY: "NUMERIC",
      FLOAT: "DOUBLE", DOUBLE: "DOUBLE", "DOUBLE PRECISION": "DOUBLE", REAL: "DOUBLE", FLOAT8: "DOUBLE",
      DATE: "DATE", DATETIME: "TIMESTAMP", TIMESTAMP: "TIMESTAMP", TIMESTAMPTZ: "TIMESTAMP", TIME: "TIME", YEAR: "INTEGER",
      BOOLEAN: "BOOLEAN", BOOL: "BOOLEAN", BIT: "BOOLEAN", BLOB: "BLOB", BYTEA: "BLOB", BINARY: "BLOB", VARBINARY: "BLOB", IMAGE: "BLOB",
      UUID: "UUID", JSON: "JSON", JSONB: "JSON",
    };
    const base = known[name];
    if (!base) {
      return { base: null, args: null, ok: false, raw: raw };
    }

    let args = null;
    if (base === "VARCHAR") {
      args = [size1 || 255];
    }
    if (base === "CHAR") {
      args = [size1 || 1];
    }
    if (base === "NUMERIC") {
      if (size1) {
        args = [size1, size2 === null ? 0 : size2];
      } else {
        args = [10, 2];
      }
    }
    return { base: base, args: args, ok: true };
  },

  guessFix: (text, attrName) => {
    const upper = String(text || "").toUpperCase();
    const cleaned = upper.replace(/(\d)\.(\d)/g, "$1,$2").replace(/[^A-Z0-9(),]/g, "");
    const first = Types.canon(cleaned);
    if (first.ok && !first.empty) {
      return Types.show(first);
    }

    const words = ["INTEGER", "VARCHAR", "STRING", "DECIMAL", "NUMERIC", "DATE", "DATETIME", "TIMESTAMP", "BOOLEAN", "TEXT", "CHAR", "FLOAT", "DOUBLE", "BIGINT"];
    const head = cleaned.replace(/\(.*/, "");
    const closest = Names.best(head, words);
    if (closest.score >= 0.5) {
      const sizeMatch = cleaned.match(/\(.*\)/);
      let size = "";
      if (sizeMatch) {
        size = sizeMatch[0];
      }
      const second = Types.canon(closest.item + size);
      if (second.ok) {
        return Types.show(second);
      }
    }
    return Types.show(Types.infer(attrName));
  },

  show: (type) => {
    if (!type || !type.base) {
      return "";
    }
    if (type.args) {
      return type.base + "(" + type.args.join(",") + ")";
    }
    return type.base;
  },

  infer: (name) => {
    const n = Names.snake(name);
    if (n === "id" || /(_id|_no|_num|_code_id)$/.test(n)) {
      return { base: "INTEGER", args: null, ok: true };
    }
    if (/(^is_|^has_|_flag$|^active$|^enabled$)/.test(n)) {
      return { base: "BOOLEAN", args: null, ok: true };
    }
    if (/(_at$|timestamp|datetime|_time$)/.test(n)) {
      return { base: "TIMESTAMP", args: null, ok: true };
    }
    if (/(date|_on$|birthday|dob)/.test(n)) {
      return { base: "DATE", args: null, ok: true };
    }
    if (/(price|amount|cost|total|salary|fee|balance|rate|gpa|grade_point)/.test(n)) {
      return { base: "NUMERIC", args: [10, 2], ok: true };
    }
    if (/(qty|quantity|count|age|year|units|number|stock|level|capacity|credits|rank|score|pages)/.test(n)) {
      return { base: "INTEGER", args: null, ok: true };
    }
    if (/(email|url|address|website)/.test(n)) {
      return { base: "VARCHAR", args: [255], ok: true };
    }
    if (/(description|notes|comment|bio|content|body)/.test(n)) {
      return { base: "TEXT", args: null, ok: true };
    }
    if (/(isbn)/.test(n)) {
      return { base: "VARCHAR", args: [13], ok: true };
    }
    if (/(code)/.test(n)) {
      return { base: "VARCHAR", args: [20], ok: true };
    }
    return { base: "VARCHAR", args: [100], ok: true };
  },

  sql: (type, dialect) => {
    if (!type || !type.base) {
      return null;
    }
    const pg = dialect === "postgres";
    let a = 255;
    let b = 2;
    if (type.args) {
      a = type.args[0];
      if (type.args.length > 1) {
        b = type.args[1];
      }
    }

    if (type.base === "INTEGER") return pg ? "INTEGER" : "INT";
    if (type.base === "BIGINT") return "BIGINT";
    if (type.base === "SMALLINT") return "SMALLINT";
    if (type.base === "SERIAL") return pg ? "SERIAL" : "INT AUTO_INCREMENT";
    if (type.base === "VARCHAR") return "VARCHAR(" + a + ")";
    if (type.base === "CHAR") return "CHAR(" + (type.args ? a : 1) + ")";
    if (type.base === "TEXT") return "TEXT";
    if (type.base === "NUMERIC") {
      const size = (type.args ? a : 10) + "," + b;
      return pg ? "NUMERIC(" + size + ")" : "DECIMAL(" + size + ")";
    }
    if (type.base === "DOUBLE") return pg ? "DOUBLE PRECISION" : "DOUBLE";
    if (type.base === "DATE") return "DATE";
    if (type.base === "TIMESTAMP") return pg ? "TIMESTAMP" : "DATETIME";
    if (type.base === "TIME") return "TIME";
    if (type.base === "BOOLEAN") return "BOOLEAN";
    if (type.base === "BLOB") return pg ? "BYTEA" : "BLOB";
    if (type.base === "UUID") return pg ? "UUID" : "CHAR(36)";
    if (type.base === "JSON") return pg ? "JSONB" : "JSON";
    return null;
  },
};

const Card = {
  ENDS: ["1..1", "0..1", "1..N", "0..N"],

  label: { "1..1": "exactly one", "0..1": "zero or one", "1..N": "one or many", "0..N": "zero or many" },

  max: (end) => {
    if (!end) {
      return null;
    }
    if (end.endsWith("N")) {
      return "N";
    }
    return "1";
  },

  min: (end) => {
    if (!end) {
      return null;
    }
    return end[0];
  },

  kind: (rel) => {
    const a = Card.max(rel.endA);
    const b = Card.max(rel.endB);
    if (!a || !b) {
      return null;
    }
    if (a === "1" && b === "1") {
      return "1:1";
    }
    if (a === "N" && b === "N") {
      return "M:N";
    }
    if (a === "1") {
      return "1:N";
    }
    return "N:1";
  },

  fromSymbol: (symbol) => {
    if (symbol === null || symbol === undefined) {
      return null;
    }
    const s = String(symbol).trim().toLowerCase().replace(/\s+/g, " ");
    if (!s || s === "?" || s === "unknown") {
      return null;
    }
    const table = {
      "||": "1..1", "|": "1..1", "1": "1..1", "1..1": "1..1", "one": "1..1", "one and only one": "1..1", "one-and-only-one": "1..1", "exactly one": "1..1", "-||": "1..1", "||-": "1..1",
      "o|": "0..1", "|o": "0..1", "0..1": "0..1", "zero or one": "0..1", "zero-or-one": "0..1", "0|": "0..1", "o||": "0..1",
      "|<": "1..N", ">|": "1..N", "1..*": "1..N", "1..n": "1..N", "1..m": "1..N", "one or many": "1..N", "one-or-many": "1..N", "+": "1..N", "|{": "1..N", "}|": "1..N",
      "o<": "0..N", ">o": "0..N", "0..*": "0..N", "*": "0..N", "0..n": "0..N", "0..m": "0..N", "zero or many": "0..N", "zero-or-many": "0..N", "many": "0..N", "<": "0..N", ">": "0..N", "o{": "0..N", "}o": "0..N",
      "n": "0..N", "m": "0..N", "p": "0..N",
    };
    if (table[s]) {
      return table[s];
    }
    if (/^\d+\.\.\*$/.test(s) || /^(0|1)\s*\.\.\s*(\*|n|m)$/.test(s)) {
      return s.startsWith("0") ? "0..N" : "1..N";
    }
    if (/^\d+$/.test(s)) {
      return Number(s) > 1 ? "1..N" : "1..1";
    }
    return null;
  },
};

const Portable = {
  toInternal: (data, source) => {
    const schema = Store.empty(data.name || "Imported schema", source || "import");
    schema.meta.notation = data.notation || "crows";

    for (const e of data.entities || []) {
      const entity = {
        id: U.uid("e"),
        name: e.name,
        kind: e.weak ? "weak" : "regular",
        x: e.x === undefined ? null : e.x,
        y: e.y === undefined ? null : e.y,
        confidence: e.confidence === undefined ? 1 : e.confidence,
        reviewed: null,
        ack: [],
        attributes: [],
      };
      for (const a of e.attributes || []) {
        entity.attributes.push({
          id: U.uid("a"),
          name: a.name,
          type: a.type || "",
          pk: Boolean(a.pk),
          fk: null,
          fkText: a.fk || null,
          confidence: a.confidence === undefined ? 1 : a.confidence,
          reviewed: null,
          ack: [],
        });
      }
      schema.entities.push(entity);
    }

    const findByName = (name) => schema.entities.find((x) => Names.norm(x.name) === Names.norm(name));

    for (const entity of schema.entities) {
      for (const a of entity.attributes) {
        if (a.fkText) {
          const parts = String(a.fkText).split(".");
          const target = findByName(parts[0]);
          let targetAttr = null;
          if (target) {
            targetAttr = target.attributes.find((x) => Names.norm(x.name) === Names.norm(parts[1] || ""));
            if (!targetAttr) {
              targetAttr = target.attributes.find((x) => x.pk);
            }
          }
          a.fk = { entity: target ? target.id : null, attr: targetAttr ? targetAttr.id : null, text: a.fkText };
        }
        delete a.fkText;
      }
    }

    for (const r of data.relationships || []) {
      const a = findByName(r.a);
      const b = findByName(r.b);
      schema.relationships.push({
        id: U.uid("r"),
        a: a ? a.id : null,
        b: b ? b.id : null,
        aText: r.a,
        bText: r.b,
        endA: r.endA || null,
        endB: r.endB || null,
        label: r.label || "",
        confidence: r.confidence === undefined ? 1 : r.confidence,
        reviewed: null,
        ack: [],
      });
    }
    return schema;
  },

  fromInternal: (schema) => {
    const result = { format: "schemasnap/v1", name: schema.meta.name, notation: schema.meta.notation, entities: [], relationships: [] };

    for (const e of schema.entities) {
      const entity = { name: e.name };
      if (e.kind === "weak") {
        entity.weak = true;
      }
      if (e.x !== null && e.x !== undefined) {
        entity.x = Math.round(e.x);
        entity.y = Math.round(e.y);
      }
      entity.attributes = [];
      for (const a of e.attributes) {
        const attr = { name: a.name };
        if (a.type) {
          attr.type = a.type;
        }
        if (a.pk) {
          attr.pk = true;
        }
        if (a.fk) {
          const target = U.entity(schema, a.fk.entity);
          if (target) {
            const targetAttr = target.attributes.find((x) => x.id === a.fk.attr);
            attr.fk = target.name + "." + (targetAttr ? targetAttr.name : "?");
          } else {
            attr.fk = a.fk.text || "?";
          }
        }
        entity.attributes.push(attr);
      }
      result.entities.push(entity);
    }

    for (const r of schema.relationships) {
      const a = U.entity(schema, r.a);
      const b = U.entity(schema, r.b);
      const rel = {
        a: a ? a.name : (r.aText || "?"),
        b: b ? b.name : (r.bText || "?"),
        endA: r.endA,
        endB: r.endB,
      };
      if (r.label) {
        rel.label = r.label;
      }
      result.relationships.push(rel);
    }
    return result;
  },
};
const Samples = [
  {
    id: "store", title: "Online store", notation: "crows", note: "Crow's Foot · 5 entities",
    degrade: { rot: -1.2, blur: 0.5 },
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
    degrade: { rot: 0.8, blur: 0.7 },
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
    degrade: { rot: 1.6, blur: 0.6 },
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

const Recognition = {
  sample: null,
  imagesOK: false,

  init: async () => {
    Recognition.sample = null;
    if (window.claude) {
      try {
        Recognition.sample = await window.claude.use("sample");
      } catch (error) {
        Recognition.sample = null;
      }
    }
    if (Recognition.sample) {
      try {
        const limits = await Recognition.sample.limits();
        Recognition.imagesOK = Boolean(limits.images);
      } catch (error) {
        Recognition.imagesOK = false;
      }
    }
    return Recognition.available();
  },

  available: () => {
    return Boolean(Recognition.sample && Recognition.imagesOK);
  },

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

  prepare: async (blob) => {
    const image = await U.blobToImage(blob);
    const longest = Math.max(image.naturalWidth, image.naturalHeight);
    const scale = Math.min(1, 2000 / longest);
    const isNormalImage = /png|jpe?g|webp/.test(blob.type);
    if (scale === 1 && blob.size < 4500000 && isNormalImage) {
      return blob;
    }
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(image.naturalWidth * scale);
    canvas.height = Math.round(image.naturalHeight * scale);
    const g = canvas.getContext("2d");
    g.fillStyle = "#fff";
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  },

  claude: async (blob, tier) => {
    if (!Recognition.available()) {
      throw { code: "unavailable", message: "Claude vision is only available when this page is opened in Claude." };
    }
    const image = await Recognition.prepare(blob);
    const answer = await Recognition.sample.json(Recognition.PROMPT, { images: [image], modelTier: tier });
    return Recognition.normalizeRaw(answer);
  },

  demo: (sampleId) => {
    const sample = Samples.find((s) => s.id === sampleId);
    if (!sample) {
      throw { code: "no_sample", message: "The scripted demo output exists only for the built-in samples. Use the Claude engine for your own images." };
    }
    return Recognition.normalizeRaw(U.clone(sample.recorded));
  },

  normalizeRaw: (answer) => {
    const toConfidence = (value) => {
      const n = Number(value);
      if (Number.isFinite(n)) {
        return U.clamp(n, 0, 1);
      }
      return 0.8;
    };
    const toText = (value) => {
      if (value === null || value === undefined) {
        return "";
      }
      return String(value);
    };

    if (!answer) {
      answer = {};
    }
    const raw = { notation: toText(answer.notation || "other"), entities: [], connectors: [] };

    let entities = [];
    if (Array.isArray(answer.entities)) {
      entities = answer.entities;
    }
    for (const e of entities) {
      const label = toText(e.label).trim();
      if (!label) {
        continue;
      }

      let bbox = null;
      if (Array.isArray(e.bbox) && e.bbox.length === 4 && e.bbox.every((v) => Number.isFinite(Number(v)))) {
        bbox = e.bbox.map((v) => Number(v));
      }

      const attributes = [];
      let rawAttributes = [];
      if (Array.isArray(e.attributes)) {
        rawAttributes = e.attributes;
      }
      for (const a of rawAttributes) {
        const text = toText(a.text).trim();
        if (!text) {
          continue;
        }
        let markers = [];
        if (Array.isArray(a.markers)) {
          markers = a.markers.map((m) => toText(m));
        }
        attributes.push({ text: text, type_text: toText(a.type_text).trim(), markers: markers, confidence: toConfidence(a.confidence) });
      }

      raw.entities.push({ label: label, weak: Boolean(e.weak), bbox: bbox, confidence: toConfidence(e.confidence), attributes: attributes });
    }

    let connectors = [];
    if (Array.isArray(answer.connectors)) {
      connectors = answer.connectors;
    }
    for (const c of connectors) {
      raw.connectors.push({
        end1_entity: toText(c.end1_entity).trim(),
        end1_symbol: toText(c.end1_symbol).trim(),
        end2_entity: toText(c.end2_entity).trim(),
        end2_symbol: toText(c.end2_symbol).trim(),
        label: toText(c.label).trim(),
        confidence: toConfidence(c.confidence),
      });
    }
    return raw;
  },
};

const Reconstruct = {
  notation: (text) => {
    const n = String(text || "").toLowerCase();
    if (n.includes("chen")) {
      return "chen";
    }
    if (n.includes("uml") || n.includes("class")) {
      return "uml";
    }
    return "crows";
  },

  parseAttr: (attr, notation) => {
    let text = attr.text;
    let typeText = attr.type_text || "";
    const markers = [];
    const addMarkers = (found) => {
      const parts = found.toUpperCase().split(/\s*[,/]\s*/);
      for (const part of parts) {
        U.addUnique(markers, part);
      }
    };

    for (const m of attr.markers || []) {
      U.addUnique(markers, m.toUpperCase().replace(/[^A-Z-]/g, ""));
    }

    if (text.includes("🔑")) {
      U.addUnique(markers, "PK");
      text = text.split("🔑").join(" ");
    }

    text = text.replace(/[{(<«]{1,2}\s*(PK|FK|PK\s*,\s*FK|FK\s*,\s*PK)\s*[})>»]{1,2}/gi, (whole, found) => {
      addMarkers(found);
      return " ";
    });
    text = text.replace(/^\s*((?:PK|FK)(?:\s*[,/]\s*(?:PK|FK))?)\b\s*/i, (whole, found) => {
      addMarkers(found);
      return "";
    });
    text = text.replace(/\s+\b(PK|FK)\s*$/i, (whole, found) => {
      addMarkers(found);
      return "";
    });
    text = text.replace(/^\s*[+\-~]\s*/, "");

    const colon = text.match(/^(.+?)\s*:\s*(.+)$/);
    if (colon) {
      text = colon[1];
      if (!typeText) {
        typeText = colon[2];
      }
    } else if (!typeText) {
      const spaced = text.trim().match(/^(\S+)\s+([A-Za-z]+(?:\s*\([^)]*\))?)$/);
      if (spaced && Types.canon(spaced[2]).ok) {
        text = spaced[1];
        typeText = spaced[2];
      }
    }

    const name = text.trim().replace(/\s+/g, " ");
    const isUnderlinedChen = notation === "chen" && markers.includes("UNDERLINE");
    const pk = markers.includes("PK") || isUnderlinedChen || markers.includes("DASHED-UNDERLINE");
    let confidence = 0.8;
    if (attr.confidence !== undefined && attr.confidence !== null) {
      confidence = attr.confidence;
    }
    return { name: name, typeText: typeText.trim(), pk: pk, fkMarker: markers.includes("FK"), confidence: confidence };
  },

  run: (raw) => {
    const notation = Reconstruct.notation(raw.notation);
    const notes = [];

    const ents = raw.entities.map((e) => {
      return {
        label: e.label,
        weak: e.weak,
        bbox: e.bbox,
        confidence: e.confidence,
        attrs: e.attributes.map((a) => Reconstruct.parseAttr(a, notation)),
      };
    });

    for (const e of ents) {
      for (const a of e.attrs) {
        if (!a.fkMarker) {
          continue;
        }
        const others = ents.filter((o) => o !== e);
        let target = null;

        for (const other of others) {
          const pk = other.attrs.find((x) => x.pk && Names.norm(x.name) === Names.norm(a.name));
          if (pk) {
            target = { e: other, a: pk };
            break;
          }
        }

        if (!target) {
          const stem = Names.snake(a.name).replace(/_?(id|no|num|code|key)$/, "");
          const closest = Names.best(stem, others, (o) => Names.snake(o.label));
          if (closest.item && closest.score >= 0.75) {
            const pk = closest.item.attrs.find((x) => x.pk);
            target = { e: closest.item, a: pk || null };
          }
        }

        a.fkTarget = target;
        if (!target) {
          notes.push(`FK "${e.label}.${a.name}": no target found`);
        }
      }
    }

    const rels = [];
    for (const c of raw.connectors) {
      const rel = {
        aText: c.end1_entity,
        bText: c.end2_entity,
        a: null,
        b: null,
        endA: Card.fromSymbol(c.end1_symbol),
        endB: Card.fromSymbol(c.end2_symbol),
        label: c.label,
        confidence: c.confidence,
      };

      const sides = [
        { key: "a", text: c.end1_entity },
        { key: "b", text: c.end2_entity },
      ];
      for (const side of sides) {
        const match = Names.best(side.text, ents, (e) => e.label);
        if (match.item && match.score >= 0.6) {
          rel[side.key] = match.item;
          if (match.score < 1) {
            const lowered = Math.round(rel.confidence * (0.5 + match.score / 2) * 100) / 100;
            rel.confidence = Math.min(rel.confidence, lowered);
            notes.push(`Endpoint "${side.text}" matched to "${match.item.label}" (similarity ${match.score.toFixed(2)})`);
          }
        } else {
          notes.push(`Endpoint "${side.text}" not matched to any entity`);
        }
      }

      if (c.end1_symbol && !rel.endA) {
        notes.push(`Symbol "${c.end1_symbol}" not understood`);
      }
      if (c.end2_symbol && !rel.endB) {
        notes.push(`Symbol "${c.end2_symbol}" not understood`);
      }
      rels.push(rel);
    }

    return { notation: notation, ents: ents, rels: rels, notes: notes };
  },
};

const Builder = {
  build: (rec, name, source, positions) => {
    const schema = Store.empty(name, source);
    schema.meta.notation = rec.notation;
    const width = 1150;
    const height = 760;

    for (const e of rec.ents) {
      let pos = null;
      if (positions) {
        pos = positions[Names.norm(e.label)] || null;
        if (!pos) {
          const closest = Names.best(e.label, Object.keys(positions));
          if (closest.score >= 0.6) {
            pos = positions[closest.item];
          }
        }
      }
      if (!pos && e.bbox) {
        pos = [e.bbox[0] * width, e.bbox[1] * height];
      }

      const entity = {
        id: U.uid("e"),
        name: e.label,
        kind: e.weak ? "weak" : "regular",
        x: pos ? pos[0] : null,
        y: pos ? pos[1] : null,
        confidence: e.confidence,
        reviewed: null,
        ack: [],
        attributes: [],
      };
      for (const a of e.attrs) {
        const attribute = { id: U.uid("a"), name: a.name, type: a.typeText, pk: a.pk, fk: null, confidence: a.confidence, reviewed: null, ack: [] };
        entity.attributes.push(attribute);
        a.id = attribute.id;
      }
      schema.entities.push(entity);
    }

    for (let i = 0; i < rec.ents.length; i++) {
      const e = rec.ents[i];
      for (const a of e.attrs) {
        if (!a.fkMarker) {
          continue;
        }
        const attribute = schema.entities[i].attributes.find((x) => x.id === a.id);
        if (a.fkTarget) {
          const targetEntity = schema.entities[rec.ents.indexOf(a.fkTarget.e)];
          attribute.fk = { entity: targetEntity.id, attr: a.fkTarget.a ? a.fkTarget.a.id : null };
        } else {
          attribute.fk = { entity: null, attr: null, text: "" };
        }
      }
    }

    for (const r of rec.rels) {
      let aId = null;
      let bId = null;
      if (r.a) {
        aId = schema.entities[rec.ents.indexOf(r.a)].id;
      }
      if (r.b) {
        bId = schema.entities[rec.ents.indexOf(r.b)].id;
      }
      schema.relationships.push({
        id: U.uid("r"), a: aId, b: bId, aText: r.aText, bText: r.bText, endA: r.endA, endB: r.endB,
        label: r.label, confidence: r.confidence, reviewed: null, ack: [],
      });
    }

    const placed = schema.entities.filter((e) => e.x !== null);
    if (placed.length === 0) {
      Layout.auto(schema, schema.meta.notation);
    } else {
      let x = placed[0].x;
      let y = placed[0].y;
      for (const e of placed) {
        x = Math.min(x, e.x);
        y = Math.max(y, e.y);
      }
      y = y + 320;
      for (const e of schema.entities) {
        if (e.x === null) {
          e.x = x;
          e.y = y;
          x = x + 300;
        }
      }
    }
    return schema;
  },
};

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

  run: (s, threshold) => {
    const issues = [];

    const add = (code, severity, target, message, fix) => {
      issues.push({
        id: code + ":" + (target.aid || target.rid || target.eid),
        code: code,
        sev: severity,
        kind: target.kind,
        eid: target.eid,
        aid: target.aid,
        rid: target.rid,
        title: Validator.RULES[code],
        msg: message,
        fix: fix,
      });
    };

    const renameEntity = (entityId, newName) => {
      return {
        label: "Rename to " + newName,
        fn: (schema) => {
          const entity = U.entity(schema, entityId);
          entity.name = newName;
          entity.reviewed = "corrected";
        },
      };
    };

    const renameAttr = (entityId, attrId, newName) => {
      return {
        label: "Rename to " + newName,
        fn: (schema) => {
          const attr = U.attr(schema, entityId, attrId);
          attr.name = newName;
          attr.reviewed = "corrected";
        },
      };
    };

    const setType = (entityId, attrId, newType) => {
      return {
        label: "Set to " + newType,
        fn: (schema) => {
          const attr = U.attr(schema, entityId, attrId);
          attr.type = newType;
          attr.reviewed = "corrected";
        },
      };
    };

    const pointFk = (entityId, attrId, target, pk) => {
      return {
        label: "Point to " + target.name + "." + pk.name,
        fn: (schema) => {
          const attr = U.attr(schema, entityId, attrId);
          attr.fk = { entity: target.id, attr: pk.id };
          attr.reviewed = "corrected";
        },
      };
    };

    const deleteRel = (relId, label) => {
      return {
        label: label,
        fn: (schema) => {
          schema.relationships = schema.relationships.filter((r) => r.id !== relId);
        },
      };
    };

    for (const e of s.entities) {
      const target = { kind: "entity", eid: e.id };
      const sameName = s.entities.filter((x) => Names.snake(x.name) === Names.snake(e.name));
      const position = sameName.indexOf(e);

      if (sameName.length > 1 && position > 0) {
        const newName = e.name + "_" + (position + 1);
        add("ENT_DUP", "error", target, `"${e.name}" appears ${sameName.length} times. Rename or delete the extra one.`, renameEntity(e.id, newName));
      }

      if (!Names.validIdent(e.name)) {
        let newName = Names.snake(e.name).replace(/^(\d)/, "t_$1");
        if (!newName) {
          newName = "entity_" + (s.entities.indexOf(e) + 1);
        }
        add("ENT_NAME", "error", target, `"${e.name || "(empty)"}" cannot be used as a table name.`, renameEntity(e.id, newName));
      } else if (Names.isReserved(e.name)) {
        const snakeName = Names.snake(e.name);
        add("ENT_RESERVED", "error", target, `"${snakeName}" is reserved in PostgreSQL/MySQL, so CREATE TABLE ${snakeName} fails.`, renameEntity(e.id, Names.safeRename(e.name)));
      }

      if (e.attributes.length === 0) {
        add("ENT_NO_ATTR", "warning", target, `"${e.name}" has no attributes. Check whether any were missed.`);
      }

      const hasPk = e.attributes.some((a) => a.pk);
      if (e.kind === "regular" && e.attributes.length > 0 && !hasPk) {
        const sn = Names.snake(e.name);
        const goodNames = ["id", sn + "_id", sn + "_no", sn + "_code", sn + "id"];
        let candidate = e.attributes.find((a) => goodNames.includes(Names.snake(a.name)));
        if (!candidate) {
          candidate = e.attributes.find((a) => /_?(id|code|no)$/.test(Names.snake(a.name)) && !a.fk);
        }

        let fix;
        if (candidate) {
          fix = {
            label: "Mark " + candidate.name + " as PK",
            fn: (schema) => {
              const entity = U.entity(schema, e.id);
              const attr = entity.attributes.find((x) => x.id === candidate.id);
              attr.pk = true;
              attr.reviewed = "corrected";
              entity.reviewed = "corrected";
            },
          };
        } else {
          fix = {
            label: "Add " + sn + "_id as PK",
            fn: (schema) => {
              const entity = U.entity(schema, e.id);
              entity.attributes.unshift({ id: U.uid("a"), name: sn + "_id", type: "INT", pk: true, fk: null, confidence: 1, reviewed: "corrected", ack: [] });
              entity.reviewed = "corrected";
            },
          };
        }
        add("ENT_NO_PK", "error", target, `No primary-key marker was found on "${e.name}". A key marker may have been missed.`, fix);
      }

      if (!e.reviewed && e.confidence < threshold) {
        add("LOW_CONF", "warning", target, `Entity label read as "${e.name}" with confidence ${U.pct(e.confidence)}. Check the spelling against the image.`, null);
      }

      const seenNames = [];
      for (const a of e.attributes) {
        const attrTarget = { kind: "attr", eid: e.id, aid: a.id };
        const key = Names.snake(a.name);

        if (seenNames.includes(key)) {
          add("ATTR_DUP", "error", attrTarget, `"${e.name}" already has an attribute "${a.name}". Rename this one if it was misread, or remove it.`, {
            label: "Remove duplicate",
            fn: (schema) => {
              const entity = U.entity(schema, e.id);
              entity.attributes = entity.attributes.filter((x) => x.id !== a.id);
              entity.reviewed = "corrected";
            },
          });
        }
        seenNames.push(key);

        if (!Names.validIdent(a.name)) {
          let newName = Names.snake(a.name).replace(/^(\d)/, "c_$1");
          if (!newName) {
            newName = "column_" + (e.attributes.indexOf(a) + 1);
          }
          add("ATTR_NAME", "error", attrTarget, `"${a.name || "(empty)"}" cannot be used as a column name.`, renameAttr(e.id, a.id, newName));
        } else if (Names.isReserved(a.name)) {
          const newName = Names.snake(e.name) + "_" + Names.snake(a.name);
          add("ATTR_RESERVED", "error", attrTarget, `"${Names.snake(a.name)}" is a reserved word and breaks the CREATE TABLE statement.`, renameAttr(e.id, a.id, newName));
        }

        const type = Types.canon(a.type);
        if (a.type && !type.ok) {
          const guess = Types.guessFix(a.type, a.name);
          add("TYPE_UNKNOWN", "warning", attrTarget, `Datatype "${a.type}" is not a known SQL type.`, setType(e.id, a.id, guess));
        } else if (!a.type && !a.fk) {
          const guess = Types.show(Types.infer(a.name));
          add("TYPE_MISSING", "info", attrTarget, `No datatype in the diagram; ${guess} will be used.`, setType(e.id, a.id, guess));
        }

        if (a.fk) {
          const targetEntity = U.entity(s, a.fk.entity);
          if (!targetEntity) {
            const stem = Names.snake(a.name).replace(/_?(id|no|code|key)$/, "");
            const others = s.entities.filter((x) => x.id !== e.id);
            const closest = Names.best(a.fk.text || stem, others, (x) => x.name);
            let pk = null;
            if (closest.item) {
              pk = closest.item.attributes.find((x) => x.pk);
            }
            let fix;
            if (closest.item && closest.score >= 0.4 && pk) {
              fix = pointFk(e.id, a.id, closest.item, pk);
            } else {
              fix = {
                label: "Remove FK marker",
                fn: (schema) => {
                  const attr = U.attr(schema, e.id, a.id);
                  attr.fk = null;
                  attr.reviewed = "corrected";
                },
              };
            }
            add("FK_BAD", "error", attrTarget, `"${e.name}.${a.name}" is marked FK but its target entity is unknown.`, fix);
          } else {
            const targetAttr = targetEntity.attributes.find((x) => x.id === a.fk.attr);
            if (!targetAttr || !targetAttr.pk) {
              const pk = targetEntity.attributes.find((x) => x.pk);
              let detail = ", which has no primary key yet";
              if (targetAttr) {
                detail = "." + targetAttr.name + ", which is not a primary key";
              }
              let fix = null;
              if (pk) {
                fix = pointFk(e.id, a.id, targetEntity, pk);
              }
              add("FK_BAD", "error", attrTarget, `"${e.name}.${a.name}" refers to ${targetEntity.name}${detail}.`, fix);
            }

            const related = s.relationships.some((r) => (r.a === e.id && r.b === targetEntity.id) || (r.b === e.id && r.a === targetEntity.id));
            if (!related && targetEntity.id !== e.id) {
              add("FK_NO_REL", "warning", attrTarget, `"${e.name}.${a.name}" references ${targetEntity.name}, but no relationship line connects them. A connector may have been missed.`, {
                label: "Add " + targetEntity.name + " 1 — N " + e.name,
                fn: (schema) => {
                  schema.relationships.push({ id: U.uid("r"), a: targetEntity.id, b: e.id, endA: "1..1", endB: "0..N", label: "", confidence: 1, reviewed: "corrected", ack: [] });
                },
              });
            }
          }
        }

        if (!a.reviewed && a.confidence < threshold) {
          add("LOW_CONF", "warning", attrTarget, `"${e.name}.${a.name}" read with confidence ${U.pct(a.confidence)}. Check the name, type and key marker.`, null);
        }
      }
    }

    const seenPairs = [];
    for (const r of s.relationships) {
      const target = { kind: "rel", rid: r.id };
      const A = U.entity(s, r.a);
      const B = U.entity(s, r.b);

      if (!A || !B) {
        const missing = A ? r.bText : r.aText;
        const closest = Names.best(missing || "", s.entities, (x) => x.name);
        let fix;
        if (closest.item && closest.score >= 0.5) {
          fix = {
            label: "Attach to " + closest.item.name,
            fn: (schema) => {
              const rel = U.rel(schema, r.id);
              if (!A) {
                rel.a = closest.item.id;
              } else {
                rel.b = closest.item.id;
              }
              rel.reviewed = "corrected";
            },
          };
        } else {
          fix = deleteRel(r.id, "Delete relationship");
        }
        add("REL_ENTITY", "error", target, `One end ("${missing || "?"}") is not attached to any entity.`, fix);
      }

      if (A && B && (!r.endA || !r.endB)) {
        let endA = r.endA;
        let endB = r.endB;
        const bHasFk = B.attributes.some((x) => x.fk && x.fk.entity === A.id);
        const aHasFk = A.attributes.some((x) => x.fk && x.fk.entity === B.id);
        if (bHasFk) {
          endA = endA || "1..1";
          endB = endB || "0..N";
        } else if (aHasFk) {
          endA = endA || "0..N";
          endB = endB || "1..1";
        } else {
          if (!endA) {
            endA = Card.max(endB) === "1" ? "0..N" : "1..1";
          }
          if (!endB) {
            endB = Card.max(endA) === "1" ? "0..N" : "1..1";
          }
        }
        const badSide = r.endA ? B.name : A.name;
        add("REL_CARD", "error", target, `The cardinality symbol at the ${badSide} end could not be read.`, {
          label: "Set " + A.name + " " + endA + " — " + endB + " " + B.name,
          fn: (schema) => {
            const rel = U.rel(schema, r.id);
            rel.endA = endA;
            rel.endB = endB;
            rel.reviewed = "corrected";
          },
        });
      }

      if (A && B) {
        const ids = [A.id, B.id].sort();
        const pairKey = ids[0] + "|" + ids[1] + "|" + Names.norm(r.label);
        if (seenPairs.includes(pairKey)) {
          add("REL_DUP", "warning", target, `Same relationship between ${A.name} and ${B.name} appears twice.`, deleteRel(r.id, "Delete duplicate"));
        }
        seenPairs.push(pairKey);

        const kind = Card.kind(r);
        if (kind === "1:N" || kind === "N:1") {
          let one = B;
          let many = A;
          if (kind === "1:N") {
            one = A;
            many = B;
          }
          const onePks = one.attributes.filter((x) => x.pk);
          const manyHasFk = many.attributes.some((x) => x.fk && x.fk.entity === one.id);
          const oneHasFk = one.attributes.some((x) => x.fk && x.fk.entity === many.id);

          if (!manyHasFk && oneHasFk) {
            add("FK_DIRECTION", "warning", target, `${one.name} holds a foreign key to ${many.name}, but the cardinality says ${one.name} is the "one" side. The two end symbols may be swapped.`, {
              label: "Swap the two ends",
              fn: (schema) => {
                const rel = U.rel(schema, r.id);
                const oldA = rel.endA;
                rel.endA = rel.endB;
                rel.endB = oldA;
                rel.reviewed = "corrected";
              },
            });
          } else if (!manyHasFk && onePks.length === 1) {
            const wanted = [Names.norm(onePks[0].name), Names.norm(Names.snake(one.name) + "_" + Names.snake(onePks[0].name))];
            const candidate = many.attributes.find((x) => !x.fk && wanted.includes(Names.norm(x.name)));
            if (candidate) {
              add("FK_UNMARKED", "warning", target, `${many.name}.${candidate.name} looks like the foreign key for this relationship but has no FK marker.`, {
                label: "Mark " + candidate.name + " as FK → " + one.name,
                fn: (schema) => {
                  const attr = U.attr(schema, many.id, candidate.id);
                  attr.fk = { entity: one.id, attr: onePks[0].id };
                  attr.reviewed = "corrected";
                  const rel = U.rel(schema, r.id);
                  rel.reviewed = rel.reviewed || "confirmed";
                },
              });
            }
          }
        }
      }

      if (!r.reviewed && r.confidence < threshold) {
        const aName = A ? A.name : "?";
        const bName = B ? B.name : "?";
        let labelText = "";
        if (r.label) {
          labelText = ` ("${r.label}")`;
        }
        add("LOW_CONF", "warning", target, `Connector ${aName} — ${bName}${labelText} read with confidence ${U.pct(r.confidence)}. Check that it is really drawn and that both end symbols are right.`, null);
      }
    }
    return issues;
  },
};

const Layout = {
  auto: (s, notation) => {
    const count = s.entities.length;
    if (count === 0) {
      return;
    }

    const links = {};
    for (const e of s.entities) {
      links[e.id] = [];
    }
    for (const r of s.relationships) {
      if (links[r.a] && links[r.b]) {
        links[r.a].push(r.b);
        links[r.b].push(r.a);
      }
    }
    const degree = (e) => {
      let total = 0;
      for (const r of s.relationships) {
        if (r.a === e.id && links[r.a]) total++;
        if (r.b === e.id && links[r.b]) total++;
      }
      return total;
    };

    const starts = s.entities.slice().sort((x, y) => degree(y) - degree(x));
    const order = [];
    const seen = [];
    for (const start of starts) {
      if (seen.includes(start.id)) {
        continue;
      }
      const queue = [start.id];
      seen.push(start.id);
      while (queue.length > 0) {
        const id = queue.shift();
        order.push(id);
        for (const next of links[id]) {
          if (!seen.includes(next)) {
            seen.push(next);
            queue.push(next);
          }
        }
      }
    }

    const cols = Math.max(1, Math.ceil(Math.sqrt(count * 1.4)));
    let gapX = 340;
    let gapY = 300;
    if (notation === "chen") {
      gapX = 520;
      gapY = 400;
    }
    for (let i = 0; i < order.length; i++) {
      const e = U.entity(s, order[i]);
      const row = Math.floor(i / cols);
      let col = i % cols;
      if (row % 2 === 1) {
        col = cols - 1 - col;
      }
      e.x = 60 + col * gapX;
      e.y = 60 + row * gapY;
    }
  },
};

const Store = {
  schema: null,
  image: null,
  rec: null,
  issues: [],
  threshold: 0.75,
  sel: null,
  undo: [],
  redo: [],
  listeners: [],
  initialOpen: 0,
  engineChoice: null,

  empty: (name, source) => {
    return { meta: { name: name, source: source, notation: "crows", created: new Date().toISOString() }, entities: [], relationships: [] };
  },

  on: (fn) => {
    Store.listeners.push(fn);
  },

  emit: (why) => {
    if (Store.schema) {
      Store.issues = Validator.run(Store.schema, Store.threshold);
    } else {
      Store.issues = [];
    }
    for (const fn of Store.listeners) {
      fn(why);
    }
    Store.autosave();
  },

  load: (schema) => {
    Store.schema = schema;
    Store.undo = [];
    Store.redo = [];
    Store.sel = null;
    Store.emit("load");
  },

  commit: (fn, why) => {
    if (!Store.schema) {
      return;
    }
    Store.undo.push(JSON.stringify(Store.schema));
    if (Store.undo.length > 100) {
      Store.undo.shift();
    }
    Store.redo = [];
    fn(Store.schema);
    Store.emit(why || "edit");
  },

  undoOnce: () => {
    if (Store.undo.length === 0) {
      return;
    }
    Store.redo.push(JSON.stringify(Store.schema));
    Store.schema = JSON.parse(Store.undo.pop());
    Store.emit("undo");
  },

  redoOnce: () => {
    if (Store.redo.length === 0) {
      return;
    }
    Store.undo.push(JSON.stringify(Store.schema));
    Store.schema = JSON.parse(Store.redo.pop());
    Store.emit("redo");
  },

  ent: (id) => {
    if (!Store.schema) {
      return undefined;
    }
    return U.entity(Store.schema, id);
  },

  rel: (id) => {
    if (!Store.schema) {
      return undefined;
    }
    return U.rel(Store.schema, id);
  },

  target: (issue) => {
    if (issue.kind === "rel") {
      return Store.rel(issue.rid);
    }
    if (issue.kind === "attr") {
      return U.attr(Store.schema, issue.eid, issue.aid);
    }
    return Store.ent(issue.eid);
  },

  acked: (issue) => {
    const target = Store.target(issue);
    if (!target || !target.ack) {
      return false;
    }
    return target.ack.includes(issue.code);
  },

  isOpen: (issue) => {
    return issue.sev === "error" || (issue.sev === "warning" && !Store.acked(issue));
  },

  open: () => {
    return Store.issues.filter((i) => Store.isOpen(i));
  },

  confirm: (issue) => {
    Store.commit((s) => {
      let target;
      if (issue.kind === "rel") {
        target = U.rel(s, issue.rid);
      } else if (issue.kind === "attr") {
        target = U.attr(s, issue.eid, issue.aid);
      } else {
        target = U.entity(s, issue.eid);
      }
      if (!target) {
        return;
      }
      if (!target.ack) {
        target.ack = [];
      }
      U.addUnique(target.ack, issue.code);
      if (!target.reviewed) {
        target.reviewed = "confirmed";
      }
    }, "confirm");
  },

  applyFix: (issue) => {
    if (issue.fix) {
      Store.commit((s) => issue.fix.fn(s), "fix");
    }
  },

  statusOf: (kind, id, entityId) => {
    const mine = Store.issues.filter((i) => {
      if (kind === "rel") return i.rid === id;
      if (kind === "attr") return i.aid === id;
      return i.kind === "entity" && i.eid === id;
    });
    const stillOpen = mine.filter((i) => Store.isOpen(i));
    if (stillOpen.some((i) => i.sev === "error")) {
      return "error";
    }
    if (stillOpen.length > 0) {
      return "flagged";
    }
    let target;
    if (kind === "rel") {
      target = Store.rel(id);
    } else if (kind === "attr") {
      target = U.attr(Store.schema, entityId, id);
    } else {
      target = Store.ent(id);
    }
    if (target && target.reviewed) {
      return target.reviewed;
    }
    return "unreviewed";
  },

  ready: () => {
    return Boolean(Store.schema) && Store.schema.entities.length > 0 && Store.open().length === 0;
  },

  autosave: () => {
    if (!Store.schema) {
      return;
    }
    let imageName = null;
    let sampleId = null;
    if (Store.image) {
      imageName = Store.image.name;
      sampleId = Store.image.sampleId || null;
    }
    U.saveLocal("draft", { schema: Store.schema, threshold: Store.threshold, imageName: imageName, sampleId: sampleId, savedAt: Date.now() });
  },
};

const Render = {
  theme: (name) => {
    if (name === "print") {
      return {
        font: "Arial, Helvetica, sans-serif", fontPx: 13, ink: "#111", muted: "#555", bg: "#fff", head: "#f1f1f1", line: "#111",
        accent: "#111", flag: "#111", error: "#111", ok: "#111",
        status: () => "#111",
      };
    }
    return {
      font: '"IBM Plex Sans", system-ui, sans-serif', fontPx: 13, ink: "var(--ink)", muted: "var(--muted)", bg: "var(--surface)", head: "var(--surface-2)", line: "var(--ink)",
      accent: "var(--accent)", flag: "var(--flag)", error: "var(--error)", ok: "var(--ok)",
      status: (st) => {
        if (st === "error") return "var(--error)";
        if (st === "flagged") return "var(--flag)";
        if (st === "confirmed" || st === "corrected") return "var(--ok)";
        return "var(--ink)";
      },
    };
  },

  keyText: (a) => {
    if (a.pk && a.fk) return "PK,FK";
    if (a.pk) return "PK";
    if (a.fk) return "FK";
    return "";
  },

  umlLine: (a) => {
    let key = "";
    if (a.pk && a.fk) {
      key = " {PK,FK}";
    } else if (a.pk) {
      key = " {PK}";
    } else if (a.fk) {
      key = " {FK}";
    }
    let type = "";
    if (a.type) {
      type = ": " + a.type;
    }
    return a.name + type + key;
  },

  r1: (n) => {
    return Math.round(n * 10) / 10;
  },

  layout: (s, notation, T) => {
    const measure = (text, bold) => {
      let font = T.fontPx + "px " + T.font;
      if (bold) {
        font = "600 " + font;
      }
      return U.measure(text, font);
    };
    const boxes = {};

    for (const e of s.entities) {
      const x = e.x === null || e.x === undefined ? 0 : e.x;
      const y = e.y === null || e.y === undefined ? 0 : e.y;
      const rows = Math.max(1, e.attributes.length);

      if (notation === "crows") {
        let keyW = 30;
        if (e.attributes.some((a) => a.pk && a.fk)) {
          keyW = 44;
        }
        let w = Math.max(150, measure(e.name, true) + 40);
        for (const a of e.attributes) {
          w = Math.max(w, keyW + measure(a.name) + 18 + measure(a.type || "") + 12);
        }
        boxes[e.id] = { x: x, y: y, w: w, h: 30 + rows * 22 + 4, keyW: keyW };
      } else if (notation === "uml") {
        const lines = e.attributes.map((a) => Render.umlLine(a));
        let w = Math.max(130, measure(e.name, true) + 30);
        for (const line of lines) {
          w = Math.max(w, measure(line) + 22);
        }
        boxes[e.id] = { x: x, y: y, w: w, h: 30 + rows * 20 + 8, lines: lines };
      } else {
        boxes[e.id] = { x: x, y: y, w: Math.max(110, measure(e.name, true) + 34), h: 44 };
      }
    }

    if (notation === "chen") {
      for (const e of s.entities) {
        Render.placeOvals(s, e, boxes, measure);
      }
    }
    return boxes;
  },

  angleGap: (a, b) => {
    let d = Math.abs(a - b) % (2 * Math.PI);
    if (d > Math.PI) {
      d = 2 * Math.PI - d;
    }
    return d;
  },

  placeOvals: (s, e, boxes, measure) => {
    const box = boxes[e.id];
    const cx = box.x + box.w / 2;
    const cy = box.y + box.h / 2;

    const lineAngles = [];
    for (const r of s.relationships) {
      if (r.a !== e.id && r.b !== e.id) {
        continue;
      }
      const otherId = r.a === e.id ? r.b : r.a;
      const other = boxes[otherId];
      if (other) {
        lineAngles.push(Math.atan2(other.y + other.h / 2 - cy, other.x + other.w / 2 - cx));
      }
    }

    const candidates = [];
    for (let i = 0; i < 24; i++) {
      const angle = -Math.PI / 2 + i * Math.PI / 12;
      let score = Math.PI;
      if (lineAngles.length > 0) {
        score = Infinity;
        for (const lineAngle of lineAngles) {
          score = Math.min(score, Render.angleGap(angle, lineAngle));
        }
      }
      if (Math.abs(Math.sin(angle)) < 0.3) {
        score = score - 0.25;
      }
      candidates.push({ angle: angle, score: score });
    }
    candidates.sort((p, q) => q.score - p.score);

    const need = e.attributes.length;
    const picked = [];
    const minGaps = [0.62, 0.5, 0.38, 0.26, 0];
    for (const minGap of minGaps) {
      for (const c of candidates) {
        if (picked.length >= need) {
          break;
        }
        const farEnough = picked.every((p) => Render.angleGap(p, c.angle) >= minGap);
        if (farEnough && !picked.includes(c.angle)) {
          picked.push(c.angle);
        }
      }
      if (picked.length >= need) {
        break;
      }
    }
    picked.sort((p, q) => p - q);

    box.ovals = [];
    for (let i = 0; i < e.attributes.length; i++) {
      const a = e.attributes[i];
      let angle = i * 2 * Math.PI / need;
      if (i < picked.length) {
        angle = picked[i];
      }
      const ovalW = measure(a.name) + 24;
      const rx = box.w / 2 + 40 + ovalW / 2;
      const ry = box.h / 2 + 46;
      box.ovals.push({ a: a, cx: cx + Math.cos(angle) * rx, cy: cy + Math.sin(angle) * ry, w: ovalW, h: 28 });
    }
  },

  border: (box, px, py) => {
    const cx = box.x + box.w / 2;
    const cy = box.y + box.h / 2;
    const dx = px - cx;
    const dy = py - cy;
    if (!dx && !dy) {
      return [cx, cy];
    }
    let kx = Infinity;
    let ky = Infinity;
    if (dx) kx = (box.w / 2) / Math.abs(dx);
    if (dy) ky = (box.h / 2) / Math.abs(dy);
    const k = Math.min(kx, ky);
    return [cx + dx * k, cy + dy * k];
  },

  diamondBorder: (center, hw, hh, px, py) => {
    const dx = px - center[0];
    const dy = py - center[1];
    const k = 1 / (Math.abs(dx) / hw + Math.abs(dy) / hh || 1);
    return [center[0] + dx * k, center[1] + dy * k];
  },

  bounds: (boxes) => {
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const id of Object.keys(boxes)) {
      const b = boxes[id];
      x0 = Math.min(x0, b.x);
      y0 = Math.min(y0, b.y);
      x1 = Math.max(x1, b.x + b.w);
      y1 = Math.max(y1, b.y + b.h);
      for (const o of b.ovals || []) {
        x0 = Math.min(x0, o.cx - o.w / 2);
        x1 = Math.max(x1, o.cx + o.w / 2);
        y0 = Math.min(y0, o.cy - o.h / 2);
        y1 = Math.max(y1, o.cy + o.h / 2);
      }
    }
    if (!Number.isFinite(x0)) {
      return { x: 0, y: 0, w: 400, h: 300 };
    }
    return { x: x0 - 40, y: y0 - 40, w: x1 - x0 + 80, h: y1 - y0 + 80 };
  },

  text: (T, x, y, words, opts) => {
    const f = Render.r1;
    const size = opts.size || T.fontPx;
    const weight = opts.weight || 400;
    const fill = opts.fill || T.ink;
    const anchor = opts.anchor || "start";
    let italic = "";
    if (opts.italic) {
      italic = 'font-style="italic"';
    }
    let deco = "";
    if (opts.deco) {
      deco = `text-decoration="${opts.deco}"`;
    }
    let halo = "";
    if (opts.halo) {
      halo = `;paint-order:stroke;stroke:${T.bg};stroke-width:4px;stroke-linejoin:round`;
    }
    return `<text x="${f(x)}" y="${f(y)}" font-family='${T.font}' font-size="${size}" font-weight="${weight}" text-anchor="${anchor}" ${italic} ${deco} style="fill:${fill}${halo}">${U.esc(words)}</text>`;
  },

  line: (x1, y1, x2, y2, color, width, dash) => {
    const f = Render.r1;
    let dashStyle = "";
    if (dash) {
      dashStyle = ";stroke-dasharray:" + dash;
    }
    return `<line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" style="stroke:${color};stroke-width:${width}px${dashStyle}"/>`;
  },

  endLabel: (T, P, u, text, missing, opts) => {
    const qx = P[0] + u[0] * opts.along - u[1] * opts.side;
    const qy = P[1] + u[1] * opts.along + u[0] * opts.side;
    const style = { anchor: "middle", fill: missing ? T.error : T.ink, halo: true };
    if (opts.size) style.size = opts.size;
    if (opts.weight) style.weight = opts.weight;
    return Render.text(T, qx, qy + 4, text, style);
  },

  draw: (s, options) => {
    const notation = options.notation || "crows";
    const themeName = options.theme || "ui";
    const showConf = Boolean(options.showConf);
    const sel = options.sel || null;
    let status = options.status;
    if (!status) {
      status = () => "unreviewed";
    }
    let threshold = 0.75;
    if (options.threshold !== undefined) {
      threshold = options.threshold;
    }

    const T = Render.theme(themeName);
    const ui = themeName === "ui";
    const boxes = Render.layout(s, notation, T);
    const f = Render.r1;
    const txt = (x, y, words, opts) => Render.text(T, x, y, words, opts || {});
    const line = Render.line;

    let relOut = "";
    let entOut = "";
    let over = "";

    const pairKey = (r) => [r.a, r.b].sort().join("|");
    const pairCount = {};
    const pairIndex = {};
    for (const r of s.relationships) {
      const key = pairKey(r);
      pairCount[key] = (pairCount[key] || 0) + 1;
    }

    for (const r of s.relationships) {
      const A = boxes[r.a];
      const B = boxes[r.b];
      let st = "unreviewed";
      let col = T.line;
      if (ui) {
        st = status("rel", r.id);
        col = T.status(st);
      }
      const dash = ui && st === "flagged" ? "6 4" : "";
      const isSel = ui && sel !== null && sel.kind === "rel" && sel.id === r.id;

      if (!A || !B) {
        const known = A || B;
        if (!known) {
          continue;
        }
        const sx = known.x + known.w + 10;
        const sy = known.y + 14;
        const missingName = A ? r.bText : r.aText;
        relOut += `<g data-rid="${r.id}">${line(sx - 10, sy, sx + 70, sy, col, 1.6, "4 3")}${txt(sx + 74, sy + 4, "? " + missingName, { size: 11, fill: T.error, italic: true })}<line class="r-hit" x1="${sx}" y1="${sy}" x2="${sx + 70}" y2="${sy}"/></g>`;
        continue;
      }

      const key = pairKey(r);
      const n = pairCount[key];
      const index = pairIndex[key] || 0;
      pairIndex[key] = index + 1;
      let g = `<g data-rid="${r.id}">`;

      if (r.a === r.b) {
        const x = A.x + A.w;
        const y = A.y + A.h / 2;
        const path = `M${f(x)},${f(y - 12)} C${f(x + 60)},${f(y - 50)} ${f(x + 60)},${f(y + 50)} ${f(x)},${f(y + 12)}`;
        g += `<path d="${path}" style="fill:none;stroke:${col};stroke-width:1.4px"/>`;
        g += txt(x + 52, y + 4, (r.label || "") + " " + (r.endA || "?") + "/" + (r.endB || "?"), { size: 11, fill: T.muted, halo: true });
        g += `<path class="r-hit" d="${path}"/></g>`;
        relOut += g;
        continue;
      }

      const off = (index - (n - 1) / 2) * 22;
      let ca = [A.x + A.w / 2, A.y + A.h / 2];
      let cb = [B.x + B.w / 2, B.y + B.h / 2];
      const dx = cb[0] - ca[0];
      const dy = cb[1] - ca[1];
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      ca = [ca[0] + nx * off, ca[1] + ny * off];
      cb = [cb[0] + nx * off, cb[1] + ny * off];

      let P1 = Render.border(A, cb[0], cb[1]);
      let P2 = Render.border(B, ca[0], ca[1]);
      if (off) {
        P1 = Render.border({ x: A.x + nx * off, y: A.y + ny * off, w: A.w, h: A.h }, cb[0], cb[1]);
        P2 = Render.border({ x: B.x + nx * off, y: B.y + ny * off, w: B.w, h: B.h }, ca[0], ca[1]);
      }
      const segLen = Math.hypot(P2[0] - P1[0], P2[1] - P1[1]) || 1;
      const u = [(P2[0] - P1[0]) / segLen, (P2[1] - P1[1]) / segLen];
      const back = [-u[0], -u[1]];
      const sw = isSel ? 2.6 : 1.4;

      if (isSel) {
        g += line(P1[0], P1[1], P2[0], P2[1], T.accent, 7, "").replace("/>", ' opacity="0.25"/>');
      }

      if (notation === "chen") {
        const mid = [(P1[0] + P2[0]) / 2, (P1[1] + P2[1]) / 2];
        const label = r.label || "";
        const hw = Math.max(46, U.measure(label, T.fontPx + "px " + T.font) / 2 + 26);
        const hh = 24;
        const d1 = Render.diamondBorder(mid, hw, hh, P1[0], P1[1]);
        const d2 = Render.diamondBorder(mid, hw, hh, P2[0], P2[1]);
        g += line(P1[0], P1[1], d1[0], d1[1], col, sw, dash) + line(d2[0], d2[1], P2[0], P2[1], col, sw, dash);
        let dashStyle = "";
        if (dash) {
          dashStyle = ";stroke-dasharray:" + dash;
        }
        g += `<polygon points="${f(mid[0])},${f(mid[1] - hh)} ${f(mid[0] + hw)},${f(mid[1])} ${f(mid[0])},${f(mid[1] + hh)} ${f(mid[0] - hw)},${f(mid[1])}" style="fill:${T.bg};stroke:${col};stroke-width:${sw}px${dashStyle}"/>`;
        g += txt(mid[0], mid[1] + 4, label, { anchor: "middle", size: 12 });

        const kind = Card.kind(r);
        const chenLabel = (end, first) => {
          if (!end) return "?";
          if (Card.max(end) === "1") return "1";
          if (kind === "M:N" && first) return "M";
          return "N";
        };
        g += Render.endLabel(T, P1, u, chenLabel(r.endA, true), !r.endA, { along: 16, side: 11, weight: 600 });
        g += Render.endLabel(T, P2, back, chenLabel(r.endB, false), !r.endB, { along: 16, side: 11, weight: 600 });
        g += `<line class="r-hit" x1="${f(P1[0])}" y1="${f(P1[1])}" x2="${f(P2[0])}" y2="${f(P2[1])}"/>`;
      } else {
        g += line(P1[0], P1[1], P2[0], P2[1], col, sw, dash);
        if (notation === "crows") {
          g += Render.crow(P1, u, r.endA, col, T, sw);
          g += Render.crow(P2, back, r.endB, col, T, sw);
        } else {
          const umlText = { "1..1": "1", "0..1": "0..1", "1..N": "1..*", "0..N": "0..*" };
          g += Render.endLabel(T, P1, u, r.endA ? umlText[r.endA] : "?", !r.endA, { along: 18, side: 12, size: 12 });
          g += Render.endLabel(T, P2, back, r.endB ? umlText[r.endB] : "?", !r.endB, { along: 18, side: 12, size: 12 });
        }
        if (r.label) {
          const mx = (P1[0] + P2[0]) / 2 + nx * 10;
          const my = (P1[1] + P2[1]) / 2 + ny * 10 - 3;
          g += txt(mx, my, r.label, { anchor: "middle", size: 11.5, fill: T.muted, italic: true, halo: true });
        }
        g += `<line class="r-hit" x1="${f(P1[0])}" y1="${f(P1[1])}" x2="${f(P2[0])}" y2="${f(P2[1])}"/>`;
      }

      if (ui && showConf && r.confidence < 1) {
        const mx = P1[0] + (P2[0] - P1[0]) * 0.3 - nx * 14;
        const my = P1[1] + (P2[1] - P1[1]) * 0.3 - ny * 14 + 4;
        over += txt(mx, my, U.pct(r.confidence), { anchor: "middle", size: 10.5, weight: 600, fill: r.confidence < threshold ? T.flag : T.muted, halo: true });
      }
      relOut += g + "</g>";
    }

    for (const e of s.entities) {
      const b = boxes[e.id];
      if (!b) {
        continue;
      }
      let st = "unreviewed";
      let col = T.line;
      if (ui) {
        st = status("entity", e.id);
        col = T.status(st);
      }
      let dashStyle = "";
      if (ui && st === "flagged") {
        dashStyle = ";stroke-dasharray:6 4";
      }
      const isSel = ui && sel !== null && sel.kind === "entity" && sel.id === e.id;
      const borderWidth = st === "unreviewed" || !ui ? 1.5 : 2.2;
      let g = `<g class="e-g" data-eid="${e.id}">`;

      if (notation === "chen") {
        for (const o of b.ovals || []) {
          g += line(b.x + b.w / 2, b.y + b.h / 2, o.cx, o.cy, ui ? T.muted : T.line, 1.1);
        }
        for (const o of b.ovals || []) {
          let ovalColor = T.line;
          let ovalDash = "";
          if (ui) {
            const ast = status("attr", o.a.id, e.id);
            if (ast !== "unreviewed") {
              ovalColor = T.status(ast);
            }
            if (ast === "flagged") {
              ovalDash = ";stroke-dasharray:4 3";
            }
          }
          g += `<ellipse cx="${f(o.cx)}" cy="${f(o.cy)}" rx="${f(o.w / 2)}" ry="${o.h / 2}" style="fill:${T.bg};stroke:${ovalColor};stroke-width:1.3px${ovalDash}"/>`;
          g += txt(o.cx, o.cy + 4.5, o.a.name, { anchor: "middle", size: 12, deco: o.a.pk ? "underline" : "" });
        }
        if (isSel) {
          g += `<rect x="${f(b.x - 5)}" y="${f(b.y - 5)}" width="${f(b.w + 10)}" height="${b.h + 10}" rx="4" style="fill:none;stroke:${T.accent};stroke-width:2.5px"/>`;
        }
        g += `<rect x="${f(b.x)}" y="${f(b.y)}" width="${f(b.w)}" height="${b.h}" style="fill:${T.bg};stroke:${col};stroke-width:${borderWidth}px${dashStyle}"/>`;
        if (e.kind === "weak") {
          g += `<rect x="${f(b.x + 4)}" y="${f(b.y + 4)}" width="${f(b.w - 8)}" height="${b.h - 8}" style="fill:none;stroke:${col};stroke-width:1.2px"/>`;
        }
        g += txt(b.x + b.w / 2, b.y + b.h / 2 + 5, e.name, { anchor: "middle", weight: 600 });
      } else {
        if (isSel) {
          g += `<rect x="${f(b.x - 5)}" y="${f(b.y - 5)}" width="${f(b.w + 10)}" height="${b.h + 10}" rx="8" style="fill:none;stroke:${T.accent};stroke-width:2.5px"/>`;
        }
        const rx = notation === "crows" ? 5 : 0;
        g += `<rect x="${f(b.x)}" y="${f(b.y)}" width="${f(b.w)}" height="${b.h}" rx="${rx}" style="fill:${T.bg};stroke:${col};stroke-width:${borderWidth}px${dashStyle}"/>`;
        g += `<path d="M${f(b.x + 1)},${f(b.y + 29)} V${f(b.y + rx + 1)} Q${f(b.x + 1)},${f(b.y + 1)} ${f(b.x + rx + 1)},${f(b.y + 1)} H${f(b.x + b.w - rx - 1)} Q${f(b.x + b.w - 1)},${f(b.y + 1)} ${f(b.x + b.w - 1)},${f(b.y + rx + 1)} V${f(b.y + 29)} Z" style="fill:${T.head}"/>`;
        g += line(b.x, b.y + 30, b.x + b.w, b.y + 30, col, 1.2);
        g += txt(b.x + b.w / 2, b.y + 20, e.name, { anchor: "middle", weight: 600 });
        if (ui && showConf && e.confidence < 1) {
          g += txt(b.x + b.w - 6, b.y + 19, U.pct(e.confidence), { anchor: "end", size: 10.5, weight: 600, fill: e.confidence < threshold ? T.flag : T.muted });
        }

        for (let i = 0; i < e.attributes.length; i++) {
          const a = e.attributes[i];
          let ast = "unreviewed";
          if (ui) {
            ast = status("attr", a.id, e.id);
          }
          if (notation === "crows") {
            const y = b.y + 30 + 16 + i * 22;
            if (ui && ast !== "unreviewed") {
              g += `<rect x="${f(b.x + 2)}" y="${f(y - 13)}" width="3" height="16" style="fill:${T.status(ast)}"/>`;
            }
            g += txt(b.x + 9, y, Render.keyText(a), { size: 11, weight: 600, fill: T.muted });
            g += txt(b.x + b.keyW + 4, y, a.name, { weight: a.pk ? 600 : 400, deco: a.pk ? "underline" : "" });
            g += txt(b.x + b.w - 8, y, a.type || "", { anchor: "end", size: 11.5, fill: T.muted });
          } else {
            const y = b.y + 30 + 16 + i * 20;
            if (ui && ast !== "unreviewed") {
              g += `<rect x="${f(b.x + 2)}" y="${f(y - 12)}" width="3" height="15" style="fill:${T.status(ast)}"/>`;
            }
            g += txt(b.x + 10, y, Render.umlLine(a), { size: 12.5 });
          }
        }
        if (e.attributes.length === 0) {
          g += txt(b.x + 10, b.y + 47, ui ? "no attributes" : "", { size: 11, fill: T.muted, italic: true });
        }
      }

      if (ui && (st === "error" || st === "flagged")) {
        const count = Store.issues.filter((i) => i.eid === e.id && Store.isOpen(i)).length;
        g += `<g transform="translate(${f(b.x + b.w - 2)},${f(b.y - 2)})"><circle r="9" style="fill:${st === "error" ? T.error : T.flag}"/><text y="4" text-anchor="middle" font-size="11" font-weight="700" font-family='${T.font}' style="fill:#fff">${count}</text></g>`;
      } else if (ui && (st === "confirmed" || st === "corrected")) {
        g += `<g transform="translate(${f(b.x + b.w - 2)},${f(b.y - 2)})"><circle r="8" style="fill:${T.ok}"/><path d="M-3.5,0 l2.5,2.6 l4.5,-5" style="fill:none;stroke:#fff;stroke-width:1.8px"/></g>`;
      }
      entOut += g + "</g>";
    }

    return { markup: relOut + entOut + over, bounds: Render.bounds(boxes) };
  },

  crow: (P, u, end, col, T, sw) => {
    const f = Render.r1;
    const n = [-u[1], u[0]];
    const at = (d) => [P[0] + u[0] * d, P[1] + u[1] * d];

    if (!end) {
      const c = at(16);
      return `<text x="${f(c[0] + n[0] * 10)}" y="${f(c[1] + n[1] * 10 + 4)}" text-anchor="middle" font-size="13" font-weight="700" font-family='${T.font}' style="fill:${T.error}">?</text>`;
    }

    const bar = (d) => {
      const c = at(d);
      return `<line x1="${f(c[0] + n[0] * 7)}" y1="${f(c[1] + n[1] * 7)}" x2="${f(c[0] - n[0] * 7)}" y2="${f(c[1] - n[1] * 7)}" style="stroke:${col};stroke-width:${sw}px"/>`;
    };
    const circle = (d) => {
      const c = at(d);
      return `<circle cx="${f(c[0])}" cy="${f(c[1])}" r="5" style="fill:${T.bg};stroke:${col};stroke-width:${sw}px"/>`;
    };
    const foot = () => {
      const c = at(14);
      const toes = [
        [P[0] + n[0] * 8, P[1] + n[1] * 8],
        [P[0], P[1]],
        [P[0] - n[0] * 8, P[1] - n[1] * 8],
      ];
      let out = "";
      for (const p of toes) {
        out += `<line x1="${f(c[0])}" y1="${f(c[1])}" x2="${f(p[0])}" y2="${f(p[1])}" style="stroke:${col};stroke-width:${sw}px"/>`;
      }
      return out;
    };

    const many = Card.max(end) === "N";
    let out = "";
    if (many) {
      out += foot();
    } else {
      out += bar(9);
    }
    if (Card.min(end) === "0") {
      out += circle(many ? 22 : 21);
    } else {
      out += bar(many ? 19 : 16);
    }
    return out;
  },

  svgDoc: (s, notation) => {
    const pad = 20;
    const drawing = Render.draw(s, { notation: notation, theme: "print" });
    const b = drawing.bounds;
    const w = Math.ceil(b.w + pad);
    const h = Math.ceil(b.h + pad);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${b.x - pad / 2} ${b.y - pad / 2} ${b.w + pad} ${b.h + pad}"><rect x="${b.x - pad}" y="${b.y - pad}" width="${b.w + pad * 2}" height="${b.h + pad * 2}" fill="#fff"/>${drawing.markup}</svg>`;
    return { svg: svg, w: w, h: h };
  },

  raster: async (s, notation, scale, rotate, blur) => {
    const doc = Render.svgDoc(s, notation);
    const image = await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("SVG rasterisation failed"));
      img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(doc.svg);
    });

    const W = Math.round(doc.w * scale);
    const H = Math.round(doc.h * scale);
    const rad = rotate * Math.PI / 180;
    const cw = Math.ceil(Math.abs(W * Math.cos(rad)) + Math.abs(H * Math.sin(rad)));
    const ch = Math.ceil(Math.abs(W * Math.sin(rad)) + Math.abs(H * Math.cos(rad)));

    const canvas = document.createElement("canvas");
    canvas.width = cw;
    canvas.height = ch;
    const g = canvas.getContext("2d");
    g.fillStyle = "#fff";
    g.fillRect(0, 0, cw, ch);
    g.translate(cw / 2, ch / 2);
    g.rotate(rad);
    if (blur > 0) {
      g.filter = "blur(" + blur * scale + "px)";
    }
    g.drawImage(image, -W / 2, -H / 2, W, H);

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    return { blob: blob, width: cw, height: ch };
  },
};

const SQLGen = {
  attrType: (a, dialect) => {
    const type = Types.canon(a.type);
    if (type.empty) {
      return Types.sql(Types.infer(a.name), dialect);
    }
    if (!type.ok) {
      return String(a.type).trim();
    }
    return Types.sql(type, dialect);
  },

  keyType: (a, dialect) => {
    const type = SQLGen.attrType(a, dialect);
    if (type === "SERIAL") {
      return "INTEGER";
    }
    if (type.startsWith("INT AUTO")) {
      return "INT";
    }
    return type;
  },

  generate: (s, dialect) => {
    const notes = [];
    const pg = dialect === "postgres";
    const intType = pg ? "INTEGER" : "INT";
    const sqlName = (name) => Names.snake(name) || "unnamed";
    const tables = [];
    const tableOf = {};

    for (const e of s.entities) {
      const table = { ent: e, name: sqlName(e.name), cols: [], pk: [], fks: [], uniques: [] };

      for (const a of e.attributes) {
        let type = SQLGen.attrType(a, dialect);
        if (a.fk) {
          const targetAttr = U.attr(s, a.fk.entity, a.fk.attr);
          if (targetAttr) {
            type = SQLGen.keyType(targetAttr, dialect);
          }
        }
        if (type === "SERIAL" && !pg) {
          type = "INT AUTO_INCREMENT";
        }
        table.cols.push({ name: sqlName(a.name), type: type, notNull: false, attr: a });
        if (a.pk) {
          table.pk.push(sqlName(a.name));
        }
      }

      const groups = [];
      for (const a of e.attributes) {
        if (!a.fk) {
          continue;
        }
        let group = groups.find((gr) => gr.target === a.fk.entity);
        if (!group) {
          group = { target: a.fk.entity, attrs: [] };
          groups.push(group);
        }
        group.attrs.push(a);
      }
      for (const group of groups) {
        const cols = group.attrs.map((a) => sqlName(a.name));
        const target = U.entity(s, group.target);
        if (!target) {
          notes.push(`${table.name}: FK on ${cols.join(", ")} has no target table — constraint skipped`);
          continue;
        }
        let refCols = [];
        for (const a of group.attrs) {
          const targetAttr = target.attributes.find((x) => x.id === a.fk.attr);
          if (targetAttr) {
            refCols.push(sqlName(targetAttr.name));
          } else {
            refCols = null;
            break;
          }
        }
        table.fks.push({ cols: cols, ref: target.id, refCols: refCols });
      }

      tables.push(table);
      tableOf[e.id] = table;
    }

    const pkAttrs = (e) => e.attributes.filter((a) => a.pk);

    const addForeignKey = (holder, one, unique, notNull, why) => {
      const holderTable = tableOf[holder.id];
      const oneTable = tableOf[one.id];

      const existing = holderTable.fks.filter((fk) => fk.ref === one.id);
      if (existing.length > 0) {
        if (notNull) {
          for (const fk of existing) {
            for (const colName of fk.cols) {
              const col = holderTable.cols.find((c) => c.name === colName);
              if (col) {
                col.notNull = true;
              }
            }
          }
        }
        if (unique) {
          const cols = existing[0].cols;
          const already = holderTable.uniques.some((u) => u.join() === cols.join());
          if (!already) {
            holderTable.uniques.push(cols);
          }
        }
        return;
      }

      const pks = pkAttrs(one);
      if (pks.length === 0) {
        const colName = sqlName(one.name) + "_id";
        if (!holderTable.cols.some((c) => c.name === colName)) {
          holderTable.cols.push({ name: colName, type: intType, notNull: notNull });
        }
        holderTable.fks.push({ cols: [colName], ref: one.id, refCols: null });
        notes.push(`${holderTable.name}.${colName} references ${oneTable.name}, which has no primary key`);
        return;
      }

      const soloPk = holderTable.pk.length === 1 ? holderTable.pk[0] : null;
      const cols = [];
      for (const p of pks) {
        const pkName = sqlName(p.name);
        const base = sqlName(one.name);
        let choices;
        if (pkName === "id") {
          choices = [base + "_id"];
        } else if (pkName.startsWith(base)) {
          choices = [pkName];
        } else {
          choices = [base + "_" + pkName, pkName];
        }
        let colName = choices.find((c) => holderTable.cols.some((x) => x.name === c && !(x.attr && x.attr.fk) && x.name !== soloPk));
        if (!colName) {
          colName = choices[0];
        }
        const col = holderTable.cols.find((c) => c.name === colName);
        if (col) {
          if (notNull) {
            col.notNull = true;
          }
        } else {
          holderTable.cols.push({ name: colName, type: SQLGen.keyType(p, dialect), notNull: notNull, added: why });
        }
        cols.push(colName);
      }
      holderTable.fks.push({ cols: cols, ref: one.id, refCols: pks.map((p) => sqlName(p.name)) });
      if (unique) {
        holderTable.uniques.push(cols);
      }
    };

    const usedNames = tables.map((t) => t.name);
    for (const r of s.relationships) {
      const A = U.entity(s, r.a);
      const B = U.entity(s, r.b);
      const aName = A ? A.name : (r.aText || "?");
      const bName = B ? B.name : (r.bText || "?");
      const what = aName + " — " + bName + (r.label ? " (" + r.label + ")" : "");

      if (!A || !B) {
        notes.push(`Relationship ${what} skipped: an end is not attached to an entity`);
        continue;
      }
      const kind = Card.kind(r);
      if (!kind) {
        notes.push(`Relationship ${what} skipped: cardinality missing`);
        continue;
      }

      if (kind === "1:N") {
        addForeignKey(B, A, false, Card.min(r.endA) === "1", what);
      } else if (kind === "N:1") {
        addForeignKey(A, B, false, Card.min(r.endB) === "1", what);
      } else if (kind === "1:1") {
        let holder = B;
        if (Card.min(r.endA) !== "1" && Card.min(r.endB) === "1") {
          holder = A;
        }
        const other = holder === A ? B : A;
        const holderEnd = holder === B ? r.endA : r.endB;
        addForeignKey(holder, other, true, Card.min(holderEnd) === "1", what);
      } else {
        let joinName = sqlName(A.name) + "_" + sqlName(B.name);
        if (Names.validIdent(r.label) && !Names.isReserved(r.label) && !usedNames.includes(sqlName(r.label))) {
          joinName = sqlName(r.label);
        }
        while (usedNames.includes(joinName)) {
          joinName = joinName + "_link";
        }
        usedNames.push(joinName);

        const join = { ent: null, name: joinName, cols: [], pk: [], fks: [], uniques: [], junction: true };
        const sides = [
          { side: "a", entity: A },
          { side: "b", entity: B },
        ];
        for (const item of sides) {
          const E = item.entity;
          const pks = pkAttrs(E);
          if (pks.length === 0) {
            const colName = sqlName(E.name) + "_id";
            join.cols.push({ name: colName, type: intType, notNull: true });
            join.pk.push(colName);
            join.fks.push({ cols: [colName], ref: E.id, refCols: null });
            notes.push(`${joinName}.${colName} references ${sqlName(E.name)}, which has no primary key`);
            continue;
          }
          const cols = [];
          for (const p of pks) {
            let colName = sqlName(E.name) + "_" + sqlName(p.name);
            if (sqlName(p.name).startsWith(sqlName(E.name))) {
              colName = sqlName(p.name);
            }
            if (A === B) {
              colName = colName + (item.side === "a" ? "_1" : "_2");
            }
            while (join.cols.some((c) => c.name === colName)) {
              colName = colName + "_2";
            }
            join.cols.push({ name: colName, type: SQLGen.keyType(p, dialect), notNull: true });
            join.pk.push(colName);
            cols.push(colName);
          }
          join.fks.push({ cols: cols, ref: E.id, refCols: pks.map((p) => sqlName(p.name)) });
        }
        tables.push(join);
      }
    }

    const tableName = (entityId) => {
      if (tableOf[entityId]) {
        return tableOf[entityId].name;
      }
      return undefined;
    };
    const isReady = (t, fk, placed) => {
      if (!tableOf[fk.ref]) return true;
      if (placed.includes(fk.ref)) return true;
      if (t.ent && fk.ref === t.ent.id) return true;
      return false;
    };

    const placed = [];
    const order = [];
    const later = [];
    const pending = tables.slice();
    let guard = 0;
    while (pending.length > 0 && guard < 1000) {
      guard++;
      const index = pending.findIndex((t) => t.fks.every((fk) => isReady(t, fk, placed)));
      let t;
      if (index < 0) {
        t = pending.shift();
        const keep = [];
        for (const fk of t.fks) {
          if (isReady(t, fk, placed)) {
            keep.push(fk);
          } else {
            later.push({ t: t, fk: fk });
          }
        }
        t.fks = keep;
      } else {
        t = pending.splice(index, 1)[0];
      }
      order.push(t);
      if (t.ent) {
        placed.push(t.ent.id);
      }
    }

    const refText = (fk) => {
      let text = "REFERENCES " + tableName(fk.ref);
      if (fk.refCols) {
        text = text + " (" + fk.refCols.join(", ") + ")";
      }
      return text;
    };

    const statements = [];
    for (const t of order) {
      const lines = [];
      for (const c of t.cols) {
        let line = "  " + c.name + " " + c.type;
        if (c.notNull && !t.pk.includes(c.name)) {
          line = line + " NOT NULL";
        }
        lines.push(line);
      }
      if (t.pk.length > 0) {
        lines.push("  PRIMARY KEY (" + t.pk.join(", ") + ")");
      }
      for (const u of t.uniques) {
        lines.push("  UNIQUE (" + u.join(", ") + ")");
      }
      for (const fk of t.fks) {
        lines.push("  FOREIGN KEY (" + fk.cols.join(", ") + ") " + refText(fk));
      }
      statements.push("CREATE TABLE " + t.name + " (\n" + lines.join(",\n") + "\n)" + (pg ? "" : " ENGINE=InnoDB") + ";");
    }
    for (const item of later) {
      statements.push("ALTER TABLE " + item.t.name + " ADD FOREIGN KEY (" + item.fk.cols.join(", ") + ") " + refText(item.fk) + ";");
    }

    const today = new Date().toISOString().slice(0, 10);
    const head = `-- Generated by SchemaSnap from schema "${s.meta.name}"\n-- Dialect: ${pg ? "PostgreSQL" : "MySQL"} · ${order.length} tables · ${today}\n`;
    return { sql: head + "\n" + statements.join("\n\n") + "\n", statements: statements, notes: notes, tables: order };
  },

  highlight: (sql) => {
    const keywords = ["CREATE", "TABLE", "PRIMARY", "FOREIGN", "KEY", "REFERENCES", "NOT", "NULL", "UNIQUE", "ALTER", "ADD", "ENGINE", "InnoDB"];
    const types = ["INTEGER", "INT", "BIGINT", "SMALLINT", "SERIAL", "VARCHAR", "CHAR", "TEXT", "NUMERIC", "DECIMAL", "DOUBLE", "PRECISION", "DATE", "TIMESTAMP", "DATETIME", "TIME", "BOOLEAN", "BYTEA", "BLOB", "UUID", "JSONB", "JSON", "AUTO_INCREMENT"];
    const lines = U.esc(sql).split("\n");
    const result = lines.map((line) => {
      if (line.startsWith("--")) {
        return '<span class="cm">' + line + "</span>";
      }
      return line.replace(/[A-Za-z_]+/g, (word) => {
        if (keywords.includes(word)) {
          return '<span class="kw">' + word + "</span>";
        }
        if (types.includes(word)) {
          return '<span class="ty">' + word + "</span>";
        }
        return word;
      });
    });
    return result.join("\n");
  },
};

const DDL = {
  split: (sql) => {
    const lines = sql.split("\n").filter((line) => !line.trim().startsWith("--"));
    const parts = lines.join("\n").split(";");
    const statements = [];
    for (const part of parts) {
      if (part.trim() !== "") {
        statements.push(part.trim());
      }
    }
    return statements;
  },

  namesInBrackets: (text) => {
    const start = text.indexOf("(");
    const end = text.indexOf(")", start);
    return text.slice(start + 1, end).split(",").map((n) => n.trim());
  },

  readForeignKey: (text) => {
    const parts = text.split(" REFERENCES ");
    const cols = DDL.namesInBrackets(parts[0]);
    const ref = parts[1].trim().split(" ")[0];
    let refCols = null;
    if (parts[1].includes("(")) {
      refCols = DDL.namesInBrackets(parts[1]);
    }
    return { cols: cols, ref: ref, refCols: refCols };
  },

  parse: (sql) => {
    const tables = [];
    const problems = [];
    const statements = DDL.split(sql);
    const findTable = (name) => tables.find((t) => t.name === name);

    for (const st of statements) {
      const upper = st.toUpperCase();

      if (upper.startsWith("CREATE TABLE ")) {
        const name = st.slice("CREATE TABLE ".length).split(" ")[0];
        const table = { name: name, cols: [], pk: [], fks: [], uniques: [] };
        const problem = (message) => problems.push({ stmt: st, msg: message });

        if (Names.RESERVED.includes(name.toLowerCase())) {
          problem(`syntax error at or near "${name}" (reserved word used as table name)`);
        }
        if (findTable(name)) {
          problem(`relation "${name}" already exists`);
        }

        const body = st.slice(st.indexOf("(") + 1, st.lastIndexOf(")"));
        const items = body.split("\n").map((line) => line.trim().replace(/,$/, "")).filter((line) => line !== "");

        for (const item of items) {
          if (item.startsWith("PRIMARY KEY")) {
            table.pk = DDL.namesInBrackets(item);
          } else if (item.startsWith("UNIQUE")) {
            table.uniques.push(DDL.namesInBrackets(item));
          } else if (item.startsWith("FOREIGN KEY")) {
            table.fks.push(DDL.readForeignKey(item));
          } else {
            const colName = item.split(" ")[0];
            let type = item.slice(colName.length).trim();
            if (type.endsWith(" NOT NULL")) {
              type = type.slice(0, -" NOT NULL".length);
            }
            type = type.replace(" AUTO_INCREMENT", "").trim();

            if (Names.RESERVED.includes(colName.toLowerCase())) {
              problem(`syntax error at or near "${colName}" (reserved word used as column name)`);
            }
            if (table.cols.some((c) => c.name === colName)) {
              problem(`column "${colName}" specified more than once`);
            }
            if (type && !Types.canon(type).ok) {
              problem(`type "${type}" does not exist`);
            }
            if (!type) {
              problem(`column "${colName}" has no type`);
            }
            table.cols.push({ name: colName, type: type });
          }
        }

        for (const fk of table.fks) {
          let refTable = findTable(fk.ref);
          if (fk.ref === table.name) {
            refTable = table;
          }
          if (!refTable) {
            problem(`relation "${fk.ref}" does not exist`);
            continue;
          }
          const targetCols = fk.refCols || refTable.pk;
          if (targetCols.length === 0) {
            problem(`there is no primary key for referenced table "${fk.ref}"`);
          } else {
            const matchesPk = refTable.pk.join() === targetCols.join();
            const matchesUnique = refTable.uniques.some((u) => u.join() === targetCols.join());
            if (!matchesPk && !matchesUnique) {
              problem(`there is no unique constraint matching given keys for referenced table "${fk.ref}"`);
            }
          }
          for (const c of fk.cols) {
            if (!table.cols.some((x) => x.name === c)) {
              problem(`column "${c}" referenced in foreign key constraint does not exist`);
            }
          }
        }
        for (const c of table.pk) {
          if (!table.cols.some((x) => x.name === c)) {
            problem(`column "${c}" named in key does not exist`);
          }
        }
        tables.push(table);
      } else if (upper.startsWith("ALTER TABLE ")) {
        const name = st.slice("ALTER TABLE ".length).split(" ")[0];
        const table = findTable(name);
        if (table) {
          table.fks.push(DDL.readForeignKey(st));
        } else {
          problems.push({ stmt: st, msg: `relation "${name}" does not exist` });
        }
      }
    }
    return { tables: tables, problems: problems, statements: statements };
  },
};

const Exec = {
  pg: null,
  failed: null,
  busy: false,
  version: null,
  PGLITE: "https://cdn.jsdelivr.net/npm/@electric-sql/pglite@0.2.17/dist/index.js",

  load: async (onStatus) => {
    if (Exec.pg) {
      return Exec.pg;
    }
    if (Exec.failed) {
      throw Exec.failed;
    }
    try {
      onStatus("Loading PostgreSQL engine (about 13 MB, first time only)…");
      const pglite = await import(Exec.PGLITE);

      const wasmResponse = await fetch("pglite/postgres.wasm");
      if (!wasmResponse.ok) {
        throw new Error("postgres.wasm " + wasmResponse.status);
      }
      const wasmBytes = await wasmResponse.arrayBuffer();

      const dataResponse = await fetch("pglite/postgres-data.b64.txt");
      if (!dataResponse.ok) {
        throw new Error("postgres data " + dataResponse.status);
      }
      const base64 = (await dataResponse.text()).trim();
      const binary = atob(base64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      const dataBundle = new Blob([bytes]);

      onStatus("Starting PostgreSQL…");
      const wasmModule = await WebAssembly.compile(wasmBytes);
      const pg = await pglite.PGlite.create({ wasmModule: wasmModule, fsBundle: dataBundle });
      const result = await pg.query("select version()");
      let version = "PostgreSQL";
      if (result.rows[0] && result.rows[0].version) {
        version = result.rows[0].version;
      }
      Exec.version = version.split(" on ")[0];
      Exec.pg = pg;
      return pg;
    } catch (error) {
      Exec.failed = error;
      throw error;
    }
  },

  run: async (sql, dialect, onStatus) => {
    while (Exec.busy) {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    Exec.busy = true;
    const start = U.now();
    let result;

    if (dialect === "postgres") {
      try {
        const pg = await Exec.load(onStatus);
        result = await Exec.runOnPostgres(pg, sql);
      } catch (error) {
        result = Exec.static(sql);
        result.fallbackReason = (error && error.message) || String(error);
      }
    } else {
      result = Exec.static(sql);
    }

    result.ms = U.now() - start;
    Exec.busy = false;
    return result;
  },

  runOnPostgres: async (pg, sql) => {
    const schemaName = "run_" + Math.random().toString(36).slice(2, 9);
    await pg.exec("CREATE SCHEMA " + schemaName + "; SET search_path TO " + schemaName + ";");

    const results = [];
    for (const statement of DDL.split(sql)) {
      try {
        await pg.exec(statement);
        results.push({ stmt: statement, ok: true });
      } catch (error) {
        results.push({ stmt: statement, ok: false, error: error.message || String(error) });
      }
    }

    let tables = 0;
    try {
      const count = await pg.query("select count(*)::int n from pg_tables where schemaname = $1", [schemaName]);
      tables = count.rows[0].n;
    } catch (error) {
      tables = 0;
    }
    await pg.exec("DROP SCHEMA " + schemaName + " CASCADE; SET search_path TO public;");

    const allOk = results.length > 0 && results.every((r) => r.ok);
    return { engine: Exec.version || "PostgreSQL (PGlite)", real: true, ok: allOk, results: results, tables: tables };
  },

  static: (sql) => {
    const parsed = DDL.parse(sql);
    const results = parsed.statements.map((st) => {
      const mine = parsed.problems.filter((p) => p.stmt === st);
      if (mine.length > 0) {
        return { stmt: st, ok: false, error: mine.map((p) => p.msg).join("; ") };
      }
      return { stmt: st, ok: true };
    });
    const allOk = results.length > 0 && results.every((r) => r.ok);
    return { engine: "Static checker (approximation)", real: false, ok: allOk, results: results, tables: parsed.tables.length };
  },
};

const Editor = {
  svg: null,
  view: { x: 0, y: 0, k: 1 },
  notation: "crows",
  showConf: true,
  mode: null,
  relFirst: null,
  drag: null,
  last: null,

  init: () => {
    Editor.svg = U.get("#erd");
    const svg = Editor.svg;
    svg.addEventListener("pointerdown", Editor.down);
    svg.addEventListener("pointermove", Editor.move);
    svg.addEventListener("pointerup", Editor.up);
    svg.addEventListener("pointercancel", Editor.up);
    svg.addEventListener("wheel", (event) => {
      event.preventDefault();
      const rect = svg.getBoundingClientRect();
      const factor = Math.exp(-event.deltaY * 0.0015);
      Editor.zoomAt(factor, event.clientX - rect.left, event.clientY - rect.top);
    }, { passive: false });

    U.get("#tb-notation").addEventListener("change", (event) => {
      Editor.notation = event.target.value;
      Editor.render();
    });
    U.get("#tb-conf").addEventListener("change", (event) => {
      Editor.showConf = event.target.checked;
      Editor.render();
    });
    U.get("#tb-fit").onclick = () => Editor.fit();
    U.get("#tb-layout").onclick = () => {
      if (!Store.schema) {
        return;
      }
      Store.commit((s) => Layout.auto(s, Editor.notation), "layout");
      Editor.fit();
    };
    U.get("#tb-undo").onclick = () => Store.undoOnce();
    U.get("#tb-redo").onclick = () => Store.redoOnce();
    U.get("#tb-add-ent").onclick = () => Editor.addEntity();
    U.get("#tb-add-rel").onclick = () => Editor.toggleRelMode();
    U.get("#tb-export").onclick = () => Editor.exportDialog();
    U.get("#tb-zoom-in").onclick = () => Editor.zoomBy(1.2);
    U.get("#tb-zoom-out").onclick = () => Editor.zoomBy(1 / 1.2);
    U.get("#tb-zoom-val").onclick = () => Editor.zoomBy(1 / Editor.view.k);
    document.addEventListener("keydown", Editor.onKey);

    const tip = U.get("#canvas-tip");
    tip.hidden = Boolean(U.loadSaved("tipDismissed", false));
    U.get("#canvas-tip-x").onclick = () => {
      tip.hidden = true;
      U.saveLocal("tipDismissed", true);
    };
    new ResizeObserver(() => Editor.applyView()).observe(U.get("#canvas-wrap"));
  },

  onKey: (event) => {
    const onWorkspace = U.get("#view-workspace").classList.contains("active");
    if (!onWorkspace || document.querySelector(".modal-bg")) {
      return;
    }
    const tag = document.activeElement ? document.activeElement.tagName : "";
    const typing = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
    const ctrl = event.ctrlKey || event.metaKey;
    const plain = !typing && !ctrl && !event.altKey;
    const key = event.key.toLowerCase();

    if (ctrl && key === "z" && !typing) {
      event.preventDefault();
      if (event.shiftKey) {
        Store.redoOnce();
      } else {
        Store.undoOnce();
      }
    } else if (ctrl && key === "y" && !typing) {
      event.preventDefault();
      Store.redoOnce();
    } else if ((event.key === "Delete" || event.key === "Backspace") && !typing && Store.sel) {
      event.preventDefault();
      Editor.deleteSel();
    } else if (event.key === "Escape") {
      if (Editor.mode) {
        Editor.setMode(null);
      } else if (Store.sel && !typing) {
        UI.select(null);
      }
    } else if (plain && key === "e") {
      event.preventDefault();
      Editor.addEntity();
    } else if (plain && key === "r" && Store.schema && Store.schema.entities.length > 0) {
      event.preventDefault();
      Editor.toggleRelMode();
    } else if (plain && key === "f") {
      event.preventDefault();
      Editor.fit();
    } else if (plain && (event.key === "+" || event.key === "=")) {
      event.preventDefault();
      Editor.zoomBy(1.2);
    } else if (plain && (event.key === "-" || event.key === "_")) {
      event.preventDefault();
      Editor.zoomBy(1 / 1.2);
    } else if (plain && event.key === "0") {
      event.preventDefault();
      Editor.zoomBy(1 / Editor.view.k);
    } else if (plain && Store.sel && Store.sel.kind === "entity" && event.key.startsWith("Arrow")) {
      event.preventDefault();
      const step = event.shiftKey ? 20 : 4;
      let dx = 0;
      let dy = 0;
      if (event.key === "ArrowLeft") dx = -step;
      if (event.key === "ArrowRight") dx = step;
      if (event.key === "ArrowUp") dy = -step;
      if (event.key === "ArrowDown") dy = step;
      const id = Store.sel.id;
      Store.commit((s) => {
        const entity = U.entity(s, id);
        if (entity) {
          entity.x = entity.x + dx;
          entity.y = entity.y + dy;
        }
      }, "move");
    }
  },

  toggleRelMode: () => {
    if (Editor.mode === "rel") {
      Editor.setMode(null);
    } else {
      Editor.setMode("rel");
    }
  },

  setMode: (mode) => {
    Editor.mode = mode;
    Editor.relFirst = null;
    const hint = U.get("#mode-hint");
    hint.hidden = !mode;
    if (mode === "rel") {
      hint.textContent = "Click the first entity, then the second. Esc to cancel.";
    } else {
      hint.textContent = "";
    }
    U.get("#tb-add-rel").classList.toggle("primary", mode === "rel");
  },

  point: (event) => {
    const rect = Editor.svg.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left - Editor.view.x) / Editor.view.k,
      y: (event.clientY - rect.top - Editor.view.y) / Editor.view.k,
      sx: event.clientX,
      sy: event.clientY,
    };
  },

  down: (event) => {
    if (!Store.schema) {
      return;
    }
    const entityGroup = event.target.closest("[data-eid]");
    const relGroup = event.target.closest("[data-rid]");
    const p = Editor.point(event);
    Editor.svg.setPointerCapture(event.pointerId);

    if (entityGroup) {
      const entity = Store.ent(entityGroup.dataset.eid);
      if (Editor.mode === "rel") {
        Editor.relClick(entity);
        return;
      }
      Editor.drag = { kind: "ent", ent: entity, dx: p.x - entity.x, dy: p.y - entity.y, sx: p.sx, sy: p.sy, moved: false, before: JSON.stringify(Store.schema) };
    } else if (relGroup) {
      Editor.drag = { kind: "click", rid: relGroup.dataset.rid, sx: p.sx, sy: p.sy };
    } else {
      Editor.drag = { kind: "pan", x0: Editor.view.x, y0: Editor.view.y, sx: p.sx, sy: p.sy, moved: false };
      Editor.svg.classList.add("panning");
    }
  },

  move: (event) => {
    const d = Editor.drag;
    if (!d) {
      return;
    }
    const p = Editor.point(event);
    if (Math.hypot(p.sx - d.sx, p.sy - d.sy) > 3) {
      d.moved = true;
    }
    if (d.kind === "ent" && d.moved) {
      d.ent.x = Math.round(p.x - d.dx);
      d.ent.y = Math.round(p.y - d.dy);
      Editor.render();
    }
    if (d.kind === "pan") {
      Editor.view.x = d.x0 + (p.sx - d.sx);
      Editor.view.y = d.y0 + (p.sy - d.sy);
      Editor.applyView();
    }
  },

  up: () => {
    const d = Editor.drag;
    Editor.drag = null;
    Editor.svg.classList.remove("panning");
    if (!d) {
      return;
    }
    if (d.kind === "ent") {
      if (d.moved) {
        Store.undo.push(d.before);
        Store.redo = [];
        Store.emit("move");
      } else {
        UI.select({ kind: "entity", id: d.ent.id });
      }
    } else if (d.kind === "click") {
      UI.select({ kind: "rel", id: d.rid });
    } else if (d.kind === "pan" && !d.moved) {
      UI.select(null);
    }
  },

  relClick: (entity) => {
    if (!Editor.relFirst) {
      Editor.relFirst = entity;
      U.get("#mode-hint").textContent = `From ${entity.name} — now click the second entity.`;
      return;
    }
    const first = Editor.relFirst;
    const id = U.uid("r");
    Store.commit((s) => {
      s.relationships.push({ id: id, a: first.id, b: entity.id, endA: "1..1", endB: "0..N", label: "", confidence: 1, reviewed: "corrected", ack: [] });
    }, "add-rel");
    Editor.setMode(null);
    UI.select({ kind: "rel", id: id });
  },

  addEntity: () => {
    if (!Store.schema) {
      Store.load(Store.empty("Hand-drawn schema", "manual"));
    }
    const rect = Editor.svg.getBoundingClientRect();
    const x = Math.round((rect.width / 2 - Editor.view.x) / Editor.view.k - 75);
    const y = Math.round((rect.height / 2 - Editor.view.y) / Editor.view.k - 40);
    const id = U.uid("e");
    const n = Store.schema.entities.length + 1;
    Store.commit((s) => {
      s.entities.push({
        id: id, name: "Entity" + n, kind: "regular", x: x, y: y, confidence: 1, reviewed: "corrected", ack: [],
        attributes: [{ id: U.uid("a"), name: "entity" + n + "_id", type: "INT", pk: true, fk: null, confidence: 1, reviewed: "corrected", ack: [] }],
      });
    }, "add-ent");
    UI.select({ kind: "entity", id: id });
    UI.rightTab("insp");
    setTimeout(() => {
      const input = U.get("#in-ent-name");
      if (input) {
        input.focus();
        input.select();
      }
    }, 30);
  },

  zoomAt: (factor, mx, my) => {
    const newK = U.clamp(Editor.view.k * factor, 0.2, 3);
    Editor.view.x = mx - (mx - Editor.view.x) * (newK / Editor.view.k);
    Editor.view.y = my - (my - Editor.view.y) * (newK / Editor.view.k);
    Editor.view.k = newK;
    Editor.applyView();
  },

  zoomBy: (factor) => {
    const rect = Editor.svg.getBoundingClientRect();
    Editor.zoomAt(factor, rect.width / 2, rect.height / 2);
  },

  deleteSel: () => {
    const sel = Store.sel;
    if (!sel) {
      return;
    }
    let what = "relationship";
    if (sel.kind === "entity") {
      const entity = Store.ent(sel.id);
      what = `entity “${entity ? entity.name : ""}”`;
    }
    setTimeout(() => U.toast("Deleted " + what, 5000, { label: "Undo", fn: () => Store.undoOnce() }), 0);

    if (sel.kind === "entity") {
      Store.commit((s) => {
        s.entities = s.entities.filter((e) => e.id !== sel.id);
        s.relationships = s.relationships.filter((r) => r.a !== sel.id && r.b !== sel.id);
        for (const e of s.entities) {
          for (const a of e.attributes) {
            if (a.fk && a.fk.entity === sel.id) {
              a.fk = { entity: null, attr: null, text: "" };
            }
          }
        }
      }, "delete");
    } else {
      Store.commit((s) => {
        s.relationships = s.relationships.filter((r) => r.id !== sel.id);
      }, "delete");
    }
    UI.select(null);
  },

  render: () => {
    const hasEntities = Boolean(Store.schema) && Store.schema.entities.length > 0;
    U.get("#empty-canvas").hidden = hasEntities;
    if (!Store.schema) {
      Editor.svg.innerHTML = "";
      return;
    }
    const drawing = Render.draw(Store.schema, {
      notation: Editor.notation,
      theme: "ui",
      showConf: Editor.showConf,
      sel: Store.sel,
      status: Store.statusOf,
      threshold: Store.threshold,
    });
    Editor.last = drawing;
    Editor.svg.innerHTML = `<g id="vp">${drawing.markup}</g>`;
    Editor.applyView();
  },

  applyView: () => {
    const group = U.get("#vp");
    if (group) {
      group.setAttribute("transform", `translate(${Editor.view.x},${Editor.view.y}) scale(${Editor.view.k})`);
    }
    const zoomLabel = U.get("#tb-zoom-val");
    if (zoomLabel) {
      zoomLabel.textContent = Math.round(Editor.view.k * 100) + "%";
    }
  },

  fit: () => {
    if (!Editor.last) {
      Editor.render();
    }
    if (!Editor.last) {
      return;
    }
    const b = Editor.last.bounds;
    const rect = Editor.svg.getBoundingClientRect();
    if (!rect.width || !rect.height) {
      return;
    }
    const topSpace = 56;
    const usableHeight = rect.height - topSpace - 36;
    const k = U.clamp(Math.min(rect.width / b.w, usableHeight / b.h), 0.25, 1.3);
    Editor.view = {
      k: k,
      x: (rect.width - b.w * k) / 2 - b.x * k,
      y: topSpace + (usableHeight - b.h * k) / 2 - b.y * k,
    };
    Editor.applyView();
  },

  exportDialog: () => {
    if (!Store.schema || Store.schema.entities.length === 0) {
      U.toast("Nothing to export yet");
      return;
    }
    const ready = Store.ready();
    let warning = "";
    if (!ready) {
      warning = `<div class="note flag">${Store.open().length} flagged item(s) are still open. Exports are marked DRAFT until review is finished.</div>`;
    }
    U.modal(`<h3>Export the ERD</h3>
      ${warning}
      <div class="row"><label class="field" style="width:auto"><span>Notation</span><select id="ex-not"><option value="crows">Crow's Foot</option><option value="chen">Chen</option><option value="uml">UML</option></select></label></div>
      <div class="row">
        <button class="btn" id="ex-png">Image (.png)</button>
        <button class="btn" id="ex-svg">Vector (.svg)</button>
        <button class="btn" id="ex-json">Editable schema (.json)</button>
      </div>
      <p class="small muted">The .json file stores the confirmed schema with entity positions.</p>
      <div class="row"><button class="btn ghost" data-close>Close</button></div>`);

    U.get("#ex-not").value = Editor.notation;
    let fileName = Names.snake(Store.schema.meta.name || "erd");
    if (!ready) {
      fileName = fileName + "_DRAFT";
    }
    U.get("#ex-png").onclick = async () => {
      const picture = await Render.raster(Store.schema, U.get("#ex-not").value, 2, 0, 0);
      U.save(fileName + ".png", picture.blob);
    };
    U.get("#ex-svg").onclick = () => {
      U.save(fileName + ".svg", Render.svgDoc(Store.schema, U.get("#ex-not").value).svg);
    };
    U.get("#ex-json").onclick = () => {
      U.save(fileName + ".json", JSON.stringify(Portable.fromInternal(Store.schema), null, 2));
    };
  },
};

const UI = {
  sampleBlobs: {},
  views: ["workspace", "sql"],
  current: null,
  fitted: false,
  lastExec: null,

  select: (sel) => {
    Store.sel = sel;
    Editor.render();
    UI.renderReview();
    UI.renderInspector();
    if (sel) {
      UI.rightTab("insp");
    }
  },

  rightTab: (which) => {
    const review = which === "review";
    U.get("#tab-review").setAttribute("aria-selected", review);
    U.get("#tab-insp").setAttribute("aria-selected", !review);
    U.get("#tb-review").hidden = !review;
    U.get("#tb-insp").hidden = review;
    U.get("#tab-review").tabIndex = review ? 0 : -1;
    U.get("#tab-insp").tabIndex = review ? -1 : 0;
  },

  helpDialog: () => {
    U.modal(`<div class="modal-head"><h3>Quick start</h3><button class="btn sm ghost icon" data-close aria-label="Close">${U.icon("x")}</button></div>
      <ol class="stack" style="padding-left:20px;margin:0;gap:6px">
        <li><b>Add an image.</b> Drop, paste (<kbd>Ctrl</kbd> <kbd>V</kbd>) or choose an ERD image, or pick a sample.</li>
        <li><b>Reconstruct.</b> Press <b>Reconstruct schema</b> to read entities, attributes and relationships.</li>
        <li><b>Review.</b> Work through the <b>Review</b> tab: fix errors, confirm warnings, or edit items in the Inspector.</li>
        <li><b>Use the output.</b> When the queue is empty, open <b>SQL</b> or export the ERD.</li>
      </ol>
      <h4>Keyboard shortcuts (Workspace)</h4>
      <dl class="shortcuts">
        <dt><kbd>E</kbd></dt><dd>Add entity</dd>
        <dt><kbd>R</kbd></dt><dd>Add relationship (click two entities)</dd>
        <dt><kbd>Ctrl</kbd> <kbd>Z</kbd> / <kbd>Ctrl</kbd> <kbd>Y</kbd></dt><dd>Undo / redo</dd>
        <dt><kbd>Delete</kbd></dt><dd>Delete selected element</dd>
        <dt><kbd>←</kbd> <kbd>↑</kbd> <kbd>→</kbd> <kbd>↓</kbd></dt><dd>Nudge selected entity (hold <kbd>Shift</kbd> for larger steps)</dd>
        <dt><kbd>+</kbd> / <kbd>−</kbd> / <kbd>0</kbd></dt><dd>Zoom in / out / reset to 100%</dd>
        <dt><kbd>F</kbd></dt><dd>Fit diagram to view</dd>
        <dt><kbd>Esc</kbd></dt><dd>Cancel relationship mode, or clear selection</dd>
        <dt><kbd>?</kbd></dt><dd>Show this help</dd>
      </dl>
      <p class="small muted">Your work is saved automatically in this browser.</p>`);
  },

  log: (lines) => {
    let html = "";
    for (const line of lines) {
      html += `<div><span>${U.esc(line[0])}</span><span class="t">${U.esc(line[1] || "")}</span></div>`;
    }
    U.get("#log").innerHTML = html;
  },

  renderPipeline: () => {
    const s = Store.schema;
    const open = Store.open();
    const hasImage = Boolean(Store.image);
    const hasRec = Boolean(Store.rec);
    const errors = Store.issues.filter((i) => i.sev === "error").length;
    const warnings = Store.issues.filter((i) => i.sev === "warning" && !Store.acked(i)).length;

    let imageName = "upload";
    if (hasImage) {
      imageName = Store.image.name;
      if (imageName.length > 22) {
        imageName = imageName.slice(0, 20) + "…";
      }
    }

    const steps = [];
    steps.push(["Image", hasImage ? "done" : "active", imageName]);

    if (hasRec) {
      const links = s ? s.relationships.length : 0;
      steps.push(["Recognition", "done", Store.rec.engineLabel]);
      steps.push(["Reconstruction", "done", links + " links"]);
    } else {
      steps.push(["Recognition", hasImage ? "active" : "", ""]);
      steps.push(["Reconstruction", "", ""]);
    }

    if (s) {
      steps.push(["Schema", s.entities.length > 0 ? "done" : "", s.entities.length + " entities"]);
      steps.push(["Validation", "done", errors + " errors · " + warnings + " warnings"]);
      if (open.length > 0) {
        steps.push(["Review", "blocked", open.length + " open"]);
      } else {
        steps.push(["Review", "done", "complete"]);
      }
    } else {
      steps.push(["Schema", "", ""]);
      steps.push(["Validation", "", ""]);
      steps.push(["Review", "", ""]);
    }

    if (Store.ready()) {
      steps.push(["ERD + SQL", "done", "unlocked"]);
    } else {
      steps.push(["ERD + SQL", "", "locked"]);
    }

    let html = "";
    for (let i = 0; i < steps.length; i++) {
      const step = steps[i];
      const dot = step[1] === "done" ? U.icon("check", 12) : i + 1;
      const detail = step[2] ? ` <span class="muted">${U.esc(step[2])}</span>` : "";
      html += `<div class="step ${step[1]}"><span class="dot">${dot}</span><span><b>${step[0]}</b>${detail}</span></div>`;
    }
    U.get("#pipeline").innerHTML = html;
  },

  issueName: (issue) => {
    if (issue.kind === "rel") {
      const r = Store.rel(issue.rid);
      if (!r) {
        return "? — ?";
      }
      const a = Store.ent(r.a);
      const b = Store.ent(r.b);
      const aName = a ? a.name : (r.aText || "?");
      const bName = b ? b.name : (r.bText || "?");
      return aName + " — " + bName + (r.label ? " · " + r.label : "");
    }
    const e = Store.ent(issue.eid);
    if (!e) {
      return "";
    }
    if (issue.kind === "attr") {
      const a = e.attributes.find((x) => x.id === issue.aid);
      return e.name + "." + (a ? a.name : "?");
    }
    return e.name;
  },

  renderReview: () => {
    const box = U.get("#tb-review");
    const s = Store.schema;
    const open = Store.open();
    const counter = U.get("#q-count");
    counter.textContent = open.length;
    if (open.length === 0) {
      counter.className = "chip ok";
    } else if (open.some((i) => i.sev === "error")) {
      counter.className = "chip error";
    } else {
      counter.className = "chip flag";
    }

    if (!s) {
      box.innerHTML = `<div class="queue-empty"><p>The review queue lists every element the validator flags after recognition.</p></div>`;
      return;
    }

    const errors = open.filter((i) => i.sev === "error");
    const warnings = open.filter((i) => i.sev === "warning");
    const confirmed = Store.issues.filter((i) => i.sev === "warning" && Store.acked(i));
    const notes = Store.issues.filter((i) => i.sev === "info");
    const startCount = Store.initialOpen || open.length || 1;
    let progress = 0;
    if (s.entities.length > 0) {
      progress = U.clamp(1 - open.length / startCount, 0, 1);
    }

    const item = (issue, done) => {
      let selected = "";
      if (Store.sel && (Store.sel.id === issue.eid || Store.sel.id === issue.rid)) {
        selected = "sel";
      }
      let iconName = issue.sev;
      let tip = "Note";
      if (done) {
        iconName = "check";
        tip = "Confirmed";
      } else if (issue.sev === "error") {
        tip = "Error";
      } else if (issue.sev === "warning") {
        tip = "Needs review";
      }

      let actions = "";
      if (!done) {
        if (issue.fix) {
          actions += `<button class="btn sm ${issue.sev === "error" ? "primary" : ""}" data-act="fix">${U.esc(issue.fix.label)}</button>`;
        }
        if (issue.sev === "warning") {
          actions += `<button class="btn sm" data-act="confirm" title="The element is correct as recognised">Correct as is</button>`;
        }
        const lowConfRel = issue.kind === "rel" && issue.code === "LOW_CONF";
        actions += `<button class="btn link" data-act="show">${lowConfRel ? "Show / edit" : "Edit"}</button>`;
        if (lowConfRel) {
          actions += `<button class="btn link danger" data-act="delrel" title="Remove a connector that is not in the image">Not in image</button>`;
        }
        actions = `<div class="issue-acts">${actions}</div>`;
      }

      return `<div class="issue sev-${done ? "done" : issue.sev} ${selected}" data-iss="${U.esc(issue.id)}">
        <span class="issue-ico" title="${tip}">${U.icon(iconName)}</span>
        <div class="issue-main">
          <div class="issue-top"><code class="issue-el">${U.esc(UI.issueName(issue) || "?")}</code><span class="issue-rule">${U.esc(issue.title)}</span></div>
          <p>${U.esc(issue.msg)}</p>
          ${actions}
        </div>
      </div>`;
    };

    const group = (label, list, severity) => {
      if (list.length === 0) {
        return "";
      }
      let html = `<div class="q-group sev-${severity}"><span>${label}</span><span class="tnum">${list.length}</span></div>`;
      for (const issue of list) {
        html += item(issue, false);
      }
      return html;
    };

    let html = `
      <div class="q-head">
        <div class="row" style="justify-content:space-between"><b>${open.length > 0 ? open.length + " item" + (open.length > 1 ? "s" : "") + " to review" : "Review complete"}</b><span class="small muted tnum">${errors.length} errors · ${warnings.length} warnings</span></div>
        <div class="meter" aria-label="Review progress"><div style="width:${Math.round(progress * 100)}%"></div></div>
        <label class="range-row small"><span>Flag elements below <b class="tnum" id="thr-val">${Math.round(Store.threshold * 100)}%</b> confidence</span><input type="range" id="thr" min="0.3" max="0.99" step="0.01" value="${Store.threshold}" aria-label="Confidence threshold"></label>
      </div>`;
    if (open.length === 0) {
      html += `<div class="queue-empty"><svg width="34" height="34" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="none" stroke="var(--ok)" stroke-width="1.8"/><path d="M7 12.5l3.2 3.2L17 9" fill="none" stroke="var(--ok)" stroke-width="2"/></svg><p>No flagged elements remain. The ERD and the SQL are generated from this confirmed schema.</p><div class="row"><button class="btn primary" data-go="sql">Open SQL</button></div></div>`;
    }
    html += group("Errors", errors, "error");
    html += group("Needs review", warnings, "warning");
    if (confirmed.length > 0) {
      html += `<details class="q-more"><summary>Confirmed by you <span class="tnum">${confirmed.length}</span></summary>${confirmed.map((i) => item(i, true)).join("")}</details>`;
    }
    if (notes.length > 0) {
      html += `<details class="q-more"><summary>Notes, do not block output <span class="tnum">${notes.length}</span></summary>${notes.map((i) => item(i, false)).join("")}</details>`;
    }
    box.innerHTML = html;

    U.get("#thr").oninput = (event) => {
      U.get("#thr-val").textContent = Math.round(event.target.value * 100) + "%";
    };
    U.get("#thr").onchange = (event) => {
      Store.threshold = Number(event.target.value);
      Store.emit("threshold");
    };
    box.onclick = (event) => {
      const goButton = event.target.closest("[data-go]");
      if (goButton) {
        UI.show(goButton.dataset.go);
        return;
      }
      const button = event.target.closest("[data-act]");
      if (!button) {
        return;
      }
      const issueId = button.closest("[data-iss]").dataset.iss;
      const issue = Store.issues.find((x) => x.id === issueId);
      if (!issue) {
        return;
      }
      const action = button.dataset.act;
      if (action === "fix") {
        Store.applyFix(issue);
      } else if (action === "confirm") {
        Store.confirm(issue);
      } else if (action === "delrel") {
        Store.commit((schema) => {
          schema.relationships = schema.relationships.filter((r) => r.id !== issue.rid);
        }, "delete");
      } else if (action === "show") {
        if (issue.kind === "rel") {
          UI.select({ kind: "rel", id: issue.rid });
        } else {
          UI.select({ kind: "entity", id: issue.eid });
        }
      }
    };
  },

  statusChip: (status) => {
    const names = { error: "Error", flagged: "Needs review", unreviewed: "Unreviewed", corrected: "Edited", confirmed: "Verified" };
    let css = "ok";
    let icon = U.icon("check", 14);
    if (status === "error") {
      css = "error";
      icon = U.icon("error", 14);
    } else if (status === "flagged") {
      css = "flag";
      icon = U.icon("warning", 14);
    } else if (status === "unreviewed") {
      css = "";
      icon = "";
    }
    return `<span class="status ${css}">${icon}${names[status] || status}</span>`;
  },

  issueNotes: (list) => {
    let html = "";
    for (const issue of list) {
      if (issue.sev === "info") {
        continue;
      }
      let css = "flag";
      let icon = "warning";
      if (issue.sev === "error") {
        css = "error";
        icon = "error";
      } else if (Store.acked(issue)) {
        css = "ok";
        icon = "check";
      }
      let fixButton = "";
      if (issue.fix && !Store.acked(issue)) {
        fixButton = `<div style="margin-top:6px"><button class="btn sm" data-fix="${U.esc(issue.id)}">${U.esc(issue.fix.label)}</button></div>`;
      }
      html += `<div class="note ${css}">${U.icon(icon)}<div>${U.esc(issue.msg)}${fixButton}</div></div>`;
    }
    return html;
  },

  entityOptions: (current, allowNone) => {
    let html = "";
    if (allowNone) {
      html += `<option value="">— none —</option>`;
    }
    for (const e of Store.schema.entities) {
      html += `<option value="${e.id}" ${e.id === current ? "selected" : ""}>${U.esc(e.name)}</option>`;
    }
    return html;
  },

  markVerified: (target, codes) => {
    if (!target.reviewed) {
      target.reviewed = "confirmed";
    }
    if (!target.ack) {
      target.ack = [];
    }
    for (const code of codes) {
      U.addUnique(target.ack, code);
    }
  },

  renderInspector: () => {
    const box = U.get("#tb-insp");
    const s = Store.schema;
    let focusedId = null;
    if (document.activeElement && box.contains(document.activeElement)) {
      focusedId = document.activeElement.id;
    }
    if (!s) {
      box.innerHTML = `<div class="insp"><p class="muted">Select an entity or a relationship on the diagram to edit it.</p></div>`;
      return;
    }

    const sel = Store.sel;
    if (!sel) {
      UI.renderOverview(box, s);
    } else if (sel.kind === "entity") {
      const e = Store.ent(sel.id);
      if (!e) {
        Store.sel = null;
        UI.renderInspector();
        return;
      }
      UI.renderEntity(box, e);
    } else {
      const r = Store.rel(sel.id);
      if (!r) {
        Store.sel = null;
        UI.renderInspector();
        return;
      }
      UI.renderRelationship(box, r);
    }

    U.getAll("[data-pick]", box).forEach((button) => {
      button.onclick = () => UI.select({ kind: "entity", id: button.dataset.pick });
    });
    U.getAll("[data-fix]", box).forEach((button) => {
      button.onclick = () => {
        const issue = Store.issues.find((x) => x.id === button.dataset.fix);
        if (issue) {
          Store.applyFix(issue);
        }
      };
    });
    if (focusedId) {
      const input = document.getElementById(focusedId);
      if (input) {
        input.focus();
      }
    }
  },

  renderOverview: (box, s) => {
    let attributeCount = 0;
    for (const e of s.entities) {
      attributeCount = attributeCount + e.attributes.length;
    }
    let list = "";
    for (const e of s.entities) {
      list += `<button class="btn sm ghost" style="justify-content:space-between" data-pick="${e.id}"><span>${U.esc(e.name)}</span>${UI.statusChip(Store.statusOf("entity", e.id))}</button>`;
    }
    if (!list) {
      list = `<p class="muted small">None yet. Use “+ Entity”.</p>`;
    }
    const source = Store.rec ? Store.rec.engineLabel : s.meta.source;

    box.innerHTML = `<div class="insp">
      <label class="field"><span>Schema name</span><input type="text" id="in-schema-name" value="${U.esc(s.meta.name)}"></label>
      <dl class="kv"><dt>Entities</dt><dd class="tnum">${s.entities.length}</dd><dt>Attributes</dt><dd class="tnum">${attributeCount}</dd><dt>Relationships</dt><dd class="tnum">${s.relationships.length}</dd><dt>Source</dt><dd>${U.esc(source)}</dd></dl>
      <h4>Entities</h4>
      <div class="stack" style="gap:4px">${list}</div>
      <p class="small muted">Tip: drag entities to arrange them, scroll to zoom, drag the background to pan. Delete removes the selected element.</p></div>`;

    U.get("#in-schema-name").onchange = (event) => {
      Store.commit((schema) => {
        schema.meta.name = event.target.value.trim() || "Untitled schema";
      });
    };
  },

  renderEntity: (box, e) => {
    let rows = "";
    for (const a of e.attributes) {
      const status = Store.statusOf("attr", a.id, e.id);
      let unknown = "";
      if (a.fk && !a.fk.entity) {
        unknown = `<option value="__unknown" selected>? unknown</option>`;
      }
      rows += `<tr class="st-${status}" data-aid="${a.id}">
        <td><input type="text" id="in-a-name-${a.id}" data-f="name" value="${U.esc(a.name)}" title="Confidence ${U.pct(a.confidence)}" aria-label="Attribute name"></td>
        <td><input type="text" id="in-a-type-${a.id}" data-f="type" value="${U.esc(a.type)}" list="type-list" aria-label="Data type of ${U.esc(a.name)}" placeholder="${U.esc(Types.show(Types.infer(a.name)))}"></td>
        <td class="c"><input type="checkbox" id="in-a-pk-${a.id}" data-f="pk" ${a.pk ? "checked" : ""} aria-label="Primary key"></td>
        <td><select id="in-a-fk-${a.id}" data-f="fk" aria-label="${U.esc(a.name)} references">${UI.entityOptions(a.fk ? a.fk.entity : undefined, true)}${unknown}</select></td>
        <td><button class="btn sm ghost danger icon" data-del="${a.id}" aria-label="Remove attribute ${U.esc(a.name)}" title="Remove attribute">${U.icon("x", 14)}</button></td></tr>`;
    }

    box.innerHTML = `<div class="insp">
      <div class="row" style="justify-content:space-between"><h3>Entity</h3>${UI.statusChip(Store.statusOf("entity", e.id))}</div>
      <label class="field"><span>Name</span><input type="text" id="in-ent-name" value="${U.esc(e.name)}"></label>
      <div class="row">
        <label class="field" style="flex:1"><span>Type</span><select id="in-ent-kind"><option value="regular">Regular</option><option value="weak" ${e.kind === "weak" ? "selected" : ""}>Weak</option></select></label>
        <div class="field"><span>Recognition confidence</span><b class="tnum">${U.pct(e.confidence)}</b></div>
      </div>
      ${UI.issueNotes(Store.issues.filter((i) => i.kind === "entity" && i.eid === e.id))}
      <h4>Attributes</h4>
      <div class="scroll-x"><table class="attr-table"><colgroup><col><col class="c-type"><col class="c-pk"><col class="c-fk"><col class="c-del"></colgroup><thead><tr><th>Name</th><th>Type</th><th class="c" title="Primary key">PK</th><th title="Foreign key: the entity this attribute references">References</th><th><span hidden>Remove</span></th></tr></thead><tbody>
      ${rows}
      </tbody></table></div>
      ${UI.issueNotes(Store.issues.filter((i) => i.kind === "attr" && i.eid === e.id))}
      <div class="row"><button class="btn sm" id="in-add-attr">+ Attribute</button></div>
      <div class="row" style="justify-content:space-between;border-top:1px solid var(--line);padding-top:12px">
        <button class="btn sm" id="in-verify" title="Mark this entity and its attributes as checked against the image">Mark verified</button>
        <button class="btn sm danger" id="in-del-ent">Delete entity</button>
      </div>
      <button class="btn sm ghost" id="in-back">← All entities</button></div>`;

    const editEntity = (change) => {
      Store.commit((schema) => {
        const entity = U.entity(schema, e.id);
        change(entity);
        entity.reviewed = "corrected";
      });
    };

    U.get("#in-ent-name").onchange = (event) => editEntity((entity) => {
      entity.name = event.target.value.trim();
    });
    U.get("#in-ent-kind").onchange = (event) => editEntity((entity) => {
      entity.kind = event.target.value;
    });

    U.getAll("tr[data-aid]", box).forEach((row) => {
      const attrId = row.dataset.aid;
      row.addEventListener("change", (event) => {
        const field = event.target.dataset.f;
        if (!field) {
          return;
        }
        Store.commit((schema) => {
          const a = U.attr(schema, e.id, attrId);
          if (!a) {
            return;
          }
          if (field === "name") a.name = event.target.value.trim();
          if (field === "type") a.type = event.target.value.trim();
          if (field === "pk") a.pk = event.target.checked;
          if (field === "fk") {
            const target = U.entity(schema, event.target.value);
            if (target) {
              const pk = target.attributes.find((x) => x.pk);
              a.fk = { entity: target.id, attr: pk ? pk.id : null };
            } else {
              a.fk = null;
            }
          }
          a.reviewed = "corrected";
        });
      });
    });

    U.getAll("[data-del]", box).forEach((button) => {
      button.onclick = () => editEntity((entity) => {
        entity.attributes = entity.attributes.filter((a) => a.id !== button.dataset.del);
      });
    });

    U.get("#in-add-attr").onclick = () => {
      const id = U.uid("a");
      editEntity((entity) => {
        entity.attributes.push({ id: id, name: "new_attribute", type: "", pk: false, fk: null, confidence: 1, reviewed: "corrected", ack: [] });
      });
      setTimeout(() => {
        const input = U.get("#in-a-name-" + id);
        if (input) {
          input.focus();
          input.select();
        }
      }, 30);
    };
    U.get("#in-del-ent").onclick = () => Editor.deleteSel();
    U.get("#in-back").onclick = () => UI.select(null);
    U.get("#in-verify").onclick = () => {
      const warningCodes = (id) => {
        return Store.issues.filter((i) => i.sev === "warning" && (i.aid === id || (i.kind === "entity" && i.eid === id))).map((i) => i.code);
      };
      Store.commit((schema) => {
        const entity = U.entity(schema, e.id);
        UI.markVerified(entity, warningCodes(entity.id));
        for (const a of entity.attributes) {
          UI.markVerified(a, warningCodes(a.id));
        }
      }, "verify");
    };
  },

  renderRelationship: (box, r) => {
    const A = Store.ent(r.a);
    const B = Store.ent(r.b);
    const endSelect = (id, value) => {
      let html = `<select id="${id}"><option value="" ${!value ? "selected" : ""}>? missing</option>`;
      for (const end of Card.ENDS) {
        html += `<option value="${end}" ${end === value ? "selected" : ""}>${end} · ${Card.label[end]}</option>`;
      }
      return html + "</select>";
    };

    let reading = "Set both entities and both ends.";
    if (A && B && Card.kind(r)) {
      reading = `Reads as: each ${U.esc(B.name)} has <b>${Card.label[r.endA]}</b> ${U.esc(A.name)}; each ${U.esc(A.name)} has <b>${Card.label[r.endB]}</b> ${U.esc(B.name)} (${Card.kind(r)}).`;
    }
    let symbols = "";
    if (Store.rec && Store.rec.raw) {
      symbols = `<dt>Symbols read</dt><dd class="mono">${U.esc(UI.symbolsFor(r))}</dd>`;
    }

    box.innerHTML = `<div class="insp">
      <div class="row" style="justify-content:space-between"><h3>Relationship</h3>${UI.statusChip(Store.statusOf("rel", r.id))}</div>
      <label class="field"><span>Label</span><input type="text" id="in-r-label" value="${U.esc(r.label)}" placeholder="e.g. places"></label>
      <div class="stack" style="gap:6px">
        <label class="field"><span>Entity A</span><select id="in-r-a">${UI.entityOptions(r.a, !A)}</select></label>
        <label class="field"><span>How many A for one B (symbol at A)</span>${endSelect("in-r-ea", r.endA)}</label>
        <label class="field"><span>Entity B</span><select id="in-r-b">${UI.entityOptions(r.b, !B)}</select></label>
        <label class="field"><span>How many B for one A (symbol at B)</span>${endSelect("in-r-eb", r.endB)}</label>
      </div>
      <p class="small muted">${reading}</p>
      <dl class="kv"><dt>Recognition confidence</dt><dd class="tnum">${U.pct(r.confidence)}</dd>${symbols}</dl>
      ${UI.issueNotes(Store.issues.filter((i) => i.rid === r.id))}
      <div class="row" style="justify-content:space-between;border-top:1px solid var(--line);padding-top:12px">
        <div class="row"><button class="btn sm" id="in-r-swap">Swap ends</button><button class="btn sm" id="in-verify">Mark verified</button></div>
        <button class="btn sm danger" id="in-del-rel">Delete</button>
      </div>
      <button class="btn sm ghost" id="in-back">← All entities</button></div>`;

    const editRel = (change) => {
      Store.commit((schema) => {
        const rel = U.rel(schema, r.id);
        change(rel);
        rel.reviewed = "corrected";
      });
    };

    U.get("#in-r-label").onchange = (event) => editRel((rel) => {
      rel.label = event.target.value.trim();
    });
    U.get("#in-r-a").onchange = (event) => editRel((rel) => {
      rel.a = event.target.value || null;
    });
    U.get("#in-r-b").onchange = (event) => editRel((rel) => {
      rel.b = event.target.value || null;
    });
    U.get("#in-r-ea").onchange = (event) => editRel((rel) => {
      rel.endA = event.target.value || null;
    });
    U.get("#in-r-eb").onchange = (event) => editRel((rel) => {
      rel.endB = event.target.value || null;
    });
    U.get("#in-r-swap").onclick = () => editRel((rel) => {
      const oldA = rel.endA;
      rel.endA = rel.endB;
      rel.endB = oldA;
    });
    U.get("#in-del-rel").onclick = () => Editor.deleteSel();
    U.get("#in-back").onclick = () => UI.select(null);
    U.get("#in-verify").onclick = () => {
      const codes = Store.issues.filter((i) => i.rid === r.id && i.sev === "warning").map((i) => i.code);
      Store.commit((schema) => {
        UI.markVerified(U.rel(schema, r.id), codes);
      }, "verify");
    };
  },

  symbolsFor: (r) => {
    if (!Store.rec || !Store.rec.raw) {
      return "";
    }
    let aName = r.aText;
    if (!aName) {
      const a = Store.ent(r.a);
      aName = a ? a.name : "";
    }
    const connector = Store.rec.raw.connectors.find((c) => Names.norm(c.label) === Names.norm(r.label) && Names.sim(c.end1_entity, aName) > 0.5);
    if (!connector) {
      return "—";
    }
    return `"${connector.end1_symbol || "∅"}" … "${connector.end2_symbol || "∅"}"`;
  },

  initSources: async () => {
    const box = U.get("#samples");
    let html = "";
    for (const s of Samples) {
      html += `<button class="sample" data-sample="${s.id}" aria-pressed="false"><img alt="" data-thumb="${s.id}"><div><b>${U.esc(s.title)}</b><span>${U.esc(s.note)}</span></div></button>`;
    }
    box.innerHTML = html;

    for (const s of Samples) {
      try {
        const gold = Portable.toInternal(s.gold, "gold");
        const picture = await Render.raster(gold, s.notation, 1.5, s.degrade.rot, s.degrade.blur);
        UI.sampleBlobs[s.id] = picture.blob;
        U.get(`[data-thumb="${s.id}"]`).src = URL.createObjectURL(picture.blob);
      } catch (error) {
        console.warn("sample render failed", error);
      }
    }

    box.onclick = (event) => {
      const button = event.target.closest("[data-sample]");
      if (button) {
        UI.pickSample(button.dataset.sample);
      }
    };

    const drop = U.get("#drop");
    const fileInput = U.get("#file-in");
    drop.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        fileInput.click();
      }
    });
    fileInput.onchange = () => {
      if (fileInput.files[0]) {
        UI.setImage(fileInput.files[0], fileInput.files[0].name, null);
      }
      fileInput.value = "";
    };
    drop.addEventListener("dragenter", (event) => {
      event.preventDefault();
      drop.classList.add("over");
    });
    drop.addEventListener("dragover", (event) => {
      event.preventDefault();
      drop.classList.add("over");
    });
    drop.addEventListener("dragleave", (event) => {
      event.preventDefault();
      drop.classList.remove("over");
    });
    drop.addEventListener("drop", (event) => {
      event.preventDefault();
      drop.classList.remove("over");
      const file = event.dataTransfer.files[0];
      if (file && file.type.startsWith("image/")) {
        UI.setImage(file, file.name, null);
      } else {
        U.toast("Drop an image file (PNG, JPG or WebP)");
      }
    });
    document.addEventListener("paste", (event) => {
      if (!event.clipboardData) {
        return;
      }
      const file = Array.from(event.clipboardData.files).find((f) => f.type.startsWith("image/"));
      if (file && U.get("#view-workspace").classList.contains("active")) {
        UI.setImage(file, "pasted-image.png", null);
      }
    });

    U.get("#engine").onchange = () => UI.updateEngine();
    U.get("#run-btn").onclick = () => UI.runPipeline();
    U.get("#blank-btn").onclick = () => {
      Store.rec = null;
      Store.load(Store.empty("Hand-drawn schema", "manual"));
      Store.initialOpen = 0;
      Editor.addEntity();
    };
    U.get("#src-img").onclick = () => {
      if (Store.image) {
        U.modal(`<img src="${Store.image.url}" alt="ERD image" style="width:100%;background:#fff"><div class="row"><button class="btn" data-close>Close</button></div>`, true);
      }
    };
  },

  pickSample: (id) => {
    const sample = Samples.find((s) => s.id === id);
    const blob = UI.sampleBlobs[id];
    if (!blob) {
      U.toast("Sample image is still rendering");
      return;
    }
    const notationNames = { crows: "Crow's Foot", chen: "Chen", uml: "UML" };
    UI.setImage(blob, `${sample.title} (${notationNames[sample.notation]}).png`, id);
    if (Recognition.available() && Store.engineChoice === "claude") {
      U.get("#engine").value = "claude";
    } else {
      U.get("#engine").value = "demo";
    }
    UI.updateEngine();
  },

  setImage: (blob, name, sampleId) => {
    if (Store.image && Store.image.url) {
      URL.revokeObjectURL(Store.image.url);
    }
    Store.image = { blob: blob, url: URL.createObjectURL(blob), name: name, sampleId: sampleId };
    if (!sampleId && U.get("#engine").value === "demo") {
      U.get("#engine").value = "claude";
    }
    U.getAll("[data-sample]").forEach((button) => {
      button.setAttribute("aria-pressed", button.dataset.sample === sampleId);
    });
    U.get("#src-sec").hidden = false;
    U.get("#src-img").src = Store.image.url;
    U.get("#src-cap").textContent = name;
    UI.updateEngine();
    UI.renderPipeline();
  },

  updateEngine: () => {
    const engine = U.get("#engine").value;
    const note = U.get("#engine-note");
    const runButton = U.get("#run-btn");
    U.get("#tier-field").hidden = engine !== "claude";

    if (engine === "claude") {
      Store.engineChoice = "claude";
      if (Recognition.available()) {
        note.innerHTML = "Sends the image to Claude on your account. Elements come back with a confidence value.";
        runButton.disabled = !Store.image;
      } else {
        if (Recognition.sample) {
          note.innerHTML = "This view cannot send images to Claude. Use the scripted demo for the samples.";
        } else {
          note.innerHTML = "Live recognition works when this page is opened in Claude. Offline, use the scripted demo for the samples.";
        }
        runButton.disabled = true;
      }
    } else {
      const isSample = Boolean(Store.image && Store.image.sampleId);
      if (isSample) {
        note.innerHTML = "Replays a pre-written recognition result for this sample, with typical recognition errors. For demonstration, not measurement.";
      } else {
        note.innerHTML = "The scripted demo exists only for the three samples.";
      }
      runButton.disabled = !isSample;
    }
  },

  runPipeline: async () => {
    if (!Store.image) {
      return;
    }
    const engine = U.get("#engine").value;
    const tier = U.get("#tier").value;
    const runButton = U.get("#run-btn");
    const lines = [];
    const start = U.now();
    const timings = {};
    let stepStart = 0;

    const ticker = setInterval(() => {
      if (stepStart > 0 && lines.length > 0) {
        lines[lines.length - 1][1] = ((U.now() - stepStart) / 1000).toFixed(1) + " s";
        UI.log(lines);
      }
    }, 250);
    runButton.disabled = true;
    runButton.innerHTML = `<span class="spin"></span> Working…`;

    try {
      lines.push(["1 Recognition · " + (engine === "claude" ? "Claude vision" : "scripted demo"), "…"]);
      UI.log(lines);
      let t = U.now();
      stepStart = t;
      let raw;
      if (engine === "claude") {
        raw = await Recognition.claude(Store.image.blob, tier);
      } else {
        raw = Recognition.demo(Store.image.sampleId);
      }
      stepStart = 0;
      timings.recognition = U.now() - t;
      lines[lines.length - 1][1] = timings.recognition.toFixed(0) + " ms";

      let attributeCount = 0;
      for (const e of raw.entities) {
        attributeCount = attributeCount + e.attributes.length;
      }
      lines.push([`   ${raw.entities.length} entities, ${attributeCount} attributes, ${raw.connectors.length} connectors`, ""]);

      t = U.now();
      const rec = Reconstruct.run(raw);
      timings.reconstruction = U.now() - t;
      lines.push(["2 Reconstruction · notation " + rec.notation, timings.reconstruction.toFixed(1) + " ms"]);
      for (const note of rec.notes.slice(0, 6)) {
        lines.push(["   " + note, ""]);
      }

      t = U.now();
      const sample = Samples.find((x) => x.id === Store.image.sampleId);
      let positions = null;
      if (engine === "demo" && sample) {
        positions = {};
        for (const e of sample.gold.entities) {
          positions[Names.norm(e.name)] = [e.x, e.y];
        }
      }
      let schemaName = Store.image.name.replace(/\.[^.]+$/, "");
      if (sample) {
        schemaName = sample.title;
      }
      const schema = Builder.build(rec, schemaName, engine, positions);
      timings.schema = U.now() - t;
      lines.push(["3 Structured schema", timings.schema.toFixed(1) + " ms"]);

      Store.rec = { engine: engine, engineLabel: engine === "claude" ? "Claude vision (" + tier + ")" : "Scripted demo", raw: raw, notes: rec.notes };
      t = U.now();
      Store.load(schema);
      timings.validation = U.now() - t;
      Store.initialOpen = Store.open().length;

      const flags = Store.issues.filter((i) => i.sev !== "info").length;
      lines.push(["4 Validation · " + flags + " flags", timings.validation.toFixed(1) + " ms"]);
      lines.push(["5 Review · " + Store.open().length + " items need you", ""]);
      lines.push(["Total", ((U.now() - start) / 1000).toFixed(2) + " s"]);

      Editor.notation = rec.notation;
      U.get("#tb-notation").value = rec.notation;
      UI.rightTab("review");
      Editor.render();
      Editor.fit();
    } catch (error) {
      let message = String(error);
      if (error && error.message) {
        message = error.message;
      }
      if (error && error.code === "not_granted") {
        message = "Claude access was not allowed for this page.";
      } else if (error && error.code === "rate_limited") {
        message = "Too many requests right now. Try again in a minute.";
      } else if (error && error.code === "invalid_json") {
        message = "Claude's reply could not be read as a schema. Try again or use a higher model tier.";
      }
      lines.push(["Stopped: " + message, ""]);
      U.toast(message, 4000);
    }

    clearInterval(ticker);
    UI.log(lines);
    runButton.innerHTML = "Reconstruct schema";
    UI.updateEngine();
  },

  show: (view) => {
    if (!UI.views.includes(view)) {
      view = "workspace";
    }
    for (const name of UI.views) {
      U.get("#view-" + name).classList.toggle("active", name === view);
    }
    U.getAll(".nav button").forEach((button) => {
      button.setAttribute("aria-current", button.dataset.view === view ? "page" : "false");
    });
    UI.current = view;
    try {
      history.replaceState(null, "", "#" + view);
    } catch (error) {
      console.warn("Could not update the address bar");
    }
    if (view === "sql") {
      UI.renderSQL();
    }
    if (view === "workspace") {
      setTimeout(() => {
        Editor.render();
        if (!UI.fitted) {
          Editor.fit();
          UI.fitted = true;
        }
      }, 0);
    }
  },

  bindGo: (box) => {
    U.getAll("[data-go]", box).forEach((button) => {
      button.onclick = () => UI.show(button.dataset.go);
    });
  },

  renderSQL: () => {
    const box = U.get("#sql-body");
    const s = Store.schema;

    if (!s || s.entities.length === 0) {
      box.innerHTML = `<div class="card locked"><h3>No schema yet</h3><p class="muted">Reconstruct an ERD in the Workspace first.</p><button class="btn primary" data-go="workspace">Go to Workspace</button></div>`;
      UI.bindGo(box);
      return;
    }

    if (!Store.ready()) {
      const open = Store.open();
      const errorCount = open.filter((i) => i.sev === "error").length;
      const warningCount = open.filter((i) => i.sev === "warning").length;
      let list = "";
      for (const issue of open.slice(0, 5)) {
        list += `<li>${U.esc(issue.title)} — ${U.esc(issue.msg)}</li>`;
      }
      if (open.length > 5) {
        list += `<li>…and ${open.length - 5} more</li>`;
      }
      box.innerHTML = `<div class="card locked">
        <svg width="40" height="40" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10" width="14" height="10" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M8 10V7a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>
        <h3>SQL is locked until review is finished</h3>
        <p class="muted" style="max-width:56ch">${open.length} flagged element${open.length > 1 ? "s are" : " is"} still open (${errorCount} rule violations, ${warningCount} uncertain readings). SchemaSnap only generates final SQL from a confirmed schema, so a wrong reading never reaches the code unnoticed.</p>
        <ul class="small" style="text-align:left;max-width:56ch;margin:0">${list}</ul>
        <button class="btn primary" data-go="workspace">Continue review</button></div>`;
      UI.bindGo(box);
      return;
    }

    const dialect = U.get("#dialect").value;
    const pg = dialect === "postgres";
    const result = SQLGen.generate(s, dialect);
    let lastRun = null;
    if (UI.lastExec && UI.lastExec.sql === result.sql) {
      lastRun = UI.lastExec.res;
    }
    let junctionCount = 0;
    let fkCount = 0;
    for (const t of result.tables) {
      if (t.junction) {
        junctionCount++;
      }
      fkCount = fkCount + t.fks.length;
    }
    let notes = "";
    if (result.notes.length > 0) {
      notes = `<div class="note flag">${result.notes.map((n) => U.esc(n)).join("<br>")}</div>`;
    }

    box.innerHTML = `<div class="sql-grid">
      <div style="min-width:0"><pre class="code" id="sql-code">${SQLGen.highlight(result.sql)}</pre></div>
      <div class="stack">
        <div class="card sec">
          <h3>Output</h3>
          <dl class="kv"><dt>Tables</dt><dd class="tnum">${result.tables.length} (${junctionCount} junction)</dd><dt>Foreign keys</dt><dd class="tnum">${fkCount}</dd><dt>Schema</dt><dd>${U.esc(s.meta.name)}</dd></dl>
          <div class="row"><button class="btn" id="sql-copy">Copy</button><button class="btn" id="sql-dl">Download .sql</button></div>
          ${notes}
        </div>
        <div class="card sec">
          <h3>Executability check</h3>
          <p class="small muted">${pg ? "Runs every statement on a real PostgreSQL server compiled to WebAssembly, inside a throw-away schema." : "MySQL cannot run in the browser, so MySQL output gets the static checks only. Switch to PostgreSQL for a real run."}</p>
          <button class="btn primary" id="sql-run">${pg ? "Run on PostgreSQL" : "Run static checks"}</button>
          <div id="sql-res">${lastRun ? UI.execHTML(lastRun) : ""}</div>
        </div>
      </div></div>`;

    U.get("#sql-copy").onclick = () => U.copy(result.sql);
    U.get("#sql-dl").onclick = () => {
      U.save(Names.snake(s.meta.name) + (pg ? "_postgres" : "_mysql") + ".sql", result.sql);
    };
    U.get("#sql-run").onclick = async () => {
      const button = U.get("#sql-run");
      button.disabled = true;
      button.innerHTML = `<span class="spin"></span> Running…`;
      const showStatus = (text) => {
        const resultBox = U.get("#sql-res");
        if (resultBox) {
          resultBox.innerHTML = `<p class="small muted">${U.esc(text)}</p>`;
        }
      };
      const run = await Exec.run(result.sql, dialect, showStatus);
      UI.lastExec = { sql: result.sql, res: run };
      const resultBox = U.get("#sql-res");
      if (resultBox) {
        resultBox.innerHTML = UI.execHTML(run);
      }
      button.disabled = false;
      button.textContent = pg ? "Run again" : "Run static checks";
    };
  },

  execHTML: (run) => {
    let rows = "";
    for (const r of run.results) {
      const firstLine = r.stmt.split("\n")[0].replace(/\($/, "").slice(0, 60);
      rows += `<div class="res ${r.ok ? "good" : "bad"}">${U.icon(r.ok ? "check" : "x", 13)}${U.esc(firstLine)}${r.ok ? "" : "<br>" + U.esc(r.error)}</div>`;
    }
    let fallback = "";
    if (run.fallbackReason) {
      fallback = `<div class="note flag">PostgreSQL engine could not load here (${U.esc(run.fallbackReason)}). Static checks were used instead.</div>`;
    }
    const tables = run.tables !== null && run.tables !== undefined ? ` · ${run.tables} tables created` : "";
    return `<div class="stack" style="gap:8px;margin-top:8px">
      <div class="row"><span class="chip ${run.ok ? "ok" : "error"}">${run.ok ? "Executes without error" : "Fails"}</span><span class="small muted">${U.esc(run.engine)} · ${(run.ms || 0).toFixed(0)} ms${tables}</span></div>
      ${fallback}
      <div class="res-list">${rows}</div></div>`;
  },

  setupTheme: () => {
    const isDark = () => {
      const chosen = document.documentElement.dataset.theme;
      if (chosen) {
        return chosen === "dark";
      }
      return matchMedia("(prefers-color-scheme: dark)").matches;
    };
    const showThemeButton = () => {
      const button = U.get("#theme-btn");
      if (isDark()) {
        button.innerHTML = U.icon("sun") + "Light";
      } else {
        button.innerHTML = U.icon("moon") + "Dark";
      }
      button.setAttribute("aria-pressed", isDark());
    };
    U.get("#theme-btn").onclick = () => {
      const theme = isDark() ? "light" : "dark";
      document.documentElement.dataset.theme = theme;
      U.saveLocal("theme", theme);
      showThemeButton();
      Editor.render();
    };
    matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
      showThemeButton();
      Editor.render();
    });
    showThemeButton();
  },

  init: async () => {
    const types = ["INT", "BIGINT", "SERIAL", "VARCHAR(50)", "VARCHAR(100)", "VARCHAR(255)", "CHAR(10)", "TEXT", "DECIMAL(10,2)", "FLOAT", "DATE", "DATETIME", "TIMESTAMP", "TIME", "BOOLEAN", "BLOB"];
    let options = "";
    for (const t of types) {
      options += `<option value="${t}">`;
    }
    document.body.insertAdjacentHTML("beforeend", `<datalist id="type-list">${options}</datalist>`);

    U.getAll(".nav button").forEach((button) => {
      button.onclick = () => UI.show(button.dataset.view);
    });
    U.get("#tab-review").onclick = () => UI.rightTab("review");
    U.get("#tab-insp").onclick = () => UI.rightTab("insp");
    U.get(".tabs").addEventListener("keydown", (event) => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") {
        return;
      }
      if (U.get("#tab-review").getAttribute("aria-selected") === "true") {
        UI.rightTab("insp");
        U.get("#tab-insp").focus();
      } else {
        UI.rightTab("review");
        U.get("#tab-review").focus();
      }
    });
    U.get("#help-btn").onclick = () => UI.helpDialog();
    document.addEventListener("keydown", (event) => {
      const tag = document.activeElement ? document.activeElement.tagName : "";
      const typing = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
      if (event.key === "?" && !typing && !document.querySelector(".modal-bg")) {
        event.preventDefault();
        UI.helpDialog();
      }
    });
    UI.setupTheme();
    U.get("#dialect").onchange = () => UI.renderSQL();
    Editor.init();

    const updateUndoButtons = () => {
      U.get("#tb-undo").disabled = Store.undo.length === 0;
      U.get("#tb-redo").disabled = Store.redo.length === 0;
    };
    updateUndoButtons();
    Store.on((why) => {
      updateUndoButtons();
      if (why !== "load") {
        const saved = U.get("#save-state");
        saved.hidden = false;
        saved.textContent = "Saved " + new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      }
      UI.renderPipeline();
      Editor.render();
      UI.renderReview();
      UI.renderInspector();
      if (UI.current === "sql") {
        UI.renderSQL();
      }
    });
    UI.renderPipeline();
    UI.renderReview();
    UI.renderInspector();

    await Recognition.init();
    UI.updateEngine();
    await UI.initSources();

    const draft = U.loadSaved("draft", null);
    if (draft && draft.schema && draft.schema.entities && draft.schema.entities.length > 0) {
      if (draft.sampleId && UI.sampleBlobs[draft.sampleId]) {
        const sample = Samples.find((x) => x.id === draft.sampleId);
        UI.setImage(UI.sampleBlobs[draft.sampleId], draft.imageName || sample.title, draft.sampleId);
      }
      if (draft.threshold) {
        Store.threshold = draft.threshold;
      }
      Store.rec = { engine: "restored", engineLabel: "Restored session", raw: null, notes: [] };
      Store.load(draft.schema);
      Store.initialOpen = Math.max(Store.open().length, 1);
      Editor.notation = draft.schema.meta.notation || "crows";
      U.get("#tb-notation").value = Editor.notation;
      UI.log([["Restored your last session", new Date(draft.savedAt).toLocaleString()]]);
      U.get("#log").insertAdjacentHTML("beforeend", `<div><button class="btn sm" id="reset-session">Start over with a sample</button></div>`);
      U.get("#reset-session").onclick = () => {
        try {
          localStorage.removeItem("schemasnap:draft");
        } catch (error) {
          console.warn("Could not clear the saved session");
        }
        UI.pickSample("store");
        U.get("#engine").value = "demo";
        UI.updateEngine();
        UI.runPipeline();
      };
      UI.updateEngine();
    } else {
      UI.pickSample("store");
      U.get("#engine").value = "demo";
      UI.updateEngine();
      await UI.runPipeline();
      if (Recognition.available()) {
        U.get("#engine").value = "claude";
        Store.engineChoice = "claude";
        UI.updateEngine();
      }
    }

    const hash = location.hash.slice(1);
    UI.show(UI.views.includes(hash) ? hash : "workspace");
  },
};

UI.init();
