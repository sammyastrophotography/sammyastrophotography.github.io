/* Home page: hero (starfield + glass cards), ticker, strip, integration, lookback, sky map, logbook. */
(function () {
  const $ = (id) => document.getElementById(id);
  const P = U.sorted();

  /* ---------- hero copy ---------- */
  $("h-title").innerHTML = SITE.headline.map((l, i) => `<span class="ln"><span${i === 1 ? ' class="accent"' : ""}>${l}</span></span>`).join("");
  $("h-intro").textContent = SITE.intro;

  /* ---------- starfield: twinkling stars with mouse parallax ---------- */
  (() => {
    const c = $("starfield"), g = c.getContext("2d"); let W, H, stars = [], mx = 0, my = 0, tx = 0, ty = 0;
    const size = () => { W = c.width = c.offsetWidth * devicePixelRatio; H = c.height = c.offsetHeight * devicePixelRatio;
      stars = Array.from({ length: Math.round((W * H) / 5200) }, () => ({ x: Math.random() * W, y: Math.random() * H, z: Math.random() ** 2.2, t: Math.random() * 6.3, c: Math.random() })); };
    size(); addEventListener("resize", size);
    addEventListener("pointermove", (e) => { mx = (e.clientX / innerWidth - 0.5) * 2; my = (e.clientY / innerHeight - 0.5) * 2; });
    const tick = (t) => {
      tx += (mx - tx) * 0.04; ty += (my - ty) * 0.04;
      g.clearRect(0, 0, W, H);
      for (const s of stars) {
        const a = (0.35 + 0.65 * s.z) * (0.75 + 0.25 * Math.sin(t / 700 + s.t)), r = (0.35 + s.z * 1.5) * devicePixelRatio;
        const x = (s.x - tx * s.z * 30 * devicePixelRatio + W) % W, y = (s.y - ty * s.z * 30 * devicePixelRatio + H) % H;
        g.fillStyle = s.c < 0.12 ? `rgba(255,190,150,${a})` : s.c < 0.22 ? `rgba(170,200,255,${a})` : `rgba(236,233,226,${a})`;
        g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
      }
      if (document.visibilityState === "visible") requestAnimationFrame(tick); else setTimeout(() => requestAnimationFrame(tick), 500);
    };
    requestAnimationFrame(tick);
  })();

  /* ---------- hero glass cards ---------- */
  heroCards();

  /* ---------- ticker ---------- */
  const tot = P.reduce((a, p) => a + U.hours(p), 0), subs = P.reduce((a, p) => a + U.subs(p), 0);
  const far = P.reduce((a, p) => ((p.distanceLy || 0) > (a.distanceLy || 0) ? p : a), P[0] || {}) || {};
  const stars = P.reduce((a, p) => a + (p.solve?.matched || 0), 0);
  const items = [
    [`${U.fmtNum(tot)} h`, "total integration"], [U.fmtNum(subs), "sub-exposures"], [P.length, "captures"],
    [new Set(P.map((p) => p.constellation)).size, "constellations"], [U.fmtDist(far?.distanceLy), "farthest light"],
    [U.fmtNum(stars), "catalog stars matched"], [P[0] ? P[0].title : "—", "latest capture"],
  ].map(([b, t]) => `<span><b>${b}</b> ${t}</span>`).join("");
  $("ticker").innerHTML = items + items;
  if (!P.length) document.querySelector(".ticker").style.display = "none";

  /* ---------- strip ---------- */
  $("strip").innerHTML = P.length ? P.slice(0, 10).map(U.card).join("") : `<div class="cap"><div class="im" style="display:grid;place-items:center;text-align:center;background:radial-gradient(ellipse at center, var(--ink-3), var(--ink-2))"><div><div class="label">Coming soon</div><h3 style="margin-top:12px">First light is on its way.</h3></div></div></div>`;
  if (!P.length) ["integration", "logbook"].forEach((id) => (document.getElementById(id).style.display = "none"));
  $("all-btn").textContent = `All ${P.length} captures`;
  U.reveal($("strip"));

  /* ---------- integration ---------- */
  const best = [...P].sort((a, b) => U.subs(b) - U.subs(a));
  $("int-pick").innerHTML = best.map((p) => `<option value="${p.id}">${p.title} · ${U.fmtNum(U.subs(p))} subs</option>`).join("");
  const mountInt = (p) => { $("int-name").textContent = p.title; $("int").innerHTML = stackerMarkup(p); mountStacker($("int"), p); };
  if (best[0]) mountInt(best.find((p) => p.id === "ic1805") || best[0]);
  $("int-pick").value = (best.find((p) => p.id === "ic1805") || best[0] || {}).id;
  $("int-pick").onchange = (e) => mountInt(U.byId(e.target.value));

  /* ---------- lookback (log-scale light-travel time) ---------- */
  (() => {
    const lo = 2, hi = 7.5, X = (ly) => ((Math.log10(ly) - lo) / (hi - lo)) * 100;
    let h = "<div class=\"axis\"></div>";
    [[100, "100 yr"], [1e3, "1,000"], [1e4, "10,000"], [1e5, "100,000"], [1e6, "1 million"], [1e7, "10 million yr"]].forEach(([v, t]) => (h += `<div class="tick" style="left:${X(v)}%"><span class="label">${t}</span></div>`));
    [[417, "Galileo's first telescope"], [2000, "Roman Empire"], [4550, "Great Pyramid of Giza"], [12000, "Farming begins"], [45000, "Earliest cave art"], [300000, "First Homo sapiens"], [3.3e6, "Oldest stone tools"]]
      .forEach(([v, t], i) => (h += `<div class="ev" style="left:${X(v)}%;top:${290 + (i % 2) * 46}px"><b>${U.fmtNum(v)} YR</b>${t}</div>`));
    const objs = P.filter((p) => p.distanceLy).sort((a, b) => a.distanceLy - b.distanceLy);
    let lastX = -99, lvl = 0;
    objs.forEach((p) => {
      const x = X(p.distanceLy); lvl = x - lastX < 3.4 ? (lvl + 1) % 4 : 0; lastX = x;
      h += `<a class="obj" href="photo.html?id=${p.id}" style="left:${x}%"><span class="nm">${p.title} · ${U.fmtDist(p.distanceLy)}</span><img src="${p.image.thumb}" alt=""><span class="stem" style="height:${24 + lvl * 50}px"></span></a>`;
    });
    $("ltm").innerHTML = h;
  })();

  /* ---------- sky map ---------- */
  (() => {
    const m = $("skymap");
    P.forEach((p) => {
      const [ra, dec] = U.centre(p), g = Sky.toGal(ra, dec), [x, y] = Sky.hammer(g.l, g.b);
      m.insertAdjacentHTML("beforeend", `<a class="pin" href="atlas.html#${p.id}" style="left:${x * 100}%;top:${y * 100}%"><div class="pdot"></div><span class="lbl">${p.title}</span></a>`);
    });
    const near = P.filter((p) => { const [ra, dec] = U.centre(p); return Math.abs(Sky.toGal(ra, dec).b) < 10; }).length;
    $("map-lede").textContent = `Every capture is plate-solved: its position, scale and rotation are measured from the stars in it. ${near} of ${P.length} lie within 10° of the Milky Way's plane.`;
  })();

  /* ---------- logbook ---------- */
  (() => {
    const tiles = [
      [U.fmtNum(tot), "h", "Total integration", `Across ${P.length} captures`],
      [U.fmtNum(subs), "", "Sub-exposures", `Each one calibrated, aligned and stacked`],
      [P.reduce((a, p) => a + (p.nights?.length || 0), 0), "", "Clear nights", `Logged with the captures`],
      [U.fmtNum(stars), "", "Stars matched", `Against Gaia / Tycho-2 when plate solving`],
    ];
    $("stats").innerHTML = tiles.map(([n, s, l, d]) => `<div><div class="label">${l}</div><div class="n">${n}<small>${s}</small></div><div class="d">${d}</div></div>`).join("");

    // hours per month (each capture's hours split across its nights)
    const byM = {};
    P.forEach((p) => { const ns = p.nights?.length ? p.nights : [p.date]; ns.forEach((d) => { const k = d.slice(0, 7); byM[k] = (byM[k] || 0) + U.hours(p) / ns.length; }); });
    const keys = Object.keys(byM).sort();
    if (keys.length) {
      const months = []; let [y, mo] = keys[0].split("-").map(Number); const [ye, me] = keys.at(-1).split("-").map(Number);
      while (y < ye || (y === ye && mo <= me)) { months.push(`${y}-${String(mo).padStart(2, "0")}`); if (++mo > 12) { mo = 1; y++; } }
      const max = Math.max(...months.map((k) => byM[k] || 0)), Hh = 180, bw = 100 / months.length;
      const nice = Math.ceil(max / 5) * 5;
      let svg = `<svg viewBox="0 0 100 ${Hh}" preserveAspectRatio="none" style="width:100%;height:${Hh}px;display:block;overflow:visible">`;
      [0, 0.5, 1].forEach((f) => (svg += `<line x1="0" x2="100" y1="${Hh - f * (Hh - 10)}" y2="${Hh - f * (Hh - 10)}" stroke="rgba(236,233,226,.08)" vector-effect="non-scaling-stroke"/>`));
      months.forEach((k, i) => {
        const v = byM[k] || 0, h = (v / nice) * (Hh - 10);
        svg += `<rect class="bar" data-k="${k}" data-v="${v}" x="${i * bw + bw * 0.18}" y="${Hh - h}" width="${bw * 0.64}" height="${Math.max(h, v ? 2 : 0)}" fill="rgba(242,240,235,.82)" rx="0.9"/>`;
        svg += `<rect class="hit" data-k="${k}" data-v="${v}" x="${i * bw}" y="0" width="${bw}" height="${Hh}" fill="transparent"/>`;
      });
      svg += `</svg>`;
      const lab = months.map((k, i) => (i % Math.ceil(months.length / 8) === 0 ? `<span style="position:absolute;left:${(i + 0.5) * bw}%;transform:translateX(-50%)">${new Date(k + "-15").toLocaleDateString("en-US", { month: "short", year: "2-digit" })}</span>` : "")).join("");
      $("chart-month").innerHTML = `<div class="label" style="position:absolute;top:-4px;right:0">max ${nice} h</div>${svg}<div class="label" style="position:relative;height:18px;margin-top:8px">${lab}</div><div class="tip"></div>`;
      const tip = $("chart-month").querySelector(".tip");
      $("chart-month").querySelectorAll(".hit").forEach((r) => {
        r.onmouseenter = () => { const b = $("chart-month").querySelector(`.bar[data-k="${r.dataset.k}"]`), bb = b.getBoundingClientRect(), cb = $("chart-month").getBoundingClientRect();
          tip.innerHTML = `${new Date(r.dataset.k + "-15").toLocaleDateString("en-US", { month: "long", year: "numeric" })} · <b>${U.fmtH(+r.dataset.v)}</b>`;
          tip.style.left = bb.left - cb.left + bb.width / 2 + "px"; tip.style.top = Math.min(bb.top, cb.top + 170) - cb.top + "px"; tip.style.opacity = 1; b.style.fill = "#ffffff"; };
        r.onmouseleave = () => { tip.style.opacity = 0; $("chart-month").querySelector(`.bar[data-k="${r.dataset.k}"]`).style.fill = ""; };
      });
    }
    // filters
    const fh = {}; P.forEach((p) => Object.entries(U.filterHours(p)).forEach(([f, h]) => (fh[f] = (fh[f] || 0) + h)));
    const fmax = Math.max(...Object.values(fh), 1);
    $("chart-filter").innerHTML = Object.entries(fh).sort((a, b) => b[1] - a[1]).map(([f, h]) => `<div class="hbar"><span>${U.filterLabel(f)}</span><div class="t"><span style="width:${(h / fmax) * 100}%;background:${U.filterColor(f)}"></span></div><span class="v">${U.fmtH(h)}</span></div>`).join("");
    // gear
    const count = (key) => { const m = {}; P.forEach((p) => p.rig?.[key] && (m[p.rig[key]] = (m[p.rig[key]] || 0) + U.hours(p))); return Object.entries(m).sort((a, b) => b[1] - a[1])[0]; };
    $("gear").innerHTML = [["Telescope", count("scope")], ["Camera", count("camera")], ["Mount", count("mount")]].filter((x) => x[1])
      .map(([k, [n, h]]) => `<div style="display:flex;justify-content:space-between;gap:12px;border-bottom:1px solid var(--rule)"><span class="label" style="line-height:2.4">${k}</span><span>${n} <span style="color:var(--muted);font-family:var(--mono);font-size:12px">${U.fmtH(h)}</span></span></div>`).join("");
  })();

  /* Hero: three floating glass cards (sky tonight · latest capture · quick numbers) */
  function heroCards() {
    const now = new Date(), m = Astro.moon(now), home = SITE.home;
    const start = new Date(now); if (now.getHours() < 9) start.setDate(start.getDate() - 1); start.setHours(16, 0, 0, 0);
    const times = Array.from({ length: 65 }, (_, i) => new Date(start.getTime() + i * 15 * 60000));
    const dark = times.filter((t) => { const s = Astro.sun(t); return Astro.alt(s.ra, s.dec, home.lat, home.lon, t) < -18; });
    const fmt = (d) => d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    let best = null;
    P.forEach((p) => { const [ra, dec] = U.centre(p); dark.forEach((t) => { const a = Astro.alt(ra, dec, home.lat, home.lon, t); if (!best || a > best.a) best = { p, a, t }; }); });
    // moon as SVG: lit limb + terminator ellipse
    const r = 24, waxing = m.age < 0.5, rx = Math.abs(Math.cos(2 * Math.PI * m.age)) * r, cres = m.illum < 0.5;
    const limb = waxing ? 1 : 0, term = waxing ? (cres ? 0 : 1) : (cres ? 1 : 0);
    const moon = `<svg viewBox="0 0 54 54"><circle cx="27" cy="27" r="${r}" fill="rgba(255,255,255,.07)" stroke="rgba(255,255,255,.18)"/>
      <path d="M27 ${27 - r} A ${r} ${r} 0 0 ${limb} 27 ${27 + r} A ${rx} ${r} 0 0 ${term} 27 ${27 - r} Z" fill="#f2f0eb"/></svg>`;
    const latest = P[0], tot = P.reduce((a, p) => a + U.hours(p), 0);
    $("hero-glass").innerHTML = `
      <div class="hcard hc-sky" data-tilt>
        <div class="label">Sky tonight · ${home.name}</div>
        <div class="row">${moon}<div><div class="big">${m.name}</div><div class="small">${Math.round(m.illum * 100)}% illuminated</div></div></div>
        <div class="line"><span>Astronomical dark</span><span class="mono">${dark.length ? `${fmt(dark[0])} – ${fmt(dark.at(-1))}` : "none tonight"}</span></div>
        <div class="line"><span>Best target</span><span>${best && best.a > 25 ? `${best.p.title} · ${Math.round(best.a)}°` : P.length ? "Nothing high tonight" : "—"}</span></div>
      </div>
      <a class="hcard hc-latest" data-tilt href="${latest ? `photo.html?id=${latest.id}` : "archive.html"}">
        <div class="ph">${latest ? `<img src="${latest.image.thumb}" alt="${latest.title}">` : `<div style="text-align:center"><div class="label">Awaiting first light</div><div style="font-weight:700;margin-top:6px">The first photograph is on its way.</div></div>`}</div>
        <div class="meta"><div><div class="label" style="margin:0 0 4px">Latest capture</div><h3>${latest ? latest.title : "Coming soon"}</h3></div><span class="sm">${latest ? U.fmtH(U.hours(latest)) : ""}</span></div>
      </a>
      <div class="hc-row">
        <div class="hcard"><div class="n">${U.fmtNum(tot)}<span style="font-size:14px;color:var(--muted)"> h</span></div><div class="label">Integration</div></div>
        <div class="hcard"><div class="n">${P.length}</div><div class="label">Captures</div></div>
        <div class="hcard"><div class="n">${new Set(P.map((p) => p.constellation)).size}</div><div class="label">Constellations</div></div>
      </div>`;
  }
})();
