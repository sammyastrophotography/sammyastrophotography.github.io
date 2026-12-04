/* The Studio pipeline: from (final image + one sub + bare info) to a complete archive entry.
   Pipeline.process(input) → { entry, files: { "photos/x.jpg": Blob, ... }, preview } */
(function () {
  const PL = (window.Pipeline = {});
  const WEB_W = 2400, THUMB_W = 760;

  PL.slug = (s) => s.toLowerCase().replace(/[·,]/g, " ").trim().replace(/\s+(?=\d)/g, "").split(/\s+/).slice(0, 3).join("-").replace(/[^a-z0-9\-]/g, "").replace(/-+/g, "-") || "target";
  PL.scaleOf = (rig) => (rig.pixel && rig.focal ? (206.265 * rig.pixel * (rig.binning || 1)) / (rig.focal * (rig.reducer || 1)) : null); // ″/px
  PL.narrowband = (f) => ["Ha", "OIII", "SII", "L-eXtreme", "L-eNhance", "Dual-band"].includes(f);

  const resize = (img, w) => { const c = Sky.toCanvas(img, w); return c; };
  const scaleWCS = (wcs, k) => ({ crval: wcs.crval, crpix: [wcs.crpix[0] * k, wcs.crpix[1] * k], cd: wcs.cd.map((r) => r.map((v) => v / k)), w: Math.round(wcs.w * k), h: Math.round(wcs.h * k) });
  const round = (o, d = 8) => JSON.parse(JSON.stringify(o, (k, v) => (typeof v === "number" ? +v.toFixed(d) : v)));

  PL.process = async ({ final, sub = null, target, rig = {}, session = {}, story = "", distanceLy = null, replaceId = null, log = () => {}, step = () => {} }) => {
    /* 1 · target */
    step("target", "run"); log(`Looking up “${target}”`);
    const info = await Sky.resolve(target);
    if (!info) throw new Error(`Couldn't find “${target}”. Try a catalog name like M42, NGC 7000 or IC 1805.`);
    if (!info.constellation) info.constellation = await Sky.constellationOf(info.ra, info.dec);
    if (distanceLy) info.distanceLy = +distanceLy;
    log(`${info.name} · ${info.type} in ${info.constellation || "?"}${info.distanceLy ? " · " + U.fmtDist(info.distanceLy) : ""}`);
    step("target", "ok");

    /* 2 · plate solve */
    step("solve", "run");
    const fin = final instanceof HTMLImageElement || final instanceof HTMLCanvasElement ? final : await Sky.loadImage(final);
    const W = fin.naturalWidth || fin.width, H = fin.naturalHeight || fin.height;
    const hint = PL.scaleOf(rig) / (session.drizzle || 1);
    const hints = hint ? [hint, rig.sensorW ? (hint * rig.sensorW) / W : null, hint * 2, hint / 2, hint * 3, hint * 1.5, hint / 1.5].filter((h, i, a) => h && a.indexOf(h) === i) : [null];
    let solved = null;
    for (const h of hints) {
      try { log(h ? `Plate solving at ${h.toFixed(2)}″/px` : "Plate solving (no scale hint)"); solved = await Sky.solve(fin, { ra0: info.ra, dec0: info.dec, scaleHint: h, log }); break; }
      catch (e) { log("↳ " + e.message); if (/not responding/.test(e.message)) break; }
    }
    let wcsFull;
    if (solved) { wcsFull = solved.wcs; step("solve", "ok"); }
    else {
      const fov = hint ? (W * hint) / 3600 : (info.sizeArcmin || 60) / 60 * 1.6;
      wcsFull = Sky.simpleWCS(info.ra, info.dec, fov, W, H);
      log(`⚠ Could not plate solve. Placed north-up at the target centre (${fov.toFixed(2)}° wide). You can re-run later.`);
      step("solve", "warn");
    }

    /* 3 · web images */
    step("images", "run");
    const k = Math.min(1, WEB_W / W), web = resize(fin, WEB_W), thumb = resize(fin, THUMB_W);
    const wcs = scaleWCS(wcsFull, k);
    log(`Web image ${web.width}×${web.height}, thumbnail ${thumb.width}×${thumb.height}`);
    step("images", "ok");

    /* 4 · sub registration */
    step("sub", "run");
    let subCanvas, subInfo;
    if (sub) {
      const s = sub instanceof HTMLImageElement || sub instanceof HTMLCanvasElement ? sub : await Sky.loadImage(sub);
      try {
        const reg = Sky.registerSub(s, web, log);
        subCanvas = Sky.renderAlignedSub(s, web, reg);
        subInfo = { simulated: false, matched: reg.matched, rmsPx: +reg.rms.toFixed(2) };
        step("sub", "ok");
      } catch (e) { log("⚠ " + e.message + " Using a simulated sub instead."); }
    }
    if (!subCanvas) { subCanvas = Sky.fakeSub(web); subInfo = { simulated: true }; step("sub", sub ? "warn" : "ok"); if (!sub) log("No sub provided: generated a simulated single exposure"); }

    /* 5 · what's in the frame */
    step("objects", "run");
    let objects = [];
    try { objects = await Sky.objectsInField(wcs); log(`${objects.length} catalogued objects in the frame`); } catch (e) { log("↳ object lookup failed: " + e.message); }
    step("objects", "ok");

    /* 6 · colour + numbers */
    step("write", "run");
    const pal = Sky.palette(web);
    const id = replaceId || uniqueId(PL.slug(info.catalog ? info.catalog.split("·")[0] : info.name));
    const exposures = (session.exposures || []).filter((e) => e.count > 0 && e.sub > 0).map((e) => ({ filter: e.filter, sub: +e.sub, count: +e.count, gain: e.gain || undefined }));
    const scale = Sky.wcsScale(wcs) * 3600, fovW = wcs.w * Sky.wcsScale(wcs), fovH = wcs.h * Sky.wcsScale(wcs);
    const [cra, cdec] = Sky.pix2world(wcs, wcs.w / 2, wcs.h / 2);
    const entry = round({
      id, title: info.name, catalog: info.catalog || "", type: info.type, constellation: info.constellation || "",
      distanceLy: info.distanceLy ?? null, fact: info.fact || "",
      ra: cra, dec: cdec, date: (session.dates || [])[0] || new Date().toISOString().slice(0, 10), nights: session.dates || [],
      image: { final: `photos/${id}.jpg`, thumb: `photos/${id}-thumb.jpg`, sub: `photos/${id}-sub.jpg`, w: wcs.w, h: wcs.h },
      wcs, solve: solved ? { solved: true, matched: solved.matched, catalog: solved.catalog, rmsArcsec: +solved.rmsArcsec.toFixed(2), rotation: +solved.rotation.toFixed(1), flipped: solved.flipped } : { solved: false },
      sub: subInfo, objects, palette: pal,
      rig: { ...rig }, exposures, bortle: session.bortle ? +session.bortle : null, location: session.location || "",
      moon: moonFor(session.dates), story: story.trim(),
      derived: { scaleArcsec: scale, fovW, fovH, sizeLy: info.distanceLy ? 2 * info.distanceLy * Math.tan((fovW * Math.PI) / 360) : null },
      added: new Date().toISOString().slice(0, 10),
    });
    entry.auto = PL.write(entry);
    log("Wrote the description and fact sheet");
    step("write", "ok");

    const files = {
      [entry.image.final]: await Sky.canvasBlob(web, 0.9),
      [entry.image.thumb]: await Sky.canvasBlob(thumb, 0.85),
      [entry.image.sub]: await Sky.canvasBlob(subCanvas.width > web.width ? resize(subCanvas, web.width) : subCanvas, 0.88),
    };
    return { entry, files, preview: { web, solved, wcs } };
  };

  function uniqueId(base) { let id = base, n = 2; while ((window.PHOTOS || []).some((p) => p.id === id)) id = `${base}-${n++}`; return id; }
  function moonFor(dates = []) {
    if (!dates.length) return null;
    const v = dates.map((d) => Astro.moon(new Date(d + "T23:00")).illum);
    return +(v.reduce((a, b) => a + b, 0) / v.length).toFixed(2);
  }

  /* Auto-written text. Deliberately plain: facts from the data, no fluff. */
  PL.write = (e) => {
    const h = U.hours(e), n = U.subs(e), fh = U.filterHours(e), filters = Object.keys(fh);
    const nb = filters.filter(PL.narrowband), nights = e.nights.length;
    const lower = (s) => s.charAt(0).toLowerCase() + s.slice(1);
    const art = (s) => (/^[aeiou]/i.test(s) ? "an" : "a");
    const p1 = `${e.title} is ${art(e.type)} ${lower(e.type)} in ${e.constellation || "the sky"}` + (e.distanceLy ? `, about ${U.fmtDist(e.distanceLy).replace(" ly", " light-years").replace("M light-years", " million light-years")} away.` : ".") + (e.fact ? " " + e.fact : "");
    const gear = [e.rig.scope, e.rig.camera].filter(Boolean).join(" and ");
    let p2 = `This photograph stacks ${U.fmtNum(n)} exposures, ${U.fmtH(h).replace("h", " hours").replace("m", " minutes")} of light` +
      (nights > 1 ? `, collected over ${nights} nights` : "") + (e.bortle ? ` under Bortle ${e.bortle} skies` : "") + (gear ? `, through ${gear}` : "") + ".";
    if (nb.length) p2 += ` Narrowband filters (${nb.map(U.filterLabel).join(", ")}) pass only the light of glowing ${nb.some((f) => /Ha|eXtreme|eNhance|Dual/.test(f)) ? "hydrogen" : ""}${nb.includes("OIII") ? (nb.length > 1 ? " and oxygen" : "oxygen") : ""}${nb.includes("SII") ? " and sulfur" : ""}, cutting through light pollution and moonlight.`;
    if (e.moon != null && e.moon > 0.6) p2 += ` Much of it was shot under a ${Math.round(e.moon * 100)}% Moon.`;
    const named = (e.objects || []).filter((o) => o.id !== e.title && !String(e.catalog).includes(o.id.split(" · ")[0]));
    let p3 = `The frame spans ${U.fmtAngle(e.derived.fovW)} × ${U.fmtAngle(e.derived.fovH)} of sky` + (e.derived.sizeLy ? `, about ${U.fmtNum(+e.derived.sizeLy.toPrecision(2))} light-years across at the distance of ${e.title}.` : ".");
    if (named.length) p3 += ` Also in the field: ${named.slice(0, 5).map((o) => o.id).join(", ")}${named.length > 5 ? ` and ${named.length - 5} more` : ""}.`;
    return { paragraphs: [p1, p2, p3] };
  };

  /* ---------------- saving ---------------- */
  PL.dataFile = (photos) => `/* Generated by studio.html: edit through the Studio, or carefully by hand. */\nwindow.PHOTOS = ${JSON.stringify(photos, null, 1)};\n`;
  PL.hasLocalServer = async () => { try { const r = await fetch("__studio", { cache: "no-store" }); return r.ok && (await r.text()) === "ok"; } catch (e) { return false; } };
  PL.save = async (entry, files, { mode, dirHandle, log = () => {} }) => {
    const photos = [...(window.PHOTOS || []).filter((p) => p.id !== entry.id), entry];
    const all = { ...files, "js/photos-data.js": new Blob([PL.dataFile(photos)], { type: "application/javascript" }) };
    if (mode === "server") {
      for (const [path, blob] of Object.entries(all)) { const r = await fetch(path, { method: "PUT", body: blob }); if (!r.ok) throw new Error(`Saving ${path} failed (${r.status})`); log(`saved ${path}`); }
    } else if (mode === "folder") {
      for (const [path, blob] of Object.entries(all)) {
        const parts = path.split("/"); let dir = dirHandle;
        for (const p of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(p, { create: true });
        const fh = await dir.getFileHandle(parts.at(-1), { create: true }), w = await fh.createWritable(); await w.write(blob); await w.close(); log(`saved ${path}`);
      }
    } else {
      for (const [path, blob] of Object.entries(all)) { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = path.split("/").pop(); a.click(); await new Promise((r) => setTimeout(r, 350)); log(`downloaded ${path}`); }
    }
    window.PHOTOS = photos;
    return photos;
  };
})();
