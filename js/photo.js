/* Photo page: viewer tools driven by the plate-solved WCS, story, specs, facts, integration. */
(function () {
  const $ = (id) => document.getElementById(id);
  const id = new URLSearchParams(location.search).get("id");
  const list = U.sorted(), p = U.byId(id) || list[0];
  if (!p) { location.replace("archive.html"); return; }
  const w = p.wcs, sc = Sky.wcsScale(w), [cra, cdec] = U.centre(p), [fw, fh] = U.fov(p);
  document.title = `${p.title} · ${SITE.name}`;

  /* ---------- viewer ---------- */
  const img = $("main"), ov = $("ov");
  img.src = U.src(p, "lg"); img.alt = p.title; img.decoding = "async";
  ov.setAttribute("viewBox", `0 0 ${w.w} ${w.h}`);
  $("hud-no").textContent = `${U.no(p)} · ${p.constellation.toUpperCase()}`;
  $("hud-title").textContent = p.title.toUpperCase();
  $("hud-solve").innerHTML = p.solve?.solved
    ? `PLATE SOLVED<br><b>${p.solve.matched}</b> ${p.solve.catalog.toUpperCase()} STARS · <b>${p.solve.rmsArcsec}″</b> RMS<br>${sc * 3600 > 0 ? (sc * 3600).toFixed(2) : "—"}″/PX · ROT <b>${p.solve.rotation}°</b>`
    : p.solve?.manual ? `PLACED BY HAND<br>ROT <b>${p.solve.rotation}°</b> · ${(sc * 3600).toFixed(2)}″/PX` : `APPROXIMATE PLACEMENT<br>(not plate solved)`;
  $("b-atlas").href = `atlas.html#${p.id}`;

  const fitFrame = () => { // size the frame to the displayed image so overlays line up
    $("frame").style.width = img.offsetWidth + "px"; $("frame").style.height = img.offsetHeight + "px"; // layout size, unaffected by zoom
  };
  img.onload = fitFrame; addEventListener("resize", fitFrame);

  // live RA/Dec under the cursor
  const pix = (e) => { const r = img.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * w.w, ((e.clientY - r.top) / r.height) * w.h, r]; };
  const touch = matchMedia("(pointer: coarse)").matches;
  const tools = { loupe: !touch, annotate: false, grid: false, moon: false, compare: false };
  document.querySelector(".dock [data-t=loupe]")?.classList.toggle("on", tools.loupe);
  if (touch) document.querySelector(".dock [data-t=loupe]")?.remove(); // no hover on touch screens: pinch to zoom instead
  const loupe = $("loupe");
  $("viewer").addEventListener("pointermove", (e) => {
    const [x, y, r] = pix(e), inside = x >= 0 && y >= 0 && x <= w.w && y <= w.h;
    if (inside) { const [ra, dec] = Sky.pix2world(w, x, y); $("hud-cursor").innerHTML = `RA <b>${U.fmtRA(ra)}</b><br>DEC <b>${U.fmtDec(dec)}</b>`; }
    if (tools.loupe && !tools.compare && inside && !document.documentElement.classList.contains("zoomed")) {
      const Z = 3, v = $("viewer").getBoundingClientRect();
      loupe.style.display = "block"; loupe.style.left = e.clientX - v.left - 120 + "px"; loupe.style.top = e.clientY - v.top - 120 + "px";
      loupe.style.backgroundImage = `url(${img.currentSrc || img.src})`; loupe.style.backgroundSize = `${r.width * Z}px ${r.height * Z}px`;
      loupe.style.backgroundPosition = `${-(e.clientX - r.left) * Z + 120}px ${-(e.clientY - r.top) * Z + 120}px`;
    } else loupe.style.display = "none";
    if (dragging) { split = Math.min(1, Math.max(0, x / w.w)); wipe(); }
  });
  $("viewer").addEventListener("pointerleave", () => (loupe.style.display = "none"));

  /* overlays drawn in image pixel space */
  const lw = w.w / 900;
  function drawOverlay() {
    let s = "";
    if (tools.grid) s += gridSVG();
    if (tools.annotate) s += (p.objects || []).map((o) => {
      const q = Sky.world2pix(w, o.ra, o.dec); if (!q) return "";
      const rad = Math.max(18 * lw, (o.sizeArcmin || 0) / 60 / sc / 2), main = o.id === p.title || String(p.catalog).includes(o.id.split(" · ")[0]);
      const col = main ? "#ffffff" : o.named ? "rgba(242,240,235,.9)" : "rgba(242,240,235,.55)";
      return `<g><circle cx="${q[0]}" cy="${q[1]}" r="${rad}" fill="none" stroke="${col}" stroke-width="${1.3 * lw}" stroke-dasharray="${main ? "none" : `${6 * lw} ${4 * lw}`}"/>
        <line x1="${q[0] + rad * 0.71}" y1="${q[1] - rad * 0.71}" x2="${q[0] + rad * 0.71 + 14 * lw}" y2="${q[1] - rad * 0.71 - 14 * lw}" stroke="${col}" stroke-width="${lw}"/>
        <text x="${q[0] + rad * 0.71 + 17 * lw}" y="${q[1] - rad * 0.71 - 16 * lw}" fill="${col}" font-family="JetBrains Mono, monospace" font-size="${12 * lw}" letter-spacing="${0.5 * lw}">${o.id.toUpperCase()}</text></g>`;
    }).join("");
    if (tools.moon) {
      const r = 0.2589 / sc, cx = w.w - r - 30 * lw, cy = w.h - r - 30 * lw; // Moon is 0.518° across
      s += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="rgba(233,230,220,.12)" stroke="#e9e6dc" stroke-width="${1.4 * lw}"/>
        <text x="${cx}" y="${cy - r - 10 * lw}" text-anchor="middle" fill="#e9e6dc" font-family="JetBrains Mono, monospace" font-size="${11 * lw}">FULL MOON · TO SCALE</text>`;
    }
    ov.innerHTML = s;
  }
  function gridSVG() {
    // pick a "nice" step for ~4–8 lines across the field
    const steps = [1 / 60, 2 / 60, 5 / 60, 10 / 60, 15 / 60, 0.5, 1, 2, 5, 10];
    const dstep = steps.find((s) => fh / s <= 6) || 10, cosd = Math.max(0.15, Math.cos((cdec * Math.PI) / 180));
    const rstep = steps.find((s) => (fw / cosd) / s <= 6) || 10;
    const corners = Sky.wcsCorners(w).concat([[cra, cdec]]);
    const decs = corners.map((c) => c[1]), dmin = Math.min(...decs) - dstep, dmax = Math.max(...decs) + dstep;
    const rr = corners.map((c) => { let d = c[0] - cra; if (d > 180) d -= 360; if (d < -180) d += 360; return d; });
    const span = (Math.max(...rr.map(Math.abs)) + rstep) * 1.2;
    let s = `<g fill="none" stroke="rgba(242,240,235,.28)" stroke-width="${lw}">`, labels = "";
    const line = (pts) => { const q = pts.map(([a, d]) => Sky.world2pix(w, a, d)).filter(Boolean); return q.length > 1 ? `<polyline points="${q.map((v) => v.join(",")).join(" ")}"/>` : ""; };
    for (let d = Math.ceil(dmin / dstep) * dstep; d <= dmax; d += dstep) {
      if (Math.abs(d) > 89.9) continue;
      const pts = []; for (let k = -40; k <= 40; k++) pts.push([cra + (k / 40) * span, d]); s += line(pts);
      const q = Sky.world2pix(w, cra - span * 0.0, d); if (q && q[1] > 10 * lw && q[1] < w.h - 10 * lw) labels += `<text x="${6 * lw}" y="${q[1] - 4 * lw}" font-size="${10 * lw}">${U.fmtDec(d)}</text>`;
    }
    const r0 = Math.floor((cra - span) / rstep) * rstep;
    for (let a = r0; a <= cra + span; a += rstep) {
      const pts = []; for (let k = 0; k <= 40; k++) pts.push([a, dmin + (k / 40) * (dmax - dmin)]); s += line(pts);
      const q = Sky.world2pix(w, a, cdec); if (q && q[0] > 30 * lw && q[0] < w.w - 30 * lw) labels += `<text x="${q[0] + 4 * lw}" y="${w.h - 8 * lw}" font-size="${10 * lw}">${U.fmtRA((a + 360) % 360).slice(0, 7)}</text>`;
    }
    return s + `</g><g fill="rgba(242,240,235,.7)" font-family="JetBrains Mono, monospace">${labels}</g>`;
  }

  /* survey comparison: DSS2 rendered by hips2fits with OUR WCS, so it is pixel-aligned */
  let split = 0.5, dragging = false;
  function wipe() {
    $("survey").style.clipPath = `inset(0 ${(1 - split) * 100}% 0 0)`;
    $("bar").style.left = split * 100 + "%";
  }
  $("bar").addEventListener("pointerdown", (e) => { dragging = true; e.preventDefault(); });
  addEventListener("pointerup", () => (dragging = false));
  function compare(on) {
    $("survey").style.display = $("bar").style.display = on ? "" : "none";
    if (on && !$("survey").src) {
      const k = Math.min(1, 1400 / w.w), sw = { ...w, w: Math.round(w.w * k), h: Math.round(w.h * k), crpix: [w.crpix[0] * k, w.crpix[1] * k], cd: w.cd.map((r) => r.map((v) => v / k)) };
      $("survey").src = `https://alasky.cds.unistra.fr/hips-image-services/hips2fits?hips=CDS/P/DSS2/color&format=jpg&wcs=${encodeURIComponent(JSON.stringify(Sky.toFITS(sw)))}`;
    }
    wipe();
  }

  const setTool = (t, v) => {
    tools[t] = v ?? !tools[t];
    document.querySelector(`.dock [data-t="${t}"]`)?.classList.toggle("on", tools[t]);
    if (t === "compare") compare(tools.compare); else drawOverlay();
  };
  document.querySelectorAll(".dock [data-t]").forEach((b) => (b.onclick = () => {
    if (b.dataset.t === "full") return document.fullscreenElement ? document.exitFullscreen() : $("viewer").requestFullscreen();
    setTool(b.dataset.t);
  }));
  document.addEventListener("keydown", (e) => {
    if (/INPUT|TEXTAREA/.test(e.target.tagName)) return;
    const k = e.key.toLowerCase();
    if (k === "o") setTool("annotate"); if (k === "l") setTool("loupe"); if (k === "m") setTool("moon");
    if (e.key === "ArrowLeft") location.href = `photo.html?id=${prev.id}`; if (e.key === "ArrowRight") location.href = `photo.html?id=${next.id}`;
  });

  /* ---------- text ---------- */
  $("kind").textContent = `${U.no(p)} // ${p.type.toUpperCase()}`;
  $("title").textContent = p.title;
  $("cat").innerHTML = [p.catalog, p.constellation, U.fmtDate(p.date)].filter(Boolean).join(" · ");
  $("story").innerHTML = (p.story ? `<p><i>“${p.story}”</i></p>` : "") + (p.auto?.paragraphs || []).map((t) => `<p>${t}</p>`).join("");
  $("light").innerHTML = p.distanceLy ? `The light in this photograph left ${p.title} ${U.lightLeft(p.distanceLy)}. It travelled ${U.fmtNum(p.distanceLy)} years to reach the sensor.` : "Distance unknown.";
  $("objs").innerHTML = (p.objects || []).map((o) => `<span>${o.id}</span>`).join("") || `<span>—</span>`;

  const r = p.rig || {}, h = U.hours(p), n = U.subs(p);
  const fr = r.aperture && r.focal ? `f/${((r.focal * (r.reducer || 1)) / r.aperture).toFixed(1)}` : "";
  $("specs").innerHTML = [
    ["Integration", `${U.fmtH(h)} · ${U.fmtNum(n)} subs`],
    ["Nights", p.nights?.length ? `${p.nights.length} · ${U.fmtDate(p.nights[0])}${p.nights.length > 1 ? " → " + U.fmtDate(p.nights.at(-1)) : ""}` : "—"],
    ["Telescope", [r.scope, r.focal ? `${Math.round(r.focal * (r.reducer || 1))} mm ${fr}` : ""].filter(Boolean).join(" · ")],
    ["Camera", [r.camera, r.sensor === "mono" ? "mono" : r.sensor ? "colour" : "", r.cooling != null ? `${r.cooling} °C` : ""].filter(Boolean).join(" · ")],
    ["Mount", r.mount], ["Guiding", [r.guideScope, r.guideCam].filter(Boolean).join(" · ")], ["Filters", r.filters],
    ["Software", [r.capture, r.processing].filter(Boolean).join(" → ")],
    ["Sky", [p.bortle ? `Bortle ${p.bortle}` : "", p.location].filter(Boolean).join(" · ")],
    ["Moon", p.moon != null ? `${Math.round(p.moon * 100)}% lit (avg)` : ""],
    ["Centre", `${U.fmtRA(cra)} · ${U.fmtDec(cdec)}`],
    ["Field", `${U.fmtAngle(fw)} × ${U.fmtAngle(fh)} · ${(sc * 3600).toFixed(2)}″/px`],
  ].filter(([, v]) => v).map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("");

  const fhm = U.filterHours(p);
  $("fbar").innerHTML = Object.entries(fhm).map(([f, v]) => `<span style="flex:${v};background:${U.filterColor(f)}"></span>`).join("");
  $("flegend").innerHTML = Object.entries(fhm).map(([f, v]) => `<span><i style="background:${U.filterColor(f)}"></i>${U.filterLabel(f)} ${U.fmtH(v)}</span>`).join("");
  const bm = Astro.bestMonths(cra), M = "JFMAMJJASOND";
  $("months").innerHTML = bm.map((v, i) => `<span title="${v > 0.6 ? "Excellent" : v > 0.3 ? "Good" : "Poor"}" style="background:color-mix(in srgb, var(--accent) ${Math.round(v * 85)}%, var(--ink-3))">${M[i]}</span>`).join("");
  $("pal").innerHTML = (p.palette?.colors || []).map((c) => `<span title="${c}" style="flex:1;height:38px;background:${c};border-radius:12px"></span>`).join("");

  const facts = [
    p.derived?.sizeLy && [`${U.fmtNum(+p.derived.sizeLy.toPrecision(2))} ly`, "Width of the frame", `At ${U.fmtDist(p.distanceLy)}, the field spans this far.`],
    [`${Math.sqrt(n).toFixed(1)}×`, "Cleaner than one sub", `Signal-to-noise grows with √N: √${U.fmtNum(n)}.`],
    r.aperture && [`${U.fmtNum((r.aperture / 7) ** 2)}×`, "Light vs. your eye", `A ${r.aperture} mm aperture against a 7 mm dark-adapted pupil.`],
    r.aperture && [`${(116 / r.aperture).toFixed(2)}″`, "Resolving limit", "Dawes limit of the optics; seeing usually sets the real limit."],
    [`${((fw * fh) / (0.518 ** 2 * Math.PI / 4)).toFixed(fw * fh > 1 ? 0 : 1)}`, "Full Moons of sky", `The frame covers ${(fw * fh).toFixed(2)} square degrees.`],
    p.solve?.solved && [`${p.solve.matched}`, "Stars cross-matched", `Against ${p.solve.catalog} to pin the frame to the sky.`],
  ].filter(Boolean).slice(0, 6);
  $("facts").innerHTML = facts.map(([n2, l, d]) => `<div><div class="label">${l}</div><div class="n">${n2}</div><div class="d">${d}</div></div>`).join("");

  $("int").innerHTML = stackerMarkup(p); mountStacker($("int"), p);

  const i = list.indexOf(p), prev = list[(i - 1 + list.length) % list.length], next = list[(i + 1) % list.length];
  $("pn").innerHTML = `<a href="photo.html?id=${prev.id}"><span class="label">← Previous</span><b>${prev.title}</b></a><a href="photo.html?id=${next.id}"><span class="label">Next →</span><b>${next.title}</b></a>`;

  /* ---------- deep zoom ----------
     Pinch, Ctrl/⌘ + scroll, double-click or the Zoom button. Drag to pan while zoomed.
     Plain scrolling still scrolls the page. Past the web image's detail, the full-resolution
     file streams in; overlays, grid and RA/Dec stay locked because they live in the same frame. */
  (() => {
    const frame = $("frame"), stage = document.querySelector(".viewer .stage"), pill = $("hud-zoom");
    const fullW = p.image.fullW || w.w; let z = 1, tx = 0, ty = 0, hiRes = false, loadingHi = false;
    const zMax = () => Math.max(3, (fullW / Math.max(1, img.offsetWidth)) * 1.6);
    const clamp = () => {
      const s = stage.getBoundingClientRect(), mx = Math.max(0, (img.offsetWidth * z - s.width) / 2), my = Math.max(0, (img.offsetHeight * z - s.height) / 2);
      tx = Math.min(mx, Math.max(-mx, tx)); ty = Math.min(my, Math.max(-my, ty));
    };
    const apply = (smooth) => {
      clamp();
      frame.style.transition = smooth ? "transform .5s var(--ease)" : "none";
      frame.style.transform = z > 1.001 ? `translate(${tx}px, ${ty}px) scale(${z})` : "";
      document.documentElement.classList.toggle("zoomed", z > 1.02);
      const pct = Math.round(((z * img.offsetWidth) / fullW) * 100);
      pill.textContent = z > 1.02 ? `${pct >= 98 && pct <= 102 ? "100%" : pct + "%"}${hiRes ? " · full res" : loadingHi ? " · loading full res…" : ""}  ✕` : "";
      pill.style.display = z > 1.02 ? "" : "none";
      maybeHiRes();
    };
    const maybeHiRes = () => {
      if (hiRes || loadingHi || !p.image.full || z * img.offsetWidth < w.w * 0.85) return;
      loadingHi = true;
      const hi = new Image(); hi.decoding = "async";
      hi.onload = () => { img.src = hi.src; hiRes = true; loadingHi = false; apply(); };
      hi.onerror = () => (loadingHi = false);
      hi.src = p.image.full;
    };
    // zoom so the screen point (cx, cy) stays under the cursor
    const zoomAt = (nz, cx, cy, smooth) => {
      nz = Math.min(zMax(), Math.max(1, nz));
      const s = stage.getBoundingClientRect(), ox = cx - (s.left + s.width / 2), oy = cy - (s.top + s.height / 2);
      tx = ox - (ox - tx) * (nz / z); ty = oy - (oy - ty) * (nz / z); z = nz;
      if (z === 1) { tx = 0; ty = 0; }
      apply(smooth);
    };
    stage.addEventListener("wheel", (e) => {
      if (!(e.ctrlKey || e.metaKey || z > 1.02)) return; // plain scroll at fit = page scroll
      e.preventDefault(); zoomAt(z * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0018)), e.clientX, e.clientY);
    }, { passive: false });
    stage.addEventListener("dblclick", (e) => {
      if (z > 1.02) return zoomAt(1, e.clientX, e.clientY, true);
      zoomAt(Math.max(2, fullW / img.offsetWidth), e.clientX, e.clientY, true); // 100% of the full-resolution file
    });
    $("b-zoom").onclick = () => { const s = stage.getBoundingClientRect(); zoomAt(z > 1.02 ? 1 : Math.max(2, fullW / img.offsetWidth), s.left + s.width / 2, s.top + s.height / 2, true); };
    pill.onclick = () => { z = 1; tx = ty = 0; apply(true); };
    // pan + pinch
    const pts = new Map(); let last = null, pinch = null;
    stage.addEventListener("pointerdown", (e) => {
      if (e.target.closest(".wipe-bar, .dock")) return;
      pts.set(e.pointerId, e);
      if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), z }; }
      else if (z > 1.02) { last = e; stage.setPointerCapture(e.pointerId); stage.classList.add("panning"); }
    });
    stage.addEventListener("pointermove", (e) => {
      if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, e);
      if (pinch && pts.size === 2) { const [a, b] = [...pts.values()]; zoomAt(pinch.z * (Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) / pinch.d), (a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2); return; }
      if (last) { tx += e.clientX - last.clientX; ty += e.clientY - last.clientY; last = e; apply(); }
    });
    const up = (e) => { pts.delete(e.pointerId); if (pts.size < 2) pinch = null; if (!pts.size) { last = null; stage.classList.remove("panning"); } };
    stage.addEventListener("pointerup", up); stage.addEventListener("pointercancel", up);
    document.addEventListener("keydown", (e) => {
      if (/INPUT|TEXTAREA/.test(e.target.tagName)) return;
      const s = stage.getBoundingClientRect(), c = [s.left + s.width / 2, s.top + s.height / 2];
      if (e.key === "+" || e.key === "=") zoomAt(z * 1.5, ...c, true);
      if (e.key === "-" || e.key === "_") zoomAt(z / 1.5, ...c, true);
      if (e.key === "0") { z = 1; tx = ty = 0; apply(true); }
    });
    addEventListener("resize", () => apply());
    apply();
  })();
})();
/* Share: the /p/<id>.html link carries a rich preview (photo, title, integration) for Discord, iMessage, Instagram… */
(function () {
  const b = document.getElementById("b-share"), id = new URLSearchParams(location.search).get("id"), p = window.U && U.byId(id);
  if (!b || !p) return;
  const base = (SITE.url || location.origin).replace(/\/$/, "");
  const url = p.image.og ? `${base}/p/${p.id}.html` : `${base}/photo.html?id=${p.id}`;
  b.onclick = async () => {
    try {
      if (navigator.share && matchMedia("(pointer: coarse)").matches) return await navigator.share({ title: p.title, text: `${p.title} · ${SITE.name}`, url });
      await navigator.clipboard.writeText(url);
      const pill = document.getElementById("hud-zoom"), was = pill.style.display, txt = pill.textContent;
      pill.textContent = "Link copied ✓"; pill.style.display = "";
      setTimeout(() => { pill.textContent = txt; pill.style.display = was; }, 1800);
    } catch (e) { prompt("Copy this link:", url); }
  };
})();
