// 起愿页：从完整刀刻长条里只裁出文字，白底转透明，放回原来的三个位置
(function () {
  'use strict';

  var heading = document.getElementById('wish-heading');
  if (!heading) return;

  var specs = [
    {
      id: 'wish-kicker-art',
      x0: 0.04,
      x1: 0.31,
      y0: 0.4,
      y1: 0.84,
      color: [166, 51, 43],
    },
    {
      id: 'wish-title-art',
      x0: 0.315,
      x1: 0.46,
      y0: 0.4,
      y1: 0.84,
      color: [28, 23, 18],
    },
    {
      id: 'wish-sub-art',
      x0: 0.465,
      x1: 0.975,
      y0: 0.4,
      y1: 0.84,
      color: [116, 100, 82],
    },
  ];

  var image = new Image();

  function paint(spec) {
    var canvas = document.getElementById(spec.id);
    if (!canvas) return;

    var iw = image.naturalWidth;
    var ih = image.naturalHeight;
    var sx = Math.round(iw * spec.x0);
    var sy = Math.round(ih * spec.y0);
    var sw = Math.max(1, Math.round(iw * (spec.x1 - spec.x0)));
    var sh = Math.max(1, Math.round(ih * (spec.y1 - spec.y0)));

    var temp = document.createElement('canvas');
    temp.width = sw;
    temp.height = sh;
    var tctx = temp.getContext('2d');
    if (!tctx) return;
    tctx.drawImage(image, sx, sy, sw, sh, 0, 0, sw, sh);

    var imageData = tctx.getImageData(0, 0, sw, sh);
    var data = imageData.data;
    var minX = sw;
    var minY = sh;
    var maxX = -1;
    var maxY = -1;
    var tr = spec.color[0];
    var tg = spec.color[1];
    var tb = spec.color[2];

    for (var y = 0; y < sh; y++) {
      for (var x = 0; x < sw; x++) {
        var i = (y * sw + x) * 4;
        var r = data[i];
        var g = data[i + 1];
        var b = data[i + 2];

        // 白色纸底 alpha 为 0，红色墨线保留
        var a = 255 - Math.min(r, g, b);
        if (a < 32) a = 0;

        data[i] = tr;
        data[i + 1] = tg;
        data[i + 2] = tb;
        data[i + 3] = a;

        if (a > 0) {
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (maxX < minX || maxY < minY) return;

    var bw = maxX - minX + 1;
    var bh = maxY - minY + 1;

    var out = document.createElement('canvas');
    out.width = bw;
    out.height = bh;
    var octx = out.getContext('2d');
    if (!octx) return;
    octx.putImageData(imageData, -minX, -minY);

    canvas.width = bw;
    canvas.height = bh;
    var cctx = canvas.getContext('2d');
    if (!cctx) return;
    cctx.clearRect(0, 0, bw, bh);
    cctx.drawImage(out, 0, 0);
  }

  image.onload = function () {
    try {
      for (var i = 0; i < specs.length; i++) {
        paint(specs[i]);
      }
    } catch (e) {
      heading.classList.add('is-fallback');
    }
  };

  image.onerror = function () {
    heading.classList.add('is-fallback');
  };

  image.src = './微信图片_20261129142940_1658_2.png';
})();
