// 现代纸马 / 甲马版式
// 粗手刻边框 + 顶部神名 + 单色主尊 + 白刻线衣纹 + 下场句 / 英文小字 + 纸纹飞白
(function () {
  'use strict';

  const W = 1200;
  const H = 1600;

  const TONES = {
    black: { ink: '#17120e', label: '墨' },
    red: { ink: '#a6332b', label: '朱' },
    indigo: { ink: '#2f4a8a', label: '靛' },
    green: { ink: '#3f6b52', label: '绿' },
    ochre: { ink: '#a8752c', label: '赭' },
  };

  const FONT_EN =
    '"Arial Narrow","Arial","Helvetica Neue","Liberation Sans",sans-serif';
  const FONT_MONO = '"Courier New","Consolas",monospace';

  const FONTS = {
    youyuan:
      '"FZYouYuan","方正幼圆","YouYuan","幼圆","Yuanti SC","STYuanti","圆体-简","圆体","PingFang SC","Microsoft YaHei","Noto Sans SC",sans-serif',
    carved:
      '"STXinwei","华文新魏","STLiti","华文隶书","STKaiti","华文楷体","KaiTi","楷体","Songti SC","SimSun",serif',
    weibei:
      '"STXinwei","华文新魏","STKaiti","华文楷体","KaiTi","楷体","SimSun",serif',
    lishu: '"STLiti","华文隶书","STKaiti","KaiTi","SimSun",serif',
    kai: '"STKaiti","华文楷体","KaiTi","楷体","Songti SC","SimSun",serif',
  };

  const STEMS = '甲乙丙丁戊己庚辛壬癸';
  const BRANCHES = '子丑寅卯辰巳午未申酉戌亥';

  function ganZhi(year) {
    return (
      STEMS[(((year - 4) % 10) + 10) % 10] +
      BRANCHES[(((year - 4) % 12) + 12) % 12]
    );
  }

  function cnNum(n, pad = 3) {
    const digits = '〇一二三四五六七八九';
    return String(n)
      .padStart(pad, '0')
      .split('')
      .map((d) => digits[Number(d)])
      .join('');
  }

  function compose({ mask, theme, title, seed, tone, fontStyle, source }) {
    const fallback = {
      title: '平安神',
      bottom: '出入平安',
      en: 'SAFE PASSAGE',
      pattern: 'clouds',
      left: '一念所至',
      right: '百事咸宁',
      label: '平安',
      wish: '',
    };
    const t = Object.assign({}, theme || fallback);
    if (title) t.title = title;
    const def = TONES[tone] || TONES.black;
    const printFont = FONTS[fontStyle] || FONTS.youyuan;
    const cleanText = fontStyle === 'youyuan' || !fontStyle;
    const rng = mulberry32(seed >>> 0);
    const nrng = mulberry32((seed ^ 0x9e3779b9) >>> 0);
    const number = 1 + Math.floor(nrng() * 999);
    const year = ganZhi(new Date().getFullYear());
    const numberText = `${year}年 · 第${cnNum(number, 3)}号`;

    const ink = makeCanvas(W, H);
    const g = ink.getContext('2d');
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.fillStyle = def.ink;
    g.strokeStyle = def.ink;

    const fig = { x: 150, y: 392, size: 900 };

    drawFigure(g, mask, fig, def);
    if (source !== 'ai') {
      drawFigurePatterns(g, mask, fig, def, t, seed);
    }
    drawFrame(g, def, rng);
    drawTitle(g, t, def, rng, printFont, cleanText);
    drawBottom(g, t, def, rng, year, number, printFont, cleanText);
    drawSpecks(g, rng);
    applyInkTexture(ink, seed, rng);

    // 单色墨吃进纸里：三张手工纸随机一张；缺失时退回程序纸
    const paper = makeCanvas(W, H);
    const p = paper.getContext('2d');
    let paperUrl = null;
    if (window.JiamaPaper && window.JiamaPaper.drawPaper) {
      paperUrl = window.JiamaPaper.drawPaper(p, W, H);
    }
    if (!paperUrl) {
      p.drawImage(makePaper(W, H, (seed ^ 0x51ed270b) >>> 0), 0, 0);
    }

    p.save();
    p.globalCompositeOperation = 'multiply';
    p.globalAlpha = 0.05;
    p.drawImage(ink, 1.5, 1.0);
    p.restore();

    p.save();
    p.globalCompositeOperation = 'multiply';
    p.globalAlpha = 0.95;
    p.drawImage(ink, 0, 0);
    p.restore();

    p.save();
    p.globalAlpha = 0.12;
    p.drawImage(ink, 0, 0);
    p.restore();

    // 手工毛边
    p.save();
    p.globalCompositeOperation = 'destination-in';
    p.fillStyle = '#fff';
    decklePath(p, W, H, (seed ^ 0xa5a5a5) >>> 0, 10);
    p.fill();
    p.restore();

    return {
      print: paper,
      ink,
      meta: {
        number,
        numberText,
        year,
        title: t.title,
        wish: t.wish,
        tone: def.label,
        toneKey: tone || 'black',
        paperUrl: paperUrl || null,
      },
    };
  }

  // —— 主尊 ——
  function tintAlpha(mask, color, size) {
    const c = makeCanvas(size, size);
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    g.drawImage(mask, 0, 0, size, size);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = color;
    g.fillRect(0, 0, size, size);
    return c;
  }

  function drawFigure(g, mask, fig, def) {
    if (!mask) return;
    const tinted = tintAlpha(mask, def.ink, fig.size);
    g.drawImage(tinted, fig.x, fig.y);
  }

  function maskBounds(mask) {
    const P = 120;
    const c = makeCanvas(P, P);
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(mask, 0, 0, P, P);
    const d = g.getImageData(0, 0, P, P).data;
    let x0 = P;
    let y0 = P;
    let x1 = -1;
    let y1 = -1;
    for (let y = 0; y < P; y++) {
      for (let x = 0; x < P; x++) {
        if (d[(y * P + x) * 4 + 3] > 36) {
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
      }
    }
    if (x1 < 0) return { x: 0, y: 0, w: 1, h: 1, cx: 0.5 };
    return {
      x: x0 / P,
      y: y0 / P,
      w: (x1 - x0 + 1) / P,
      h: (y1 - y0 + 1) / P,
      cx: (x0 + x1 + 1) / (2 * P),
    };
  }

  function roughLine(pg, pts, width, amp, rng) {
    if (!pts || pts.length < 2) return;
    pg.lineWidth = width;
    pg.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const x = pts[i][0] + (rng() - 0.5) * amp * 2;
      const y = pts[i][1] + (rng() - 0.5) * amp * 2;
      if (i === 0) pg.moveTo(x, y);
      else pg.lineTo(x, y);
    }
    pg.stroke();
  }

  function drawLowerMotif(pg, pattern, bx, by, bw, bh, cx, y0, y1, line, rng) {
    const h = y1 - y0;
    const xa = bx + bw * 0.12;
    const xb = bx + bw * 0.88;

    if (pattern === 'waves') {
      for (let row = 0; row < 3; row++) {
        const pts = [];
        const yy = y0 + h * (0.12 + row * 0.31);
        for (let x = xa; x <= xb; x += 24) {
          pts.push([x, yy + Math.sin(x * 0.045 + row) * 13]);
        }
        line(pts, row === 1 ? 10 : 8, 1.2);
      }
      return;
    }

    if (pattern === 'lattice') {
      line([[xa, y0], [xb, y1]], 6, 1);
      line([[xb, y0], [xa, y1]], 6, 1);
      line([[xa + bw * 0.1, y0], [xb + bw * 0.1, y1]], 3.5, 0.8);
      return;
    }

    if (pattern === 'coins') {
      for (let i = 0; i < 3; i++) {
        const x = cx + (i - 1) * bw * 0.2;
        const y = (y0 + y1) * 0.5;
        const r = bw * 0.062;
        pg.lineWidth = 8;
        pg.beginPath();
        pg.arc(x, y, r, 0, TAU);
        pg.stroke();
        pg.lineWidth = 4;
        pg.strokeRect(x - r * 0.24, y - r * 0.24, r * 0.48, r * 0.48);
      }
      return;
    }

    if (pattern === 'flowers') {
      for (let i = 0; i < 3; i++) {
        const x = cx + (i - 1) * bw * 0.2;
        const y = (y0 + y1) * 0.5;
        const r = bw * 0.06;
        for (let k = 0; k < 5; k++) {
          const a = (k / 5) * TAU - Math.PI / 2;
          pg.beginPath();
          pg.arc(x + Math.cos(a) * r * 0.58, y + Math.sin(a) * r * 0.58, r * 0.38, 0, TAU);
          pg.fill();
        }
        pg.beginPath();
        pg.arc(x, y, r * 0.22, 0, TAU);
        pg.fill();
      }
      return;
    }

    if (pattern === 'grain') {
      for (let i = 0; i < 3; i++) {
        const x = cx + (i - 1) * bw * 0.2;
        line([[x, y1], [x + bw * 0.03, y0]], 5, 1);
        for (let k = 0; k < 4; k++) {
          const t = 0.18 + k * 0.2;
          pg.beginPath();
          pg.ellipse(
            x + bw * 0.03 * t - 4,
            y1 - h * t,
            3.4,
            6.5,
            -0.5,
            0,
            TAU
          );
          pg.fill();
        }
      }
      return;
    }

    if (pattern === 'clouds') {
      for (let i = 0; i < 2; i++) {
        const x = cx + (i ? bw * 0.12 : -bw * 0.12);
        const y = y0 + h * (i ? 0.68 : 0.36);
        line(
          [
            [x - bw * 0.12, y + 8],
            [x - bw * 0.07, y - 8],
            [x, y + 2],
            [x + bw * 0.07, y - 8],
            [x + bw * 0.12, y + 8],
          ],
          8,
          1.1
        );
      }
      return;
    }

    // 默认横纹：三条宽白刻线
    for (let i = 0; i < 3; i++) {
      const x = cx + (i - 1) * bw * 0.19;
      line([[x, y0], [x + (i === 1 ? -4 : 4), y1]], 14, 1.2);
    }
  }

  // 只刻在人物黑块里：白 V 领、袖线、下摆宽纹、衣缘
  function drawFigurePatterns(g, mask, fig, def, theme, seed) {
    if (!mask) return;
    const S = fig.size;
    const b = maskBounds(mask);
    if (b.w <= 0.05) return;

    const pc = makeCanvas(S, S);
    const pg = pc.getContext('2d');
    pg.lineCap = 'round';
    pg.lineJoin = 'round';
    pg.strokeStyle = '#fff';
    pg.fillStyle = '#fff';

    const rng = mulberry32((seed ^ 0x7f4a7c15) >>> 0);
    const bx = b.x * S;
    const by = b.y * S;
    const bw = b.w * S;
    const bh = b.h * S;
    const cx = b.cx * S;
    const line = (pts, width, amp) => roughLine(pg, pts, width, amp || 1, rng);

    // 白 V 领
    const c0 = by + bh * 0.6;
    const c1 = by + bh * 0.74;
    line(
      [
        [cx - bw * 0.17, c0],
        [cx, c1],
        [cx + bw * 0.17, c0],
      ],
      14,
      1.1
    );
    line(
      [
        [cx - bw * 0.12, c0 + 5],
        [cx, c1 - 6],
        [cx + bw * 0.12, c0 + 5],
      ],
      3.4,
      0.8
    );

    // 两侧袖线
    line(
      [
        [bx + bw * 0.16, by + bh * 0.6],
        [bx + bw * 0.06, by + bh * 0.71],
        [bx + bw * 0.16, by + bh * 0.83],
      ],
      8,
      1.2
    );
    line(
      [
        [bx + bw * 0.84, by + bh * 0.6],
        [bx + bw * 0.94, by + bh * 0.71],
        [bx + bw * 0.84, by + bh * 0.83],
      ],
      8,
      1.2
    );

    // 下摆主题纹样
    const y0 = by + bh * 0.78;
    const y1 = by + bh * 0.96;
    drawLowerMotif(
      pg,
      theme && theme.pattern,
      bx,
      by,
      bw,
      bh,
      cx,
      y0,
      y1,
      line,
      rng
    );

    // 下摆白缘
    line(
      [
        [cx - bw * 0.28, y1],
        [cx, y1 + 3],
        [cx + bw * 0.28, y1],
      ],
      7,
      1
    );

    // 胸口小点
    for (let i = 0; i < 4; i++) {
      pg.beginPath();
      pg.arc(cx - bw * 0.15 + i * bw * 0.1, by + bh * 0.7, 4.5, 0, TAU);
      pg.fill();
    }

    // 只保留人物墨块里的白线
    pg.globalCompositeOperation = 'destination-in';
    pg.drawImage(mask, 0, 0, S, S);

    g.save();
    g.globalCompositeOperation = 'destination-out';
    g.drawImage(pc, fig.x, fig.y);
    g.restore();
  }

  // —— 粗边框 ——
  function wobblyRect(g, x, y, w, h, rng, amp) {
    const step = 20;
    const pts = [];
    for (let px = x; px < x + w; px += step)
      pts.push([px + (rng() - 0.5) * amp, y + (rng() - 0.5) * amp]);
    for (let py = y; py < y + h; py += step)
      pts.push([x + w + (rng() - 0.5) * amp, py + (rng() - 0.5) * amp]);
    for (let px = x + w; px > x; px -= step)
      pts.push([px + (rng() - 0.5) * amp, y + h + (rng() - 0.5) * amp]);
    for (let py = y + h; py > y; py -= step)
      pts.push([x + (rng() - 0.5) * amp, py + (rng() - 0.5) * amp]);

    g.beginPath();
    g.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
    g.closePath();
  }

  function drawFrame(g, def, rng) {
    g.save();
    g.strokeStyle = def.ink;
    g.lineWidth = 18;
    wobblyRect(g, 40, 40, W - 80, H - 80, rng, 2.4);
    g.stroke();
    g.lineWidth = 3;
    wobblyRect(g, 64, 64, W - 128, H - 128, rng, 1.4);
    g.stroke();
    g.restore();
  }

  // —— 顶部神名 ——
  // 手工木刻字：细笔画 + 轻微错位 + 刀口白点/缺墨 + 每字大小高低不齐
  function drawGlyph(g, ch, x, y, size, rot, thick, rng, font, clean) {
    if (!ch || ch === ' ') return;

    const gs = Math.round(size * (clean ? 1 : 0.98 + rng() * 0.04));
    const pad = Math.ceil(gs * 0.2);
    const cw = gs + pad * 2;
    const c = makeCanvas(cw, cw);
    const cg = c.getContext('2d');

    cg.save();
    cg.translate(cw / 2, cw / 2);
    if (!clean) {
      cg.rotate((rng() - 0.5) * rot * 2);
      cg.translate((rng() - 0.5) * gs * 0.025, (rng() - 0.5) * gs * 0.03);
    }
    cg.fillStyle = '#000';
    cg.strokeStyle = '#000';
    cg.lineJoin = 'round';
    cg.lineCap = 'round';
    cg.textAlign = 'center';
    cg.textBaseline = 'middle';
    cg.font = `${thick ? 500 : 400} ${gs}px ${font}`;

    cg.fillText(ch, 0, 0);

    if (!clean) {
      cg.globalAlpha = 0.16;
      cg.fillText(
        ch,
        (rng() - 0.5) * gs * 0.018,
        (rng() - 0.5) * gs * 0.018
      );
      cg.globalAlpha = 1;

      // 刀口：少量白点与短白线，只削边缘/局部，不把字掏空
      cg.globalCompositeOperation = 'destination-out';
      const specks = thick ? 7 : 4;
      for (let i = 0; i < specks; i++) {
        const ex = cw / 2 + (rng() - 0.5) * gs * 0.82;
        const ey = cw / 2 + (rng() - 0.5) * gs * 0.82;
        cg.globalAlpha = 0.12 + rng() * 0.25;
        cg.beginPath();
        cg.arc(ex, ey, 0.5 + rng() * 1.2, 0, TAU);
        cg.fill();
      }
      for (let i = 0; i < 2; i++) {
        const ex = cw / 2 + (rng() - 0.5) * gs * 0.78;
        const ey = cw / 2 + (rng() - 0.5) * gs * 0.78;
        cg.globalAlpha = 0.12 + rng() * 0.2;
        cg.lineWidth = 0.5 + rng() * 0.7;
        cg.beginPath();
        cg.moveTo(ex, ey);
        cg.lineTo(
          ex + (rng() - 0.5) * gs * 0.08,
          ey + (rng() - 0.5) * gs * 0.08
        );
        cg.stroke();
      }
      cg.globalAlpha = 1;
    }
    cg.restore();

    g.save();
    g.drawImage(c, Math.round(x - cw / 2), Math.round(y - cw / 2));
    g.restore();
  }

  function drawRow(g, text, cx, y, size, spacing, thick, rot, rng, font, clean) {
    const chars = Array.from(text || '');
    if (!chars.length) return;
    const total = (chars.length - 1) * spacing;
    const start = cx - total / 2;
    for (let i = 0; i < chars.length; i++) {
      drawGlyph(
        g,
        chars[i],
        start + i * spacing,
        y,
        size,
        rot,
        thick,
        rng,
        font,
        clean
      );
    }
  }

  function drawTitle(g, theme, def, rng, font, clean) {
    g.save();
    g.fillStyle = def.ink;
    g.strokeStyle = def.ink;

    const chars = Array.from(theme.title || '平安神');
    const n = Math.max(1, chars.length);
    let size;
    let spacing;
    if (n <= 3) {
      size = 238;
      spacing = 300;
    } else {
      spacing = Math.min(300, 950 / (n - 0.2));
      size = Math.min(196, spacing * 0.8);
    }
    drawRow(
      g,
      theme.title || '平安神',
      600,
      184,
      size,
      spacing,
      true,
      0.02,
      rng,
      font,
      clean
    );

    wobblyRect(g, 64, 306, W - 128, 10, rng, 1.2);
    g.fill();
    wobblyRect(g, 80, 330, W - 160, 3, rng, 0.8);
    g.fill();
    g.restore();
  }

  // —— 英文小字 ——
  function drawSpaced(g, text, cx, y, size, spacing, font) {
    const chars = Array.from(String(text || '').toUpperCase());
    if (!chars.length) return;
    g.save();
    g.font = `700 ${size}px ${font}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const widths = chars.map((ch) => g.measureText(ch).width);
    const total =
      widths.reduce((sum, w) => sum + w, 0) + spacing * (chars.length - 1);
    let x = cx - total / 2;
    for (let i = 0; i < chars.length; i++) {
      g.fillText(chars[i], x + widths[i] / 2, y);
      x += widths[i] + spacing;
    }
    g.restore();
  }

  function creditBox(g, x, y, w, h, text, def, rng) {
    g.save();
    g.strokeStyle = def.ink;
    g.fillStyle = def.ink;
    g.lineWidth = 2.2;
    wobblyRect(g, x, y, w, h, rng, 0.8);
    g.stroke();
    g.font = `600 15px ${FONT_MONO}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, x + w / 2, y + h / 2 + 1);
    g.restore();
  }

  // —— 底部题句带 ——
  function drawBottom(g, theme, def, rng, year, number, font, clean) {
    g.save();
    g.fillStyle = def.ink;
    g.strokeStyle = def.ink;

    wobblyRect(g, 64, 1360, W - 128, 10, rng, 1.2);
    g.fill();
    wobblyRect(g, 80, 1384, W - 160, 3, rng, 0.8);
    g.fill();

    drawRow(
      g,
      theme.bottom || '',
      600,
      1452,
      88,
      150,
      true,
      0.018,
      rng,
      font,
      clean
    );

    drawSpaced(g, theme.en || 'A WISH, PRINTED', 600, 1518, 27, 4, FONT_EN);

    creditBox(g, 96, 1496, 190, 40, '甲马 · 一念成印', def, rng);
    creditBox(
      g,
      914,
      1496,
      190,
      40,
      `${year} · 第${cnNum(number, 3)}号`,
      def,
      rng
    );
    g.restore();
  }

  // —— 墨点与墨损 ——
  function drawSpecks(g, rng) {
    g.save();
    for (let i = 0; i < 26; i++) {
      const x = rng() * W;
      const y = rng() * H;
      const r = 0.6 + rng() * 2.2;
      g.globalAlpha = 0.18 + rng() * 0.4;
      g.beginPath();
      g.arc(x, y, r, 0, TAU);
      g.fill();
    }
    g.restore();
  }

  function applyInkTexture(canvas, seed, rng) {
    const g = canvas.getContext('2d');
    g.save();
    g.globalCompositeOperation = 'destination-out';

    const n = makeNoiseCanvas(280, 380, (seed ^ 0x1234567) >>> 0, 0.13);
    g.imageSmoothingEnabled = true;
    g.drawImage(n, 0, 0, W, H);

    for (let i = 0; i < 14; i++) {
      const x = rng() * W;
      const y = rng() * H;
      const r = 6 + rng() * 36;
      const rg = g.createRadialGradient(x, y, 0, x, y, r);
      rg.addColorStop(0, `rgba(0,0,0,${0.02 + rng() * 0.05})`);
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = rg;
      g.beginPath();
      g.arc(x, y, r, 0, TAU);
      g.fill();
    }

    for (let i = 0; i < 26; i++) {
      const y = rng() * H;
      const x = rng() * W;
      const len = 24 + rng() * 180;
      g.strokeStyle = `rgba(0,0,0,${0.015 + rng() * 0.03})`;
      g.lineWidth = 1 + rng() * 2;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + len, y + (rng() - 0.5) * 4);
      g.stroke();
    }
    g.restore();
  }

  window.compose = compose;
})();
