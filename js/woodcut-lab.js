// 图片转甲马木刻：整图黑白块面 + 白刻线 + 粗刀边 + 墨损
// 独立实验用；输出 640×640 墨版，交给 compose 套印面
(function () {
  'use strict';

  const SIZE = 640;

  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }

  function percentile(arr, p) {
    const sample = [];
    const step = Math.max(1, Math.floor(arr.length / 6000));
    for (let i = 0; i < arr.length; i += step) sample.push(arr[i]);
    sample.sort((a, b) => a - b);
    return sample[
      Math.min(
        sample.length - 1,
        Math.max(0, Math.floor(p * (sample.length - 1)))
      )
    ];
  }

  function boxBlur(src, w, h, r) {
    const tmp = new Float32Array(w * h);
    const out = new Float32Array(w * h);
    const div = r * 2 + 1;
    for (let y = 0; y < h; y++) {
      let sum = 0;
      for (let x = -r; x <= r; x++) sum += src[y * w + clamp(x, 0, w - 1)];
      for (let x = 0; x < w; x++) {
        tmp[y * w + x] = sum / div;
        sum += src[y * w + clamp(x + r + 1, 0, w - 1)];
        sum -= src[y * w + clamp(x - r, 0, w - 1)];
      }
    }
    for (let x = 0; x < w; x++) {
      let sum = 0;
      for (let y = -r; y <= r; y++) sum += tmp[clamp(y, 0, h - 1) * w + x];
      for (let y = 0; y < h; y++) {
        out[y * w + x] = sum / div;
        sum += tmp[clamp(y + r + 1, 0, h - 1) * w + x];
        sum -= tmp[clamp(y - r, 0, h - 1) * w + x];
      }
    }
    return out;
  }

  function bilateral(src, w, h, radius, sigmaSpace, sigmaColor) {
    const out = new Float32Array(w * h);
    const offs = [];
    const invSpace = 1 / (2 * sigmaSpace * sigmaSpace);
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        offs.push({
          dx: dx,
          dy: dy,
          sw: Math.exp(-(dx * dx + dy * dy) * invSpace),
        });
      }
    }
    const lut = new Float32Array(256);
    const invColor = 1 / (2 * sigmaColor * sigmaColor);
    for (let i = 0; i < 256; i++) {
      const d = i / 255;
      lut[i] = Math.exp(-d * d * invColor);
    }
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const c = src[i];
        let sum = 0;
        let wsum = 0;
        for (let k = 0; k < offs.length; k++) {
          const o = offs[k];
          const nx = x + o.dx;
          const ny = y + o.dy;
          if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
          const v = src[ny * w + nx];
          const li = (Math.abs(v - c) * 255) | 0;
          const weight = lut[li > 255 ? 255 : li] * o.sw;
          sum += v * weight;
          wsum += weight;
        }
        out[i] = wsum ? sum / wsum : c;
      }
    }
    return out;
  }

  function sobel(src, w, h) {
    const out = new Float32Array(w * h);
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x;
        const gx =
          -src[i - w - 1] -
          2 * src[i - 1] -
          src[i + w - 1] +
          src[i - w + 1] +
          2 * src[i + 1] +
          src[i + w + 1];
        const gy =
          -src[i - w - 1] -
          2 * src[i - w] -
          src[i - w + 1] +
          src[i + w - 1] +
          2 * src[i + w] +
          src[i + w + 1];
        out[i] = Math.hypot(gx, gy);
      }
    }
    return out;
  }

  function majority(bin, w, h) {
    const out = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let sum = 0;
        let n = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
            sum += bin[ny * w + nx];
            n++;
          }
        }
        out[y * w + x] = sum * 2 >= n ? 1 : 0;
      }
    }
    return out;
  }

  function coverSquare(image, size) {
    const c = makeCanvas(size, size);
    const g = c.getContext('2d', { willReadFrequently: true });
    const iw = image.naturalWidth || image.width;
    const ih = image.naturalHeight || image.height;
    const s = Math.max(size / iw, size / ih);
    const dw = iw * s;
    const dh = ih * s;
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    g.drawImage(image, (size - dw) / 2, (size - dh) / 2, dw, dh);
    return c;
  }

  function convert(image, options) {
    const o = options || {};
    const simplify = clamp(Number(o.simplify) || 0, 0, 100);
    const contrast = clamp(Number(o.contrast) || 0, 0, 100);
    const lineStrength = clamp(Number(o.line) || 0, 0, 100) / 100;
    const wear = clamp(Number(o.wear) || 0, 0, 100) / 100;
    const seed = (o.seed >>> 0) || 1;

    const src = coverSquare(image, SIZE);
    const g = src.getContext('2d', { willReadFrequently: true });
    const data = g.getImageData(0, 0, SIZE, SIZE).data;

    const luma = new Float32Array(SIZE * SIZE);
    for (let i = 0; i < luma.length; i++) {
      luma[i] =
        (0.2126 * data[i * 4] +
          0.7152 * data[i * 4 + 1] +
          0.0722 * data[i * 4 + 2]) /
        255;
    }
    const lo = percentile(luma, 0.03);
    const hi = percentile(luma, 0.97);
    const span = Math.max(0.03, hi - lo);
    for (let i = 0; i < luma.length; i++) {
      luma[i] = clamp((luma[i] - lo) / span, 0, 1);
    }

    const smooth = bilateral(luma, SIZE, SIZE, 2, 2.2, 0.16);
    const local = boxBlur(smooth, SIZE, SIZE, 18);
    const fine = boxBlur(smooth, SIZE, SIZE, 1);
    const edge = sobel(smooth, SIZE, SIZE);
    const ep = Math.max(0.04, percentile(edge, 0.92));
    for (let i = 0; i < edge.length; i++) {
      edge[i] = clamp(edge[i] / ep, 0, 1);
    }

    const threshold = 0.56 - contrast * 0.26;
    let ink = new Uint8Array(SIZE * SIZE);

    for (let i = 0; i < ink.length; i++) {
      const L = smooth[i];
      const lm = local[i];
      const detail = smooth[i] - fine[i];
      const e = edge[i];
      const localBias = (lm - 0.5) * 0.14;
      let black = false;

      if (L < threshold + localBias) black = true;
      if (L < lm - 0.1 && e > 0.16) black = true;
      if (L > 0.86) black = false;
      if (!black && L < 0.34 && detail < 0.01) black = true;

      ink[i] = black ? 1 : 0;
    }

    const passes = Math.round(simplify / 50);
    for (let p = 0; p < passes; p++) ink = majority(ink, SIZE, SIZE);

    if (lineStrength > 0) {
      const lineT = 0.88 - lineStrength * 0.3;
      const line = new Uint8Array(SIZE * SIZE);
      for (let i = 0; i < ink.length; i++) {
        if (ink[i] && edge[i] > lineT && smooth[i] < 0.68) line[i] = 1;
      }

      if (lineStrength > 0.62) {
        for (let y = 1; y < SIZE - 1; y++) {
          for (let x = 1; x < SIZE - 1; x++) {
            const i = y * SIZE + x;
            if (!line[i]) continue;
            ink[i] = 0;
            ink[i - 1] = 0;
            ink[i + 1] = 0;
            ink[i - SIZE] = 0;
            ink[i + SIZE] = 0;
          }
        }
      } else if (lineStrength > 0.3) {
        for (let y = 1; y < SIZE - 1; y++) {
          for (let x = 1; x < SIZE - 1; x++) {
            const i = y * SIZE + x;
            if (!line[i]) continue;
            ink[i] = 0;
            ink[i - 1] = 0;
            ink[i + 1] = 0;
          }
        }
      } else {
        for (let i = 0; i < ink.length; i++) {
          if (line[i]) ink[i] = 0;
        }
      }
    }

    // 缺墨：随机掉点 + 少量刻穿白痕
    const rng = mulberry32((seed ^ 0x27d4eb2d) >>> 0);
    const drop = 0.004 + wear * 0.03;
    for (let i = 0; i < ink.length; i++) {
      if (ink[i] && rng() < drop) ink[i] = 0;
    }
    const specks = Math.round(wear * 34);
    for (let k = 0; k < specks; k++) {
      const x = Math.floor(rng() * SIZE);
      const y = Math.floor(rng() * SIZE);
      const r = 1 + Math.floor(rng() * 3);
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (dx * dx + dy * dy > r * r) continue;
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || nx >= SIZE || ny < 0 || ny >= SIZE) continue;
          ink[ny * SIZE + nx] = 0;
        }
      }
    }

    const c = makeCanvas(SIZE, SIZE);
    const cg = c.getContext('2d');
    const im = cg.createImageData(SIZE, SIZE);
    const d = im.data;
    for (let i = 0; i < ink.length; i++) {
      d[i * 4] = 255;
      d[i * 4 + 1] = 255;
      d[i * 4 + 2] = 255;
      d[i * 4 + 3] = ink[i] ? 255 : 0;
    }
    cg.putImageData(im, 0, 0);
    return c;
  }

  function resolveTheme(id) {
    const themes = window.THEMES || [];
    for (let i = 0; i < themes.length; i++) {
      if (themes[i].id === id) return themes[i];
    }
    return themes[0] || null;
  }

  function applyPattern(mask, pattern, strength, seed) {
    const s = clamp(Number(strength) || 0, 0, 100) / 100;
    if (s <= 0) return;

    const c = makeCanvas(SIZE, SIZE);
    const g = c.getContext('2d');
    const rng = mulberry32((seed ^ 0x6a09e667) >>> 0);
    g.strokeStyle = '#fff';
    g.fillStyle = '#fff';
    g.lineCap = 'round';
    g.lineJoin = 'round';

    const x0 = SIZE * 0.14;
    const x1 = SIZE * 0.86;
    const y0 = SIZE * 0.4;
    const y1 = SIZE * 0.94;
    const width = 2.5 + s * 6;
    const count = 1 + Math.round(s * 2);

    const line = (pts, w) => {
      g.lineWidth = w;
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
        const r = 12 + s * 10;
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
        const r = 10 + s * 10;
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
        const w = 38 + s * 18;
        line(
          [
            [cx - w, cy + 8],
            [cx - w * 0.5, cy - 10],
            [cx, cy + 2],
            [cx + w * 0.5, cy - 10],
            [cx + w, cy + 8],
          ],
          Math.max(3, width * 0.65)
        );
      }
    } else if (pattern === 'lattice') {
      for (let i = -2; i <= 2; i++) {
        line(
          [
            [SIZE / 2 + i * 55, y0],
            [SIZE / 2 - i * 55, y1],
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
            [x + 12, y0],
          ],
          Math.max(2.5, width * 0.45)
        );
        for (let k = 0; k < 4; k++) {
          const t = 0.2 + k * 0.18;
          g.beginPath();
          g.ellipse(
            x + 12 * t - 4,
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
      // 默认：宽竖纹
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

    // 只把纹样刻进黑色块面
    g.globalCompositeOperation = 'destination-in';
    g.drawImage(mask, 0, 0);

    const m = mask.getContext('2d');
    m.save();
    m.globalCompositeOperation = 'destination-out';
    m.drawImage(c, 0, 0);
    m.restore();
  }

  function render(image, options) {
    const o = options || {};
    const seed = (o.seed >>> 0) || 1;
    const theme = resolveTheme(o.theme);
    const mask = convert(image, o);
    applyPattern(
      mask,
      theme && theme.pattern,
      o.patternStrength,
      seed
    );
    const composed = window.compose({
      mask: mask,
      theme: theme,
      title: (o.title || '').trim(),
      seed: seed,
      tone: o.tone || 'black',
      fontStyle: 'carved',
      source: 'ai',
    });
    return {
      print: composed.print,
      ink: composed.ink,
      mask: mask,
      meta: composed.meta,
    };
  }

  window.WoodcutLab = { render, convert };
})();
