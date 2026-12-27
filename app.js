(() => {
  const css = getComputedStyle(document.documentElement);
  const col = n => css.getPropertyValue(n).trim();
  const LEFT = col('--left'), STAY = col('--stay'), INK = col('--ink');
  const num = new Intl.NumberFormat('en-PH');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  function fit(canvas, h) {
    const w = canvas.clientWidth, d = Math.min(devicePixelRatio || 1, 2);
    canvas.style.height = h + 'px';
    canvas.width = Math.round(w * d); canvas.height = Math.round(h * d);
    const c = canvas.getContext('2d'); c.setTransform(d, 0, 0, d, 0, 0);
    return c;
  }

  // Churn: one entry per test customer, ordered by risk score.
  // People who left are spread evenly among others with the same score.
  const people = [];
  CHURN.left.forEach((l, score) => {
    const total = l + CHURN.stayed[score];
    for (let i = 0; i < total; i++)
      people.push({ score, left: Math.floor((i + 1) * l / total) > Math.floor(i * l / total) });
  });
  const leavers = people.filter(p => p.left).length;
  const field = document.getElementById('field'), slider = document.getElementById('cutoff');

  function drawField(cut) {
    const w = field.clientWidth, rows = w < 600 ? 34 : 17;
    const cols = Math.ceil(people.length / rows), step = w / cols, r = step * .36;
    const h = rows * step + 12, c = fit(field, h);
    const first = people.findIndex(p => p.score >= cut), n = first < 0 ? people.length : first;
    people.forEach((p, i) => {
      const x = (Math.floor(i / rows) + .5) * step, y = 6 + (i % rows + .5) * step, on = i >= n;
      c.beginPath();
      if (p.left && !on) {
        c.arc(x, y, r - .4, 0, 7); c.strokeStyle = LEFT; c.lineWidth = Math.max(1.2, r * .42); c.stroke();
      } else {
        c.globalAlpha = on ? 1 : .32; c.arc(x, y, r, 0, 7);
        c.fillStyle = p.left ? LEFT : STAY; c.fill(); c.globalAlpha = 1;
      }
    });
    // Cutoff line, stepped around the column it falls in.
    const cx = Math.floor(n / rows) * step, cy = 6 + (n % rows) * step;
    c.beginPath(); c.moveTo(cx + step, 0); c.lineTo(cx + step, cy); c.lineTo(cx, cy); c.lineTo(cx, h);
    c.strokeStyle = INK; c.lineWidth = 2; c.stroke();
  }

  function update(say = true) {
    const cut = +slider.value;
    drawField(cut);
    document.getElementById('cut-out').textContent = cut + '%';
    slider.setAttribute('aria-valuetext', cut + '%');
    if (!say) return;
    const flagged = people.filter(p => p.score >= cut), caught = flagged.filter(p => p.left).length;
    const wrong = flagged.length - caught, missed = leavers - caught;
    document.getElementById('readout').textContent = flagged.length === 0
      ? `At ${cut}%, the model flags no one, so all ${leavers} customers who left are missed.`
      : `At ${cut}%, the model flags ${num.format(flagged.length)} customers. It catches ${caught} of the ${leavers} who left and misses ${missed}. The other ${num.format(wrong)} flagged customers would have stayed.`;
  }
  let touched = false;
  slider.addEventListener('input', () => { touched = true; update(); });

  // Property prices
  const plot = document.getElementById('scatter'), pick = document.getElementById('city');
  const names = CONDOS.cities.map((name, i) => ({ name, i, rows: CONDOS.points.filter(p => p[2] === i) }))
    .filter(c => c.rows.length >= 20).sort((a, b) => b.rows.length - a.rows.length);
  names.forEach(c => pick.add(new Option(c.name, c.i)));
  const median = a => { a = [...a].sort((x, y) => x - y); const m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };
  const areas = CONDOS.points.map(p => p[0]), prices = CONDOS.points.map(p => p[1]);
  const box = { x0: Math.log(Math.min(...areas) * .92), x1: Math.log(Math.max(...areas) * 1.08), y0: Math.log(Math.min(...prices) * .85), y1: Math.log(Math.max(...prices) * 1.15) };

  function drawPlot() {
    const w = plot.clientWidth, h = Math.max(300, Math.min(440, w * .72)), c = fit(plot, h);
    const L = 54, B = 44, T = 26, id = +pick.value;
    const X = a => L + (Math.log(a) - box.x0) / (box.x1 - box.x0) * (w - L - 8);
    const Y = p => h - B - (Math.log(p) - box.y0) / (box.y1 - box.y0) * (h - B - T);
    c.font = '14px "Schibsted Grotesk", sans-serif'; c.fillStyle = INK; c.textBaseline = 'middle';
    c.strokeStyle = '#dfe4f5'; c.lineWidth = 1;
    [1, 3, 10, 30, 100, 300].forEach(m => { const y = Y(m); if (y < T || y > h - B) return; c.beginPath(); c.moveTo(L, y); c.lineTo(w, y); c.stroke(); c.textAlign = 'right'; c.fillText('₱' + m + 'M', L - 8, y); });
    [20, 50, 100, 200, 400].forEach(a => { const x = X(a); if (x < L || x > w - 14) return; c.textAlign = 'center'; c.fillText(a, x, h - B + 14); });
    c.textAlign = 'left'; c.fillText('Asking price', 0, 9);
    c.textAlign = 'right'; c.fillText('Floor area in square meters', w, h - 9);
    const dot = (p, color, r, alpha) => { c.globalAlpha = alpha; c.fillStyle = color; c.beginPath(); c.arc(X(p[0]), Y(p[1]), r, 0, 7); c.fill(); };
    CONDOS.points.forEach(p => p[2] !== id && dot(p, STAY, 2.4, .35));
    CONDOS.points.forEach(p => p[2] === id && dot(p, LEFT, 3.2, .8));
    c.globalAlpha = 1;
    const city = names.find(n => n.i === id);
    document.getElementById('city-note').textContent =
      `${num.format(city.rows.length)} of the 1,380 listings are labeled ${city.name}. Half of them ask more than ₱${num.format(Math.round(CONDOS.rate[id] / 1000) * 1000)} per square meter.`;
  }
  pick.addEventListener('change', drawPlot);

  let wait;
  addEventListener('resize', () => { cancelAnimationFrame(wait); wait = requestAnimationFrame(() => { drawField(+slider.value); drawPlot(); }); });
  drawPlot(); update();
  document.fonts?.ready.then(drawPlot);

  // One opening move: the cutoff slides from 50% to the one I chose.
  if (!calm) {
    const start = performance.now(), from = 50, to = 30;
    const tick = t => {
      if (touched) return;
      const k = Math.min(1, Math.max(0, (t - start - 500) / 1300)), e = 1 - Math.pow(1 - k, 4);
      slider.value = Math.round(from + (to - from) * e); update(false);
      if (k < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
})();
