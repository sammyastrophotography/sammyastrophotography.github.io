/* Integration simulator.
   Inputs: one aligned single sub + the final image (both produced by the Studio).
   Model: stacking N subs shrinks random noise by 1/√N, so
     frame(N) = final + (sub − final) / √N
   N = 1 gives back the real sub; N = all subs gives the real final. */
window.Stacker = function (root, p) {
  const Nmax = Math.max(2, U.subs(p)), subLen = Math.round((U.hours(p) * 3600) / Nmax);
  root.innerHTML = `<div class="stack-view"><canvas></canvas><div class="hud">
    <span style="top:14px;left:14px" class="h-n">SIMULATION</span><span style="top:14px;right:14px" class="h-t"></span>
    <span style="bottom:14px;left:14px;display:none" class="h-l">1 SUB</span><span style="bottom:14px;right:14px;display:none" class="h-r"></span></div></div>`;
  const cv = root.querySelector("canvas"), ctx = cv.getContext("2d"), $ = (s) => root.querySelector(s);
  let F, R, W, H, img, out, N = 1, split = false, splitX = 0.5, ready = false;
  const listeners = [];
  (async () => {
    const [fin, sub] = await Promise.all([Sky.loadImage(U.src(p, "sm")), Sky.loadImage(U.src(p, "sub"))]);
    W = Math.min(1400, fin.naturalWidth); H = Math.round((W * fin.naturalHeight) / fin.naturalWidth);
    cv.width = W; cv.height = H;
    ctx.drawImage(fin, 0, 0, W, H); const fd = ctx.getImageData(0, 0, W, H).data;
    ctx.drawImage(sub, 0, 0, W, H); const sd = ctx.getImageData(0, 0, W, H).data;
    F = new Float32Array(W * H * 3); R = new Float32Array(W * H * 3);
    for (let i = 0, j = 0; i < fd.length; i += 4, j += 3) for (let c = 0; c < 3; c++) { F[j + c] = fd[i + c]; R[j + c] = sd[i + c] - fd[i + c]; }
    img = ctx.createImageData(W, H); out = img.data; for (let i = 3; i < out.length; i += 4) out[i] = 255;
    ready = true; render();
  })();
  function render() {
    if (!ready) return;
    const k = 1 / Math.sqrt(N), sx = Math.round(splitX * W);
    for (let y = 0, j = 0, o = 0; y < H; y++) for (let x = 0; x < W; x++, j += 3, o += 4) {
      const kk = split && x < sx ? 1 : k;
      out[o] = F[j] + R[j] * kk; out[o + 1] = F[j + 1] + R[j + 1] * kk; out[o + 2] = F[j + 2] + R[j + 2] * kk;
    }
    ctx.putImageData(img, 0, 0);
    if (split) { ctx.fillStyle = "#ece9e2"; ctx.fillRect(sx - 1, 0, 2, H); }
    $(".h-l").style.display = $(".h-r").style.display = split ? "" : "none";
    $(".h-r").textContent = `${U.fmtNum(N)} SUBS`;
    $(".h-t").textContent = `Σ ${U.fmtH((N * subLen) / 3600).toUpperCase()}`;
    listeners.forEach((f) => f({ N, Nmax, time: N * subLen, snr: Math.sqrt(N) }));
  }
  let drag = false;
  const setX = (e) => { const r = cv.getBoundingClientRect(); splitX = Math.min(0.98, Math.max(0.02, (e.clientX - r.left) / r.width)); render(); };
  cv.addEventListener("pointerdown", (e) => { if (split) { drag = true; setX(e); cv.setPointerCapture(e.pointerId); } });
  cv.addEventListener("pointermove", (e) => drag && setX(e));
  cv.addEventListener("pointerup", () => (drag = false));
  let raf;
  return {
    Nmax, subLen,
    setN(n) { N = Math.max(1, Math.min(Nmax, Math.round(n))); cancelAnimationFrame(raf); raf = requestAnimationFrame(render); },
    setSplit(v) { split = v; cv.style.cursor = v ? "ew-resize" : ""; render(); },
    on(f) { listeners.push(f); },
  };
};

window.stackerMarkup = (p) => `
  <div class="stacker">
    <div class="stack-host"></div>
    <div>
      <div class="seg"><button class="on" data-mode="blend">Integrate</button><button data-mode="split">Split: 1 vs N</button></div>
      <div class="readout">
        <div><div class="label">Subs stacked</div><div class="v r-n">1</div></div>
        <div><div class="label">Integration</div><div class="v r-t">–</div></div>
        <div><div class="label">Signal / noise</div><div class="v r-snr">1.0×</div></div>
        <div><div class="label">Noise left</div><div class="v r-noise">100%</div></div>
      </div>
      <div class="slider-row"><button class="play" aria-label="Play"></button><input type="range" min="0" max="1000" value="0" aria-label="Number of stacked exposures"></div>
      <div class="ticks label"><span>1</span><span class="t-max"></span></div>
      <p class="note">Signal grows linearly with every frame; random noise only with its square root, so the image gets √N cleaner. Frame 1 is ${p.sub && !p.sub.simulated ? "a real single exposure, aligned to the final by the Studio" : "a simulated single exposure"}; the last frame is the finished photograph.</p>
    </div>
  </div>`;

window.mountStacker = function (sec, p) {
  const st = Stacker(sec.querySelector(".stack-host"), p);
  const r = sec.querySelector("input[type=range]"), play = sec.querySelector(".play"), $ = (s) => sec.querySelector(s);
  $(".t-max").textContent = "≈ " + U.fmtNum(st.Nmax);
  const toN = (v) => Math.round(Math.pow(st.Nmax, v / 1000));
  r.oninput = () => { U.fill(r); st.setN(toN(+r.value)); };
  st.on((s) => {
    $(".r-n").textContent = U.fmtNum(s.N);
    $(".r-t").textContent = U.fmtH(s.time / 3600);
    $(".r-snr").textContent = s.snr.toFixed(1) + "×";
    $(".r-noise").textContent = Math.round(100 / s.snr) + "%";
  });
  U.fill(r);
  let timer;
  const icon = (on) => (play.innerHTML = on
    ? '<svg width="12" height="12" viewBox="0 0 12 12"><rect x="1.5" y="1" width="3" height="10" fill="currentColor"/><rect x="7.5" y="1" width="3" height="10" fill="currentColor"/></svg>'
    : '<svg width="12" height="12" viewBox="0 0 12 12"><path d="M2.5 1v10l8.5-5z" fill="currentColor"/></svg>');
  icon(false);
  play.onclick = () => {
    if (timer) { clearInterval(timer); timer = null; return icon(false); }
    if (+r.value >= 1000) r.value = 0;
    icon(true);
    timer = setInterval(() => { r.value = Math.min(1000, +r.value + 6); r.oninput(); if (+r.value >= 1000) { clearInterval(timer); timer = null; icon(false); } }, 30);
  };
  sec.querySelectorAll(".seg button").forEach((b) => (b.onclick = () => {
    sec.querySelectorAll(".seg button").forEach((x) => x.classList.toggle("on", x === b));
    st.setSplit(b.dataset.mode === "split");
  }));
  new IntersectionObserver((es, o) => es.forEach((e) => { if (e.isIntersecting) { o.disconnect(); setTimeout(() => !timer && +r.value === 0 && play.click(), 700); } }), { threshold: 0.5 }).observe(sec.querySelector(".stack-host"));
  return st;
};
