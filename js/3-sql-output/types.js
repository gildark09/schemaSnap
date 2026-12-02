const Types = {
  ALIASES: {
    INT: "INTEGER", INTEGER: "INTEGER", NUMBER: "INTEGER", BIGINT: "BIGINT", SMALLINT: "SMALLINT", SERIAL: "SERIAL",
    VARCHAR: "VARCHAR", VARCHAR2: "VARCHAR", NVARCHAR: "VARCHAR", STRING: "VARCHAR", CHAR: "CHAR", TEXT: "TEXT",
    DECIMAL: "NUMERIC", NUMERIC: "NUMERIC", MONEY: "NUMERIC", FLOAT: "DOUBLE", DOUBLE: "DOUBLE", REAL: "DOUBLE",
    DATE: "DATE", DATETIME: "TIMESTAMP", TIMESTAMP: "TIMESTAMP", TIME: "TIME",
    BOOLEAN: "BOOLEAN", BOOL: "BOOLEAN", BIT: "BOOLEAN", BLOB: "BLOB", BYTEA: "BLOB", UUID: "UUID", JSON: "JSON",
  },
  parse(text) {
    const m = String(text ?? "").trim().toUpperCase().match(/^([A-Z0-9_]+)\s*(?:\(\s*(\d+)\s*(?:,\s*(\d+)\s*)?\))?$/);
    const base = m && Types.ALIASES[m[1]];
    if (!base) return null;
    let size = null;
    if (base === "VARCHAR") size = [m[2] ? +m[2] : 255];
    if (base === "CHAR") size = [m[2] ? +m[2] : 1];
    if (base === "NUMERIC") size = m[2] ? [+m[2], m[3] ? +m[3] : 0] : [10, 2];
    return { base, size };
  },
  show(t) { return t.size ? `${t.base}(${t.size.join(",")})` : t.base; },
  infer(name) {
    const n = Names.snake(name);
    if (n === "id" || /_(id|no|num)$/.test(n)) return { base: "INTEGER", size: null };
    if (/^(is|has)_/.test(n)) return { base: "BOOLEAN", size: null };
    if (/(_at|_time)$/.test(n)) return { base: "TIMESTAMP", size: null };
    if (/(date|_on$|dob)/.test(n)) return { base: "DATE", size: null };
    if (/(price|amount|cost|total|salary|fee|balance)/.test(n)) return { base: "NUMERIC", size: [10, 2] };
    if (/(qty|quantity|count|age|year|units|stock|level|credits)/.test(n)) return { base: "INTEGER", size: null };
    if (/(description|notes|comment|bio)/.test(n)) return { base: "TEXT", size: null };
    return { base: "VARCHAR", size: [100] };
  },
  guessFix(text, attrName) {
    const cleaned = String(text).toUpperCase().replace(/(\d)\.(\d)/g, "$1,$2").replace(/[^A-Z0-9(),]/g, "");
    const t = Types.parse(cleaned) || Types.infer(attrName);
    return Types.show(t);
  },
  toSQL(t, dialect) {
    const pg = dialect === "postgres";
    switch (t.base) {
      case "INTEGER": return pg ? "INTEGER" : "INT";
      case "SERIAL": return pg ? "SERIAL" : "INT AUTO_INCREMENT";
      case "VARCHAR": case "CHAR": return `${t.base}(${t.size[0]})`;
      case "NUMERIC": return `${pg ? "NUMERIC" : "DECIMAL"}(${t.size.join(",")})`;
      case "DOUBLE": return pg ? "DOUBLE PRECISION" : "DOUBLE";
      case "TIMESTAMP": return pg ? "TIMESTAMP" : "DATETIME";
      case "BLOB": return pg ? "BYTEA" : "BLOB";
      case "UUID": return pg ? "UUID" : "CHAR(36)";
      case "JSON": return pg ? "JSONB" : "JSON";
      default: return t.base;
    }
  },
};
