// 通用工具：随机数、噪声、画布、裁切、图片加载
// 传统脚本（非 ES Module），可直接 file:// 双击运行
(function () {
  'use strict';

  const TAU = Math.PI * 2;

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  // mulberry32 —— 可复现的伪随机数
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // 逐像素哈希随机（比新建 rng 快得多）
  function rand2(x, y, seed) {
    let h =
      Math.imul(x | 0, 374761393) +
      Math.imul(y | 0, 668265263) +
      Math.imul(seed | 0, 362437);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  }

  function roundRect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function hexToRgb(hex) {
    let h = String(hex).replace('#', '');
    if (h.length === 3) h = h.split('').map((c) => c + c).join('');
    return {
      r: parseInt(h.slice(0, 2), 16),
      g: parseInt(h.slice(2, 4), 16),
      b: parseInt(h.slice(4, 6), 16),
    };
  }

  function rgba(hex, a) {
    const { r, g, b } = hexToRgb(hex);
    return `rgba(${r},${g},${b},${a})`;
  }

  // —— 图片 ——
  // 用 DataURL 而不是 BlobURL：这样 file:// 下打开时导出画布也不会被污染
  function loadImageFromFile(file) {
    return new Promise((resolve, reject) => {
      if (!file || !String(file.type).startsWith('image/')) {
        reject(new Error('not-image'));
        return;
      }
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('read-failed'));
      reader.onload = () => {
        const url = String(reader.result || '');
        const img = new Image();
        img.onload = () => resolve({ img, url });
        img.onerror = () => reject(new Error('decode-failed'));
        img.src = url;
      };
      reader.readAsDataURL(file);
    });
  }

  function loadImageFromUrl(url) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('image-load-failed'));
      img.src = url;
    });
  }

  // 以 cover 方式绘制到 w×h
  function drawCover(ctx, img, w, h) {
    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    if (!iw || !ih) return;
    const s = Math.max(w / iw, h / ih);
    const dw = iw * s;
    const dh = ih * s;
    ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
  }

  // —— 取景裁切 ——
  // crop: { zoom, ox, oy }，ox/oy 以「裁切方框宽度」为单位
  function cropMetrics(img, crop) {
    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    const base = Math.max(1 / iw, 1 / ih);
    const zoom = clamp((crop && crop.zoom) || 1, 1, 4);
    const dw = iw * base * zoom;
    const dh = ih * base * zoom;
    const limX = Math.max(0, (dw - 1) / 2);
    const limY = Math.max(0, (dh - 1) / 2);
    return {
      iw,
      ih,
      zoom,
      dw,
      dh,
      ox: clamp((crop && crop.ox) || 0, -limX, limX),
      oy: clamp((crop && crop.oy) || 0, -limY, limY),
    };
  }

  function clampCrop(img, crop) {
    const m = cropMetrics(img, crop);
    return { zoom: m.zoom, ox: m.ox, oy: m.oy };
  }

  function drawCrop(ctx, img, size, crop) {
    const m = cropMetrics(img, crop);
    const dx = ((1 - m.dw) / 2 + m.ox) * size;
    const dy = ((1 - m.dh) / 2 + m.oy) * size;
    ctx.drawImage(img, dx, dy, m.dw * size, m.dh * size);
  }

  function cropToCanvas(img, crop, size) {
    const c = makeCanvas(size, size);
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size, size);
    drawCrop(ctx, img, size, crop);
    return c;
  }

  // —— 值噪声 / fbm ——
  function makeNoise(seed) {
    const r = mulberry32(seed >>> 0);
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      const t = p[i];
      p[i] = p[j];
      p[j] = t;
    }
    const perm = new Uint8Array(512);
    for (let i = 0; i < 512; i++) perm[i] = p[i & 255];

    const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
    const grad = (h, x, y) => {
      switch (h & 3) {
        case 0:
          return x + y;
        case 1:
          return -x + y;
        case 2:
          return x - y;
        default:
          return -x - y;
      }
    };

    return function noise(x, y) {
      const X = Math.floor(x) & 255;
      const Y = Math.floor(y) & 255;
      const xf = x - Math.floor(x);
      const yf = y - Math.floor(y);
      const u = fade(xf);
      const v = fade(yf);
      const aa = perm[perm[X] + Y] & 3;
      const ab = perm[perm[X] + Y + 1] & 3;
      const ba = perm[perm[X + 1] + Y] & 3;
      const bb = perm[perm[X + 1] + Y + 1] & 3;
      const x1 = lerp(grad(aa, xf, yf), grad(ba, xf - 1, yf), u);
      const x2 = lerp(grad(ab, xf, yf - 1), grad(bb, xf - 1, yf - 1), u);
      return (lerp(x1, x2, v) + 1) * 0.5;
    };
  }

  function fbm(noise, x, y, octaves = 4) {
    let v = 0;
    let amp = 0.5;
    let f = 1;
    let sum = 0;
    for (let i = 0; i < octaves; i++) {
      v += noise(x * f, y * f) * amp;
      sum += amp;
      amp *= 0.5;
      f *= 2.03;
    }
    return v / sum;
  }

  function nextFrame() {
    return new Promise((resolve) => requestAnimationFrame(() => resolve()));
  }

  function prefersReducedMotion() {
    return !!(
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  // 把照片向中轴收拢：amount=0 保留原相，amount=1 完全对称
  function symmetrizeCanvas(src, amount) {
    const t = clamp(Number(amount) || 0, 0, 1);
    if (t <= 0.001) return src;
    const w = src.width;
    const h = src.height;
    const c = makeCanvas(w, h);
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(src, 0, 0);
    const im = g.getImageData(0, 0, w, h);
    const d = im.data;
    const half = Math.floor(w / 2);
    for (let y = 0; y < h; y++) {
      const row = y * w;
      for (let x = 0; x < half; x++) {
        const i = (row + x) * 4;
        const j = (row + (w - 1 - x)) * 4;
        const ar = (d[i] + d[j]) * 0.5;
        const ag = (d[i + 1] + d[j + 1]) * 0.5;
        const ab = (d[i + 2] + d[j + 2]) * 0.5;
        const aa = (d[i + 3] + d[j + 3]) * 0.5;
        d[i] = d[i] * (1 - t) + ar * t;
        d[i + 1] = d[i + 1] * (1 - t) + ag * t;
        d[i + 2] = d[i + 2] * (1 - t) + ab * t;
        d[i + 3] = d[i + 3] * (1 - t) + aa * t;
        d[j] = d[j] * (1 - t) + ar * t;
        d[j + 1] = d[j + 1] * (1 - t) + ag * t;
        d[j + 2] = d[j + 2] * (1 - t) + ab * t;
        d[j + 3] = d[j + 3] * (1 - t) + aa * t;
      }
    }
    g.putImageData(im, 0, 0);
    return c;
  }

  window.TAU = TAU;
  window.clamp = clamp;
  window.lerp = lerp;
  window.mulberry32 = mulberry32;
  window.rand2 = rand2;
  window.makeCanvas = makeCanvas;
  window.roundRect = roundRect;
  window.hexToRgb = hexToRgb;
  window.rgba = rgba;
  window.loadImageFromFile = loadImageFromFile;
  window.loadImageFromUrl = loadImageFromUrl;
  window.drawCover = drawCover;
  window.cropMetrics = cropMetrics;
  window.clampCrop = clampCrop;
  window.drawCrop = drawCrop;
  window.cropToCanvas = cropToCanvas;
  window.makeNoise = makeNoise;
  window.fbm = fbm;
  window.nextFrame = nextFrame;
  window.prefersReducedMotion = prefersReducedMotion;
  window.sleep = sleep;
  window.symmetrizeCanvas = symmetrizeCanvas;
})();
