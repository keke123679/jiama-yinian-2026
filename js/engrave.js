// 本地木刻：边缘保留的局部黑白 + 粗轮廓 + 白色发丝 + 手刻毛边（传统脚本）
(function () {
  'use strict';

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

  // 5×5 双边平滑：抹掉照片的细碎纹理，但保住五官和发际线边缘
  function bilateral(src, w, h, radius, sigmaSpace, sigmaColor) {
    const out = new Float32Array(w * h);
    const offs = [];
    const invSpace = 1 / (2 * sigmaSpace * sigmaSpace);
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        offs.push({
          dx,
          dy,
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
          const di = Math.abs(v - c);
          const li = (di * 255) | 0;
          const weight = lut[li > 255 ? 255 : li] * o.sw;
          sum += v * weight;
          wsum += weight;
        }
        out[i] = wsum ? sum / wsum : c;
      }
    }
    return out;
  }

  function engrave(src, analysis, seed) {
    const W = 640;
    const H = 640;

    const sc = makeCanvas(W, H);
    const sctx = sc.getContext('2d', { willReadFrequently: true });
    sctx.imageSmoothingEnabled = true;
    sctx.imageSmoothingQuality = 'high';
    sctx.drawImage(src, 0, 0, W, H);
    const data = sctx.getImageData(0, 0, W, H).data;

    // 灰度 + 自动对比
    const luma = new Float32Array(W * H);
    for (let i = 0; i < W * H; i++) {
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

    // 先柔化照片纹理，再做判断
    const smooth = bilateral(luma, W, H, 2, 2.2, 0.16);
    const local = boxBlur(smooth, W, H, 18);
    const fine = boxBlur(smooth, W, H, 1);

    // Sobel 粗轮廓
    const edge = new Float32Array(W * H);
    for (let y = 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        const i = y * W + x;
        const gx =
          -smooth[i - W - 1] -
          2 * smooth[i - 1] -
          smooth[i + W - 1] +
          smooth[i - W + 1] +
          2 * smooth[i + 1] +
          smooth[i + W + 1];
        const gy =
          -smooth[i - W - 1] -
          2 * smooth[i - W] -
          smooth[i - W + 1] +
          smooth[i + W - 1] +
          2 * smooth[i + W] +
          smooth[i + W + 1];
        edge[i] = Math.hypot(gx, gy);
      }
    }
    const ep = Math.max(0.04, percentile(edge, 0.93));
    for (let i = 0; i < edge.length; i++) {
      edge[i] = clamp(edge[i] / ep, 0, 1);
    }

    const noise = makeNoise(seed >>> 0);
    const ink = new Uint8Array(W * H);
    const edgeInk = new Uint8Array(W * H);

    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        const L = smooth[i];
        const lm = local[i];
        const detail = smooth[i] - fine[i];
        const n = fbm(noise, x * 0.025 + 1.7, y * 0.025 + 4.1, 3);

        let black = false;

        // 1) 全局极暗：头发、黑衣服、深条纹
        if (L < 0.28 + (n - 0.5) * 0.05) black = true;

        // 2) 比周围明显更暗：五官、衣褶、深色块
        if (L < 0.46 && lm - L > 0.12 + (n - 0.5) * 0.04) black = true;

        // 3) 强边缘：脸型、五官、发丝轮廓
        if (edge[i] > 0.55) black = true;

        // 4) 亮部强制留白
        if (L > 0.84) black = false;

        // 5) 暗部里的亮发丝/高光保留成白线
        if (
          black &&
          L > 0.52 &&
          detail > 0.018 &&
          lm < 0.58
        ) {
          black = false;
        }

        if (black) ink[i] = 1;
        if (edge[i] > 0.55) edgeInk[i] = 1;
      }
    }

    // 轮廓粗细不一：有的地方两圈，有的地方一圈
    const edgeD = new Uint8Array(W * H);
    for (let y = 2; y < H - 2; y++) {
      for (let x = 2; x < W - 2; x++) {
        if (!edgeInk[y * W + x]) continue;
        const fat = fbm(noise, x * 0.08 + 7, y * 0.08 + 3, 2) > 0.58;
        const r = fat ? 2 : 1;
        for (let j = -r; j <= r; j++) {
          for (let k = -r; k <= r; k++) {
            edgeD[(y + j) * W + x + k] = 1;
          }
        }
      }
    }
    for (let i = 0; i < ink.length; i++) if (edgeD[i]) ink[i] = 1;

    // 轮廓加粗后，把亮发丝、眼白和高光重新挖回来，避免头发/五官被糊成一团
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        if (!ink[i]) continue;
        const L = smooth[i];
        const detail = smooth[i] - fine[i];
        if (L > 0.55 && detail > 0.02 && local[i] < 0.6) {
          ink[i] = 0;
        }
      }
    }

    // 输出墨版：保留块面，加掉墨白点和四角收势
    const img = sctx.createImageData(W, H);
    const p = img.data;

    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        if (!ink[i]) continue;

        // 手工掉墨的小白点
        if (rand2(x, y, seed ^ 0x27d4eb2d) < 0.014) continue;

        const low = fbm(noise, x * 0.012 + 17.3, y * 0.012 + 23.9, 3);
        let a = 0.9 + 0.1 * low;

        // 少量“刻穿”的白色小裂缝
        if (rand2(x, y, seed ^ 0x51ed270b) < 0.01) a *= 0.45;

        const nx = x / (W - 1) - 0.5;
        const ny = y / (H - 1) - 0.5;
        const rad = Math.sqrt(nx * nx + ny * ny);
        a *= 1 - 0.2 * clamp((rad - 0.42) / 0.3, 0, 1);

        p[i * 4] = 255;
        p[i * 4 + 1] = 255;
        p[i * 4 + 2] = 255;
        p[i * 4 + 3] = Math.round(clamp(a, 0, 1) * 255);
      }
    }

    const result = makeCanvas(W, H);
    result.getContext('2d').putImageData(img, 0, 0);
    return result;
  }

  // 把 AI 返回的黑白/朱红线稿变成透明蒙版
  function maskFromAIImage(img, size = 640) {
    const c = makeCanvas(size, size);
    const ctx = c.getContext('2d', { willReadFrequently: true });

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size, size);

    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    const s = Math.max(size / iw, size / ih);
    const dw = iw * s;
    const dh = ih * s;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, (size - dw) / 2, (size - dh) / 2, dw, dh);

    const im = ctx.getImageData(0, 0, size, size);
    const d = im.data;

    for (let i = 0; i < size * size; i++) {
      const r = d[i * 4] / 255;
      const g = d[i * 4 + 1] / 255;
      const b = d[i * 4 + 2] / 255;
      const L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      let a = clamp((0.93 - L) / 0.55, 0, 1);
      a = Math.pow(a, 0.85);
      if (a < 0.05) a = 0;
      d[i * 4] = 255;
      d[i * 4 + 1] = 255;
      d[i * 4 + 2] = 255;
      d[i * 4 + 3] = Math.round(a * 255);
    }
    ctx.putImageData(im, 0, 0);
    return c;
  }

  window.engrave = engrave;
  window.maskFromAIImage = maskFromAIImage;
})();
