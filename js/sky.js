/* Sky: astrometry toolkit that runs entirely in the browser.
   - gnomonic (TAN) projection & WCS helpers
   - star detection in images
   - blind-ish plate solving against Gaia DR3 / Tycho-2 (via CDS VizieR)
   - sub-exposure → final image registration
   - target resolving, constellation lookup, objects-in-field, colour palette
   WCS convention used everywhere on this site (pixel origin top-left, y down):
     [ξ, η] (deg, standard coords about crval) = cd · ([x, y] − crpix)            */
(function () {
  const D = Math.PI / 180;
  const Sky = (window.Sky = {});

  /* ---------------- projections ---------------- */
  Sky.tanProject = (ra, dec, ra0, dec0) => {
    const a = ra * D, d = dec * D, a0 = ra0 * D, d0 = dec0 * D;
    const cosc = Math.sin(d0) * Math.sin(d) + Math.cos(d0) * Math.cos(d) * Math.cos(a - a0);
    return [
      (Math.cos(d) * Math.sin(a - a0)) / cosc / D,
      (Math.cos(d0) * Math.sin(d) - Math.sin(d0) * Math.cos(d) * Math.cos(a - a0)) / cosc / D,
      cosc,
    ];
  };
  Sky.tanDeproject = (xi, eta, ra0, dec0) => {
    const x = xi * D, y = eta * D, d0 = dec0 * D, rho = Math.hypot(x, y);
    if (rho === 0) return [ra0, dec0];
    const c = Math.atan(rho);
    const dec = Math.asin(Math.cos(c) * Math.sin(d0) + (y * Math.sin(c) * Math.cos(d0)) / rho);
    const ra = ra0 * D + Math.atan2(x * Math.sin(c), rho * Math.cos(d0) * Math.cos(c) - y * Math.sin(d0) * Math.sin(c));
    return [((ra / D) % 360 + 360) % 360, dec / D];
  };
  Sky.sep = (ra1, dec1, ra2, dec2) => {
    const a = Math.sin(((dec2 - dec1) * D) / 2) ** 2 + Math.cos(dec1 * D) * Math.cos(dec2 * D) * Math.sin(((ra2 - ra1) * D) / 2) ** 2;
    return (2 * Math.asin(Math.sqrt(a))) / D;
  };
  Sky.pix2world = (w, x, y) => {
    const dx = x - w.crpix[0], dy = y - w.crpix[1];
    return Sky.tanDeproject(w.cd[0][0] * dx + w.cd[0][1] * dy, w.cd[1][0] * dx + w.cd[1][1] * dy, w.crval[0], w.crval[1]);
  };
  Sky.world2pix = (w, ra, dec) => {
    const [xi, eta, cosc] = Sky.tanProject(ra, dec, w.crval[0], w.crval[1]);
    if (cosc <= 0) return null;
    const [[a, b], [c, d]] = w.cd, det = a * d - b * c;
    return [w.crpix[0] + (d * xi - b * eta) / det, w.crpix[1] + (-c * xi + a * eta) / det];
  };
  Sky.wcsScale = (w) => Math.sqrt(Math.abs(w.cd[0][0] * w.cd[1][1] - w.cd[0][1] * w.cd[1][0])); // deg/px
  Sky.wcsRotation = (w) => { // position angle of image "up", degrees east of north
    const [[a, b], [c, d]] = w.cd; // image up = (0,-1) → (−b, −d)
    return ((Math.round((Math.atan2(-b, -d) / D) * 10) / 10) % 360 + 360) % 360;
  };
  Sky.wcsFlipped = (w) => w.cd[0][0] * w.cd[1][1] - w.cd[0][1] * w.cd[1][0] < 0; // mirrored vs. the sky as seen (y-down pixels)
  Sky.wcsCorners = (w) => [[0, 0], [w.w, 0], [w.w, w.h], [0, w.h]].map(([x, y]) => Sky.pix2world(w, x, y));
  // Simple north-up WCS for images with known centre & width (used for fallbacks)
  Sky.simpleWCS = (ra, dec, fovDeg, wpx, hpx, rotDeg = 0) => {
    const s = fovDeg / wpx, r = rotDeg * D;
    // north-up/east-left base [[-s,0],[0,-s]] times a rotation
    return { crval: [ra, dec], crpix: [wpx / 2, hpx / 2], w: wpx, h: hpx,
      cd: [[-s * Math.cos(r), s * Math.sin(r)], [-s * Math.sin(r), -s * Math.cos(r)]] };
  };
  // Our WCS → FITS header for Aladin (FITS: 1-based pixels, y up)
  Sky.toFITS = (w) => ({
    NAXIS: 2, NAXIS1: w.w, NAXIS2: w.h, CTYPE1: "RA---TAN", CTYPE2: "DEC--TAN", RADESYS: "ICRS", EQUINOX: 2000,
    CRVAL1: w.crval[0], CRVAL2: w.crval[1], CRPIX1: w.crpix[0] + 0.5, CRPIX2: w.h - w.crpix[1] + 0.5,
    CD1_1: w.cd[0][0], CD1_2: -w.cd[0][1], CD2_1: w.cd[1][0], CD2_2: -w.cd[1][1],
  });

  Sky.toGal = (ra, dec) => {
    const ap = 192.85948 * D, dp = 27.12825 * D, a = ra * D, d = dec * D;
    const b = Math.asin(Math.sin(d) * Math.sin(dp) + Math.cos(d) * Math.cos(dp) * Math.cos(a - ap));
    let l = 122.93192 - Math.atan2(Math.cos(d) * Math.sin(a - ap), Math.sin(d) * Math.cos(dp) - Math.cos(d) * Math.sin(dp) * Math.cos(a - ap)) / D;
    l = ((l % 360) + 540) % 360 - 180;
    return { l, b: b / D };
  };
  Sky.fromGal = (l, b) => { // inverse, for drawing the galactic plane etc.
    const lr = l * D, br = b * D, dp = 27.12825 * D, ln = 122.93192 * D;
    const dec = Math.asin(Math.sin(br) * Math.sin(dp) + Math.cos(br) * Math.cos(dp) * Math.cos(ln - lr));
    const ra = 192.85948 * D + Math.atan2(Math.cos(br) * Math.sin(ln - lr), Math.sin(br) * Math.cos(dp) - Math.cos(br) * Math.sin(dp) * Math.cos(ln - lr));
    return [((ra / D) % 360 + 360) % 360, dec / D];
  };
  // Hammer–Aitoff (FITS "AIT"), galactic, centred on l=0, east (l+) to the left. Returns 0..1 fractions.
  Sky.hammer = (l, b) => {
    const lr = (((l + 540) % 360) - 180) * D, br = b * D, z = Math.sqrt(1 + Math.cos(br) * Math.cos(lr / 2));
    const x = (2 * Math.SQRT2 * Math.cos(br) * Math.sin(lr / 2)) / z, y = (Math.SQRT2 * Math.sin(br)) / z;
    return [0.5 - x / (4 * Math.SQRT2), 0.5 - y / (2 * Math.SQRT2)];
  };

  /* ---------------- network helpers ---------------- */
  const VIZIER = ["https://vizier.cds.unistra.fr", "https://vizier.cfa.harvard.edu"];
  Sky.fetchAny = (urls, timeout = 45000) => {
    const ctl = new AbortController(); setTimeout(() => ctl.abort(), timeout);
    return Promise.any(urls.map((u) => fetch(u, { signal: ctl.signal }).then((r) => { if (!r.ok) throw new Error(r.status); return r.text(); })))
      .then((t) => { ctl.abort(); return t; });
  };
  Sky.vizier = async (query, timeout = 45000) => {
    const txt = await Sky.fetchAny(VIZIER.map((b) => `${b}/viz-bin/asu-tsv?${query}`), timeout);
    const lines = txt.split("\n").filter((l) => l.trim() && !l.startsWith("#"));
    if (lines.length < 3) return [];
    const head = lines[0].split("\t").map((s) => s.trim());
    return lines.slice(3).map((l) => { const c = l.split("\t"); const o = {}; head.forEach((h, i) => (o[h] = (c[i] || "").trim())); return o; });
  };

  /* catalog stars around a position, brightest first */
  Sky.catalogStars = async (ra, dec, radius, fieldW) => {
    const c = `-c=${ra.toFixed(5)}%20${dec >= 0 ? "%2B" : ""}${dec.toFixed(5)}&-c.rd=${radius.toFixed(3)}`;
    if (fieldW > 1.2) {
      const rows = await Sky.vizier(`-source=I/259/tyc2&${c}&-out=RAmdeg,DEmdeg,VTmag&VTmag=%3C11.5&-sort=VTmag&-out.max=400`);
      return { source: "Tycho-2", stars: rows.map((r) => ({ ra: +r.RAmdeg, dec: +r.DEmdeg, mag: +r.VTmag })).filter((s) => isFinite(s.ra) && isFinite(s.mag)) };
    }
    // Narrow fields need fainter stars: try Gaia DR3, then UCAC4, then Tycho-2 (servers are sometimes slow)
    const lim = fieldW > 0.5 ? 14 : 16, tries = [
      ["Gaia DR3", `-source=I/355/gaiadr3&${c}&-out=RA_ICRS,DE_ICRS,Gmag&Gmag=%3C${lim}&-sort=Gmag&-out.max=400`, (r) => [r.RA_ICRS, r.DE_ICRS, r.Gmag]],
      ["UCAC4", `-source=I/322A/out&${c}&-out=RAJ2000,DEJ2000,f.mag&f.mag=%3C${lim}&-sort=f.mag&-out.max=400&-oc.form=dec`, (r) => [r.RAJ2000, r.DEJ2000, r["f.mag"]]],
      ["Tycho-2", `-source=I/259/tyc2&${c}&-out=RAmdeg,DEmdeg,VTmag&-sort=VTmag&-out.max=400`, (r) => [r.RAmdeg, r.DEmdeg, r.VTmag]],
    ];
    for (const [source, q, f] of tries) {
      try {
        const rows = await Sky.vizier(q, 25000);
        const stars = rows.map((r) => { const [a, d, m] = f(r).map(Number); return { ra: a, dec: d, mag: m }; }).filter((s) => isFinite(s.ra) && isFinite(s.dec));
        if (stars.length >= 20) return { source, stars };
      } catch (e) {}
    }
    throw new Error("Star catalogs are not responding right now. Try again in a minute.");
  };

  /* ---------------- images ---------------- */
  Sky.loadImage = (src) => new Promise((ok, no) => {
    const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => ok(i); i.onerror = () => no(new Error("Could not load image"));
    i.src = src instanceof Blob ? URL.createObjectURL(src) : src;
  });
  Sky.toCanvas = (img, maxW = Infinity) => {
    const W = img.naturalWidth || img.width, H = img.naturalHeight || img.height, k = Math.min(1, maxW / W);
    const c = document.createElement("canvas"); c.width = Math.round(W * k); c.height = Math.round(H * k);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); c.k = k; return c;
  };
  Sky.canvasBlob = (c, q = 0.9) => new Promise((ok) => c.toBlob(ok, "image/jpeg", q));

  /* Star detection. Returns [{x, y, f}] in the ORIGINAL image's pixel coordinates, brightest first. */
  Sky.detectStars = (img, { maxW = 1600, n = 80 } = {}) => {
    const c = Sky.toCanvas(img, maxW), W = c.width, H = c.height, k = c.k;
    const d = c.getContext("2d").getImageData(0, 0, W, H).data;
    const L = new Float32Array(W * H);
    for (let i = 0; i < W * H; i++) L[i] = 0.3 * d[i * 4] + 0.55 * d[i * 4 + 1] + 0.15 * d[i * 4 + 2];
    // background: box blur (radius 12) via integral image
    const I = new Float64Array((W + 1) * (H + 1));
    for (let y = 0; y < H; y++) { let s = 0; for (let x = 0; x < W; x++) { s += L[y * W + x]; I[(y + 1) * (W + 1) + x + 1] = I[y * (W + 1) + x + 1] + s; } }
    const R = 12, box = (x0, y0, x1, y1) => I[y1 * (W + 1) + x1] - I[y0 * (W + 1) + x1] - I[y1 * (W + 1) + x0] + I[y0 * (W + 1) + x0];
    const D0 = new Float32Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const x0 = Math.max(0, x - R), y0 = Math.max(0, y - R), x1 = Math.min(W, x + R + 1), y1 = Math.min(H, y + R + 1);
      D0[y * W + x] = L[y * W + x] - box(x0, y0, x1, y1) / ((x1 - x0) * (y1 - y0));
    }
    // 3×3 smoothing: kills single-pixel noise and hot pixels, keeps stars (which span several pixels)
    const Dm = new Float32Array(W * H);
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x;
      Dm[i] = (D0[i - W - 1] + D0[i - W] + D0[i - W + 1] + D0[i - 1] + D0[i] * 2 + D0[i + 1] + D0[i + W - 1] + D0[i + W] + D0[i + W + 1]) / 10;
    }
    // noise: median absolute deviation of a sample
    const samp = []; for (let i = 0; i < Dm.length; i += 97) samp.push(Math.abs(Dm[i]));
    samp.sort((a, b) => a - b); const sigma = Math.max(0.8, samp[samp.length >> 1] * 1.48);
    const thr = Math.max(6, 6 * sigma), found = [], B = 6;
    for (let y = B; y < H - B; y++) for (let x = B; x < W - B; x++) {
      const v = Dm[y * W + x]; if (v < thr) continue;
      let ok = true;
      for (let j = -2; j <= 2 && ok; j++) for (let i = -2; i <= 2; i++) if (Dm[(y + j) * W + x + i] > v) { ok = false; break; }
      if (!ok) continue;
      // reject extended blobs (nebula knots): ring at r=4 must be much fainter
      let ring = 0; for (let t = 0; t < 8; t++) ring += Dm[Math.round(y + 4 * Math.sin(t * 0.785)) * W + Math.round(x + 4 * Math.cos(t * 0.785))];
      if (ring / 8 > v * 0.6 && L[y * W + x] < 250) continue;
      let f = 0, sx = 0, sy = 0;
      for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) { const u = Math.max(0, Dm[(y + j) * W + x + i]); f += u; sx += u * i; sy += u * j; }
      found.push({ x: (x + sx / f) / k, y: (y + sy / f) / k, f });
    }
    found.sort((a, b) => b.f - a.f);
    const out = [], minD = 6 / k;
    for (const s of found) { if (out.every((o) => Math.abs(o.x - s.x) > minD || Math.abs(o.y - s.y) > minD)) out.push(s); if (out.length >= n) break; }
    return out;
  };
  /* Triangle-similarity matching between two point sets (brightness-independent).
     Finds T mapping A → B: B = s·R(θ)·(x, p·y) + t, with parity p = ±1 detected per triangle.
     opts.scale: [min, max] allowed s;  opts.tol: match tolerance in B units;  opts.k: neighbours. */
  const triangles = (S, k) => {
    const out = [], seen = new Set();
    for (let i = 0; i < S.length; i++) {
      const nb = S.map((q, j) => [j, (q.x - S[i].x) ** 2 + (q.y - S[i].y) ** 2]).filter((p) => p[0] !== i).sort((a, b) => a[1] - b[1]).slice(0, k).map((p) => p[0]);
      for (let a = 0; a < nb.length; a++) for (let b = a + 1; b < nb.length; b++) {
        const id = [i, nb[a], nb[b]].sort((x, y) => x - y); const key = id.join(",");
        if (seen.has(key)) continue; seen.add(key);
        const P = id.map((j) => S[j]);
        const opp = [Math.hypot(P[1].x - P[2].x, P[1].y - P[2].y), Math.hypot(P[2].x - P[0].x, P[2].y - P[0].y), Math.hypot(P[0].x - P[1].x, P[0].y - P[1].y)];
        const ord = [0, 1, 2].sort((x, y) => opp[x] - opp[y]);
        const s0 = opp[ord[0]], s1 = opp[ord[1]], s2 = opp[ord[2]];
        if (s2 < 1e-9 || s0 / s2 < 0.08) continue;
        const v = ord.map((j) => P[j]);
        const o = Math.sign((v[1].x - v[0].x) * (v[2].y - v[0].y) - (v[1].y - v[0].y) * (v[2].x - v[0].x));
        out.push({ u: s0 / s2, w: s1 / s2, v, o, size: s2 });
      }
    }
    return out;
  };
  Sky.matchSets = (A, B, { scale = [0, Infinity], tol, k = 5, kB = 7 } = {}) => {
    const cell = tol * 2, grid = new Map();
    B.forEach((b, i) => { const key = Math.floor(b.x / cell) + "," + Math.floor(b.y / cell); (grid.get(key) || grid.set(key, []).get(key)).push(i); });
    const near = (x, y) => {
      const cx = Math.floor(x / cell), cy = Math.floor(y / cell); let best = -1, bd = tol * tol;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const g = grid.get(cx + i + "," + (cy + j)); if (g) for (const q of g) { const dd = (B[q].x - x) ** 2 + (B[q].y - y) ** 2; if (dd < bd) { bd = dd; best = q; } } }
      return best;
    };
    const TA = triangles(A, k), TB = triangles(B, kB), eps = 0.012, tg = new Map();
    TB.forEach((t) => { const key = Math.floor(t.u / eps) + "," + Math.floor(t.w / eps); (tg.get(key) || tg.set(key, []).get(key)).push(t); });
    let best = { n: 0 };
    for (const ta of TA) {
      const cu = Math.floor(ta.u / eps), cw = Math.floor(ta.w / eps);
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const g = tg.get(cu + i + "," + (cw + j)); if (!g) continue;
        for (const tb of g) {
          if (Math.abs(tb.u - ta.u) > eps || Math.abs(tb.w - ta.w) > eps) continue;
          const s = tb.size / ta.size; if (s < scale[0] || s > scale[1]) continue;
          const p = ta.o === tb.o ? 1 : -1, [a1, a2, a3] = ta.v, [q1, q2, q3] = tb.v;
          const th = Math.atan2(q2.y - q1.y, q2.x - q1.x) - Math.atan2(p * (a2.y - a1.y), a2.x - a1.x);
          const ss = Math.hypot(q2.x - q1.x, q2.y - q1.y) / Math.hypot(a2.x - a1.x, a2.y - a1.y);
          const c = ss * Math.cos(th), sn = ss * Math.sin(th);
          const tx = q1.x - (c * a1.x - sn * p * a1.y), ty = q1.y - (sn * a1.x + c * p * a1.y);
          if (Math.hypot(c * a3.x - sn * p * a3.y + tx - q3.x, sn * a3.x + c * p * a3.y + ty - q3.y) > tol * 2) continue;
          let n = 0;
          for (let q = 0; q < A.length; q++) { const a = A[q]; if (near(c * a.x - sn * p * a.y + tx, sn * a.x + c * p * a.y + ty) >= 0) n++; if (q === 19 && n < 5) break; }
          if (n > best.n) best = { n, c, sn, p, tx, ty, s: ss, th };
        }
      }
    }
    if (!best.n) return null;
    const T = (a) => [best.c * a.x - best.sn * best.p * a.y + best.tx, best.sn * a.x + best.c * best.p * a.y + best.ty];
    best.pairs = []; const used = new Set();
    for (const a of A) { const [x, y] = T(a); const q = near(x, y); if (q >= 0 && !used.has(q)) { used.add(q); best.pairs.push([a, B[q]]); } }
    best.map = T;
    return best;
  };

  // least-squares affine fit: B ≈ M·A + t  → {m: [[a,b],[c,d]], t: [tx,ty], rms}
  Sky.fitAffine = (pairs) => {
    const n = pairs.length; let Sx = 0, Sy = 0, Sxx = 0, Sxy = 0, Syy = 0, Su = 0, Sv = 0, Sux = 0, Suy = 0, Svx = 0, Svy = 0;
    for (const [a, b] of pairs) { Sx += a.x; Sy += a.y; Sxx += a.x * a.x; Sxy += a.x * a.y; Syy += a.y * a.y; Su += b.x; Sv += b.y; Sux += b.x * a.x; Suy += b.x * a.y; Svx += b.y * a.x; Svy += b.y * a.y; }
    const M = [[Sxx, Sxy, Sx], [Sxy, Syy, Sy], [Sx, Sy, n]];
    const solve3 = (M, r) => { // Cramer
      const det = (m) => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
      const d = det(M); return [0, 1, 2].map((c) => det(M.map((row, i) => row.map((v, j) => (j === c ? r[i] : v)))) / d);
    };
    const [a, b, tx] = solve3(M, [Sux, Suy, Su]), [c, d, ty] = solve3(M, [Svx, Svy, Sv]);
    let e = 0; for (const [p, q] of pairs) e += (a * p.x + b * p.y + tx - q.x) ** 2 + (c * p.x + d * p.y + ty - q.y) ** 2;
    return { m: [[a, b], [c, d]], t: [tx, ty], rms: Math.sqrt(e / n) };
  };

  /* ---------------- plate solving ----------------
     img: HTMLImageElement / canvas.  ra0/dec0: rough centre (target coordinates).
     scaleHint: arcsec per pixel of THIS image (from the rig), or null.          */
  Sky.solve = async (img, { ra0, dec0, scaleHint = null, log = () => {} }) => {
    const W = img.naturalWidth || img.width, H = img.naturalHeight || img.height;
    log("Detecting stars in the image");
    const stars = Sky.detectStars(img, { n: 90 });
    if (stars.length < 10) throw new Error(`Only ${stars.length} stars detected — not enough to solve.`);
    log(`Found ${stars.length} stars`);
    const sHint = scaleHint ? scaleHint / 3600 : null;
    const fieldW = sHint ? W * sHint : 3;
    const radius = Math.min(12, Math.hypot(W, H) * (sHint || 3 / W) * 0.5 * 1.35 + fieldW * 0.25);
    log(`Querying star catalog within ${radius.toFixed(2)}° of the target`);
    const cat = await Sky.catalogStars(ra0, dec0, radius, fieldW);
    if (cat.stars.length < 10) throw new Error("Catalog returned too few stars.");
    log(`${cat.stars.length} ${cat.source} reference stars`);
    // project catalog to standard coordinates (deg), scaled to "pixels" of hint size for nicer numbers
    const unit = sHint || fieldW / W;
    const C = cat.stars.map((s) => { const [xi, eta] = Sky.tanProject(s.ra, s.dec, ra0, dec0); return { x: xi / unit, y: -eta / unit, ra: s.ra, dec: s.dec }; });
    // image y goes down, η goes up: we mapped catalog to (ξ, −η) so a north-up east-left image has p = +1 with x mirrored → handled by parity search
    log("Matching star patterns");
    await new Promise((r) => setTimeout(r, 20));
    // catalog is denser than what we detect: widen the catalog-side neighbourhood to compensate
    const inField = C.filter((c) => Math.hypot(c.x, c.y) < Math.hypot(W, H) / 2).length;
    const kB = Math.max(6, Math.min(16, Math.round(5 * 1.3 * Math.max(1, inField * 0.8 / stars.length))));
    const m = Sky.matchSets(stars, C, { scale: sHint ? [0.75, 1.33] : [0.05, 20], tol: 4 * Math.max(1, W / 1600), k: 5, kB });
    if (!m || m.pairs.length < 8) throw new Error(`Could not find a confident match (${m ? m.pairs.length : 0} stars).`);
    // refine: affine fit pixel → standard coords (deg), recentre on image centre, iterate
    let crval = [ra0, dec0], cd, rms, pairs = m.pairs.map(([a, b]) => [a, b]);
    const crpix = [W / 2, H / 2];
    for (let it = 0; it < 3; it++) {
      const P = pairs.map(([a, b]) => { const [xi, eta] = Sky.tanProject(b.ra, b.dec, crval[0], crval[1]); return [{ x: a.x - crpix[0], y: a.y - crpix[1] }, { x: xi, y: eta }]; });
      const f = Sky.fitAffine(P);
      cd = f.m; crval = Sky.tanDeproject(f.t[0], f.t[1], crval[0], crval[1]);
      // re-collect matches with the better model (all catalog stars)
      const w = { crval, crpix, cd, w: W, h: H }, tolPx = 3 * Math.max(1, W / 1600);
      pairs = [];
      for (const a of stars) {
        let best = null, bd = tolPx;
        for (const s of cat.stars) { const p = Sky.world2pix(w, s.ra, s.dec); if (!p) continue; const dd = Math.hypot(p[0] - a.x, p[1] - a.y); if (dd < bd) { bd = dd; best = s; } }
        if (best) pairs.push([a, best]);
      }
      if (pairs.length < 6) throw new Error("Solution did not hold up on refinement.");
    }
    const w = { crval, crpix, cd, w: W, h: H };
    let e = 0; for (const [a, s] of pairs) { const p = Sky.world2pix(w, s.ra, s.dec); e += (p[0] - a.x) ** 2 + (p[1] - a.y) ** 2; }
    rms = Math.sqrt(e / pairs.length) * Sky.wcsScale(w) * 3600;
    const res = { wcs: w, matched: pairs.length, detected: stars.length, catalog: cat.source, rmsArcsec: rms, scaleArcsec: Sky.wcsScale(w) * 3600,
      rotation: Sky.wcsRotation(w), flipped: Sky.wcsFlipped(w), matches: pairs.map(([a, s]) => ({ x: a.x, y: a.y, ra: s.ra, dec: s.dec })) };
    log(`Solved: ${res.matched} stars matched, ${rms.toFixed(2)}″ RMS, ${res.scaleArcsec.toFixed(2)}″/px`);
    return res;
  };

  /* ---------------- sub → final registration ---------------- */
  Sky.registerSub = (sub, fin, log = () => {}) => {
    const A = Sky.detectStars(sub, { n: 70 }), B = Sky.detectStars(fin, { n: 70 });
    log(`Sub: ${A.length} stars · final: ${B.length} stars`);
    if (A.length < 8 || B.length < 8) throw new Error("Not enough stars to align the sub.");
    const W = fin.naturalWidth || fin.width;
    const m = Sky.matchSets(A, B, { scale: [0.2, 5], tol: 4 * Math.max(1, W / 1600), k: 5, kB: 8 });
    if (!m || m.pairs.length < 6) throw new Error("Could not match stars between sub and final.");
    const f = Sky.fitAffine(m.pairs.map(([a, b]) => [a, b]));
    log(`Aligned on ${m.pairs.length} stars, ${f.rms.toFixed(2)} px RMS`);
    return { m: f.m, t: f.t, matched: m.pairs.length, rms: f.rms };
  };
  // Draw the sub into a canvas the size of the final, applying the registration + a matched stretch
  Sky.renderAlignedSub = (sub, fin, reg) => {
    const W = fin.naturalWidth || fin.width, H = fin.naturalHeight || fin.height;
    const c = document.createElement("canvas"); c.width = W; c.height = H;
    const g = c.getContext("2d"); g.fillStyle = "#000"; g.fillRect(0, 0, W, H);
    g.setTransform(reg.m[0][0], reg.m[1][0], reg.m[0][1], reg.m[1][1], reg.t[0], reg.t[1]);
    g.drawImage(sub, 0, 0); g.setTransform(1, 0, 0, 1, 0, 0);
    // match the sub's background level to the final's (subs are usually linear / dark)
    const med = (cv) => { const d = cv.getContext("2d").getImageData(0, 0, cv.width, cv.height).data, h = new Uint32Array(256); let n = 0;
      for (let i = 0; i < d.length; i += 4 * 13) { if (d[i] + d[i + 1] + d[i + 2] === 0) continue; h[(d[i] + d[i + 1] + d[i + 2]) / 3 | 0]++; n++; }
      let a = 0, m = 0; for (; m < 255 && a < n / 2; m++) a += h[m]; return m; };
    const fc = Sky.toCanvas(fin, 800), target = Math.max(8, med(fc)) / 255, cur = Math.max(1, med(c)) / 255;
    if (cur < target * 0.85) {
      const x = cur, y = target, mt = (x * (y - 1)) / (2 * x * y - x - y); // midtones transfer that sends x → y
      const lut = new Uint8ClampedArray(256);
      for (let v = 0; v < 256; v++) { const t = v / 255; lut[v] = 255 * (((mt - 1) * t) / ((2 * mt - 1) * t - mt)); }
      const id = g.getImageData(0, 0, W, H), a = id.data;
      for (let i = 0; i < a.length; i += 4) { a[i] = lut[a[i]]; a[i + 1] = lut[a[i + 1]]; a[i + 2] = lut[a[i + 2]]; }
      g.putImageData(id, 0, 0);
    }
    return c;
  };

  /* Fake a single sub from a final image (for demos / when no sub is provided) */
  Sky.fakeSub = (fin, { rot = 0, dx = 0, dy = 0, seed = 7 } = {}) => {
    const W = fin.naturalWidth || fin.width, H = fin.naturalHeight || fin.height;
    const c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d");
    g.fillStyle = "#000"; g.fillRect(0, 0, W, H);
    g.translate(W / 2 + dx, H / 2 + dy); g.rotate(rot * D); g.drawImage(fin, -W / 2, -H / 2); g.setTransform(1, 0, 0, 1, 0, 0);
    const id = g.getImageData(0, 0, W, H), s = id.data;
    let st = seed; const rnd = () => ((st = (st * 16807) % 2147483647) / 2147483647);
    const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(6.2831853 * rnd());
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4, grad = 26 * (1 - y / H) + 10 * (x / W), lum = gauss() * 26;
      for (let c2 = 0; c2 < 3; c2++) { const sig = s[i + c2] * 0.45; s[i + c2] = sig + grad * (c2 === 0 ? 1.15 : c2 === 1 ? 1 : 0.75) + lum + gauss() * 12 + Math.sqrt(sig + 4) * 1.3 * gauss(); }
      if (rnd() < 0.0005) { s[i] = 255; s[i + 1] = 255 * rnd(); s[i + 2] = 255 * rnd(); }
    }
    g.putImageData(id, 0, 0);
    return c;
  };

  /* ---------------- colour palette (k-means) ---------------- */
  Sky.palette = (img, k = 5) => {
    const c = Sky.toCanvas(img, 96), d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data, px = [];
    for (let i = 0; i < d.length; i += 4) { const r = d[i], g = d[i + 1], b = d[i + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b); if (mx > 45 && mx < 250) px.push([r, g, b, (mx - mn) / mx]); }
    if (px.length < k) return { colors: ["#ff5b3a"], accent: "#ff5b3a" };
    let cen = Array.from({ length: k }, (_, i) => px[Math.floor((i + 0.5) * px.length / k)].slice(0, 3));
    let lab;
    for (let it = 0; it < 12; it++) {
      const sum = cen.map(() => [0, 0, 0, 0]);
      lab = px.map((p) => { let bi = 0, bd = 1e9; cen.forEach((q, j) => { const dd = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2; if (dd < bd) { bd = dd; bi = j; } }); const s = sum[bi]; s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; s[3]++; return bi; });
      cen = cen.map((q, j) => (sum[j][3] ? sum[j].slice(0, 3).map((v) => v / sum[j][3]) : q));
    }
    const cnt = cen.map((_, j) => lab.filter((l) => l === j).length);
    const hex = (c) => "#" + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("");
    const order = cen.map((c, j) => ({ c, n: cnt[j], sat: (Math.max(...c) - Math.min(...c)) / Math.max(...c) })).sort((a, b) => b.n - a.n);
    // accent = most colourful cluster with reasonable population, brightened to be legible on black
    const acc = [...order].filter((o) => o.n > px.length * 0.04).sort((a, b) => b.sat - a.sat)[0] || order[0];
    const mx = Math.max(...acc.c), boost = 235 / mx;
    const accent = acc.sat < 0.18 ? "#ff5b3a" : hex(acc.c.map((v) => v * boost));
    return { colors: order.map((o) => hex(o.c)), accent };
  };

  /* ---------------- target resolving ---------------- */
  const norm = (s) => s.toLowerCase().replace(/[\s_.\-]+/g, "").replace(/^messier/, "m").replace(/^sharpless2?/, "sh2").replace(/nebula$|galaxy$|cluster$/, "");
  Sky.findTarget = (q) => {
    const n = norm(q); if (!n) return null;
    for (const t of TARGETS) if (t[0].split("|").some((a) => norm(a) === n)) return t;
    for (const t of TARGETS) if (norm(t[1]) === n || norm(t[1]).startsWith(n)) return t;
    return null;
  };
  const OTYPES = { HII: "Emission nebula", SNR: "Supernova remnant", PN: "Planetary nebula", RNe: "Reflection nebula", DNe: "Dark nebula", MoC: "Dark nebula", OpC: "Open cluster", "Cl*": "Open cluster", GlC: "Globular cluster", GrG: "Galaxy group", CGG: "Galaxy group", ClG: "Galaxy cluster", ISM: "Nebula", Cld: "Nebula", EmO: "Emission nebula", "*": "Star" };
  Sky.typeName = (o) => OTYPES[o] || (/^(G|GiG|GiP|GiC|SBG|SyG|Sy1|Sy2|AGN|LIN|EmG|BiC|H2G|bCG|LSB|rG|QSO)$/.test(o) ? "Galaxy" : "Deep-sky object");
  Sky.sesame = async (name) => {
    const txt = await Sky.fetchAny([`https://cds.unistra.fr/cgi-bin/nph-sesame/-oxp/SNV?${encodeURIComponent(name)}`], 20000);
    const x = new DOMParser().parseFromString(txt, "text/xml"), g = (t) => x.querySelector(t)?.textContent;
    if (!g("jradeg")) return null;
    return { ra: +g("jradeg"), dec: +g("jdedeg"), otype: g("otype"), oname: (g("oname") || name).replace(/^NAME /, "") };
  };
  Sky.resolve = async (q) => {
    const t = Sky.findTarget(q);
    if (t) return { known: true, name: t[1], catalog: t[2], type: t[3], constellation: t[4], distanceLy: t[5], ra: t[6], dec: t[7], sizeArcmin: t[8], fact: t[9] };
    const s = await Sky.sesame(q);
    if (!s) return null;
    return { known: false, name: q.trim(), catalog: s.oname !== q.trim() ? s.oname : "", type: Sky.typeName(s.otype), constellation: await Sky.constellationOf(s.ra, s.dec), distanceLy: null, ra: s.ra, dec: s.dec, sizeArcmin: null, fact: "" };
  };

  /* ---------------- constellations (IAU boundaries, via d3-celestial data) ---------------- */
  const CON = { And: "Andromeda", Ant: "Antlia", Aps: "Apus", Aqr: "Aquarius", Aql: "Aquila", Ara: "Ara", Ari: "Aries", Aur: "Auriga", Boo: "Boötes", Cae: "Caelum", Cam: "Camelopardalis", Cnc: "Cancer", CVn: "Canes Venatici", CMa: "Canis Major", CMi: "Canis Minor", Cap: "Capricornus", Car: "Carina", Cas: "Cassiopeia", Cen: "Centaurus", Cep: "Cepheus", Cet: "Cetus", Cha: "Chamaeleon", Cir: "Circinus", Col: "Columba", Com: "Coma Berenices", CrA: "Corona Australis", CrB: "Corona Borealis", Crv: "Corvus", Crt: "Crater", Cru: "Crux", Cyg: "Cygnus", Del: "Delphinus", Dor: "Dorado", Dra: "Draco", Equ: "Equuleus", Eri: "Eridanus", For: "Fornax", Gem: "Gemini", Gru: "Grus", Her: "Hercules", Hor: "Horologium", Hya: "Hydra", Hyi: "Hydrus", Ind: "Indus", Lac: "Lacerta", Leo: "Leo", LMi: "Leo Minor", Lep: "Lepus", Lib: "Libra", Lup: "Lupus", Lyn: "Lynx", Lyr: "Lyra", Men: "Mensa", Mic: "Microscopium", Mon: "Monoceros", Mus: "Musca", Nor: "Norma", Oct: "Octans", Oph: "Ophiuchus", Ori: "Orion", Pav: "Pavo", Peg: "Pegasus", Per: "Perseus", Phe: "Phoenix", Pic: "Pictor", Psc: "Pisces", PsA: "Piscis Austrinus", Pup: "Puppis", Pyx: "Pyxis", Ret: "Reticulum", Sge: "Sagitta", Sgr: "Sagittarius", Sco: "Scorpius", Scl: "Sculptor", Sct: "Scutum", Ser: "Serpens", Ser1: "Serpens", Ser2: "Serpens", Sex: "Sextans", Tau: "Taurus", Tel: "Telescopium", Tri: "Triangulum", TrA: "Triangulum Australe", Tuc: "Tucana", UMa: "Ursa Major", UMi: "Ursa Minor", Vel: "Vela", Vir: "Virgo", Vol: "Volans", Vul: "Vulpecula" };
  const D3C = "https://cdn.jsdelivr.net/gh/ofrohn/d3-celestial@master/data/";
  let boundsP;
  Sky.constellationOf = async (ra, dec) => {
    try {
      boundsP = boundsP || fetch(D3C + "constellations.bounds.json").then((r) => r.json());
      const gj = await boundsP, lon = ra > 180 ? ra - 360 : ra;
      const inRing = (ring, x, y) => {
        // unwrap longitudes so the ring is continuous, then ray-cast at x, x±360
        const R = [ring[0].slice()]; for (let i = 1; i < ring.length; i++) { let v = ring[i][0]; while (v - R[i - 1][0] > 180) v -= 360; while (v - R[i - 1][0] < -180) v += 360; R.push([v, ring[i][1]]); }
        return [x, x - 360, x + 360].some((xx) => { let c = false; for (let i = 0, j = R.length - 1; i < R.length; j = i++) { const [xi, yi] = R[i], [xj, yj] = R[j]; if (yi > y !== yj > y && xx < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; });
      };
      for (const f of gj.features) {
        const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
        if (polys.some((p) => inRing(p[0], lon, dec))) return CON[f.id] || f.id;
      }
    } catch (e) {}
    return "";
  };
  Sky.constellationLines = () => fetch(D3C + "constellations.lines.json").then((r) => r.json());

  /* ---------------- objects in a field (NGC/IC + Sharpless + built-in targets) ---------------- */
  const messierOf = {};
  (window.TARGETS || []).forEach((t) => { const al = t[0].split("|"), m = al.find((a) => /^m\d+$/.test(a)); if (m) al.filter((a) => /^(ngc|ic)\d+$/.test(a)).forEach((n) => (messierOf[n] = "M" + m.slice(1))); });
  Sky.objectsInField = async (w) => {
    const [ra, dec] = Sky.pix2world(w, w.w / 2, w.h / 2), r = Math.hypot(w.w, w.h) / 2 * Sky.wcsScale(w);
    const c = `-c=${ra.toFixed(4)}%20${dec >= 0 ? "%2B" : ""}${dec.toFixed(4)}&-c.rd=${r.toFixed(3)}&-oc.form=dec`;
    const inside = (o) => { const p = Sky.world2pix(w, o.ra, o.dec); return p && p[0] > -w.w * 0.02 && p[1] > -w.h * 0.02 && p[0] < w.w * 1.02 && p[1] < w.h * 1.02; };
    const out = [];
    const [ngc, sh] = await Promise.allSettled([
      Sky.vizier(`-source=VII/118/ngc2000&${c}&-out=_RAJ2000,_DEJ2000,Name,Type,size&-out.max=80`),
      Sky.vizier(`-source=VII/20/catalog&${c}&-out=_RAJ2000,_DEJ2000,Sh2,Diam&-out.max=40`),
    ]);
    const TYPES = { Gx: "Galaxy", OC: "Open cluster", Gb: "Globular cluster", Nb: "Nebula", Pl: "Planetary nebula", "C+N": "Cluster + nebula" };
    if (ngc.status === "fulfilled") for (const o of ngc.value) {
      if (!o.Name || /^-|\*/.test(o.Type)) continue;
      const id = o.Name.startsWith("I") ? "IC " + o.Name.slice(1).trim() : "NGC " + o.Name.trim();
      const key = id.toLowerCase().replace(" ", "");
      out.push({ id: messierOf[key] ? `${messierOf[key]} · ${id}` : id, ra: +o._RAJ2000, dec: +o._DEJ2000, sizeArcmin: +o.size || 0, type: TYPES[o.Type] || o.Type });
    }
    if (sh.status === "fulfilled") for (const o of sh.value) out.push({ id: "Sh2-" + o.Sh2, ra: +o._RAJ2000, dec: +o._DEJ2000, sizeArcmin: +o.Diam || 0, type: "Emission nebula" });
    (window.TARGETS || []).forEach((t) => out.push({ id: t[1], ra: t[6], dec: t[7], sizeArcmin: 0, type: t[3], named: true, cat: t[2] }));
    // keep those inside the frame, drop near-duplicates (prefer named)
    const res = [];
    for (const o of out.filter((o) => isFinite(o.ra) && inside(o)).sort((a, b) => (b.named ? 1 : 0) - (a.named ? 1 : 0) || b.sizeArcmin - a.sizeArcmin))
      if (!res.some((q) => Sky.sep(q.ra, q.dec, o.ra, o.dec) < 0.05 || (q.cat && o.id.split(" · ").some((k) => q.cat.split(" · ").includes(k))))) res.push(o); // same object listed twice
    return res.slice(0, 30).map(({ cat, ...o }) => o);
  };
})();
