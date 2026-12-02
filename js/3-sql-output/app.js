const sampleImages = {};

function showView(name) {
  $$(".view").forEach(v => v.classList.toggle("active", v.id === "view-" + name));
  $$(".nav button").forEach(b => b.setAttribute("aria-current", b.dataset.view === name ? "page" : "false"));
  if (name === "sql") renderSQL();
  if (name === "workspace") setTimeout(() => Editor.render(), 0);
}

function setImage(blob, name, sampleId = null) {
  Store.image = { blob, name, sampleId, url: URL.createObjectURL(blob) };
  $("#src-sec").hidden = false;
  $("#src-img").src = Store.image.url;
  $("#src-cap").textContent = name;
  $$("[data-sample]").forEach(b => b.setAttribute("aria-pressed", b.dataset.sample === sampleId));

  $("#engine").value = sampleId && !Recognition.available() ? "demo" : "claude";
  updateEngineNote();
}

function pickSample(id) {
  const sample = Samples.find(s => s.id === id);
  setImage(sampleImages[id], sample.title + ".png", id);
}

function updateEngineNote() {
  const engine = $("#engine").value, note = $("#engine-note"), run = $("#run-btn");
  $("#tier-field").hidden = engine !== "claude";
  if (engine === "claude") {
    note.textContent = Recognition.available()
      ? "Sends the image to Claude. Every element comes back with a confidence value."
      : "Live recognition only works when this page is opened in Claude. Use the scripted demo for the samples.";
    run.disabled = !Store.image || !Recognition.available();
  } else {
    note.textContent = "Replays a pre-written recognition result for this sample, with typical reading errors.";
    run.disabled = !Store.image?.sampleId;
  }
}

function log(lines) {
  $("#log").innerHTML = lines.map(l => `<div><span>${esc(l)}</span></div>`).join("");
}

async function runPipeline() {
  const engine = $("#engine").value, run = $("#run-btn");
  run.disabled = true;
  run.innerHTML = `<span class="spin"></span> Working…`;
  try {
    log(["1 Recognition · " + (engine === "claude" ? "Claude vision…" : "scripted demo")]);

    const raw = engine === "claude"
      ? await Recognition.readWithClaude(Store.image.blob, $("#tier").value)
      : Recognition.readDemo(Store.image.sampleId);

    const sample = Samples.find(s => s.id === Store.image.sampleId);
    const positions = engine === "demo" && sample
      ? Object.fromEntries(sample.gold.entities.map(e => [Names.norm(e.name), [e.x, e.y]]))
      : null;
    const schema = Reconstruct.toSchema(raw, { name: sample?.title || Store.image.name.replace(/\.\w+$/, ""), positions });

    Store.load(schema);
    Editor.notation = schema.notation;
    $("#tb-notation").value = schema.notation;
    log([
      "1 Recognition · " + (engine === "claude" ? "Claude vision" : "scripted demo"),
      `   ${raw.entities.length} entities, ${raw.connectors.length} connectors`,
      "2 Reconstruction · notation " + schema.notation,
      "3 Structured schema built",
      `4 Validation · ${Store.issues.length} flags`,
      `5 Review · ${Store.openIssues().length} items need you`,
    ]);
    showTab("review");
    Editor.fit();
  } catch (e) {
    log(["Stopped: " + (e.message || e)]);
    toast(e.message || String(e));
  } finally {
    run.textContent = "Reconstruct schema";
    updateEngineNote();
  }
}

async function init() {
  Editor.init();

  $$(".nav button").forEach(b => b.onclick = () => showView(b.dataset.view));
  $("#tab-review").onclick = () => showTab("review");
  $("#tab-insp").onclick = () => showTab("insp");
  $("#dialect").onchange = () => renderSQL();
  $("#theme-btn").onclick = () => {
    const dark = document.documentElement.dataset.theme !== "dark";
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    saveLocal("theme", dark ? "dark" : "light");
    $("#theme-btn").textContent = dark ? "Light" : "Dark";
    Editor.render();
  };
  $("#theme-btn").textContent = document.documentElement.dataset.theme === "dark" ? "Light" : "Dark";

  const drop = $("#drop"), fileInput = $("#file-in");
  fileInput.onchange = () => { if (fileInput.files[0]) setImage(fileInput.files[0], fileInput.files[0].name); };
  drop.ondragover = e => { e.preventDefault(); drop.classList.add("over"); };
  drop.ondragleave = () => drop.classList.remove("over");
  drop.ondrop = e => {
    e.preventDefault();
    drop.classList.remove("over");
    const f = e.dataTransfer.files[0];
    if (f?.type.startsWith("image/")) setImage(f, f.name);
  };
  document.addEventListener("paste", e => {
    const f = [...(e.clipboardData?.files || [])].find(x => x.type.startsWith("image/"));
    if (f) setImage(f, "pasted-image.png");
  });
  $("#engine").onchange = updateEngineNote;
  $("#run-btn").onclick = runPipeline;
  $("#blank-btn").onclick = () => { Store.load(emptySchema("Hand-drawn schema")); Editor.addEntity(); };

  Store.onChange(() => {
    $("#tb-undo").disabled = !Store.undoStack.length;
    $("#tb-redo").disabled = !Store.redoStack.length;
    Editor.render();
    renderReview();
    renderInspector();
    if ($("#view-sql").classList.contains("active")) renderSQL();
  });
  renderReview();
  renderInspector();

  $("#samples").innerHTML = Samples.map(s => `<button class="sample" data-sample="${s.id}"><img alt="" id="thumb-${s.id}"><div><b>${esc(s.title)}</b><span>${esc(s.note)}</span></div></button>`).join("");
  for (const s of Samples) {
    sampleImages[s.id] = await schemaToPng(PortableJSON.toSchema(s.gold), s.notation, s.rotate);
    $("#thumb-" + s.id).src = URL.createObjectURL(sampleImages[s.id]);
  }
  $$("[data-sample]").forEach(b => b.onclick = () => pickSample(b.dataset.sample));

  await Recognition.init();

  const draft = loadLocal("draft-v2");
  if (draft?.schema?.entities?.length) {
    if (draft.sampleId) pickSample(draft.sampleId);
    Store.load(draft.schema);
    Editor.notation = draft.schema.notation;
    $("#tb-notation").value = Editor.notation;
    log(["Restored your last session"]);
  } else {
    pickSample("store");
    $("#engine").value = "demo";
    await runPipeline();
  }
  updateEngineNote();
  showView("workspace");
  Editor.fit();
}

init();
