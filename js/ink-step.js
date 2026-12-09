// 上墨：木版上的凸起纹样，推墨辊只吃在版上（传统脚本）
(function () {
  'use strict';

function createInkStep({
  design,
  canvas,
  pctEl,
  fillEl,
  button,
  hintEl,
  seed = 1,
  inkColor = '#a6332b',
  signal,
  onDone,
}) {
  const W = canvas.width;
  const H = canvas.height;
  const ctx = canvas.getContext('2d');
  const rgb = hexToRgb(inkColor);
  const inkRgb = `${rgb.r},${rgb.g},${rgb.b}`;
  const sheen = inkColor === '#a6332b' ? '255,217,200' : '255,247,235';

  const { wood, layer } = makeBlock(design, W, H, seed);

  // 版样（用于裁切墨辊）
  const dsm = makeCanvas(W, H);
  const dctx = dsm.getContext('2d');
  dctx.imageSmoothingEnabled = true;
  dctx.imageSmoothingQuality = 'high';
  dctx.drawImage(design, 0, 0, W, H);

  // 覆盖取样
  const probe = makeCanvas(240, 320);
  const pctx = probe.getContext('2d', { willReadFrequently: true });
  pctx.drawImage(dsm, 0, 0, 240, 320);
  const pd = pctx.getImageData(0, 0, 240, 320).data;
  const COLS = 30;
  const ROWS = 40;
  const cells = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const px = Math.floor(((c + 0.5) * 240) / COLS);
      const py = Math.floor(((r + 0.5) * 320) / ROWS);
      if (pd[(py * 240 + px) * 4 + 3] > 30) {
        cells.push({ x: (c + 0.5) / COLS, y: (r + 0.5) / ROWS, on: false });
      }
    }
  }
  const total = cells.length || 1;
  let inked = 0;

  const base = makeCanvas(W, H);
  const bctx = base.getContext('2d');
  bctx.drawImage(wood, 0, 0);
  bctx.drawImage(layer, 0, 0);

  const wet = makeCanvas(W, H);
  const wctx = wet.getContext('2d');

  const BW = Math.round(W * 0.78);
  const BH = 46;
  const band = makeCanvas(BW, BH);
  const bandCtx = band.getContext('2d');

  let seen = false;
  let active = false;
  let alive = true;
  let raf = 0;
  let roller = { x: W / 2, y: H * 0.35 };
  let last = null;

  function updateProgress() {
    const pct = inked / total;
    fillEl.style.width = `${clamp(pct * 100, 0, 100).toFixed(1)}%`;
    pctEl.textContent = pct >= 0.55 ? '墨匀' : `${Math.round(pct * 100)}%`;
    if (pct >= 0.55 && button.disabled) {
      button.disabled = false;
      button.classList.add('ready');
      sfx.stamp();
    }
  }

  function paintBand(x, y) {
    x = clamp(x, BW / 2, W - BW / 2);
    y = clamp(y, BH / 2, H - BH / 2);
    const x0 = Math.round(x - BW / 2);
    const y0 = Math.round(y - BH / 2);

    bandCtx.clearRect(0, 0, BW, BH);
    const lg = bandCtx.createLinearGradient(0, 0, 0, BH);
    lg.addColorStop(0, `rgba(${inkRgb},0)`);
    lg.addColorStop(0.14, `rgba(${inkRgb},0.88)`);
    lg.addColorStop(
      0.5,
      `rgba(${Math.min(255, rgb.r + 14)},${Math.min(
        255,
        rgb.g + 10
      )},${Math.min(255, rgb.b + 8)},0.95)`
    );
    lg.addColorStop(
      0.86,
      `rgba(${Math.max(0, rgb.r - 18)},${Math.max(
        0,
        rgb.g - 14
      )},${Math.max(0, rgb.b - 12)},0.9)`
    );
    lg.addColorStop(1, `rgba(${inkRgb},0)`);
    bandCtx.fillStyle = lg;
    bandCtx.fillRect(0, 0, BW, BH);

    bandCtx.globalAlpha = 0.16;
    bandCtx.fillStyle = `rgba(${sheen},0.9)`;
    bandCtx.fillRect(0, BH * 0.38, BW, 2);
    bandCtx.fillRect(0, BH * 0.62, BW, 1);
    bandCtx.globalAlpha = 1;

    // 只在凸起的版样上吃墨
    bandCtx.globalCompositeOperation = 'destination-in';
    bandCtx.drawImage(dsm, -x0, -y0);
    bandCtx.globalCompositeOperation = 'source-over';

    wctx.drawImage(band, x0, y0);

    for (let i = 0; i < cells.length; i++) {
      const cell = cells[i];
      if (cell.on) continue;
      if (
        Math.abs(cell.x * W - x) <= BW / 2 &&
        Math.abs(cell.y * H - y) <= BH / 2
      ) {
        cell.on = true;
        inked++;
      }
    }
    updateProgress();
  }

  function drawRoller(g, x, y, on) {
    const bw = BW;
    const bh = BH;
    g.save();
    g.globalAlpha = on ? 0.42 : 0.22;
    g.fillStyle = '#000';
    roundRect(g, x - bw / 2 + 5, y - bh / 2 + 9, bw, bh, bh / 2);
    g.fill();
    g.globalAlpha = 1;

    const grad = g.createLinearGradient(0, y - bh / 2, 0, y + bh / 2);
    grad.addColorStop(0, '#1b1918');
    grad.addColorStop(0.26, '#6f6862');
    grad.addColorStop(0.5, '#bdb4a8');
    grad.addColorStop(0.72, '#4d4641');
    grad.addColorStop(1, '#161413');
    g.fillStyle = grad;
    roundRect(g, x - bw / 2, y - bh / 2, bw, bh, bh / 2);
    g.fill();

    g.fillStyle = '#5b3c26';
    roundRect(g, x - bw / 2 - 26, y - 9, 26, 18, 6);
    g.fill();
    roundRect(g, x + bw / 2, y - 9, 26, 18, 6);
    g.fill();

    g.fillStyle = `rgba(${inkRgb},0.45)`;
    g.fillRect(x - bw / 2 + 6, y + bh / 2 - 3, bw - 12, 2);
    g.restore();
  }

  function render() {
    if (!alive) return;
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(base, 0, 0);
    ctx.drawImage(wet, 0, 0);
    if (seen) drawRoller(ctx, roller.x, roller.y, active);
  }

  function requestRender() {
    if (raf || !alive) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      render();
    });
  }

  function pointerPos(e) {
    const r = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) * W) / Math.max(1, r.width),
      y: ((e.clientY - r.top) * H) / Math.max(1, r.height),
    };
  }

  function down(e) {
    if (!alive) return;
    active = true;
    seen = true;
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch (err) {
      /* ignore */
    }
    last = pointerPos(e);
    roller = last;
    paintBand(last.x, last.y);
    if (hintEl) {
      hintEl.classList.add('hide');
      hintEl.style.opacity = '0';
    }
    requestRender();
    e.preventDefault();
  }

  function move(e) {
    if (!active || !alive) return;
    const p = pointerPos(e);
    const dx = p.x - last.x;
    const dy = p.y - last.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 1) return;
    const steps = Math.max(1, Math.ceil(dist / 12));
    for (let i = 1; i <= steps; i++) {
      paintBand(last.x + (dx * i) / steps, last.y + (dy * i) / steps);
      if (i % 3 === 0) sfx.roll();
    }
    last = p;
    roller = p;
    requestRender();
    e.preventDefault();
  }

  function up(e) {
    active = false;
    try {
      canvas.releasePointerCapture(e.pointerId);
    } catch (err) {
      /* ignore */
    }
    requestRender();
  }

  canvas.addEventListener('pointerdown', down, { signal });
  canvas.addEventListener('pointermove', move, { signal });
  canvas.addEventListener('pointerup', up, { signal });
  canvas.addEventListener('pointercancel', up, { signal });

  button.addEventListener(
    'click',
    () => {
      if (button.disabled) return;
      const snap = makeCanvas(W, H);
      const sctx = snap.getContext('2d');
      sctx.drawImage(base, 0, 0);
      sctx.drawImage(wet, 0, 0);
      sfx.paper();
      onDone({ block: snap });
    },
    { signal }
  );

  signal.addEventListener('abort', () => {
    alive = false;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  });

  updateProgress();
  render();

  return {
    destroy() {
      alive = false;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    },
  };
}

  window.createInkStep = createInkStep;
})();
