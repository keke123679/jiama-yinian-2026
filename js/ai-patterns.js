// AI 图后处理：按主题在黑色块面里补一层甲马白刻纹样
// 只作用于 AI 生成图，不改变本地木刻流程
(function () {
  'use strict';

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function apply(mask, theme, seed, strength) {
    if (!mask || !mask.getContext) return;
    const pattern = theme && theme.pattern;
    if (!pattern) return;

    const s = clamp(Number(strength == null ? 55 : strength) / 100, 0, 1);
    if (s <= 0) return;

    const w = mask.width;
    const h = mask.height;
    const S = Math.min(w, h);
    const c = makeCanvas(w, h);
    const g = c.getContext('2d');
    const rng = mulberry32(((seed >>> 0) ^ 0x6a09e667) >>> 0);
    g.strokeStyle = '#fff';
    g.fillStyle = '#fff';
    g.lineCap = 'round';
    g.lineJoin = 'round';

    const x0 = w * 0.14;
    const x1 = w * 0.86;
    const y0 = h * 0.4;
    const y1 = h * 0.94;
    const width = 2.5 + s * 6;
    const count = 1 + Math.round(s * 2);

    const line = (pts, ww) => {
      g.lineWidth = ww;
      g.beginPath();
      for (let i = 0; i < pts.length; i++) {
        const px = pts[i][0] + (rng() - 0.5) * 2.4;
        const py = pts[i][1] + (rng() - 0.5) * 2.4;
        if (i === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
      g.stroke();
    };

    if (pattern === 'coins') {
      const n = 2 + Math.round(s * 2);
      for (let i = 0; i < n; i++) {
        const x = x0 + ((i + 0.5) / n) * (x1 - x0);
        const y = y0 + ((i % 2) * 0.2 + 0.3) * (y1 - y0);
        const r = S * (0.022 + s * 0.014);
        g.lineWidth = Math.max(3, width * 0.7);
        g.beginPath();
        g.arc(x, y, r, 0, Math.PI * 2);
        g.stroke();
        g.lineWidth = Math.max(2, width * 0.45);
        g.strokeRect(x - r * 0.26, y - r * 0.26, r * 0.52, r * 0.52);
      }
    } else if (pattern === 'flowers') {
      const n = 2 + Math.round(s * 2);
      for (let i = 0; i < n; i++) {
        const x = x0 + ((i + 0.5) / n) * (x1 - x0);
        const y = y0 + (0.3 + (i % 2) * 0.28) * (y1 - y0);
        const r = S * (0.018 + s * 0.016);
        for (let k = 0; k < 5; k++) {
          const a = (k / 5) * Math.PI * 2 - Math.PI / 2;
          g.beginPath();
          g.arc(
            x + Math.cos(a) * r * 0.55,
            y + Math.sin(a) * r * 0.55,
            r * 0.36,
            0,
            Math.PI * 2
          );
          g.fill();
        }
        g.beginPath();
        g.arc(x, y, r * 0.2, 0, Math.PI * 2);
        g.fill();
      }
    } else if (pattern === 'clouds') {
      const n = 1 + Math.round(s * 2);
      for (let i = 0; i < n; i++) {
        const cx = x0 + ((i + 0.5) / n) * (x1 - x0);
        const cy = y0 + (0.3 + (i % 2) * 0.3) * (y1 - y0);
        const ww = S * (0.06 + s * 0.03);
        line(
          [
            [cx - ww, cy + 8],
            [cx - ww * 0.5, cy - 10],
            [cx, cy + 2],
            [cx + ww * 0.5, cy - 10],
            [cx + ww, cy + 8],
          ],
          Math.max(3, width * 0.65)
        );
      }
    } else if (pattern === 'lattice') {
      for (let i = -2; i <= 2; i++) {
        line(
          [
            [w / 2 + i * S * 0.09, y0],
            [w / 2 - i * S * 0.09, y1],
          ],
          Math.max(2, width * 0.5)
        );
      }
    } else if (pattern === 'grain') {
      const n = 2 + Math.round(s * 2);
      for (let i = 0; i < n; i++) {
        const x = x0 + ((i + 0.5) / n) * (x1 - x0);
        line(
          [
            [x, y1],
            [x + S * 0.02, y0],
          ],
          Math.max(2.5, width * 0.45)
        );
        for (let k = 0; k < 4; k++) {
          const t = 0.2 + k * 0.18;
          g.beginPath();
          g.ellipse(
            x + S * 0.02 * t - 4,
            y1 - (y1 - y0) * t,
            3,
            6,
            -0.4,
            0,
            Math.PI * 2
          );
          g.fill();
        }
      }
    } else {
      const n = 3 + Math.round(s * 2);
      for (let i = 0; i < n; i++) {
        const x = x0 + ((i + 0.5) / n) * (x1 - x0);
        line(
          [
            [x, y0],
            [x + (i % 2 ? 6 : -6), y1],
          ],
          Math.max(3, width * 0.55)
        );
      }
    }

    g.globalCompositeOperation = 'destination-in';
    g.drawImage(mask, 0, 0);

    const m = mask.getContext('2d');
    m.save();
    m.globalCompositeOperation = 'destination-out';
    m.drawImage(c, 0, 0);
    m.restore();
  }

  window.JiamaAiPattern = { apply };
})();
