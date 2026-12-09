// 三张手工纸纹理：每次成印随机取一张，封面裁切到统一 1200×1600 画幅
// 文件在项目根目录：纸1.jpg / 纸2.jpg / 纸3.jpg
(function () {
  'use strict';

  const SOURCES = ['./纸1.jpg', './纸2.jpg', './纸3.jpg'];

  const images = [];
  const loaded = [];
  const urls = SOURCES.slice();
  let promise = null;

  function canExport(img) {
    try {
      const c = document.createElement('canvas');
      c.width = 2;
      c.height = 2;
      const g = c.getContext('2d');
      g.drawImage(img, 0, 0, 2, 2);
      c.toDataURL('image/png');
      return true;
    } catch (err) {
      return false;
    }
  }

  function load() {
    if (promise) return promise;
    promise = Promise.all(
      SOURCES.map(function (src, i) {
        return new Promise(function (resolve) {
          const img = new Image();
          img.decoding = 'async';
          img.onload = function () {
            // 本地 file:// 打开时，浏览器可能污染 canvas，导致最终不能保存 PNG。
            // 这种环境下自动退回程序纸，避免成印页空白。
            loaded[i] = canExport(img);
            if (!loaded[i]) {
              console.warn(
                '纸张图片已找到，但浏览器拦截了 canvas 导出：' +
                  src +
                  '（通常是 file:// 打开；请用本地 http 服务）'
              );
            }
            resolve(loaded[i]);
          };
          img.onerror = function () {
            console.warn('纸张图片加载失败（404/路径/文件名）：' + src);
            loaded[i] = false;
            resolve(false);
          };
          img.src = src;
          images[i] = img;
        });
      })
    ).then(function () {
      if (!loaded.some(Boolean)) {
        console.warn(
          '纸张纹理不可用：请确认项目根目录有 纸1.jpg、纸2.jpg、纸3.jpg，并用本地 http 服务打开；直接 file:// 打开时 canvas 可能被污染，已自动退回程序纸。'
        );
      }
      return loaded.some(Boolean);
    });
    return promise;
  }

  function pick() {
    const ok = [];
    for (let i = 0; i < images.length; i++) {
      const img = images[i];
      if (img && loaded[i] && img.naturalWidth) {
        ok.push({ img: img, url: urls[i] });
      }
    }
    if (!ok.length) return null;
    return ok[Math.floor(Math.random() * ok.length)];
  }

  // 把选中的纸按 cover 裁到 W×H；返回图片 URL，失败返回 null
  function drawPaper(ctx, w, h) {
    const picked = pick();
    if (!picked) return null;
    const img = picked.img;
    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    if (!iw || !ih) return null;

    // 避开扫描件边缘的暗边/手指
    const inset = 0.025;
    const sx = iw * inset;
    const sy = ih * inset;
    const sw = iw * (1 - inset * 2);
    const sh = ih * (1 - inset * 2);

    const scale = Math.max(w / sw, h / sh);
    const dw = sw * scale;
    const dh = sh * scale;

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(
      img,
      sx,
      sy,
      sw,
      sh,
      (w - dw) / 2,
      (h - dh) / 2,
      dw,
      dh
    );
    ctx.restore();
    return picked.url;
  }

  window.JiamaPaper = { load, pick, drawPaper };
})();
