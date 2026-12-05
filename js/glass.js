/* Liquid Glass: refraction, light, and motion.
   - Every glass surface gets a specular sheen that follows the pointer.
   - In Chromium browsers, key surfaces also REFRACT what's behind them: a per-element
     displacement map (generated here) bends the backdrop near the rounded edges like a lens.
   - Sliding "liquid" selection pills for nav / segmented controls / filter pills.
   - Springy press feedback, gentle tilt, nav that morphs on scroll, soft page transitions. */
(function () {
  const GLASS = ".nav, .hcard, .toolbar, .dock, .stats > div, .charts > div, .tonight > *, .readout > div, .facts > div, .spec, .callout, .pn a, .panel, .studio .step, .info, .side .list, .side .search, .tbl-wrap, .kbd-help .panel, .btn.line, .seg, .stack-view .hud span, footer nav a, .objlist span, .atl-dock .dock";
  const REFRACT = ".nav, .hcard, .toolbar, .dock, .stats > div, .facts > div, .info, .pn a, .btn.line, .kbd-help .panel, .atl-dock .dock";
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  // refraction is GPU-heavy: desktop Chromium only (phones keep the frosted glass)
  const chromium = !!(navigator.userAgentData && navigator.userAgentData.brands.some((b) => /Chromium/.test(b.brand))) && !matchMedia("(pointer: coarse)").matches && innerWidth > 760;
  const root = document.documentElement;
  if (chromium) root.classList.add("lg-refract");

  /* ---------- refraction maps (Chromium) ---------- */
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("width", "0"); svg.setAttribute("height", "0");
  svg.style.cssText = "position:absolute;width:0;height:0;pointer-events:none";
  const defs = document.createElementNS(NS, "defs"); svg.append(defs);
  document.addEventListener("DOMContentLoaded", () => document.body.append(svg));
  if (document.body) document.body.append(svg);
  const cache = new Map(); let fid = 0;

  // Lens map: inside a rounded rect, push samples inward near the edge (strongest right at the rim).
  function lensMap(w, h, r) {
    const k = Math.min(1, 360 / Math.max(w, h)), W = Math.max(8, Math.round(w * k)), H = Math.max(8, Math.round(h * k)), R = r * k;
    const band = Math.max(4, Math.min(30 * k, Math.min(W, H) * 0.32));
    const c = document.createElement("canvas"); c.width = W; c.height = H;
    const g = c.getContext("2d"), img = g.createImageData(W, H), d = img.data;
    const hx = W / 2 - R, hy = H / 2 - R;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const px = x + 0.5 - W / 2, py = y + 0.5 - H / 2, ax = Math.abs(px), ay = Math.abs(py);
      const qx = ax - hx, qy = ay - hy;
      const out = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)), ins = Math.min(Math.max(qx, qy), 0);
      const dist = -(out + ins - R); // distance inside from the rim
      let nx = 0, ny = 0;
      if (qx > 0 && qy > 0) { const l = Math.hypot(qx, qy) || 1; nx = qx / l; ny = qy / l; } else if (qx > qy) nx = 1; else ny = 1;
      nx *= Math.sign(px) || 1; ny *= Math.sign(py) || 1;
      const t = Math.max(0, Math.min(1, 1 - dist / band)), m = t * t * (3 - 2 * t);
      const i = (y * W + x) * 4;
      d[i] = 128 + nx * m * 127; d[i + 1] = 128 + ny * m * 127; d[i + 2] = 128; d[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return c.toDataURL();
  }
  function filterFor(w, h, r) {
    const key = `${Math.round(w / 4)}x${Math.round(h / 4)}r${Math.round(r)}`;
    if (cache.has(key)) return cache.get(key);
    const id = "lg" + fid++, strength = Math.min(46, Math.max(14, Math.min(w, h) * 0.45));
    const f = document.createElementNS(NS, "filter");
    f.setAttribute("id", id); f.setAttribute("x", "0"); f.setAttribute("y", "0"); f.setAttribute("width", "100%"); f.setAttribute("height", "100%");
    f.setAttribute("color-interpolation-filters", "sRGB");
    f.innerHTML = `<feImage href="${lensMap(w, h, r)}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" result="map"/>
      <feDisplacementMap in="SourceGraphic" in2="map" scale="${-strength}" xChannelSelector="R" yChannelSelector="G"/>`;
    defs.append(f); cache.set(key, id);
    return id;
  }
  const radiusOf = (el, w, h) => { const v = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0; return Math.min(v, w / 2, h / 2); };
  function refract(el) {
    if (!chromium) return;
    const b = el.getBoundingClientRect(); if (b.width < 8 || b.height < 8) return;
    const id = filterFor(b.width, b.height, radiusOf(el, b.width, b.height));
    el.style.backdropFilter = el.style.webkitBackdropFilter = `url(#${id}) blur(var(--lg-blur, 14px)) saturate(185%) brightness(1.08)`;
  }
  const ro = "ResizeObserver" in window ? new ResizeObserver((es) => es.forEach((e) => refract(e.target))) : null;

  /* ---------- apply glass to matching elements (including ones added later) ---------- */
  function apply(scope = document) {
    scope.querySelectorAll?.(GLASS).forEach((el) => {
      if (el.classList.contains("glass")) return;
      el.classList.add("glass");
      if (el.matches(REFRACT)) { el.classList.add("lens"); ro ? ro.observe(el) : refract(el); }
    });
    glides(scope);
  }
  new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => n.nodeType === 1 && apply(n.parentElement || document)))).observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener("DOMContentLoaded", () => apply());
  apply();

  /* ---------- light follows the pointer ---------- */
  let raf = 0, last;
  addEventListener("pointermove", (e) => {
    last = e; if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      const el = last.target.closest?.(".glass"); if (!el) return;
      const b = el.getBoundingClientRect();
      el.style.setProperty("--mx", ((last.clientX - b.left) / b.width) * 100 + "%");
      el.style.setProperty("--my", ((last.clientY - b.top) / b.height) * 100 + "%");
      if (el.hasAttribute("data-tilt") && !reduce) {
        const rx = ((last.clientY - b.top) / b.height - 0.5) * -6, ry = ((last.clientX - b.left) / b.width - 0.5) * 8;
        el.style.transform = `perspective(900px) rotateX(${rx}deg) rotateY(${ry}deg) translateZ(0)`;
      }
    });
  }, { passive: true });
  document.addEventListener("pointerout", (e) => { const el = e.target.closest?.("[data-tilt]"); if (el && !el.contains(e.relatedTarget)) el.style.transform = ""; });

  /* ---------- liquid selection pills ---------- */
  function glide(box, { hover = false, item = ":scope > *" } = {}) {
    if (box.dataset.glide) return; box.dataset.glide = "1";
    box.classList.add("has-glide");
    const blob = document.createElement("span"); blob.className = "glide"; box.prepend(blob);
    const items = () => [...box.querySelectorAll(item)].filter((x) => x !== blob && x.offsetParent);
    let first = true;
    const move = (t) => {
      if (!t) { blob.style.opacity = 0; return; }
      const bb = box.getBoundingClientRect(), tb = t.getBoundingClientRect();
      const dx = tb.left - bb.left + box.scrollLeft, prev = parseFloat(blob.style.left) || dx;
      blob.style.opacity = 1;
      if (!first && Math.abs(prev - dx) > 2 && !reduce) { blob.classList.remove("stretch"); void blob.offsetWidth; blob.classList.add("stretch"); }
      blob.style.left = dx + "px"; blob.style.top = tb.top - bb.top + "px"; blob.style.width = tb.width + "px"; blob.style.height = tb.height + "px";
      if (first) { blob.style.transition = "none"; void blob.offsetWidth; blob.style.transition = ""; first = false; }
    };
    const active = () => items().find((x) => x.classList.contains("on"));
    const sync = () => move(active());
    box.addEventListener("click", () => setTimeout(sync, 0));
    if (hover) { box.addEventListener("pointerover", (e) => { const t = e.target.closest(item.replace(":scope > ", "")); if (t && box.contains(t)) move(t); }); box.addEventListener("pointerleave", sync); }
    new MutationObserver(sync).observe(box, { subtree: true, attributes: true, attributeFilter: ["class"] });
    addEventListener("resize", sync); setTimeout(sync, 60); document.fonts?.ready.then(sync);
  }
  function glides(scope = document) {
    scope.querySelectorAll?.(".nav ul").forEach((u) => glide(u, { hover: true, item: "a" }));
    scope.querySelectorAll?.(".seg").forEach((s) => glide(s, { item: "button" }));
    scope.querySelectorAll?.("#types").forEach((s) => glide(s, { item: "button" }));
  }

  /* ---------- nav morphs as you scroll ---------- */
  const onScroll = () => { root.classList.toggle("scrolled", scrollY > 40); root.style.setProperty("--scroll", scrollY); };
  addEventListener("scroll", onScroll, { passive: true }); onScroll();

  /* ---------- build-up / tear-down between pages ----------
     On arrival, the first-screen pieces assemble one after another (rise, sharpen, settle).
     On leaving, they lift away in reverse order while a soft swoosh plays. */
  const BUILD = [".hero .wrap > div > .label", ".hero .lede", ".hero .cta > *", ".hcard", ".hc-row", ".page-head > *", ".toolbar",
    ".a-head > *", ".side", ".atl-dock", ".vhud", ".viewer .dock", ".studio > div > .step", ".out .panel", ".sec-head > *"];
  function build() {
    let i = 0;
    const seen = new Set();
    BUILD.forEach((sel) => document.querySelectorAll(sel).forEach((el) => {
      if (seen.has(el) || el.getBoundingClientRect().top > innerHeight * 1.05 || el.closest(".reveal")) return;
      seen.add(el); el.style.setProperty("--i", Math.min(i++, 14)); el.classList.add("build");
      el.addEventListener("animationend", () => el.classList.add("built"), { once: true });
    }));
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => requestAnimationFrame(build)); else requestAnimationFrame(build);
  // the home hero cards are drawn by script: catch them too
  setTimeout(build, 60);

  document.addEventListener("click", (e) => {
    const a = e.target.closest("a[href]");
    if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || a.target) return;
    const u = new URL(a.href, location.href);
    if (u.origin !== location.origin) return;
    if (u.pathname === location.pathname && u.hash) return;
    e.preventDefault();
    // nav tabs: the glass droplet hops onto the tab you picked before the page lifts away
    const blob = a.closest(".nav ul")?.querySelector(".glide");
    if (blob) { blob.classList.remove("pop"); void blob.offsetWidth; blob.classList.add("pop"); }
    // reverse stagger for the tear-down
    const parts = [...document.querySelectorAll(".build, .reveal.in")].filter((el) => { const r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; });
    parts.forEach((el, k) => el.style.setProperty("--o", parts.length - k));
    root.classList.add("leaving");
    setTimeout(() => (location.href = a.href), 420);
  });
  addEventListener("pageshow", () => root.classList.remove("leaving"));

})();
