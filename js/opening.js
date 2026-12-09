// 开屏：纸叠甲马，题字与钤印依次浮现
(function () {
  'use strict';

  var opening = document.getElementById('opening');
  if (!opening) return;

  var openingStart = document.getElementById('opening-start');
  var main = document.getElementById('main');

  var done = false;
  var revealed = false;

  function rand(seed) {
    var a = (seed >>> 0) || 1;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // 开屏刻字：粗黑手刻、墨色拓印、纸痕斑驳
  function paintStampedWords(canvas, opts) {
    if (!canvas) return;
    var w = opts.w;
    var h = opts.h;
    var g = canvas.getContext('2d');
    if (!g) return;

    var chars = opts.chars;
    var rng = rand(opts.seed);
    var font = opts.font;
    var cell = opts.cell;
    var startX = opts.startX;
    var squeeze = opts.squeeze;
    var mottle = opts.mottle || 520;
    var wear = opts.wear || 26;
    var flecks = opts.flecks || 2200;
    var scratches = opts.scratches || 150;
    var inks = ['#1a1512', '#221b16', '#17120f', '#1d1713'];

    g.clearRect(0, 0, w, h);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.font =
      '900 ' +
      font +
      'px "Microsoft YaHei", "PingFang SC", "Noto Sans SC", "Heiti SC", "SimHei", sans-serif';

    for (var i = 0; i < chars.length; i++) {
      var cx = startX + cell * (i + 0.5) + (rng() - 0.5) * 8;
      var cy = h * 0.5 + (rng() - 0.5) * 18;
      g.save();
      g.translate(cx, cy);
      g.rotate((rng() - 0.5) * 0.035);
      g.scale(squeeze, 1);
      g.fillStyle = inks[i % inks.length];
      g.fillText(chars[i], 0, 0);
      g.restore();
    }

    // 墨色不匀
    g.globalCompositeOperation = 'source-atop';
    for (var m = 0; m < mottle; m++) {
      var mx = rng() * w;
      var my = rng() * h;
      var mr = 3 + rng() * 20;
      var mg = g.createRadialGradient(mx, my, 0, mx, my, mr);
      var dark = rng() > 0.45;
      mg.addColorStop(
        0,
        dark
          ? 'rgba(0,0,0,' + (0.06 + rng() * 0.18) + ')'
          : 'rgba(112,90,66,' + (0.03 + rng() * 0.09) + ')'
      );
      mg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = mg;
      g.beginPath();
      g.arc(mx, my, mr, 0, Math.PI * 2);
      g.fill();
    }

    // 磨损与纸痕：抠掉小块，让东巴纸透出来
    g.globalCompositeOperation = 'destination-out';
    for (var p = 0; p < wear; p++) {
      var px = rng() * w;
      var py = rng() * h;
      var pr = 9 + rng() * 30;
      var pg = g.createRadialGradient(px, py, 0, px, py, pr);
      pg.addColorStop(0, 'rgba(0,0,0,' + (0.2 + rng() * 0.24) + ')');
      pg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = pg;
      g.beginPath();
      g.arc(px, py, pr, 0, Math.PI * 2);
      g.fill();
    }
    for (var f = 0; f < flecks; f++) {
      var fx = rng() * w;
      var fy = rng() * h;
      var fr = 0.45 + rng() * 2.8;
      g.fillStyle = 'rgba(0,0,0,' + (0.2 + rng() * 0.55) + ')';
      g.beginPath();
      g.arc(fx, fy, fr, 0, Math.PI * 2);
      g.fill();
    }
    g.lineCap = 'round';
    for (var s = 0; s < scratches; s++) {
      var x0 = rng() * w;
      var y0 = rng() * h;
      var len = 3 + rng() * 26;
      var ang = rng() * Math.PI * 2;
      g.strokeStyle = 'rgba(0,0,0,' + (0.14 + rng() * 0.4) + ')';
      g.lineWidth = 0.6 + rng() * 1.6;
      g.beginPath();
      g.moveTo(x0, y0);
      g.lineTo(x0 + Math.cos(ang) * len, y0 + Math.sin(ang) * len);
      g.stroke();
    }
    g.globalCompositeOperation = 'source-over';
  }

  function makeTitleArt() {
    paintStampedWords(document.getElementById('opening-title-art'), {
      w: 1800,
      h: 360,
      chars: ['云', '南', '甲', '马', '印', '章'],
      seed: 0x5eed1a3b,
      font: 270,
      cell: 300,
      startX: 0,
      squeeze: 0.92,
      mottle: 520,
      wear: 24,
      flecks: 1800,
      scratches: 140,
    });
  }

  function makeStartArt() {
    paintStampedWords(document.getElementById('opening-start-art'), {
      w: 1400,
      h: 420,
      chars: ['开', '始', '体', '验'],
      seed: 0x1a2b3c4d,
      font: 330,
      cell: 340,
      startX: 20,
      squeeze: 0.85,
      mottle: 380,
      wear: 18,
      flecks: 1600,
      scratches: 100,
    });
  }

  // 程序化东巴纸：暖色纸底 + 植物纤维 + 树皮碎点
  function makeDongbaPaper(w, h) {
    var c = makeCanvas(w, h);
    var g = c.getContext('2d');
    var rng = rand(0x6a09e667);

    g.fillStyle = '#eadcc6';
    g.fillRect(0, 0, w, h);

    // 大块云斑
    for (var i = 0; i < 90; i++) {
      var x = rng() * w;
      var y = rng() * h;
      var r = 40 + rng() * 220;
      var gr = g.createRadialGradient(x, y, 0, x, y, r);
      var warm = rng() > 0.4;
      gr.addColorStop(
        0,
        warm
          ? 'rgba(250,241,223,' + (0.08 + rng() * 0.12) + ')'
          : 'rgba(165,130,86,' + (0.05 + rng() * 0.1) + ')'
      );
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    }

    // 细纤维
    g.lineCap = 'round';
    for (var f = 0; f < 2600; f++) {
      var fx = rng() * w;
      var fy = rng() * h;
      var len = 5 + rng() * 42;
      var a = rng() * Math.PI * 2;
      var ex = fx + Math.cos(a) * len;
      var ey = fy + Math.sin(a) * len;
      var cx = (fx + ex) / 2 + (rng() - 0.5) * len * 0.6;
      var cy = (fy + ey) / 2 + (rng() - 0.5) * len * 0.6;
      g.strokeStyle =
        'rgba(106,76,46,' + (0.05 + rng() * 0.18) + ')';
      g.lineWidth = 0.35 + rng() * 0.8;
      g.beginPath();
      g.moveTo(fx, fy);
      g.quadraticCurveTo(cx, cy, ex, ey);
      g.stroke();
    }

    // 粗纤维束
    for (var k = 0; k < 90; k++) {
      var sx = rng() * w;
      var sy = rng() * h;
      var sl = 22 + rng() * 90;
      var sa = rng() * Math.PI * 2;
      g.strokeStyle = 'rgba(96,66,38,' + (0.1 + rng() * 0.2) + ')';
      g.lineWidth = 1.2 + rng() * 1.8;
      g.beginPath();
      g.moveTo(sx, sy);
      g.quadraticCurveTo(
        sx + Math.cos(sa + 0.7) * sl * 0.6,
        sy + Math.sin(sa + 0.7) * sl * 0.6,
        sx + Math.cos(sa) * sl,
        sy + Math.sin(sa) * sl
      );
      g.stroke();
    }

    // 树皮碎点
    for (var d = 0; d < 520; d++) {
      var dx = rng() * w;
      var dy = rng() * h;
      var dr = 0.4 + rng() * 2.1;
      g.fillStyle =
        'rgba(78,52,30,' + (0.12 + rng() * 0.42) + ')';
      g.beginPath();
      g.arc(dx, dy, dr, 0, Math.PI * 2);
      g.fill();
    }

    // 少量深色筋络
    for (var n = 0; n < 36; n++) {
      var nx = rng() * w;
      var ny = rng() * h;
      var nlen = 30 + rng() * 120;
      g.strokeStyle = 'rgba(74,48,28,' + (0.08 + rng() * 0.16) + ')';
      g.lineWidth = 1 + rng() * 2.4;
      g.beginPath();
      g.moveTo(nx, ny);
      g.bezierCurveTo(
        nx + nlen * 0.3,
        ny - 30 + rng() * 60,
        nx + nlen * 0.7,
        ny + 30 - rng() * 60,
        nx + nlen,
        ny
      );
      g.stroke();
    }

    return c.toDataURL('image/jpeg', 0.9);
  }

  function setPaper() {
    var layers = document.querySelectorAll('.opening-paper');
    if (!layers.length) return;

    // 用真实手工纸纹理，不用程序化插画纸；叠一层暖色，让它接近开屏背景纸色
    var image =
      'linear-gradient(rgba(214, 182, 137, 0.55), rgba(214, 182, 137, 0.55)), url("./纸1.jpg")';

    for (var i = 0; i < layers.length; i++) {
      layers[i].style.backgroundImage = image;
    }
  }

  // 题字先浮现，随后钤印浮现，最后浮出「开始体验」
  function reveal(instant) {
    if (revealed) {
      if (instant) opening.classList.add('is-complete', 'is-sealed');
      return;
    }
    revealed = true;
    opening.classList.add('is-show');

    if (instant) {
      opening.classList.add('is-complete', 'is-sealed');
      return;
    }

    setTimeout(function () {
      if (!done) opening.classList.add('is-sealed');
    }, 2600);

    setTimeout(function () {
      if (!done) opening.classList.add('is-complete');
    }, 3000);
  }

  // 点「开始体验」：不回到旧序页，直接进入起愿
  function enterApp() {
    if (done) return;
    done = true;
    if (main) main.inert = false;
    opening.classList.add('is-complete', 'is-sealed');

    var start = document.getElementById('start-btn');
    if (start) start.click();

    opening.classList.add('done');
    setTimeout(function () {
      opening.hidden = true;
    }, 720);
  }

  if (openingStart) {
    openingStart.addEventListener('click', enterApp);
  }

  if (main) main.inert = true;
  setPaper();
  makeTitleArt();
  makeStartArt();

  if (
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    reveal(true);
    return;
  }

  setTimeout(function () {
    reveal();
  }, 260);
})();
