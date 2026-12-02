/* =====================================================================
   MEMBER 1 — recognition.js
   Stage 1: read the ERD image.
   Both engines give back the SAME "raw recognition" JSON:
   {
     "notation": "crows_foot" | "chen" | "uml" | "other",
     "entities": [ { "label": "Customer", "weak": false, "bbox": [x, y, w, h], "confidence": 0.97,
                     "attributes": [ { "text": "customer_id", "type_text": "INT", "markers": ["PK"], "confidence": 0.98 } ] } ],
     "connectors": [ { "end1_entity": "Customer", "end1_symbol": "||",
                       "end2_entity": "Order", "end2_symbol": "o<", "label": "places", "confidence": 0.9 } ]
   }
   Engine "claude": sends the image to Claude (only works when the page is opened inside Claude).
   Engine "demo":   returns the hand-written `recorded` JSON of a sample.
   ===================================================================== */
const Recognition = {
  claudeApi: null, // Claude's "sample" capability, or null outside Claude

  async init() {
    try {
      const api = window.claude ? await window.claude.use("sample") : null;
      const limits = api ? await api.limits() : null;
      Recognition.claudeApi = limits?.images ? api : null; // must be allowed to send images
    } catch {
      Recognition.claudeApi = null;
    }
  },

  available() {
    return !!Recognition.claudeApi;
  },

  /* the instructions sent to Claude together with the image */
  PROMPT: `You are the recognition stage of SchemaSnap, a tool that rebuilds an entity-relationship diagram (ERD) from an image.
Look at the attached ERD image and report ONLY what is visibly drawn. Do not add entities, attributes or relationships that are not drawn, and do not fix spelling — copy text exactly as it appears.

Reply with only one JSON object of this shape:
{
  "notation": "crows_foot" | "chen" | "uml" | "other",
  "entities": [
    { "label": "exact entity name text", "weak": false, "bbox": [x, y, w, h], "confidence": 0.0-1.0,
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
- Write each end symbol in the notation's own terms. Crow's Foot: "||" one and only one, "o|" zero or one, "|<" one or many, "o<" zero or many. Chen: "1", "N", "M". UML: "1", "0..1", "*", "0..*", "1..*". Use "" if an end symbol cannot be read.
- Associative/junction entities drawn as boxes are entities, not connectors.
- confidence is your probability that the element was read correctly. Give lower values to small, blurred or ambiguous text and to connectors you are not sure are drawn.`,

  /* engine "claude" */
  async readWithClaude(imageBlob, tier) {
    if (!Recognition.available()) throw new Error("Claude vision only works when this page is opened in Claude.");
    const image = await Recognition.shrink(imageBlob);
    const reply = await Recognition.claudeApi.json(Recognition.PROMPT, { images: [image], modelTier: tier });
    return Recognition.clean(reply);
  },

  /* engine "demo" */
  readDemo(sampleId) {
    const sample = Samples.find(s => s.id === sampleId);
    if (!sample) throw new Error("The scripted demo only works for the 3 built-in samples.");
    return Recognition.clean(clone(sample.recorded));
  },

  /* big photos are scaled down to 2000px before sending */
  async shrink(blob) {
    const img = await new Promise((ok, fail) => { const i = new Image(); i.onload = () => ok(i); i.onerror = fail; i.src = URL.createObjectURL(blob); });
    const scale = Math.min(1, 2000 / Math.max(img.naturalWidth, img.naturalHeight));
    if (scale === 1 && blob.size < 4.5e6) return blob;
    const c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * scale);
    c.height = Math.round(img.naturalHeight * scale);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    return new Promise(ok => c.toBlob(ok, "image/png"));
  },

  /* never trust the JSON reply blindly: fix missing fields, wrong types and out-of-range numbers */
  clean(reply) {
    const text = v => (v == null ? "" : String(v).trim());
    const conf = v => (Number.isFinite(Number(v)) ? Math.min(1, Math.max(0, Number(v))) : 0.8);
    const list = v => (Array.isArray(v) ? v : []);

    const raw = { notation: text(reply?.notation) || "other", entities: [], connectors: [] };
    for (const e of list(reply?.entities)) {
      if (!text(e.label)) continue; // an entity without a name is useless
      raw.entities.push({
        label: text(e.label),
        weak: !!e.weak,
        bbox: list(e.bbox).length === 4 ? e.bbox.map(Number) : null,
        confidence: conf(e.confidence),
        attributes: list(e.attributes).filter(a => text(a.text)).map(a => ({
          text: text(a.text), type_text: text(a.type_text), markers: list(a.markers).map(text), confidence: conf(a.confidence),
        })),
      });
    }
    for (const c of list(reply?.connectors)) {
      raw.connectors.push({
        end1_entity: text(c.end1_entity), end1_symbol: text(c.end1_symbol),
        end2_entity: text(c.end2_entity), end2_symbol: text(c.end2_symbol),
        label: text(c.label), confidence: conf(c.confidence),
      });
    }
    return raw;
  },
};
