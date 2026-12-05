/* "Tonight": altitude of every target through the coming night + moon. All computed locally. */
(function () {
  const $ = (id) => document.getElementById(id);
  if (!$("vis")) return;
  let loc = { ...SITE.home };

  function drawMoon(m) {
    const c = $("moon"), x = c.getContext("2d"), R = 64, cx = 70, cy = 70, waxing = m.age < 0.5;
    x.clearRect(0, 0, 140, 140);
    x.fillStyle = "#1a1c22"; x.beginPath(); x.arc(cx, cy, R, 0, 7); x.fill();
    x.fillStyle = "#e9e6dc"; x.beginPath(); x.arc(cx, cy, R, -Math.PI / 2, Math.PI / 2, !waxing); x.closePath(); x.fill();
    x.fillStyle = m.illum < 0.5 ? "#1a1c22" : "#e9e6dc"; x.beginPath(); x.ellipse(cx, cy, Math.abs(Math.cos(2 * Math.PI * m.age)) * R, R, 0, 0, 7); x.fill();
  }
  const nightWindow = (now) => { const s = new Date(now); if (now.getHours() < 9) s.setDate(s.getDate() - 1); s.setHours(18, 0, 0, 0); return Array.from({ length: 49 }, (_, i) => new Date(s.getTime() + i * 15 * 60000)); };

  function render() {
    const now = new Date(), m = Astro.moon(now);
    drawMoon(m);
    $("moon-name").textContent = m.name; $("moon-ill").textContent = `${Math.round(m.illum * 100)}% lit`;
    $("moon-tip").textContent = m.illum > 0.6 ? "Bright Moon: a narrowband night (Hα, OIII, SII)." : m.illum < 0.25 ? "Dark skies: perfect for galaxies and faint dust." : "Some moonlight: narrowband or bright targets.";
    $("loc").textContent = `${loc.name} · ${loc.lat.toFixed(1)}°, ${loc.lon.toFixed(1)}°`;
    const times = nightWindow(now), fmt = (d) => d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    const dark = times.filter((t) => { const s = Astro.sun(t); return Astro.alt(s.ra, s.dec, loc.lat, loc.lon, t) < -18; });
    $("dark").textContent = dark.length ? `${fmt(dark[0])} – ${fmt(dark.at(-1))}` : "None tonight";
    const t0 = times[0].getTime(), span = times.at(-1) - t0, nowX = ((now - t0) / span) * 100;
    const rows = PHOTOS.map((p) => {
      const [ra, dec] = U.centre(p), alts = times.map((t) => Astro.alt(ra, dec, loc.lat, loc.lon, t));
      const darkAlts = times.map((t, i) => (dark.includes(t) ? alts[i] : -90)), max = Math.max(...darkAlts), best = times[darkAlts.indexOf(max)];
      return { p, alts, max, best, nowAlt: Astro.alt(ra, dec, loc.lat, loc.lon, now) };
    }).sort((a, b) => b.max - a.max);
    if (!rows.length) { $("vis").innerHTML = `<p class="lede" style="padding:10px">Captures will appear here once they are added, ranked by how well they can be shot tonight.</p>`; return; }
    $("vis").innerHTML = rows.map(({ p, alts, max, best, nowAlt }) => {
      const pts = alts.map((a, i) => `${(i / (alts.length - 1)) * 100},${36 - Math.max(0, a) / 2.5}`).join(" ");
      const status = max < 25 ? "Too low tonight" : `Best ${fmt(best)} · ${Math.round(max)}° high`;
      return `<a class="vis" href="photo.html?id=${p.id}"><img src="${U.src(p, "thumb")}" alt="" loading="lazy" decoding="async">
        <div><div class="nm">${p.title}</div><div class="sm">${status}</div></div>
        <svg viewBox="0 0 100 40" preserveAspectRatio="none">
          <line x1="0" x2="100" y1="24" y2="24" stroke="rgba(236,233,226,.15)" stroke-dasharray="2 2" vector-effect="non-scaling-stroke"/>
          <polyline points="${pts}" fill="none" stroke="${max < 25 ? "#3a3d44" : "var(--paper)"}" stroke-width="1.6" vector-effect="non-scaling-stroke"/>
          ${nowX >= 0 && nowX <= 100 ? `<line x1="${nowX}" x2="${nowX}" y1="0" y2="40" stroke="rgba(242,240,235,.6)" stroke-dasharray="2 3" vector-effect="non-scaling-stroke"/>` : ""}
        </svg>
        <div class="alt ${nowAlt < 0 ? "down" : ""}">${nowAlt < 0 ? "set" : Math.round(nowAlt) + "°"}</div></a>`;
    }).join("");
  }
  $("locate").onclick = () => {
    if (!navigator.geolocation) return;
    $("locate").textContent = "Locating…";
    navigator.geolocation.getCurrentPosition(
      (pos) => { loc = { name: "Your location", lat: pos.coords.latitude, lon: pos.coords.longitude }; $("locate").textContent = "Using your location"; render(); },
      () => ($("locate").textContent = "Location unavailable"));
  };
  render(); setInterval(render, 5 * 60000);
})();
