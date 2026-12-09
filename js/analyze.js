// 「观相」：从裁切后的照片里读出明暗、色相、纹样密度与对称性（传统脚本）
(function () {
  'use strict';

const HUE_NAMES = [
  [0, 20, '赤'],
  [20, 45, '赭'],
  [45, 70, '黄'],
  [70, 150, '青'],
  [150, 195, '碧'],
  [195, 255, '靛'],
  [255, 315, '紫'],
  [315, 360, '赤'],
];

function hueName(hue) {
  for (const [a, b, name] of HUE_NAMES) {
    if (hue >= a && hue < b) return name;
  }
  return '赤';
}

function analyze(srcCanvas) {
  const S = 220;
  const c = makeCanvas(S, S);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(srcCanvas, 0, 0, S, S);
  const data = ctx.getImageData(0, 0, S, S).data;

  const luma = new Float32Array(S * S);
  const sat = new Float32Array(S * S);
  const hueBins = new Float32Array(12);
  let satWeighted = 0;

  for (let i = 0; i < S * S; i++) {
    const r = data[i * 4] / 255;
    const g = data[i * 4 + 1] / 255;
    const b = data[i * 4 + 2] / 255;
    const L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    luma[i] = L;

    const mx = Math.max(r, g, b);
    const mn = Math.min(r, g, b);
    const delta = mx - mn;
    const s = mx === 0 ? 0 : delta / mx;
    sat[i] = s;

    if (s > 0.12 && mx > 0.08 && delta > 0) {
      let hue;
      if (mx === r) hue = ((g - b) / delta) % 6;
      else if (mx === g) hue = (b - r) / delta + 2;
      else hue = (r - g) / delta + 4;
      hue = (hue * 60 + 360) % 360;
      const bin = Math.floor(hue / 30) % 12;
      const w = s * mx;
      hueBins[bin] += w;
      satWeighted += w;
    }
  }

  // 明暗
  let sum = 0;
  for (let i = 0; i < luma.length; i++) sum += luma[i];
  const mean = sum / luma.length;
  let variance = 0;
  for (let i = 0; i < luma.length; i++) {
    const d = luma[i] - mean;
    variance += d * d;
  }
  const std = Math.sqrt(variance / luma.length);

  // 边缘密度与重心
  let edgeHits = 0;
  let edgeWeight = 0;
  let edgeCx = 0;
  let edgeCy = 0;
  for (let y = 1; y < S - 1; y++) {
    for (let x = 1; x < S - 1; x++) {
      const i = y * S + x;
      const gx =
        -luma[i - S - 1] -
        2 * luma[i - 1] -
        luma[i + S - 1] +
        luma[i - S + 1] +
        2 * luma[i + 1] +
        luma[i + S + 1];
      const gy =
        -luma[i - S - 1] -
        2 * luma[i - S] -
        luma[i - S + 1] +
        luma[i + S - 1] +
        2 * luma[i + S] +
        luma[i + S + 1];
      const m = Math.hypot(gx, gy);
      if (m > 0.2) {
        edgeHits++;
        edgeWeight += m;
        edgeCx += x * m;
        edgeCy += y * m;
      }
    }
  }
  const edgeDensity = edgeHits / ((S - 2) * (S - 2));
  const densityNorm = clamp(edgeDensity / 0.42, 0, 1);
  const cx = edgeWeight ? edgeCx / edgeWeight / S : 0.5;
  const cy = edgeWeight ? edgeCy / edgeWeight / S : 0.5;

  // 左右对称度
  let diff = 0;
  let count = 0;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S / 2; x++) {
      diff += Math.abs(luma[y * S + x] - luma[y * S + (S - 1 - x)]);
      count++;
    }
  }
  const symmetry = 1 - diff / count;

  // 主色
  let best = 0;
  for (let i = 1; i < 12; i++) if (hueBins[i] > hueBins[best]) best = i;
  const hue = best * 30 + 15;
  const colorWeight = satWeighted / (S * S);
  const colorName = colorWeight < 0.012 ? '素' : hueName(hue);
  const colorTone = colorWeight > 0.1 ? '浓' : colorWeight > 0.04 ? '和' : '淡';

  const lightLabel = mean < 0.34 ? '沉' : mean > 0.66 ? '朗' : '和';
  const lineLabel =
    densityNorm > 0.62 ? '繁密' : densityNorm < 0.24 ? '疏朗' : '有致';
  const formLabel =
    symmetry > 0.9 ? '端严' : symmetry > 0.8 ? '流转' : '奇崛';
  const centerLabel =
    Math.hypot(cx - 0.5, cy - 0.5) < 0.06 ? '居中' : '偏势';

  // 以裁切结果生成种子，随取景变化
  let seed = 2166136261 >>> 0;
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      const i =
        Math.floor((y * S) / 64) * S + Math.floor((x * S) / 64);
      const v = Math.round(luma[i] * 255) + Math.round(sat[i] * 127);
      seed ^= (v + x * 13 + y * 7) >>> 0;
      seed = Math.imul(seed, 16777619) >>> 0;
    }
  }
  seed = seed >>> 0 || 1;

  return {
    seed,
    mean,
    std,
    symmetry,
    edgeDensity,
    density: densityNorm,
    centroid: { x: cx, y: cy },
    readings: {
      color: `${colorName}·${colorTone}`,
      light: lightLabel,
      line: lineLabel,
      form: `${formLabel}·${centerLabel}`,
    },
    summary: `画面${lightLabel}，纹样${lineLabel}，气韵${formLabel}，主色${colorName}`,
    params: {
      density: densityNorm,
      brightness: mean,
      contrast: std,
      symmetry,
      linePeriod: 5.9 - densityNorm * 1.5,
      hatchAngle: -0.86 + (symmetry - 0.8) * 0.4,
    },
  };
}

  window.analyze = analyze;
})();
