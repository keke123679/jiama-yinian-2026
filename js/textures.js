// 纸、木、噪声、毛边与刻版底片（传统脚本）
(function () {
  'use strict';

// 米色手工纸：纤维、帘纹、茶渍、纸边暗
function makePaper(w, h, seed = 1) {
  const c = makeCanvas(w, h);
  const g = c.getContext('2d');
  const rng = mulberry32(seed >>> 0);

  g.fillStyle = '#efe4cf';
  g.fillRect(0, 0, w, h);

  // 大块温润色斑
  g.save();
  for (let i = 0; i < 80; i++) {
    const x = rng() * w;
    const y = rng() * h;
    const r = 40 + rng() * Math.min(w, h) * 0.55;
    const warm = rng() > 0.45;
    const rg = g.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(
      0,
      warm
        ? `rgba(196,168,126,${0.02 + rng() * 0.035})`
        : `rgba(255,250,236,${0.03 + rng() * 0.05})`
    );
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = rg;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  g.restore();

  // 帘纹
  g.save();
  g.strokeStyle = 'rgba(120,95,65,0.04)';
  g.lineWidth = 1;
  for (let y = 0; y < h; y += 6) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(w, y + Math.sin(y * 0.03) * 0.8);
    g.stroke();
  }
  g.restore();

  // 纤维
  g.save();
  g.lineCap = 'round';
  for (let i = 0; i < 2800; i++) {
    const x = rng() * w;
    const y = rng() * h;
    const len = 2 + rng() * 11;
    const a = rng() * Math.PI;
    const light = rng() > 0.52;
    g.strokeStyle = light
      ? `rgba(255,252,240,${0.05 + rng() * 0.12})`
      : `rgba(120,92,60,${0.03 + rng() * 0.07})`;
    g.lineWidth = 0.5 + rng() * 0.9;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(
      x + Math.cos(a) * len * 0.55,
      y + Math.sin(a) * len * 0.55,
      x + Math.cos(a) * len,
      y + Math.sin(a) * len
    );
    g.stroke();
  }
  g.restore();

  // 细小杂点
  g.save();
  for (let i = 0; i < 520; i++) {
    const x = rng() * w;
    const y = rng() * h;
    const r = 0.3 + rng() * 1.3;
    g.fillStyle = `rgba(${Math.round(90 + rng() * 50)},${Math.round(
      70 + rng() * 40
    )},${Math.round(45 + rng() * 35)},${0.05 + rng() * 0.12})`;
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.fill();
  }
  g.restore();

  // 四边微微吃色
  g.save();
  const edge = g.createRadialGradient(
    w / 2,
    h / 2,
    Math.min(w, h) * 0.28,
    w / 2,
    h / 2,
    Math.max(w, h) * 0.72
  );
  edge.addColorStop(0, 'rgba(120,90,50,0)');
  edge.addColorStop(1, 'rgba(120,90,50,0.13)');
  g.fillStyle = edge;
  g.fillRect(0, 0, w, h);
  g.restore();

  return c;
}

// 深色木纹，用作刻版底
function makeWood(w, h, seed = 1) {
  const c = makeCanvas(w, h);
  const g = c.getContext('2d');
  const rng = mulberry32(seed >>> 0);

  const bg = g.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#3a281c');
  bg.addColorStop(0.45, '#4a3323');
  bg.addColorStop(1, '#291b13');
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);

  // 木纹
  g.lineCap = 'round';
  for (let i = 0; i < 190; i++) {
    const y = rng() * h;
    const amp = 3 + rng() * 14;
    const thick = 0.5 + rng() * 2.1;
    const dark = rng() > 0.42;
    g.strokeStyle = dark
      ? `rgba(18,10,6,${0.07 + rng() * 0.15})`
      : `rgba(158,118,80,${0.04 + rng() * 0.09})`;
    g.lineWidth = thick;
    g.beginPath();
    for (let x = -20; x <= w + 20; x += 18) {
      const yy =
        y +
        Math.sin(x * 0.011 + i * 0.9) * amp +
        Math.sin(x * 0.031 + i * 2.1) * amp * 0.32;
      if (x === -20) g.moveTo(x, yy);
      else g.lineTo(x, yy);
    }
    g.stroke();
  }

  // 木节
  for (let i = 0; i < 6; i++) {
    const x = rng() * w;
    const y = rng() * h;
    for (let k = 0; k < 5; k++) {
      g.strokeStyle = `rgba(15,9,6,${0.1 + rng() * 0.1})`;
      g.lineWidth = 1 + rng() * 1.4;
      g.beginPath();
      g.ellipse(
        x,
        y,
        12 + k * 9 + rng() * 4,
        4 + k * 3 + rng() * 3,
        rng() * Math.PI,
        0,
        TAU
      );
      g.stroke();
    }
  }

  // 暗角
  const v = g.createRadialGradient(
    w / 2,
    h / 2,
    Math.min(w, h) * 0.2,
    w / 2,
    h / 2,
    Math.max(w, h) * 0.72
  );
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(0,0,0,0.35)');
  g.fillStyle = v;
  g.fillRect(0, 0, w, h);

  return c;
}

// 低透明度噪点遮罩，用于墨色斑驳
function makeNoiseCanvas(w, h, seed = 1, strength = 0.28) {
  const c = makeCanvas(w, h);
  const g = c.getContext('2d');
  const img = g.createImageData(w, h);
  const data = img.data;
  const noise = makeNoise(seed >>> 0);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const n = fbm(noise, x * 0.035 + 3.1, y * 0.035 + 7.7, 3);
      const i = (y * w + x) * 4;
      data[i] = 0;
      data[i + 1] = 0;
      data[i + 2] = 0;
      const a = clamp((n - 0.42) / 0.58, 0, 1);
      data[i + 3] = Math.round(a * 255 * strength);
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}

// 手工纸毛边路径
function decklePath(ctx, w, h, seed = 1, inset = 10) {
  const rng = mulberry32(seed >>> 0);
  const step = 9;
  const amp = 4.4;
  const pts = [];
  const j = () => (rng() - 0.5) * amp;

  for (let x = inset; x < w - inset; x += step) pts.push([x + j(), inset + j()]);
  for (let y = inset; y < h - inset; y += step) pts.push([w - inset + j(), y + j()]);
  for (let x = w - inset; x > inset; x -= step) pts.push([x + j(), h - inset + j()]);
  for (let y = h - inset; y > inset; y -= step) pts.push([inset + j(), y + j()]);

  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
}

// 刻版：木底 + 凸起的版样（带侧影，像浮雕）
function makeBlock(design, w, h, seed = 1) {
  const wood = makeWood(w, h, seed);

  const light = makeCanvas(w, h);
  const lg = light.getContext('2d');
  lg.imageSmoothingEnabled = true;
  lg.imageSmoothingQuality = 'high';
  lg.drawImage(design, 0, 0, w, h);
  lg.globalCompositeOperation = 'source-in';
  lg.fillStyle = '#a77a55';
  lg.fillRect(0, 0, w, h);

  const dark = makeCanvas(w, h);
  const dg = dark.getContext('2d');
  dg.imageSmoothingEnabled = true;
  dg.drawImage(design, 0, 0, w, h);
  dg.globalCompositeOperation = 'source-in';
  dg.fillStyle = '#180f09';
  dg.fillRect(0, 0, w, h);

  const layer = makeCanvas(w, h);
  const g = layer.getContext('2d');
  g.globalAlpha = 0.7;
  g.drawImage(dark, 4, 5);
  g.globalAlpha = 1;
  g.drawImage(light, 0, 0);

  return { wood, layer };
}

  window.makePaper = makePaper;
  window.makeWood = makeWood;
  window.makeNoiseCanvas = makeNoiseCanvas;
  window.decklePath = decklePath;
  window.makeBlock = makeBlock;
})();
