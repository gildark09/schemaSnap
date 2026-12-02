/* =====================================================================
   MEMBER 2 — render.js
   Draws the schema as SVG in one of 3 notations:
     crows = boxes with attribute rows, crow's-foot symbols on the line ends
     uml   = boxes with "name: TYPE {PK}" lines, "1" / "0..*" text on the ends
     chen  = rectangles, attribute ovals, relationship diamonds, "1" / "N" / "M" labels
   print = true gives black-on-white (for exports and the sample pictures).
   ===================================================================== */
const Render = {
  /* colours: page colours (CSS variables) on screen, black on white when printing */
  colors(print) {
    if (print) return { ink: "#111", muted: "#555", bg: "#fff", head: "#f1f1f1", accent: "#111", status: () => "#111" };
    const byStatus = { error: "var(--error)", flagged: "var(--flag)", ok: "var(--ok)", none: "var(--ink)" };
    return { ink: "var(--ink)", muted: "var(--muted)", bg: "var(--surface)", head: "var(--surface-2)", accent: "var(--accent)", status: id => byStatus[Store.statusOf(id)] };
  },

  keyText(a) { return a.pk && a.fk ? "PK,FK" : a.pk ? "PK" : a.fk ? "FK" : ""; },
  umlLine(a) { return a.name + (a.type ? ": " + a.type : "") + (a.pk || a.fk ? ` {${Render.keyText(a)}}` : ""); },

  /* size of every entity box: Map(entity id -> { x, y, w, h, ovals? }) */
  boxes(s, notation) {
    const boxes = new Map();
    for (const e of s.entities) {
      const b = { x: e.x ?? 0, y: e.y ?? 0 };
      if (notation === "crows") {
        const rows = e.attributes.map(a => 40 + textWidth(a.name) + 18 + textWidth(a.type) + 12);
        b.w = Math.max(150, textWidth(e.name, true) + 40, ...rows);
        b.h = 34 + Math.max(1, e.attributes.length) * 22;
      } else if (notation === "uml") {
        b.w = Math.max(130, textWidth(e.name, true) + 30, ...e.attributes.map(a => textWidth(Render.umlLine(a)) + 22));
        b.h = 38 + Math.max(1, e.attributes.length) * 20;
      } else {
        // Chen: small box, attribute ovals spread evenly around it
        b.w = Math.max(110, textWidth(e.name, true) + 34);
        b.h = 44;
        const cx = b.x + b.w / 2, cy = b.y + b.h / 2, n = e.attributes.length;
        b.ovals = e.attributes.map((a, i) => {
          const angle = -Math.PI / 2 + (i + 0.5) * 2 * Math.PI / n;
          const w = textWidth(a.name) + 24;
          return { a, w, cx: cx + Math.cos(angle) * (b.w / 2 + 40 + w / 2), cy: cy + Math.sin(angle) * (b.h / 2 + 46) };
        });
      }
      boxes.set(e.id, b);
    }
    return boxes;
  },

  /* point where the line from the box centre towards (px, py) leaves the box */
  edgePoint(b, px, py) {
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2, dx = px - cx, dy = py - cy;
    const k = Math.min(dx ? b.w / 2 / Math.abs(dx) : Infinity, dy ? b.h / 2 / Math.abs(dy) : Infinity);
    return [cx + dx * k, cy + dy * k];
  },

  /* returns { markup, bounds } */
  draw(s, { notation = "crows", print = false, selected = null } = {}) {
    const C = Render.colors(print);
    const boxes = Render.boxes(s, notation);
    const r1 = n => Math.round(n * 10) / 10;
    const text = (x, y, str, o = {}) =>
      `<text x="${r1(x)}" y="${r1(y)}" font-family="IBM Plex Sans, Arial, sans-serif" font-size="${o.size || 13}" font-weight="${o.bold ? 600 : 400}" text-anchor="${o.anchor || "start"}"${o.italic ? ' font-style="italic"' : ""}${o.underline ? ' text-decoration="underline"' : ""} style="fill:${o.fill || C.ink};paint-order:stroke;stroke:${C.bg};stroke-width:${o.halo ? 4 : 0}px">${esc(str)}</text>`;
    const line = (x1, y1, x2, y2, color, width = 1.4, dash = "") =>
      `<line x1="${r1(x1)}" y1="${r1(y1)}" x2="${r1(x2)}" y2="${r1(y2)}" style="stroke:${color};stroke-width:${width}px;stroke-dasharray:${dash || "none"}"/>`;
    let out = "";

    /* ---------- relationships (drawn first, so boxes cover the line ends) ---------- */
    for (const r of s.relationships) {
      const A = boxes.get(r.a), B = boxes.get(r.b);
      const color = print ? C.ink : C.status(r.id);
      const dash = !print && Store.statusOf(r.id) === "flagged" ? "6 4" : "";
      const width = selected?.id === r.id ? 2.8 : 1.4;
      out += `<g data-rid="${r.id}">`;

      if (!A || !B) { // one end not attached: short dashed stub with a "?"
        const K = A || B;
        if (K) out += line(K.x + K.w, K.y + 14, K.x + K.w + 70, K.y + 14, color, 1.6, "4 3") + text(K.x + K.w + 74, K.y + 18, "? " + (A ? r.bText : r.aText), { size: 11, fill: "var(--error)", italic: true })
          + `<line class="r-hit" x1="${K.x + K.w}" y1="${K.y + 14}" x2="${K.x + K.w + 70}" y2="${K.y + 14}"/>`;
        out += "</g>";
        continue;
      }

      const P1 = Render.edgePoint(A, B.x + B.w / 2, B.y + B.h / 2);
      const P2 = Render.edgePoint(B, A.x + A.w / 2, A.y + A.h / 2);
      const len = Math.hypot(P2[0] - P1[0], P2[1] - P1[1]) || 1;
      const u = [(P2[0] - P1[0]) / len, (P2[1] - P1[1]) / len]; // direction A -> B
      const back = [-u[0], -u[1]];
      // label position next to a line end
      const near = (P, dir, dist) => [P[0] + dir[0] * dist - dir[1] * 12, P[1] + dir[1] * dist + dir[0] * 12];

      if (notation === "chen") {
        const mid = [(P1[0] + P2[0]) / 2, (P1[1] + P2[1]) / 2];
        const hw = Math.max(46, textWidth(r.label) / 2 + 26), hh = 24;
        out += line(P1[0], P1[1], P2[0], P2[1], color, width, dash);
        out += `<polygon points="${r1(mid[0])},${r1(mid[1] - hh)} ${r1(mid[0] + hw)},${r1(mid[1])} ${r1(mid[0])},${r1(mid[1] + hh)} ${r1(mid[0] - hw)},${r1(mid[1])}" style="fill:${C.bg};stroke:${color};stroke-width:${width}px"/>`;
        out += text(mid[0], mid[1] + 4, r.label, { anchor: "middle", size: 12 });
        const chen = (end, first) => !end ? "?" : !isMany(end) ? "1" : relKind(r) === "M:N" && first ? "M" : "N";
        const qa = near(P1, u, 16), qb = near(P2, back, 16);
        out += text(qa[0], qa[1] + 4, chen(r.endA, true), { anchor: "middle", bold: true, halo: true });
        out += text(qb[0], qb[1] + 4, chen(r.endB, false), { anchor: "middle", bold: true, halo: true });
      } else {
        out += line(P1[0], P1[1], P2[0], P2[1], color, width, dash);
        if (notation === "crows") {
          out += Render.crowsFoot(P1, u, r.endA, color, C.bg) + Render.crowsFoot(P2, back, r.endB, color, C.bg);
        } else {
          const uml = end => ({ "1..1": "1", "0..1": "0..1", "1..N": "1..*", "0..N": "0..*" })[end] || "?";
          const qa = near(P1, u, 18), qb = near(P2, back, 18);
          out += text(qa[0], qa[1] + 4, uml(r.endA), { anchor: "middle", size: 12, halo: true });
          out += text(qb[0], qb[1] + 4, uml(r.endB), { anchor: "middle", size: 12, halo: true });
        }
        if (r.label) out += text((P1[0] + P2[0]) / 2, (P1[1] + P2[1]) / 2 - 6, r.label, { anchor: "middle", size: 11.5, fill: C.muted, italic: true, halo: true });
      }
      out += `<line class="r-hit" x1="${r1(P1[0])}" y1="${r1(P1[1])}" x2="${r1(P2[0])}" y2="${r1(P2[1])}"/></g>`;
    }

    /* ---------- entities ---------- */
    for (const e of s.entities) {
      const b = boxes.get(e.id);
      const color = print ? C.ink : C.status(e.id);
      const dash = !print && Store.statusOf(e.id) === "flagged" ? "6 4" : "none";
      const border = `fill:${C.bg};stroke:${color};stroke-width:1.6px;stroke-dasharray:${dash}`;
      out += `<g class="e-g" data-eid="${e.id}">`;
      if (selected?.id === e.id) out += `<rect x="${b.x - 5}" y="${b.y - 5}" width="${b.w + 10}" height="${b.h + 10}" rx="8" style="fill:none;stroke:${C.accent};stroke-width:2.5px"/>`;

      if (notation === "chen") {
        for (const o of b.ovals) {
          out += line(b.x + b.w / 2, b.y + b.h / 2, o.cx, o.cy, C.muted, 1.1);
          out += `<ellipse cx="${r1(o.cx)}" cy="${r1(o.cy)}" rx="${r1(o.w / 2)}" ry="14" style="fill:${C.bg};stroke:${print ? C.ink : C.status(o.a.id)};stroke-width:1.3px"/>`;
          out += text(o.cx, o.cy + 4.5, o.a.name, { anchor: "middle", size: 12, underline: o.a.pk });
        }
        out += `<rect x="${b.x}" y="${b.y}" width="${r1(b.w)}" height="${b.h}" style="${border}"/>`;
        if (e.weak) out += `<rect x="${b.x + 4}" y="${b.y + 4}" width="${r1(b.w - 8)}" height="${b.h - 8}" style="fill:none;stroke:${color}"/>`;
        out += text(b.x + b.w / 2, b.y + b.h / 2 + 5, e.name, { anchor: "middle", bold: true });
      } else {
        out += `<rect x="${b.x}" y="${b.y}" width="${r1(b.w)}" height="${b.h}" rx="${notation === "crows" ? 5 : 0}" style="${border}"/>`;
        out += `<rect x="${b.x + 1}" y="${b.y + 1}" width="${r1(b.w - 2)}" height="29" style="fill:${C.head}"/>`;
        out += line(b.x, b.y + 30, b.x + b.w, b.y + 30, color, 1.2);
        out += text(b.x + b.w / 2, b.y + 20, e.name, { anchor: "middle", bold: true });
        if (!print && e.confidence < 1) out += text(b.x + b.w - 6, b.y + 19, pct(e.confidence), { anchor: "end", size: 10.5, fill: e.confidence < LOW_CONFIDENCE ? "var(--flag)" : C.muted });
        e.attributes.forEach((a, i) => {
          const y = b.y + 46 + i * (notation === "crows" ? 22 : 20);
          if (!print && Store.statusOf(a.id) !== "none") out += `<rect x="${b.x + 2}" y="${y - 13}" width="3" height="16" style="fill:${C.status(a.id)}"/>`;
          if (notation === "crows") {
            out += text(b.x + 9, y, Render.keyText(a), { size: 11, bold: true, fill: C.muted });
            out += text(b.x + 44, y, a.name, { bold: a.pk, underline: a.pk });
            out += text(b.x + b.w - 8, y, a.type, { anchor: "end", size: 11.5, fill: C.muted });
          } else {
            out += text(b.x + 10, y, Render.umlLine(a), { size: 12.5 });
          }
        });
      }
      out += "</g>";
    }
    return { markup: out, bounds: Render.bounds(boxes) };
  },

  /* one crow's-foot end. P = point on the box edge, u = direction away from the box */
  crowsFoot(P, u, end, color, bg) {
    const n = [-u[1], u[0]];
    const at = d => [P[0] + u[0] * d, P[1] + u[1] * d];
    const seg = (p, q) => `<line x1="${p[0]}" y1="${p[1]}" x2="${q[0]}" y2="${q[1]}" style="stroke:${color};stroke-width:1.4px"/>`;
    const bar = d => { const c = at(d); return seg([c[0] + n[0] * 7, c[1] + n[1] * 7], [c[0] - n[0] * 7, c[1] - n[1] * 7]); };
    const circle = d => { const c = at(d); return `<circle cx="${c[0]}" cy="${c[1]}" r="5" style="fill:${bg};stroke:${color};stroke-width:1.4px"/>`; };
    if (!end) { const c = at(18); return `<text x="${c[0] + n[0] * 10}" y="${c[1] + n[1] * 10 + 4}" font-weight="700" text-anchor="middle" style="fill:var(--error)">?</text>`; }
    let svg = "";
    if (isMany(end)) { const c = at(14); svg += seg(c, [P[0] + n[0] * 8, P[1] + n[1] * 8]) + seg(c, P) + seg(c, [P[0] - n[0] * 8, P[1] - n[1] * 8]); }
    else svg += bar(9);
    svg += isRequired(end) ? bar(isMany(end) ? 19 : 16) : circle(22); // | = at least one, o = zero allowed
    return svg;
  },

  /* rectangle around everything that was drawn */
  bounds(boxes) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const b of boxes.values()) {
      const parts = [b, ...(b.ovals || []).map(o => ({ x: o.cx - o.w / 2, y: o.cy - 14, w: o.w, h: 28 }))];
      for (const p of parts) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x + p.w); y1 = Math.max(y1, p.y + p.h); }
    }
    if (x0 === Infinity) return { x: 0, y: 0, w: 400, h: 300 };
    return { x: x0 - 40, y: y0 - 40, w: x1 - x0 + 80, h: y1 - y0 + 80 };
  },

  /* a complete black-on-white SVG file */
  svgFile(s, notation) {
    const d = Render.draw(s, { notation, print: true });
    const b = d.bounds;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.ceil(b.w)}" height="${Math.ceil(b.h)}" viewBox="${b.x} ${b.y} ${b.w} ${b.h}"><rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" fill="#fff"/>${d.markup}</svg>`;
  },
};
