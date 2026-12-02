/* =====================================================================
   MEMBER 3 — postgres-check.js
   Proves the generated SQL really runs: a real PostgreSQL compiled to
   WebAssembly (PGlite) starts inside the browser, every statement is run
   in a throw-away schema, and the schema is deleted afterwards.
   The engine files live in the pglite/ folder (about 13 MB, loaded once).
   ===================================================================== */
const PostgresCheck = {
  db: null,       // the running PostgreSQL, once loaded
  loading: null,  // the promise while it is loading
  PGLITE_URL: "https://cdn.jsdelivr.net/npm/@electric-sql/pglite@0.2.17/dist/index.js",

  load(onStatus) {
    if (!PostgresCheck.loading) PostgresCheck.loading = (async () => {
      onStatus("Loading PostgreSQL engine (about 13 MB, first time only)…");
      const [lib, wasmBytes, dataText] = await Promise.all([
        import(PostgresCheck.PGLITE_URL),
        fetch("pglite/postgres.wasm").then(r => r.arrayBuffer()),
        fetch("pglite/postgres-data.b64.txt").then(r => r.text()), // stored as base64 text
      ]);
      onStatus("Starting PostgreSQL…");
      const binary = atob(dataText.trim());
      const bytes = Uint8Array.from(binary, ch => ch.charCodeAt(0));
      PostgresCheck.db = await lib.PGlite.create({
        wasmModule: await WebAssembly.compile(wasmBytes),
        fsBundle: new Blob([bytes]),
      });
      return PostgresCheck.db;
    })();
    return PostgresCheck.loading;
  },

  /* run every statement -> { ok, results: [{ stmt, ok, error? }] } */
  async run(statements, onStatus = () => {}) {
    try {
      const db = await PostgresCheck.load(onStatus);
      const schemaName = "run_" + Math.random().toString(36).slice(2, 9);
      await db.exec(`CREATE SCHEMA ${schemaName}; SET search_path TO ${schemaName};`);
      const results = [];
      for (const stmt of statements) {
        try {
          await db.exec(stmt);
          results.push({ stmt, ok: true });
        } catch (e) {
          results.push({ stmt, ok: false, error: e.message });
        }
      }
      await db.exec(`DROP SCHEMA ${schemaName} CASCADE; SET search_path TO public;`);
      return { ok: results.every(r => r.ok), results };
    } catch (e) {
      PostgresCheck.loading = null; // allow another try
      return { ok: false, results: [], loadError: e.message || String(e) };
    }
  },
};
