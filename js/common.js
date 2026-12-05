/* Shared: chrome (nav, footer, night vision, shortcuts), formatting, astronomy, data helpers. */
(function () {
  const S = window.SITE, P = (window.PHOTOS = window.PHOTOS || []);
  const U = (window.U = {});

  /* ---------- night vision (red light mode, remembered) ---------- */
  if (localStorage.getItem("nv") === "1") document.documentElement.classList.add("nv");
  U.toggleNV = () => { const on = document.documentElement.classList.toggle("nv"); localStorage.setItem("nv", on ? "1" : "0"); };

  /* ---------- nav ---------- */
  const page = document.body.dataset.page || "";
  U.reticleIcon = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none"/><path d="M12 1v5M12 18v5M1 12h5M18 12h5"/></svg>`;
  const nav = document.createElement("header");
  nav.className = "nav";
  const L = (href, id, t) => `<li><a href="${href}" class="${page === id ? "on" : ""}">${t}</a></li>`;
  nav.innerHTML = `
    <a class="brand" href="index.html">${U.reticleIcon}<span>${S.name}</span></a>
    <ul>${L("archive.html", "archive", "Archive")}${L("atlas.html", "atlas", "Atlas")}${L("index.html#tonight", "", "Tonight")}</ul>
    <div class="right">
      <button class="nvbtn" id="nv-btn" title="Red light mode for use at the telescope (N)"><i></i><span>Night vision</span></button>
    </div>`;
  document.body.prepend(nav);
  // liquid glass: the sky behind every page (not the atlas, which draws its own), then load the glass engine
  if (!document.body.dataset.nobg) document.body.insertAdjacentHTML("afterbegin", `<div class="sky-bg" aria-hidden="true"></div><div class="sky-veil" aria-hidden="true"></div>`);
  ["js/glass.js"].forEach((src) => { const s = document.createElement("script"); s.src = src; s.async = false; document.head.append(s); });
  nav.querySelector("#nv-btn").onclick = U.toggleNV;

  if (!document.body.dataset.nofooter) {
    const f = document.createElement("footer");
    f.innerHTML = `<div class="wrap">
      <div class="label" style="margin-bottom:22px">// End of transmission</div>
      <div class="big">Clear skies.</div>
      <div class="cols">
        <div><div class="label">© ${new Date().getFullYear()} <b>${S.owner}</b> · ${S.name}</div>
        <p class="credits">Sky data: ESA Gaia DR3, Tycho-2, UCAC4, NGC 2000, Sharpless (CDS VizieR) · Mellinger Milky Way panorama · DSS2 (STScI) · Aladin Lite &amp; hips2fits (CDS, Strasbourg). Constellation boundaries: d3-celestial.</p></div>
        <nav><a href="${S.links.instagram}">Instagram</a><a href="${S.links.youtube}">YouTube</a><a href="${S.links.astrobin}">AstroBin</a><a href="${S.links.email}">Contact</a><a href="#" id="kbd-open">Shortcuts ?</a></nav>
      </div></div>`;
    document.body.append(f);
  }

  /* ---------- keyboard shortcuts ---------- */
  const help = document.createElement("div");
  help.className = "kbd-help";
  help.innerHTML = `<div class="panel"><div class="label" style="margin-bottom:12px">Keyboard</div><ul>
    <li>Night vision (red light)<kbd>N</kbd></li><li>Archive<kbd>G</kbd></li><li>Atlas<kbd>A</kbd></li><li>Home<kbd>H</kbd></li>
    <li>Previous / next photo<span><kbd>←</kbd> <kbd>→</kbd></span></li><li>Annotate / loupe / moon (photo page)<span><kbd>O</kbd> <kbd>L</kbd> <kbd>M</kbd></span></li><li>This help<kbd>?</kbd></li></ul></div>`;
  document.body.append(help);
  help.onclick = () => help.classList.remove("on");
  document.addEventListener("click", (e) => { if (e.target.id === "kbd-open") { e.preventDefault(); help.classList.add("on"); } });
  document.addEventListener("keydown", (e) => {
    if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === "n") U.toggleNV();
    else if (k === "?") help.classList.toggle("on");
    else if (k === "escape") help.classList.remove("on");
    else if (k === "g" && page !== "studio") location.href = "archive.html";
    else if (k === "a" && page !== "studio") location.href = "atlas.html";
    else if (k === "h" && page !== "studio") location.href = "index.html";
  });

  /* ---------- data helpers (photos written by the Studio) ---------- */
  U.hours = (p) => (p.exposures || []).reduce((a, e) => a + (e.sub * e.count) / 3600, 0);
  U.subs = (p) => (p.exposures || []).reduce((a, e) => a + e.count, 0);
  U.filterHours = (p) => { const m = {}; (p.exposures || []).forEach((e) => (m[e.filter] = (m[e.filter] || 0) + (e.sub * e.count) / 3600)); return m; };
  U.centre = (p) => (p.wcs ? Sky.pix2world(p.wcs, p.wcs.w / 2, p.wcs.h / 2) : [p.ra, p.dec]);
  U.fov = (p) => (p.wcs ? [p.wcs.w * Sky.wcsScale(p.wcs), p.wcs.h * Sky.wcsScale(p.wcs)] : [p.fov || 1, (p.fov || 1) * 0.66]);
  U.byId = (id) => P.find((p) => p.id === id);
  // fast images: WebP sizes made by the Studio, falling back to the original JPEGs
  U.src = (p, k = "lg") => (p.image.webp && p.image.webp[k]) || { lg: p.image.final, sm: p.image.final, thumb: p.image.thumb, sub: p.image.sub }[k];
  U.srcset = (p) => (p.image.webp ? `srcset="${p.image.webp.thumb} 760w, ${p.image.webp.sm} 1200w, ${p.image.webp.lg} 2400w"` : "");
  U.sorted = () => [...P].sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  U.no = (p) => "LOG-" + String(U.sorted().reverse().indexOf(p) + 1).padStart(3, "0");
  U.filterColor = (f) => ({ L: "var(--f-l)", R: "var(--f-r)", G: "var(--f-g)", B: "var(--f-b)", Ha: "var(--ha)", OIII: "var(--oiii)", SII: "var(--sii)", OSC: "#c9a8ff", "L-eXtreme": "#ff8a7a", "L-eNhance": "#ff9e8a", "Dual-band": "#ff8a7a", UVIR: "#c9a8ff" }[f] || "#999");
  U.filterLabel = (f) => (f === "Ha" ? "Hα" : f === "OSC" ? "OSC (colour)" : f);

  /* ---------- formatting ---------- */
  U.fmtH = (h) => { const H = Math.floor(h), M = Math.round((h - H) * 60); return H ? (M ? `${H}h ${M}m` : `${H}h`) : `${M}m`; };
  U.fmtNum = (n) => Math.round(n).toLocaleString("en-US");
  U.fmtDist = (ly) => (ly == null ? "—" : ly >= 1e6 ? `${(ly / 1e6).toFixed(ly >= 1e7 ? 0 : 1)}M ly` : `${U.fmtNum(ly)} ly`);
  U.fmtDate = (d) => (d ? new Date(d + "T12:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "");
  U.fmtRA = (ra) => { const h = ra / 15, H = Math.floor(h), m = (h - H) * 60, M = Math.floor(m), s = Math.round((m - M) * 60); return `${String(H).padStart(2, "0")}h ${String(M).padStart(2, "0")}m ${String(s % 60).padStart(2, "0")}s`; };
  U.fmtDec = (dec) => { const s = dec < 0 ? "−" : "+", a = Math.abs(dec), D = Math.floor(a), m = Math.round((a - D) * 60); return `${s}${String(D).padStart(2, "0")}° ${String(m % 60).padStart(2, "0")}′`; };
  U.fmtAngle = (deg) => (deg >= 1 ? `${deg.toFixed(deg >= 10 ? 0 : 2)}°` : `${(deg * 60).toFixed(1)}′`);

  U.lightLeft = (ly) => {
    if (ly == null) return "";
    const y = new Date().getFullYear() - ly;
    if (ly < 4500) return `around <b>${y > 0 ? Math.round(y) + " AD" : Math.round(-y + 1) + " BC"}</b>` + (y >= 1400 ? ", during the Renaissance" : y >= 500 ? ", in the Middle Ages" : y >= -500 ? ", in the classical age of Greece and Rome" : ", in the Bronze Age");
    if (ly < 12000) return `<b>${U.fmtNum(Math.round(ly / 100) * 100)} years ago</b>, before the first cities were built`;
    if (ly < 300000) return `<b>${U.fmtNum(Math.round(ly / 1000) * 1000)} years ago</b>, during the last ice ages`;
    return `<b>${(ly / 1e6).toFixed(1)} million years ago</b>, before our species existed`;
  };

  /* ---------- astronomy ---------- */
  const rad = Math.PI / 180, deg = 180 / Math.PI, A = (window.Astro = {});
  A.jd = (date) => date.getTime() / 86400000 + 2440587.5;
  A.lst = (date, lon) => (((280.46061837 + 360.98564736629 * (A.jd(date) - 2451545) + lon) % 360) + 360) % 360;
  A.alt = (ra, dec, lat, lon, date) => {
    const H = (A.lst(date, lon) - ra) * rad;
    return Math.asin(Math.sin(lat * rad) * Math.sin(dec * rad) + Math.cos(lat * rad) * Math.cos(dec * rad) * Math.cos(H)) * deg;
  };
  A.sun = (date) => {
    const n = A.jd(date) - 2451545, L = (280.46 + 0.9856474 * n) * rad, g = (357.528 + 0.9856003 * n) * rad;
    const lam = L + (1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * rad, eps = (23.439 - 4e-7 * n) * rad;
    return { ra: (Math.atan2(Math.cos(eps) * Math.sin(lam), Math.cos(lam)) * deg + 360) % 360, dec: Math.asin(Math.sin(eps) * Math.sin(lam)) * deg };
  };
  A.moon = (date) => {
    const age = (((A.jd(date) - 2451550.1) / 29.530588853) % 1 + 1) % 1, illum = (1 - Math.cos(2 * Math.PI * age)) / 2;
    const names = ["New Moon", "Waxing Crescent", "First Quarter", "Waxing Gibbous", "Full Moon", "Waning Gibbous", "Last Quarter", "Waning Crescent"];
    return { age, illum, name: names[Math.round(age * 8) % 8] };
  };
  // months when a target is highest around midnight (≈ opposite the Sun)
  A.bestMonths = (ra) => Array.from({ length: 12 }, (_, m) => {
    const sunRA = ((m + 0.5) * 30 - 80 + 360) % 360; // Sun RA ≈ 0 on Mar 20
    const d = Math.abs(((ra - (sunRA + 180)) % 360 + 540) % 360 - 180);
    return Math.max(0, 1 - d / 100);
  });

  /* ---------- reveal on scroll ---------- */
  const io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && (e.target.classList.add("in"), io.unobserve(e.target))), { threshold: 0.08 });
  U.reveal = (root = document) => root.querySelectorAll(".reveal:not(.in)").forEach((el) => io.observe(el));
  document.addEventListener("DOMContentLoaded", () => U.reveal());
  U.fill = (r) => r.style.setProperty("--p", ((r.value - r.min) / (r.max - r.min)) * 100 + "%");

  /* ---------- capture card ---------- */
  U.chips = (p) => `<span class="chip-f">${Object.keys(U.filterHours(p)).map((f) => `<i style="--c:${U.filterColor(f)}">${U.filterLabel(f)}</i>`).join("")}</span>`;
  U.card = (p) => `
    <a class="cap reveal" href="photo.html?id=${p.id}">
      <div class="im"><img src="${U.src(p, "sm")}" ${U.srcset(p)} sizes="(max-width: 760px) 90vw, (max-width: 1400px) 50vw, 700px" alt="${p.title}" loading="lazy" decoding="async"><div class="tag">${U.chips(p)}</div></div>
      <div class="row"><div><h3>${p.title}</h3><div class="sub">${p.catalog || p.type} · ${p.constellation}</div></div>
      <div style="text-align:right"><div class="no">${U.no(p)}</div><div class="sub">${U.fmtH(U.hours(p))}</div></div></div>
    </a>`;
})();
