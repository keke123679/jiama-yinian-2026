// 拓印：手指摩擦，墨从纸背透出；拓到七成可揭纸（传统脚本）
(function () {
  'use strict';

function createRubStep({
  print,
  ink,
  canvas,
  tool,
  pctEl,
  fillEl,
  button,
  peelEl,
  signal,
  onPeelStart,
  onPeel,
}) {
  const W = canvas.width;
  const H = canvas.height;
  const ctx = canvas.getContext('2d');

  const MW = Math.round(W / 2);
  const MH = Math.round(H / 2);
  const mask = makeCanvas(MW, MH);
  const mctx = mask.getContext('2d');

  const printSmall = makeCanvas(W, H);
  printSmall.getContext('2d').drawImage(print, 0, 0, W, H);

  const paperBg = makePaper(W, H, 424242);

  const scratch = makeCanvas(W, H);
  const sctx = scratch.getContext('2d');

  const R = Math.round(W * 0.068);

  // 从墨层取样，只统计有朱墨的位置
  const probe = makeCanvas(180, 240);
  const pctx = probe.getContext('2d', { willReadFrequently: true });
  pctx.drawImage(ink, 0, 0, 180, 240);
  const pd = pctx.getImageData(0, 0, 180, 240).data;

  const samples = [];
  const GX = 48;
  const GY = 64;
  for (let gy = 0; gy < GY; gy++) {
    for (let gx = 0; gx < GX; gx++) {
      const x = Math.floor(((gx + 0.5) * 180) / GX);
      const y = Math.floor(((gy + 0.5) * 240) / GY);
      if (pd[(y * 180 + x) * 4 + 3] > 35) {
        samples.push({ x: (gx + 0.5) / GX, y: (gy + 0.5) / GY, on: false });
      }
    }
  }
  const total = samples.length || 1;
  let revealed = 0;
  let alive = true;
  let raf = 0;
  let rubbing = false;
  let last = null;
  let lastVibe = 0;
  let lastLabel = '';
  let finishing = false;
  let peeled = false;
  let peelTimer = 0;

  button.textContent = '揭纸';
  button.disabled = true;
  button.classList.remove('ready');
  pctEl.textContent = '未拓';
  fillEl.style.width = '0%';
  peelEl.hidden = true;
  peelEl.className = 'peel-sheet';
  tool.classList.remove('on');

  function updateProgress() {
    const pct = revealed / total;
    fillEl.style.width = `${clamp(pct * 100, 0, 100).toFixed(1)}%`;
    const label =
      pct < 0.08
        ? '未拓'
        : pct < 0.25
        ? '一成'
        : pct < 0.45
        ? '三成'
        : pct < 0.62
        ? '五成'
        : pct < 0.72
        ? '七成'
        : '墨足';
    if (label !== lastLabel) {
      pctEl.textContent = label;
      lastLabel = label;
    }
    if (pct >= 0.72 && button.disabled && !finishing) {
      button.disabled = false;
      button.classList.add('ready');
      sfx.stamp();
    }
  }

  function stamp(cx, cy) {
    const mx = (cx / W) * MW;
    const my = (cy / H) * MH;
    const mr = (R / W) * MW;

    mctx.save();
    const g = mctx.createRadialGradient(mx, my, mr * 0.12, mx, my, mr);
    g.addColorStop(0, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.66, 'rgba(255,255,255,0.68)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    mctx.fillStyle = g;
    mctx.beginPath();
    mctx.arc(mx, my, mr, 0, TAU);
    mctx.fill();

    // 摩擦不匀：留一点没吃到的墨
    mctx.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 4; i++) {
      const a = Math.random() * TAU;
      const rr = Math.random() * mr;
      const hx = mx + Math.cos(a) * rr;
      const hy = my + Math.sin(a) * rr;
      const hr = mr * (0.08 + Math.random() * 0.18);
      const hg = mctx.createRadialGradient(hx, hy, 0, hx, hy, hr);
      hg.addColorStop(0, 'rgba(0,0,0,0.55)');
      hg.addColorStop(1, 'rgba(0,0,0,0)');
      mctx.fillStyle = hg;
      mctx.beginPath();
      mctx.arc(hx, hy, hr, 0, TAU);
      mctx.fill();
    }
    mctx.restore();

    const rr = R * 0.9;
    const rr2 = rr * rr;
    for (let i = 0; i < samples.length; i++) {
      const s = samples[i];
      if (s.on) continue;
      const dx = s.x * W - cx;
      const dy = s.y * H - cy;
      if (dx * dx + dy * dy <= rr2) {
        s.on = true;
        revealed++;
      }
    }
    updateProgress();
  }

  function render() {
    if (!alive) return;
    sctx.clearRect(0, 0, W, H);
    sctx.drawImage(printSmall, 0, 0);
    sctx.globalCompositeOperation = 'destination-in';
    sctx.imageSmoothingEnabled = true;
    sctx.drawImage(mask, 0, 0, W, H);
    sctx.globalCompositeOperation = 'source-over';

    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(paperBg, 0, 0);
    ctx.drawImage(scratch, 0, 0);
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
      cssX: e.clientX - r.left,
      cssY: e.clientY - r.top,
    };
  }

  function placeTool(p) {
    tool.style.left = `${p.cssX}px`;
    tool.style.top = `${p.cssY}px`;
    tool.classList.add('on');
  }

  function down(e) {
    if (finishing || !alive) return;
    rubbing = true;
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch (err) {
      /* ignore */
    }
    last = pointerPos(e);
    placeTool(last);
    stamp(last.x, last.y);
    requestRender();
    sfx.rubStart();
    e.preventDefault();
  }

  function move(e) {
    if (!rubbing || !alive) return;
    const p = pointerPos(e);
    placeTool(p);
    const dx = p.x - last.x;
    const dy = p.y - last.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 1) return;

    const steps = Math.max(1, Math.ceil(dist / (R * 0.33)));
    for (let i = 1; i <= steps; i++) {
      stamp(last.x + (dx * i) / steps, last.y + (dy * i) / steps);
    }
    last = p;
    sfx.rubSet(clamp(dist / 42, 0, 1));
    requestRender();

    const now = performance.now();
    if (now - lastVibe > 150 && navigator.vibrate) {
      navigator.vibrate(6);
      lastVibe = now;
    }
    e.preventDefault();
  }

  function up(e) {
    if (!rubbing) return;
    rubbing = false;
    try {
      canvas.releasePointerCapture(e.pointerId);
    } catch (err) {
      /* ignore */
    }
    sfx.rubStop();
    tool.classList.remove('on');
  }

  canvas.addEventListener('pointerdown', down, { signal });
  canvas.addEventListener('pointermove', move, { signal });
  canvas.addEventListener('pointerup', up, { signal });
  canvas.addEventListener('pointercancel', up, { signal });

  function peel() {
    if (finishing || button.disabled) return;
    finishing = true;
    button.disabled = true;
    button.textContent = '揭纸…';
    if (onPeelStart) onPeelStart();
    sfx.rubStop();

    const t0 = performance.now();
    const dur = 520;

    function fill(now) {
      if (!alive) return;
      const t = clamp((now - t0) / dur, 0, 1);
      mctx.save();
      mctx.globalCompositeOperation = 'source-over';
      mctx.globalAlpha = t;
      mctx.fillStyle = '#ffffff';
      mctx.fillRect(0, 0, MW, MH);
      mctx.restore();
      render();
      if (t < 1) {
        requestAnimationFrame(fill);
      } else {
        peelEl.hidden = false;
        peelEl.classList.add('ready');
        void peelEl.offsetWidth;
        requestAnimationFrame(() => peelEl.classList.add('peeling'));
        sfx.peel();
        peelTimer = setTimeout(() => {
          if (peeled || !alive) return;
          peeled = true;
          onPeel();
        }, 1150);
      }
    }
    requestAnimationFrame(fill);
  }

  button.addEventListener('click', peel, { signal });

  signal.addEventListener('abort', () => {
    alive = false;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    clearTimeout(peelTimer);
    sfx.rubStop();
  });

  window.addEventListener(
    'blur',
    () => {
      rubbing = false;
      sfx.rubStop();
      tool.classList.remove('on');
    },
    { signal }
  );

  updateProgress();
  render();

  return {
    destroy() {
      alive = false;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      clearTimeout(peelTimer);
      sfx.rubStop();
    },
  };
}

  window.createRubStep = createRubStep;
})();
