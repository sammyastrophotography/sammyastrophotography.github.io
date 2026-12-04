/* Studio UI: collects the bare inputs, runs Pipeline.process, previews, saves. */
(function () {
  const $ = (id) => document.getElementById(id);
  const CAMS = [ // name, pixel µm, sensor width px, mono/color
    ["ZWO ASI2600MM Pro", 3.76, 6248, "mono"], ["ZWO ASI2600MC Pro", 3.76, 6248, "color"], ["ZWO ASI2600MC Duo", 3.76, 6248, "color"],
    ["ZWO ASI533MM Pro", 3.76, 3008, "mono"], ["ZWO ASI533MC Pro", 3.76, 3008, "color"], ["ZWO ASI294MC Pro", 4.63, 4144, "color"],
    ["ZWO ASI294MM Pro", 4.63, 4144, "mono"], ["ZWO ASI183MM Pro", 2.4, 5496, "mono"], ["ZWO ASI183MC Pro", 2.4, 5496, "color"],
    ["ZWO ASI1600MM Pro", 3.8, 4656, "mono"], ["ZWO ASI071MC Pro", 4.78, 4944, "color"], ["ZWO ASI6200MM Pro", 3.76, 9576, "mono"],
    ["ZWO ASI2400MC Pro", 5.94, 6072, "color"], ["ZWO ASI585MC Pro", 2.9, 3840, "color"], ["ZWO ASI678MC", 2.0, 3840, "color"],
    ["QHY268M", 3.76, 6280, "mono"], ["QHY268C", 3.76, 6280, "color"], ["QHY600M", 3.76, 9576, "mono"], ["QHY294M Pro", 4.63, 4164, "mono"],
    ["Player One Poseidon-M Pro", 3.76, 6244, "mono"], ["Player One Poseidon-C Pro", 3.76, 6244, "color"], ["Player One Ares-C Pro", 3.45, 3008, "color"],
    ["Canon EOS Ra", 5.36, 6720, "color"], ["Canon EOS 6D (modified)", 6.54, 5472, "color"], ["Canon EOS R6", 6.56, 5472, "color"],
    ["Canon EOS Rebel T7i / 800D", 3.72, 6000, "color"], ["Canon EOS 60Da", 4.3, 5184, "color"], ["Nikon D5300", 3.89, 6000, "color"],
    ["Nikon Z6 II", 5.94, 6048, "color"], ["Sony A7 III", 5.93, 6000, "color"], ["Sony A7S III", 8.4, 4240, "color"],
    ["Seestar S50 (built-in)", 2.9, 1080, "color"], ["Dwarf 3 (tele)", 2.0, 3840, "color"],
  ];
  const SCOPES = [ // name, aperture, focal
    ["William Optics RedCat 51", 51, 250], ["William Optics RedCat 61", 61, 300], ["William Optics Zenithstar 61", 61, 360], ["William Optics Zenithstar 73", 73, 430],
    ["William Optics GT81", 81, 478], ["William Optics Pleiades 68", 68, 384], ["Askar FRA400", 72, 400], ["Askar FRA500", 90, 500], ["Askar FRA600", 108, 600], ["Askar 107PHQ", 107, 749],
    ["Sky-Watcher Evostar 72ED", 72, 420], ["Sky-Watcher Evostar 80ED", 80, 600], ["Sky-Watcher Esprit 100ED", 100, 550], ["Sky-Watcher Esprit 120ED", 120, 840],
    ["Sky-Watcher Quattro 150P", 150, 600], ["Sky-Watcher Quattro 200P", 200, 800], ["Celestron RASA 8", 203, 400], ["Celestron RASA 11", 279, 620],
    ["Celestron C8 SCT", 203, 2032], ["Celestron EdgeHD 8", 203, 2032], ["Celestron EdgeHD 11", 279, 2800], ["Takahashi FSQ-106EDX4", 106, 530],
    ["Takahashi FSQ-85EDX", 85, 450], ["Takahashi Epsilon-160ED", 160, 530], ["Sharpstar 61EDPH III", 61, 335], ["Explore Scientific ED80", 80, 480],
    ["Samyang / Rokinon 135mm f/2", 67.5, 135], ["Canon EF 200mm f/2.8L", 71, 200], ["Sigma 105mm f/1.4 Art", 75, 105], ["Sigma 40mm f/1.4 Art", 28.6, 40],
    ["Seestar S50 (built-in)", 50, 250],
  ];
  $("cams").innerHTML = CAMS.map((c) => `<option value="${c[0]}">`).join("");
  $("scopes").innerHTML = SCOPES.map((s) => `<option value="${s[0]}">`).join("");
  $("tlist").innerHTML = TARGETS.map((t) => `<option value="${t[2].split(" · ")[0]}">${t[1]}</option><option value="${t[1]}">${t[2]}</option>`).join("");

  /* ---------------- rig ---------------- */
  const rf = [...document.querySelectorAll("[data-r]")];
  const getRig = () => { const r = {}; rf.forEach((el) => { const v = el.value.trim(); if (v !== "") r[el.dataset.r] = el.type === "number" ? +v : v; }); return r; };
  const setRig = (r = {}) => { rf.forEach((el) => (el.value = r[el.dataset.r] ?? (el.tagName === "SELECT" ? el.options[0].value : ""))); derived(); };
  const rigs = () => JSON.parse(localStorage.getItem("rigs") || "[]");
  function rigList(sel) {
    const R = rigs();
    $("rigsel").innerHTML = `<option value="">New rig…</option>` + R.map((r, i) => `<option value="${i}" ${r.name === sel ? "selected" : ""}>${r.name}</option>`).join("");
  }
  $("rigsel").onchange = () => { const r = rigs()[$("rigsel").value]; setRig(r || {}); localStorage.setItem("rig-last", r ? r.name : ""); };
  $("rig-save").onclick = () => {
    const r = getRig(); if (!r.name) r.name = [r.scope, r.camera].filter(Boolean).join(" + ") || "My rig";
    const R = rigs().filter((x) => x.name !== r.name); R.push(r); localStorage.setItem("rigs", JSON.stringify(R)); localStorage.setItem("rig-last", r.name); rigList(r.name); setRig(r);
  };
  $("rig-del").onclick = () => { const i = $("rigsel").value; if (i === "") return; const R = rigs(); R.splice(i, 1); localStorage.setItem("rigs", JSON.stringify(R)); rigList(); setRig({}); };
  rf.forEach((el) => el.addEventListener("input", () => {
    const k = el.dataset.r, v = el.value.trim();
    if (k === "camera") { const c = CAMS.find((c) => c[0] === v); if (c) { q("pixel").value = c[1]; q("sensorW").value = c[2]; q("sensor").value = c[3]; } }
    if (k === "scope") { const s = SCOPES.find((s) => s[0] === v); if (s) { q("aperture").value = s[1]; q("focal").value = s[2]; } }
    derived();
  }));
  const q = (k) => rf.find((el) => el.dataset.r === k);
  function derived() {
    const r = getRig(), s = Pipeline.scaleOf(r), out = [];
    if (s) out.push(`Image scale <b>${s.toFixed(2)}″/px</b>`);
    if (s && r.sensorW) out.push(`Field ≈ <b>${U.fmtAngle((s * r.sensorW) / 3600)}</b> wide`);
    if (r.aperture && r.focal) out.push(`<b>f/${((r.focal * (r.reducer || 1)) / r.aperture).toFixed(1)}</b>`);
    if (r.aperture) out.push(`Resolving limit <b>${(116 / r.aperture).toFixed(2)}″</b>`, `Gathers <b>${Math.round((r.aperture / 7) ** 2)}×</b> the light of your eye`);
    $("derived").innerHTML = out.join(" &nbsp;·&nbsp; ");
  }
  rigList(localStorage.getItem("rig-last"));
  const last = rigs().find((r) => r.name === localStorage.getItem("rig-last"));
  if (last) setRig(last);

  /* ---------------- exposures ---------------- */
  const FILTERS = ["L", "R", "G", "B", "Ha", "OIII", "SII", "OSC", "Dual-band", "L-eXtreme", "L-eNhance", "UVIR"];
  function addExp(e = {}) {
    const row = document.createElement("div"); row.className = "exp";
    row.innerHTML = `<label class="field"><span>Filter</span><select>${FILTERS.map((f) => `<option ${f === (e.filter || (getRig().sensor === "color" ? "OSC" : "L")) ? "selected" : ""}>${f}</option>`).join("")}</select></label>
      <label class="field"><span>Sub (s)</span><input type="number" value="${e.sub ?? 300}"></label>
      <label class="field"><span>Count</span><input type="number" value="${e.count ?? ""}" placeholder="0"></label>
      <label class="field"><span>Gain</span><input type="number" value="${e.gain ?? ""}" placeholder="—"></label>
      <button class="x" title="Remove">✕</button>`;
    row.querySelector(".x").onclick = () => { row.remove(); total(); };
    row.querySelectorAll("input,select").forEach((el) => (el.oninput = total));
    $("exps").append(row); total();
  }
  const getExps = () => [...$("exps").children].map((r) => { const [f, s, c, g] = r.querySelectorAll("select,input"); return { filter: f.value, sub: +s.value, count: +c.value, gain: g.value ? +g.value : undefined }; });
  function total() {
    const e = getExps().filter((x) => x.count > 0), h = e.reduce((a, x) => a + (x.sub * x.count) / 3600, 0), n = e.reduce((a, x) => a + x.count, 0);
    $("tot").innerHTML = n ? `Total <b>${U.fmtH(h)}</b> · <b>${n}</b> subs · SNR gain over one sub <b>${Math.sqrt(n).toFixed(1)}×</b>` : "Enter how many subs per filter.";
  }
  $("add-exp").onclick = () => addExp();
  addExp();

  /* ---------------- images ---------------- */
  const imgs = { final: null, sub: null };
  function bindDrop(id, key) {
    const d = $(id), inp = d.querySelector("input");
    const take = async (file) => {
      if (!file) return;
      imgs[key] = await Sky.loadImage(file);
      d.classList.add("has"); d.querySelector("img")?.remove();
      const im = document.createElement("img"); im.src = imgs[key].src; d.prepend(im);
      d.querySelector(".label").nextElementSibling.textContent = `${file.name} · ${imgs[key].naturalWidth}×${imgs[key].naturalHeight}`;
      ready();
    };
    inp.onchange = () => take(inp.files[0]);
    d.ondragover = (e) => { e.preventDefault(); d.classList.add("over"); };
    d.ondragleave = () => d.classList.remove("over");
    d.ondrop = (e) => { e.preventDefault(); d.classList.remove("over"); take(e.dataTransfer.files[0]); };
  }
  bindDrop("d-final", "final"); bindDrop("d-sub", "sub");

  /* ---------------- target ---------------- */
  let tTimer;
  $("target").oninput = () => {
    clearTimeout(tTimer); ready();
    const v = $("target").value.trim(); if (!v) return ($("resolved").innerHTML = "");
    const t = Sky.findTarget(v);
    if (t) $("resolved").innerHTML = `<b>${t[1]}</b> · ${t[3]} in ${t[4]} · ${U.fmtDist(t[5])}`;
    else { $("resolved").textContent = "Looking it up…"; tTimer = setTimeout(async () => {
      try { const r = await Sky.resolve(v); $("resolved").innerHTML = r ? `<b>${r.name}</b> · ${r.type}${r.constellation ? " in " + r.constellation : ""} · ${U.fmtRA(r.ra)} ${U.fmtDec(r.dec)}` : "Not found. Try a catalog number."; }
      catch (e) { $("resolved").textContent = "Lookup service unavailable; it will be retried when you process."; }
    }, 700); }
  };
  function ready() {
    const ok = imgs.final && $("target").value.trim();
    $("go").disabled = !ok;
    $("go-why").textContent = ok ? "Takes 10–60 seconds, mostly waiting for the star catalog." : "Add a final image and a target to begin.";
  }

  /* ---------------- existing captures ---------------- */
  $("existing").innerHTML = PHOTOS.length ? PHOTOS.map((p) => `<button data-id="${p.id}">${p.title}</button>`).join("") : `<span class="where">None yet.</span>`;
  $("existing").querySelectorAll("button").forEach((b) => (b.onclick = async () => {
    const p = U.byId(b.dataset.id); editing = p.id;
    $("target").value = p.catalog ? p.catalog.split(" · ")[0] : p.title; $("target").oninput();
    $("dist").value = p.distanceLy || ""; setRig(p.rig); $("exps").innerHTML = ""; (p.exposures || []).forEach(addExp);
    $("dates").value = (p.nights || []).join(", "); $("bortle").value = p.bortle || ""; $("loc").value = p.location || ""; $("story").value = p.story || "";
    imgs.final = await Sky.loadImage(p.image.final); imgs.sub = null;
    const d = $("d-final"); d.classList.add("has"); d.querySelector("img")?.remove(); const im = document.createElement("img"); im.src = p.image.final; d.prepend(im);
    ready(); scrollTo({ top: 0, behavior: "smooth" });
  }));
  let editing = null;

  /* ---------------- run ---------------- */
  const con = $("console"), log = (m) => { con.textContent += "\n" + m; con.scrollTop = 1e9; };
  const step = (s, state) => { const li = document.querySelector(`.pipe li[data-s="${s}"]`); li.className = state; };
  let result = null;
  $("go").onclick = async () => {
    $("go").disabled = true; con.textContent = "Starting…"; $("result").classList.remove("on"); $("preview").innerHTML = "";
    document.querySelectorAll(".pipe li").forEach((li) => (li.className = ""));
    try {
      result = await Pipeline.process({
        final: imgs.final, sub: imgs.sub, target: $("target").value.trim(), distanceLy: $("dist").value || null, rig: getRig(),
        session: { exposures: getExps(), dates: $("dates").value.split(/[,\s]+/).filter((d) => /^\d{4}-\d\d-\d\d$/.test(d)), bortle: $("bortle").value, location: $("loc").value.trim(), drizzle: +$("drizzle").value || 1 },
        story: $("story").value, replaceId: editing, log, step,
      });
      show(result);
    } catch (e) {
      log("✕ " + e.message); document.querySelectorAll(".pipe li.run").forEach((li) => (li.className = "err"));
    }
    $("go").disabled = false;
  };

  function show({ entry, preview }) {
    const c = document.createElement("canvas"); c.width = preview.web.width; c.height = preview.web.height; $("preview").append(c);
    const subImg = new Image(); subImg.src = URL.createObjectURL(result.files[entry.image.sub]);
    const draw = (mode) => {
      const g = c.getContext("2d"); g.drawImage(mode === "sub" ? subImg : preview.web, 0, 0);
      const lw = Math.max(1.5, c.width / 700);
      if (mode === "stars" && preview.solved) {
        g.strokeStyle = "#ffffff"; g.lineWidth = lw;
        preview.solved.matches.forEach((m) => { const k = c.width / preview.solved.wcs.w; g.beginPath(); g.arc(m.x * k, m.y * k, 9 * lw, 0, 7); g.stroke(); });
      }
      if (mode === "objects") drawObjects(g, entry, lw);
    };
    subImg.onload = () => {};
    $("pv-mode").querySelectorAll("button").forEach((b) => (b.onclick = () => { $("pv-mode").querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b)); draw(b.dataset.m); }));
    $("pv-mode").querySelectorAll("button").forEach((x, i) => x.classList.toggle("on", i === 0));
    draw("stars");
    const s = entry.solve;
    $("badges").innerHTML = (s.solved ? `<span class="badge good">✓ Plate solved · ${s.matched} ${s.catalog} stars · ${s.rmsArcsec}″ RMS</span><span class="badge">${entry.derived.scaleArcsec.toFixed(2)}″/px · rotation ${s.rotation}°${s.flipped ? " · mirrored" : ""}</span>` : `<span class="badge warn">⚠ Not solved: approximate placement</span>`) +
      (entry.sub.simulated ? `<span class="badge warn">Simulated sub</span>` : `<span class="badge good">✓ Sub aligned on ${entry.sub.matched} stars</span>`) +
      `<span class="badge">${entry.objects.length} objects</span><span class="badge"><i style="width:10px;height:10px;background:${entry.palette.accent};display:inline-block"></i> accent</span>`;
    $("r-title").textContent = entry.title;
    $("r-sub").textContent = `${entry.catalog} · ${entry.type} · ${entry.constellation} · ${U.fmtH(U.hours(entry))}`;
    $("r-story").innerHTML = (entry.story ? `<p><i>${entry.story}</i></p>` : "") + entry.auto.paragraphs.map((p) => `<p>${p}</p>`).join("");
    $("result").classList.add("on"); $("view").style.display = "none"; $("where").textContent = "";
  }
  function drawObjects(g, e, lw) {
    g.font = `${12 * lw}px JetBrains Mono, monospace`; g.lineWidth = lw;
    e.objects.forEach((o) => {
      const p = Sky.world2pix(e.wcs, o.ra, o.dec); if (!p) return;
      const r = Math.max(14 * lw, ((o.sizeArcmin || 0) / 60 / Sky.wcsScale(e.wcs)) / 2);
      g.strokeStyle = g.fillStyle = o.named ? "#ffffff" : "rgba(242,240,235,.6)";
      g.beginPath(); g.arc(p[0], p[1], r, 0, 7); g.stroke(); g.fillText(o.id, p[0] + r * 0.75 + 4, p[1] - r * 0.75);
    });
  }

  /* ---------------- save ---------------- */
  $("save").onclick = async () => {
    if (!result) return;
    $("save").disabled = true;
    try {
      let mode = "download", dirHandle;
      if (await Pipeline.hasLocalServer()) mode = "server";
      else if (window.showDirectoryPicker) { dirHandle = await showDirectoryPicker({ mode: "readwrite" }); mode = "folder"; }
      $("where").textContent = { server: "Saving into the site folder…", folder: "Writing into the chosen folder…", download: "Downloading files…" }[mode];
      await Pipeline.save(result.entry, result.files, { mode, dirHandle, log });
      $("where").innerHTML = mode === "download"
        ? "Downloaded. Put the images in <code>photos/</code> and replace <code>js/photos-data.js</code>."
        : "Saved. Commit and push with GitHub Desktop to publish.";
      $("view").href = `photo.html?id=${result.entry.id}`; $("view").style.display = "";
      editing = null;
    } catch (e) { log("✕ Save failed: " + e.message); $("where").textContent = "Save failed: " + e.message; }
    $("save").disabled = false;
  };
})();
