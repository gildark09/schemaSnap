/* =====================================================================
   MEMBER 1 STARTS HERE  —  Part 1: JSON input
   Files in js/1-json-input/:
     helpers.js       small tools used by every file (and JSON save/load)
     samples.js       the 3 built-in demo diagrams, written as JSON
     portable-json.js SchemaSnap JSON v1  <->  the app's internal schema
     recognition.js   asks Claude to read the image and reply with JSON
     reconstruct.js   turns Claude's JSON reply into a schema
   ===================================================================== */

/* ---------- finding elements on the page ---------- */
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

/* ---------- unique ids for entities ("e…"), attributes ("a…"), relationships ("r…") ---------- */
let idCounter = 0;
function newId(prefix) {
  idCounter++;
  return prefix + Date.now().toString(36).slice(-4) + idCounter.toString(36);
}

/* make text safe to put inside HTML */
function esc(text) {
  const map = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  return String(text ?? "").replace(/[&<>"']/g, c => map[c]);
}

function pct(value) {
  return Math.round(value * 100) + "%";
}

/* deep copy of an object: object -> JSON text -> brand new object */
function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

/* ---------- localStorage only stores text, so objects are saved as JSON text ---------- */
function saveLocal(key, value) {
  try { localStorage.setItem("schemasnap:" + key, JSON.stringify(value)); } catch { /* storage blocked */ }
}
function loadLocal(key) {
  try { return JSON.parse(localStorage.getItem("schemasnap:" + key)); } catch { return null; }
}

/* ---------- small pop-ups ---------- */
function toast(message) {
  $$(".toast").forEach(t => t.remove());
  const t = document.createElement("div");
  t.className = "toast";
  t.textContent = message;
  document.body.append(t);
  setTimeout(() => t.remove(), 3000);
}

function modal(html) {
  const bg = document.createElement("div");
  bg.className = "modal-bg";
  bg.innerHTML = `<div class="modal" role="dialog">${html}</div>`;
  bg.onclick = e => { if (e.target === bg || e.target.closest("[data-close]")) bg.remove(); };
  document.body.append(bg);
  return bg.firstElementChild;
}

/* width of a piece of text in pixels (used to size the entity boxes) */
const measureCtx = document.createElement("canvas").getContext("2d");
function textWidth(text, bold = false) {
  measureCtx.font = (bold ? "600 " : "") + "13px 'IBM Plex Sans', Arial, sans-serif";
  return measureCtx.measureText(String(text)).width;
}

/* ---------- download a file (inside Claude, downloads go through window.claude) ---------- */
async function downloadFile(filename, data) {
  try {
    const dl = window.claude ? await window.claude.use("downloads") : null;
    if (dl) { await dl.save({ filename, data }); return; }
  } catch { /* fall back to a normal link below */ }
  const blob = data instanceof Blob ? data : new Blob([data]);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
}

/* ---------- names: compare and clean entity / attribute names ---------- */
const Names = {
  /* "Order Item" -> "order_item",  "firstName" -> "first_name" */
  snake(text) {
    return String(text ?? "").trim()
      .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
      .replace(/[^A-Za-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .toLowerCase();
  },
  /* key for comparing names: lowercase, no spaces, singular ("Categories" -> "category") */
  norm(text) {
    let t = String(text ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
    if (t.length > 3 && t.endsWith("ies")) t = t.slice(0, -3) + "y";
    else if (t.length > 3 && t.endsWith("s") && !t.endsWith("ss")) t = t.slice(0, -1);
    return t;
  },
  /* how similar two names are, 0 (different) to 1 (same) — uses edit distance */
  similarity(a, b) {
    const x = Names.norm(a), y = Names.norm(b);
    if (!x && !y) return 1;
    let prev = Array.from({ length: y.length + 1 }, (_, i) => i);
    for (let i = 1; i <= x.length; i++) {
      const cur = [i];
      for (let j = 1; j <= y.length; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
      }
      prev = cur;
    }
    return 1 - prev[y.length] / Math.max(x.length, y.length);
  },
  /* the candidate whose name is closest to `label` -> { item, score } */
  best(label, candidates, getName = c => c) {
    let item = null, score = -1;
    for (const c of candidates) {
      const s = Names.similarity(label, getName(c));
      if (s > score) { score = s; item = c; }
    }
    return { item, score };
  },
};

/* ---------- cardinality ----------
   Each end of a relationship is one of "1..1" "0..1" "1..N" "0..N" (or null if unreadable).
   endA is the symbol drawn next to entity A. */
const ENDS = ["1..1", "0..1", "1..N", "0..N"];
const END_LABEL = { "1..1": "exactly one", "0..1": "zero or one", "1..N": "one or many", "0..N": "zero or many" };

/* symbols Claude may read in each notation -> our end value */
const SYMBOLS = {
  "||": "1..1", "|": "1..1", "1": "1..1", "1..1": "1..1", "one": "1..1",
  "o|": "0..1", "|o": "0..1", "0..1": "0..1",
  "|<": "1..N", ">|": "1..N", "|{": "1..N", "1..*": "1..N", "1..n": "1..N",
  "o<": "0..N", ">o": "0..N", "o{": "0..N", "0..*": "0..N", "0..n": "0..N", "*": "0..N", "many": "0..N",
  "n": "0..N", "m": "0..N",
};
function symbolToEnd(symbol) {
  return SYMBOLS[String(symbol ?? "").trim().toLowerCase()] || null;
}
function isMany(end) { return !!end && end.endsWith("N"); }
function isRequired(end) { return !!end && end.startsWith("1"); }

/* "1:1", "1:N", "N:1", "M:N" or null when an end is missing */
function relKind(r) {
  if (!r.endA || !r.endB) return null;
  const a = isMany(r.endA), b = isMany(r.endB);
  if (!a && !b) return "1:1";
  if (a && b) return "M:N";
  return a ? "N:1" : "1:N";
}
