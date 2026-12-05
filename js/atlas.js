/* Sky atlas on Aladin Lite v3 (CDS). Photos are placed with their plate-solved WCS,
   field outlines are drawn from the same WCS, and "Verify" overlays Gaia DR3 stars. */
(function () {
  const $ = (id) => document.getElementById(id);
  const SURVEYS = { mellinger: "CDS/P/Mellinger/color", dss: "CDS/P/DSS2/color", gaia: "CDS/P/DM/flux-color-Rp-G-Bp/I/355/gaiadr3", halpha: "CDS/P/Finkbeiner", ir: "CDS/P/2MASS/color" };
  const GC = [266.405, -28.936];
  let aladin, mode = "auto", base = "", showPhotos = true, showFP = true, selected = null, touring = false, verifyCat = null, conOverlay = null, fpOverlay;
  const layers = {}, userOp = {};
  const P = U.sorted();

  /* ---------- pins & list ---------- */
  const pins = {};
  P.forEach((p) => {
    const el = document.createElement("div"); el.className = "apin";
    el.innerHTML = `<div class="pdot"></div><span class="lbl">${p.title}</span>`; el.onclick = () => fly(p);
    $("pins").append(el); pins[p.id] = el;
  });
  function list(q = "") {
    q = q.toLowerCase();
    $("list").innerHTML = P.filter((p) => (p.title + p.catalog + p.constellation + p.type).toLowerCase().includes(q)).map((p) =>
      `<div class="it ${selected === p ? "on" : ""}" data-id="${p.id}"><img src="${U.src(p, "thumb")}" alt="" loading="lazy"><div><b>${p.title}</b><span>${(p.catalog || p.type).toUpperCase()}</span></div><span>${U.fmtAngle(U.fov(p)[0])}</span></div>`).join("");
    $("list").querySelectorAll(".it").forEach((el) => (el.onclick = () => fly(U.byId(el.dataset.id))));
  }
  $("q").oninput = (e) => list(e.target.value); list();

  /* ---------- info card ---------- */
  const side = document.querySelector(".side");
  const closeList = () => { side.classList.remove("open"); document.getElementById("t-list")?.classList.remove("on"); };
  document.getElementById("t-list").onclick = () => { const on = side.classList.toggle("open"); document.getElementById("t-list").classList.toggle("on", on); if (on) $("info").classList.remove("on"); };
  function info(p) {
    closeList();
    selected = p; list($("q").value);
    if (!p) return $("info").classList.remove("on");
    const o = userOp[p.id] ?? 1;
    $("info").innerHTML = `<button class="info-x" aria-label="Close" title="Close">✕</button><div class="label">${U.no(p)} · ${p.type} · ${p.constellation}</div><h3>${p.title}</h3>
      <div class="label"><b>${U.fmtH(U.hours(p))}</b> · ${U.fmtDist(p.distanceLy)} · ${U.fmtAngle(U.fov(p)[0])} field</div>
      <div class="label" style="margin-top:6px">${p.solve?.solved ? `Plate solved · ${p.solve.matched} stars · ${p.solve.rmsArcsec}″ RMS` : "Approximate placement"}</div>
      <div class="op"><span class="label">Survey</span><input type="range" min="0" max="100" value="${o * 100}" id="op"><span class="label">Photo</span></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><a class="btn sm" href="photo.html?id=${p.id}">Open photograph →</a>${["localhost", "127.0.0.1"].includes(location.hostname) ? `<a class="btn line sm" href="studio.html#edit=${p.id}">Edit position &amp; rotation</a>` : ""}</div>`;
    const r = $("op"); U.fill(r); r.oninput = () => { U.fill(r); userOp[p.id] = r.value / 100; };
    $("info").querySelector(".info-x").onclick = () => { info(null); drawFootprints(); };
    $("info").classList.add("on");
  }

  /* ---------- layers ---------- */
  function addLayer(p) {
    if (layers[p.id]) return;
    layers[p.id] = "loading";
    const img = A.image(new URL(p.image.final, location.href).href, { name: p.id, imgFormat: "jpeg", wcs: Sky.toFITS(p.wcs) });
    aladin.setOverlayImageLayer(img, p.id);
    img.setOpacity(0); layers[p.id] = img;
  }
  function drawFootprints() {
    fpOverlay.removeAll();
    if (!showFP) return;
    P.forEach((p) => fpOverlay.add(A.polygon(Sky.wcsCorners(p.wcs), { color: p === selected ? "#ffffff" : "rgba(242,240,235,0.4)", lineWidth: p === selected ? 2 : 1 })));
  }
  function setSurvey(id) { if (id === base) return; base = id; aladin.setImageSurvey(SURVEYS[id]); }

  function fly(p, done) {
    info(p); addLayer(p); drawFootprints(); history.replaceState(null, "", "#" + p.id);
    const [ra, dec] = U.centre(p), target = U.fov(p)[0] * 1.7, cur = aladin.getFov()[0];
    const far = cur < 40 && Sky.sep(...aladin.getRaDec(), ra, dec) > cur;
    if (far) aladin.zoomToFoV(Math.min(90, Math.max(cur * 3, 40)), 1.2);
    setTimeout(() => { aladin.animateToRaDec(ra, dec, 2.2); setTimeout(() => aladin.zoomToFoV(target, 2.2, done), 900); }, far ? 1200 : 0);
  }

  /* ---------- per-frame ---------- */
  // Per-frame work is kept tiny: only touch the DOM / Aladin when something actually changed.
  const touchUI = matchMedia("(pointer: coarse)").matches;
  const last = {}; let hudText = "", survTimer = 0, gesture = false;
  function tick() {
    const fov = aladin.getFov()[0];
    // auto survey: wait until the zoom has settled (never swap imagery mid-pinch)
    if (mode === "auto") {
      const want = fov < 7 ? "dss" : fov > 11 ? "mellinger" : base;
      if (want !== base) { if (!survTimer) survTimer = setTimeout(() => { survTimer = 0; if (!gesture) { const f = aladin.getFov()[0]; setSurvey(f < 7 ? "dss" : f > 11 ? "mellinger" : base); } }, 450); }
      else if (survTimer) { clearTimeout(survTimer); survTimer = 0; }
    }
    for (const p of P) {
      const el = pins[p.id], [ra, dec] = U.centre(p), pf = U.fov(p)[0], c = last[p.id] || (last[p.id] = {});
      const near = Math.min(1, Math.max(0, (pf * 6 - fov) / (pf * 4)));
      if (near > 0) addLayer(p);
      const L = layers[p.id], op = showPhotos ? Math.round(near * (userOp[p.id] ?? 1) * 50) / 50 : 0;
      if (L && L !== "loading" && op !== c.op) { L.setOpacity(op); c.op = op; }
      const xy = aladin.world2pix(ra, dec), vis = !!xy && showPhotos;
      if (vis !== c.vis) { el.style.display = vis ? "" : "none"; c.vis = vis; }
      if (!vis) continue;
      const x = Math.round(xy[0] * 2) / 2, y = Math.round(xy[1] * 2) / 2;
      if (x !== c.x || y !== c.y) { el.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`; c.x = x; c.y = y; }
      const hidden = near > 0.6, lbl = fov < 70;
      if (hidden !== c.hidden) { el.style.opacity = hidden ? 0 : 1; el.style.pointerEvents = hidden || touchUI ? "none" : "auto"; c.hidden = hidden; }
      if (lbl !== c.lbl) { el.classList.toggle("lbl-on", lbl); c.lbl = lbl; }
    }
    if ($("hud").offsetParent) { // the readout is hidden on phones: don't rebuild it there
      const [ra, dec] = aladin.getRaDec();
      const t = `RA <b>${U.fmtRA(ra)}</b> · DEC <b>${U.fmtDec(dec)}</b><br>FIELD <b>${U.fmtAngle(fov)}</b> · ${({ auto: base === "dss" ? "DSS2 COLOUR" : "MELLINGER", gaia: "GAIA DR3", halpha: "Hα (FINKBEINER)", ir: "2MASS INFRARED" })[mode]}`;
      if (t !== hudText) { $("hud").innerHTML = t; hudText = t; }
    }
    requestAnimationFrame(tick);
  }
  // Touch: pins never block a pan/pinch; a quick tap near a dot flies to it instead.
  (() => {
    const sky = document.getElementById("sky"), downs = new Map(); let t0 = 0, start = null;
    sky.addEventListener("pointerdown", (e) => { downs.set(e.pointerId, e); gesture = true; if (downs.size === 1) { t0 = performance.now(); start = [e.clientX, e.clientY]; } else start = null; }, true);
    const end = (e) => {
      downs.delete(e.pointerId);
      if (!downs.size) {
        gesture = false;
        if (start && e.type === "pointerup" && performance.now() - t0 < 450 && Math.hypot(e.clientX - start[0], e.clientY - start[1]) < 10) {
          let best = null, bd = touchUI ? 30 : 16;
          for (const p of P) { const c = last[p.id]; if (!c || !c.vis || c.hidden) continue; const d = Math.hypot(c.x - e.clientX, c.y - e.clientY); if (d < bd) { bd = d; best = p; } }
          if (best) fly(best);
        }
      }
    };
    sky.addEventListener("pointerup", end, true); sky.addEventListener("pointercancel", end, true);
  })();

  /* ---------- constellations (d3-celestial lines) ---------- */
  async function constellations(on) {
    if (!on) { conOverlay && conOverlay.hide(); return; }
    if (!conOverlay) {
      conOverlay = A.graphicOverlay({ color: "rgba(242,240,235,0.35)", lineWidth: 1 }); aladin.addOverlay(conOverlay);
      const gj = await Sky.constellationLines();
      gj.features.forEach((f) => f.geometry.coordinates.forEach((line) => conOverlay.add(A.polyline(line.map(([l, d]) => [(l + 360) % 360, d])))));
    }
    conOverlay.show();
  }

  /* ---------- tour ---------- */
  async function tour() {
    for (const p of P) { if (!touring) break; await new Promise((r) => fly(p, r)); await new Promise((r) => setTimeout(r, 4500)); }
    touring = false; $("t-tour").textContent = "▶ Tour"; $("t-tour").classList.remove("on");
  }

  A.init.then(() => {
    aladin = window.sky = A.aladin("#sky", {
      survey: SURVEYS.mellinger, fov: 300, projection: "AIT", cooFrame: "galactic", target: "0 +0", backgroundColor: "rgb(7,8,11)",
      showReticle: false, showZoomControl: false, showFullscreenControl: false, showLayersControl: false, showGotoControl: false, showFrame: false,
      showCooGridControl: false, showSimbadPointerControl: false, showProjectionControl: false, showSettingsControl: false, showShareControl: false,
      showStatusBar: false, showContextMenu: false, showCooLocation: false, showFov: false,
    });
    base = "mellinger";
    const bg = () => { try { aladin.setBackgroundColor("rgb(8,9,11)"); } catch (e) {} };
    bg(); setTimeout(bg, 800); setTimeout(bg, 2500);
    document.querySelector(".loading").remove();
    fpOverlay = A.graphicOverlay({ lineWidth: 1 }); aladin.addOverlay(fpOverlay); drawFootprints();
    requestAnimationFrame(tick);
    const start = location.hash && U.byId(location.hash.slice(1)); if (start) setTimeout(() => fly(start), 1000);

    document.querySelectorAll("[data-s]").forEach((b) => (b.onclick = () => {
      document.querySelectorAll("[data-s]").forEach((x) => x.classList.toggle("on", x === b));
      mode = b.dataset.s; if (mode !== "auto") setSurvey(mode); else { base = ""; }
      if (mode === "gaia") setTimeout(() => { const L = aladin.getBaseImageLayer(); L?.setGamma && (L.setGamma(1.6), L.setBrightness(-0.12), L.setSaturation(0.3)); }, 300);
    }));
    const tog = (id, fn) => ($(id).onclick = () => { const on = !$(id).classList.contains("on"); $(id).classList.toggle("on", on); fn(on); });
    tog("t-photos", (on) => (showPhotos = on));
    tog("t-fp", (on) => { showFP = on; drawFootprints(); });
    tog("t-con", constellations);
    tog("t-grid", (on) => aladin.setCooGrid({ enabled: on, color: "rgb(242,240,235)", opacity: 0.25, labelSize: 11 }));
    // Verify: fetch catalog stars for the current view (same CDS/CfA mirror chain the plate solver uses)
    let vOn = false, vKey = "", vTimer;
    const verifyNow = async () => {
      const fov = aladin.getFov()[0], [ra, dec] = aladin.getRaDec();
      if (fov > 4) { $("vnote").textContent = "VERIFY: ZOOM IN BELOW 4° TO LOAD CATALOG STARS"; return; }
      const key = `${ra.toFixed(2)},${dec.toFixed(2)},${fov.toFixed(2)}`; if (key === vKey) return; vKey = key;
      $("vnote").textContent = "VERIFY: LOADING CATALOG STARS…";
      try {
        const cat = await Sky.catalogStars(ra, dec, fov * 0.75, fov);
        if (!vOn) return;
        verifyCat = verifyCat || A.catalog({ name: "verify", color: "#ffffff", sourceSize: 16, shape: "circle" });
        if (!verifyCat.view) aladin.addCatalog(verifyCat);
        verifyCat.removeAll(); verifyCat.addSources(cat.stars.map((s) => A.source(s.ra, s.dec)));
        verifyCat.show();
        $("vnote").textContent = `VERIFY: ${cat.stars.length} ${cat.source.toUpperCase()} STARS CIRCLED. ON A CORRECTLY PLACED PHOTO, ITS STARS SIT INSIDE THE CIRCLES.`;
      } catch (e) { $("vnote").textContent = "VERIFY: CATALOG SERVICE UNAVAILABLE, TRY AGAIN SHORTLY"; vKey = ""; }
    };
    tog("t-verify", (on) => {
      vOn = on; $("vnote").style.display = on ? "block" : "none"; clearInterval(vTimer);
      if (on) { vKey = ""; verifyNow(); vTimer = setInterval(verifyNow, 1500); } else verifyCat && verifyCat.hide();
    });
    $("t-reset").onclick = () => { touring = false; info(null); drawFootprints(); history.replaceState(null, "", location.pathname); aladin.animateToRaDec(GC[0], GC[1], 1.5); aladin.zoomToFoV(300, 1.5); };
    $("t-tour").onclick = () => { touring = !touring; $("t-tour").classList.toggle("on", touring); $("t-tour").textContent = touring ? "■ Stop" : "▶ Tour"; if (touring) tour(); };
  });
})();
