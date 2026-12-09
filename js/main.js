// 甲马 · 一念成印 —— 主流程（传统脚本，可直接双击运行）
(function () {
  'use strict';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const els = {
  topbar: $('#topbar'),
  rail: $('#rail'),
  stageNum: $('#stage-num'),
  stageName: $('#stage-name'),
  modeBadge: $('#mode-badge'),
  soundBtn: $('#sound-btn'),
  screens: $$('.screen'),

  startBtn: $('#start-btn'),

  uploadWell: $('#upload-well'),
  wishCanvas: $('#wish-canvas'),
  uploadEmpty: $('#upload-empty'),
  uploadChange: $('#upload-change'),
  fileInput: $('#file-input'),
  importBtn: $('#import-btn'),
  importInput: $('#import-input'),
  themeGrid: $('#theme-grid'),
  titleInput: $('#title-input'),
  fontStyle: $('#font-style'),
  toAnalyze: $('#to-analyze'),
  wishModeNote: $('#wish-mode-note'),

  cropFrame: $('#crop-frame'),
  cropCanvas: $('#crop-canvas'),
  scanLine: $('#scan-line'),
  zoomRange: $('#zoom-range'),
  readings: $('#readings'),
  rechoose: $('#rechoose'),
  toCarve: $('#to-carve'),

  carveCanvas: $('#carve-canvas'),
  carveStatus: $('#carve-status'),
  aiWait: $('#ai-wait'),
  aiWaitText: $('#ai-wait-text'),
  carveMeta: $('#carve-meta'),
  carveFallback: $('#carve-fallback'),
  toInk: $('#to-ink'),

  inkCanvas: $('#ink-canvas'),
  inkPct: $('#ink-pct'),
  inkFill: $('#ink-fill'),
  toPaper: $('#to-paper'),
  rollerHint: $('#roller-hint'),

  paperStage: $('#paper-stage'),
  paperBoard: $('#paper-board'),
  paperSheet: $('#paper-sheet'),
  paperAuto: $('#paper-auto'),

  rubCanvas: $('#rub-canvas'),
  rubTool: $('#rub-tool'),
  rubPct: $('#rub-pct'),
  rubFill: $('#rub-fill'),
  toPeel: $('#to-peel'),
  peelSheet: $('#peel-sheet'),

  resultImg: $('#result-img'),
  resultWish: $('#result-wish'),
  resultMeta: $('#result-meta'),
  downloadBtn: $('#download-btn'),
  restartBtn: $('#restart-btn'),
  shareBtn: $('#share-btn'),

  toast: $('#toast'),
};

const STEPS = [
  { id: 'wish', num: '壹', label: '起愿' },
  { id: 'analyze', num: '贰', label: '观相' },
  { id: 'carve', num: '叁', label: '制版' },
  { id: 'ink', num: '肆', label: '上墨' },
  { id: 'paper', num: '伍', label: '覆纸' },
  { id: 'rub', num: '陆', label: '拓印' },
  { id: 'peel', num: '柒', label: '揭纸' },
  { id: 'result', num: '捌', label: '成印' },
];

const TONE_INK = {
  black: '#17120e',
  red: '#a6332b',
  indigo: '#2f4a8a',
  green: '#3f6b52',
  ochre: '#a8752c',
};

const state = {
  photo: null,
  photoUrl: null,
  crop: { zoom: 1, ox: 0, oy: 0 },
  theme: THEMES[0],
  tone: 'black',
  fontStyle: 'carved',
  analysis: null,
  seed: 1,
  ai: { provider: 'none', label: '本地木刻' },
  importedImage: null,
  mask: null,
  print: null,
  ink: null,
  meta: null,
  blockSnap: null,
  providerUsed: 'local',
};

let toastTimer = 0;
let analyzeTimer = 0;
let carveToken = 0;
let carveSettled = false;
let carveTimer = 0;
let inkAbort = null;
let inkCtl = null;
let paperAbort = null;
let paperCtl = null;
let rubAbort = null;
let rubCtl = null;
let soundMuted = false;

// —— 基础 UI ——
function toast(msg, ms = 2300) {
  els.toast.textContent = msg;
  els.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.remove('show'), ms);
}

function buildRail() {
  els.rail.innerHTML = '';
  for (let i = 0; i < STEPS.length; i++) {
    const dot = document.createElement('i');
    els.rail.appendChild(dot);
  }
}

function markStage(index) {
  const step = STEPS[index];
  if (!step) return;
  els.stageNum.textContent = step.num;
  els.stageName.textContent = step.label;
  $$('i', els.rail).forEach((el, i) => {
    el.classList.toggle('done', i < index);
    el.classList.toggle('on', i === index);
  });
}

function go(id) {
  const index = STEPS.findIndex((s) => s.id === id);
  els.screens.forEach((screen) => {
    screen.classList.toggle('active', screen.id === `s-${id}`);
  });
  els.screens.forEach((screen) => {
    screen.scrollTop = 0;
  });

  if (id === 'intro') {
    els.topbar.hidden = true;
  } else {
    els.topbar.hidden = false;
    if (index >= 0) markStage(index);
  }

  if (id === 'analyze') enterAnalyze();
  if (id === 'carve') enterCarve();
  if (id === 'ink') enterInk();
  if (id === 'paper') enterPaper();
  if (id === 'rub') enterRub();
  if (id === 'result') enterResult();
}

function buildThemes() {
  els.themeGrid.innerHTML = '';
  THEMES.forEach((theme) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'theme-chip';
    btn.dataset.id = theme.id;
    const chars = Array.from(theme.label);
    chars.forEach((ch) => {
      const span = document.createElement('span');
      span.textContent = ch;
      btn.appendChild(span);
    });
    btn.addEventListener('click', () => {
      state.theme = theme;
      updateThemeChips();
      updateTitlePlaceholder();
      sfx.tick();
    });
    els.themeGrid.appendChild(btn);
  });
  updateThemeChips();
  updateTitlePlaceholder();
}

function updateThemeChips() {
  $$('.theme-chip', els.themeGrid).forEach((btn) => {
    btn.classList.toggle('on', btn.dataset.id === state.theme.id);
  });
}

function updateTitlePlaceholder() {
  if (!els.titleInput) return;
  els.titleInput.placeholder = state.theme.title || '平安神';
}

function updateToneChips() {
  $$('.tone-chip').forEach((btn) => {
    btn.classList.toggle('on', btn.dataset.tone === state.tone);
  });
}


function updateSoundBtn() {
  els.soundBtn.classList.toggle('muted', soundMuted);
  els.soundBtn.setAttribute('aria-pressed', String(!soundMuted));
}

function loadSoundPref() {
  try {
    soundMuted = localStorage.getItem('jiama-muted') === '1';
  } catch (e) {
    soundMuted = false;
  }
  sfx.setMuted(soundMuted);
  updateSoundBtn();
}

function saveSoundPref() {
  try {
    localStorage.setItem('jiama-muted', soundMuted ? '1' : '0');
  } catch (e) {
    /* ignore */
  }
}

function updateMode() {
  const hasAI = state.ai.provider && state.ai.provider !== 'none';
  els.modeBadge.textContent = hasAI
    ? `AI · ${state.ai.label || state.ai.provider}`
    : '本地木刻';
  els.wishModeNote.textContent = hasAI
    ? 'AI 生图已接入 · 后端失败时自动转本地木刻'
    : 'AI 未接入：请用「启动AI服务.bat」打开 http://localhost:4173/，不要用 8000/Netlify/file';
}

// —— 起愿 ——
function drawWishPreview() {
  const ctx = els.wishCanvas.getContext('2d');
  ctx.clearRect(0, 0, els.wishCanvas.width, els.wishCanvas.height);
  if (!state.photo) return;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  drawCover(ctx, state.photo, els.wishCanvas.width, els.wishCanvas.height);
}

async function onFile(file) {
  if (!file) return;
  try {
    const { img, url } = await loadImageFromFile(file);
    if (state.photoUrl && state.photoUrl.startsWith('blob:')) {
      URL.revokeObjectURL(state.photoUrl);
    }
    state.photo = img;
    state.photoUrl = url;
    state.importedImage = null;
    state.crop = { zoom: 1, ox: 0, oy: 0 };
    state.analysis = null;
    drawWishPreview();
    els.uploadEmpty.hidden = true;
    els.uploadChange.hidden = false;
    els.uploadWell.classList.add('has-photo');
    els.toAnalyze.disabled = false;
    sfx.stamp();
  } catch (e) {
    toast('这张图读不出来，换一张 JPG / PNG 试试');
  }
}

async function onImport(file) {
  if (!file) return;
  try {
    const loaded = await loadImageFromFile(file);
    if (state.photoUrl && state.photoUrl.startsWith('blob:')) {
      URL.revokeObjectURL(state.photoUrl);
    }
    state.importedImage = loaded.img;
    state.photo = null;
    state.photoUrl = null;
    state.analysis = null;
    state.seed = 1 + Math.floor(Math.random() * 999999999);
    state.mask = null;
    state.print = null;
    state.ink = null;
    state.meta = null;
    go('carve');
  } catch (e) {
    toast('这张甲马稿读不出来，换一张 JPG / PNG');
  }
}

// —— 观相 ——
function drawCropView() {
  if (!state.photo) return;
  const canvas = els.cropCanvas;
  const size = canvas.width;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  drawCrop(ctx, state.photo, size, state.crop);
}

function setReadings(a) {
  if (!els.readings) return;
  $$('li', els.readings).forEach((li) => {
    const key = li.dataset.k;
    const b = $('b', li);
    b.textContent = (a.readings && a.readings[key]) || '—';
    b.classList.remove('in');
    void b.offsetWidth;
    b.classList.add('in');
  });
}

function runAnalyze() {
  if (!state.photo) return;
  try {
    const c = cropToCanvas(state.photo, state.crop, 640);
    state.analysis = analyze(c);
    state.seed = state.analysis.seed;
    setReadings(state.analysis);
  } catch (e) {
    console.warn(e);
  }
}

function scheduleAnalyze() {
  clearTimeout(analyzeTimer);
  analyzeTimer = setTimeout(runAnalyze, 140);
}

function enterAnalyze() {
  if (!state.photo) {
    go('wish');
    return;
  }
  state.crop = clampCrop(state.photo, state.crop);
  els.zoomRange.value = String(state.crop.zoom);
  drawCropView();
  runAnalyze();

  els.scanLine.classList.remove('run');
  void els.scanLine.offsetWidth;
  els.scanLine.classList.add('run');
}

let cropBound = false;
function bindCrop() {
  if (cropBound) return;
  cropBound = true;

  const canvas = els.cropCanvas;
  const pointers = new Map();
  let drag = null;
  let pinch = null;

  function setZoom(z) {
    if (!state.photo) return;
    state.crop.zoom = clamp(z, 1, 3);
    state.crop = clampCrop(state.photo, state.crop);
    els.zoomRange.value = String(state.crop.zoom);
    drawCropView();
    scheduleAnalyze();
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (!state.photo) return;
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch (err) {
      /* ignore */
    }
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointers.size === 1) {
      drag = {
        x: e.clientX,
        y: e.clientY,
        ox: state.crop.ox,
        oy: state.crop.oy,
      };
      pinch = null;
    } else if (pointers.size === 2) {
      drag = null;
      const [a, b] = Array.from(pointers.values());
      pinch = {
        dist: Math.hypot(a.x - b.x, a.y - b.y) || 1,
        zoom: state.crop.zoom,
      };
    }
    e.preventDefault();
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId) || !state.photo) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const rect = canvas.getBoundingClientRect();

    if (pointers.size === 2 && pinch) {
      const [a, b] = Array.from(pointers.values());
      const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      state.crop.zoom = clamp((pinch.zoom * d) / pinch.dist, 1, 3);
      state.crop = clampCrop(state.photo, state.crop);
      els.zoomRange.value = String(state.crop.zoom);
      drawCropView();
      scheduleAnalyze();
    } else if (drag) {
      const dx = (e.clientX - drag.x) / Math.max(1, rect.width);
      const dy = (e.clientY - drag.y) / Math.max(1, rect.height);
      state.crop.ox = drag.ox + dx;
      state.crop.oy = drag.oy + dy;
      state.crop = clampCrop(state.photo, state.crop);
      drawCropView();
    }
    e.preventDefault();
  });

  function endPointer(e) {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = null;
    if (pointers.size === 1) {
      const p = Array.from(pointers.values())[0];
      drag = {
        x: p.x,
        y: p.y,
        ox: state.crop.ox,
        oy: state.crop.oy,
      };
    } else if (pointers.size === 0) {
      drag = null;
      runAnalyze();
    }
  }

  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);

  canvas.addEventListener(
    'wheel',
    (e) => {
      if (!state.photo) return;
      e.preventDefault();
      setZoom(state.crop.zoom * (e.deltaY < 0 ? 1.08 : 0.92));
    },
    { passive: false }
  );

  els.zoomRange.addEventListener('input', () => {
    if (!state.photo) return;
    state.crop.zoom = clamp(Number(els.zoomRange.value) || 1, 1, 3);
    state.crop = clampCrop(state.photo, state.crop);
    drawCropView();
    scheduleAnalyze();
  });
  els.zoomRange.addEventListener('change', runAnalyze);
}

// —— 制版 ——
function cropDataUrl(size = 768) {
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, size, size);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  drawCrop(ctx, state.photo, size, state.crop);
  return c.toDataURL('image/jpeg', 0.9);
}

async function enterCarve() {
  if (state.importedImage) {
    const token = ++carveToken;
    carveSettled = false;
    clearTimeout(carveTimer);
    const ctx = els.carveCanvas.getContext('2d');
    ctx.clearRect(0, 0, els.carveCanvas.width, els.carveCanvas.height);
    els.toInk.disabled = true;
    els.toInk.classList.remove('ready');
    els.carveFallback.hidden = true;
    els.aiWait.hidden = true;
    els.carveMeta.textContent = '';
    els.carveStatus.textContent = '导入甲马稿…';
    try {
      const mask = maskFromAIImage(state.importedImage);
      settle(token, mask, 'import');
    } catch (e) {
      console.error(e);
      toast('甲马稿导入失败，换一张试试');
    }
    return;
  }

  if (!state.photo) {
    go('wish');
    return;
  }
  clearTimeout(analyzeTimer);
  runAnalyze();

  const token = ++carveToken;
  carveSettled = false;
  clearTimeout(carveTimer);

  const ctx = els.carveCanvas.getContext('2d');
  ctx.clearRect(0, 0, els.carveCanvas.width, els.carveCanvas.height);

  els.toInk.disabled = true;
  els.toInk.classList.remove('ready');
  els.carveFallback.hidden = true;
  els.aiWait.hidden = true;
  els.carveMeta.textContent = '';
  els.carveStatus.textContent = '取相入版…';

  const useAI = state.ai.provider && state.ai.provider !== 'none';
  if (useAI) {
    els.aiWait.hidden = false;
    els.aiWaitText.textContent = `${state.ai.label || 'AI'} 正在依相刻版…`;
    els.carveStatus.textContent = '送相入版，候刀…';
    carveTimer = setTimeout(() => {
      if (token === carveToken && !carveSettled) {
        els.carveFallback.hidden = false;
      }
    }, 8000);
    carveAI(token);
  } else {
    els.carveStatus.textContent = '本地木刻 · 取相入版…';
    setTimeout(() => localCarve(token), 60);
  }
}

async function carveAI(token) {
  try {
    const image = cropDataUrl(768);
    const customTitle = (els.titleInput && els.titleInput.value
      ? els.titleInput.value
      : ''
    ).trim() || state.theme.title;
    const res = await generateAI({
      image,
      theme: state.theme,
      title: customTitle,
      bottom: state.theme.bottom,
      tone: state.tone,
      note: state.analysis ? state.analysis.summary : '',
    });
    if (token !== carveToken || carveSettled) return;
    const img = await loadImageFromUrl(res.image);
    if (token !== carveToken || carveSettled) return;
    settleFullPrint(token, img, res.provider || 'ai');
  } catch (e) {
    if (token !== carveToken || carveSettled) return;
    console.warn(e);
    const msg = e && e.message ? String(e.message).slice(0, 180) : '未知错误';
    toast('AI 未成：' + msg + '，已转本地木刻', 9000);
    els.carveMeta.textContent = 'AI 失败：' + msg;
    els.carveStatus.textContent = 'AI 失败，已转本地木刻';
    els.aiWait.hidden = true;
    localCarve(token);
  }
}

function settleFullPrint(token, img, provider) {
  if (token !== carveToken || carveSettled) return;
  carveSettled = true;
  clearTimeout(carveTimer);
  els.aiWait.hidden = true;
  els.carveFallback.hidden = true;
  els.carveStatus.textContent = '整张印面已生成…';

  const W = 1200;
  const H = 1600;
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#efe4cf';
  ctx.fillRect(0, 0, W, H);

  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih) {
    carvingFailed('AI 返回空图');
    return;
  }
  const s = Math.min(W / iw, H / ih);
  const dw = iw * s;
  const dh = ih * s;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);

  const customTitle = (els.titleInput && els.titleInput.value
    ? els.titleInput.value
    : ''
  ).trim() || state.theme.title;
  const labels = {
    black: '墨',
    red: '朱',
    indigo: '靛',
    green: '绿',
    ochre: '赭',
  };
  const number = 1 + Math.floor(Math.random() * 999);
  const ink = aiInkFromImage(img, W, H);
  state.print = c;
  state.ink = ink;
  state.mask = null;
  state.providerUsed = provider;
  state.meta = {
    number: number,
    numberText: 'AI 整张印面',
    year: '',
    title: customTitle,
    wish: state.theme.wish,
    tone: labels[state.tone] || '墨',
    toneKey: state.tone,
  };
  els.carveMeta.textContent = 'AI 整张印面 · 可继续上墨';
  animateCarve(token);
}

function aiInkFromImage(img, W, H) {
  const c = makeCanvas(W, H);
  const g = c.getContext('2d', { willReadFrequently: true });
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  const s = Math.min(W / iw, H / ih);
  const dw = iw * s;
  const dh = ih * s;
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  g.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
  const im = g.getImageData(0, 0, W, H);
  const d = im.data;
  for (let i = 0; i < W * H; i++) {
    const L =
      (0.2126 * d[i * 4] + 0.7152 * d[i * 4 + 1] + 0.0722 * d[i * 4 + 2]) /
      255;
    let a = Math.max(0, Math.min(1, (0.93 - L) / 0.55));
    a = Math.pow(a, 0.85);
    if (a < 0.05) a = 0;
    d[i * 4] = 255;
    d[i * 4 + 1] = 255;
    d[i * 4 + 2] = 255;
    d[i * 4 + 3] = Math.round(a * 255);
  }
  g.putImageData(im, 0, 0);
  return c;
}

function carvingFailed(message) {
  carveSettled = false;
  els.carveStatus.textContent = '生成出错 · 可再试一次';
  els.carveFallback.hidden = false;
  toast(message || '生成出错，请重试');
}

function localCarve(token) {
  if (token !== carveToken || carveSettled || !state.photo) return;
  clearTimeout(carveTimer);
  els.aiWait.hidden = true;
  els.carveFallback.hidden = true;
  els.carveStatus.textContent = '本地木刻 · 取相入版…';
  try {
    const src = cropToCanvas(state.photo, state.crop, 640);
    const mask = engrave(src, state.analysis, state.seed);
    settle(token, mask, 'local');
  } catch (e) {
    console.error(e);
    toast('刻版失败，请换一张照片再试');
  }
}

async function settle(token, mask, provider) {
  if (token !== carveToken || carveSettled) return;
  carveSettled = true;
  clearTimeout(carveTimer);
  state.mask = mask;
  state.providerUsed = provider;
  els.aiWait.hidden = true;
  els.carveFallback.hidden = true;
  els.carveStatus.textContent = '入版…';

  await nextFrame();
  if (token !== carveToken) return;

  try {
    if (window.JiamaPaper && window.JiamaPaper.load) {
      await window.JiamaPaper.load();
    }
    if (token !== carveToken) return;
    if (provider !== 'local' && window.JiamaAiPattern) {
      try {
        window.JiamaAiPattern.apply(mask, state.theme, state.seed);
      } catch (e) {
        console.warn(e);
      }
    }
    const customTitle = (els.titleInput && els.titleInput.value
      ? els.titleInput.value
      : ''
    ).trim();
    const composed = compose({
      mask,
      theme: state.theme,
      title: customTitle,
      seed: state.seed,
      analysis: state.analysis,
      tone: state.tone,
      fontStyle: state.fontStyle,
      source: provider === 'local' ? 'local' : 'ai',
    });
    state.print = composed.print;
    state.ink = composed.ink;
    state.meta = composed.meta;
    const providerText =
      provider === 'local'
        ? '本地木刻'
        : provider === 'import'
        ? '甲马稿导入'
        : `AI 刻版 · ${state.ai.label || provider}`;
    els.carveMeta.textContent = `${providerText} · ${composed.meta.numberText}`;
    els.carveStatus.textContent = '版已刻成 · 请上墨';
    animateCarve(token);
  } catch (e) {
    console.error(e);
    carveSettled = false;
    els.carveStatus.textContent = '刻版出错 · 可再试一次';
    els.carveFallback.hidden = false;
    toast('合成出错，请重试');
  }
}

function animateCarve(token) {
  if (!state.ink || token !== carveToken) return;
  const W = els.carveCanvas.width;
  const H = els.carveCanvas.height;
  const ctx = els.carveCanvas.getContext('2d');
  const { wood, layer } = makeBlock(state.ink, W, H, state.seed);

  function finish() {
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(wood, 0, 0);
    ctx.drawImage(layer, 0, 0);
    els.toInk.disabled = false;
    els.toInk.classList.add('ready');
    els.carveStatus.textContent = '版已刻成 · 请上墨';
    sfx.stamp();
  }

  if (prefersReducedMotion()) {
    finish();
    return;
  }

  const duration = 1900;
  const start = performance.now();
  const chips = [];
  let lastTick = 0;

  function frame(now) {
    if (token !== carveToken) return;
    const t = clamp((now - start) / duration, 0, 1);
    const reveal = t * (H + 60) - 30;

    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(wood, 0, 0);

    if (reveal > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, W, Math.min(H, reveal));
      ctx.clip();
      ctx.drawImage(layer, 0, 0);
      ctx.restore();

      ctx.save();
      ctx.strokeStyle = 'rgba(255,220,180,0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, Math.min(H, reveal));
      ctx.lineTo(W, Math.min(H, reveal));
      ctx.stroke();
      ctx.restore();
    }

    if (now - lastTick > 115) {
      sfx.tick();
      lastTick = now;
    }

    if (t < 1 && Math.random() < 0.65) {
      chips.push({
        x: Math.random() * W,
        y: Math.max(0, reveal),
        vx: (Math.random() - 0.5) * 70,
        vy: 30 + Math.random() * 90,
        life: 1,
        size: 1 + Math.random() * 3,
      });
    }

    for (const chip of chips) {
      chip.x += chip.vx * 0.016;
      chip.y += chip.vy * 0.016;
      chip.vy += 130 * 0.016;
      chip.life -= 0.028;
      if (chip.life <= 0) continue;
      ctx.globalAlpha = chip.life * 0.55;
      ctx.fillStyle = '#c79a6b';
      ctx.fillRect(chip.x, chip.y, chip.size, chip.size);
    }
    ctx.globalAlpha = 1;

    if (t < 1) {
      requestAnimationFrame(frame);
    } else {
      finish();
    }
  }
  requestAnimationFrame(frame);
}

// —— 上墨 ——
function enterInk() {
  if (!state.ink) {
    go('wish');
    return;
  }
  if (inkCtl) {
    inkCtl.destroy();
    inkCtl = null;
  }
  if (inkAbort) inkAbort.abort();
  inkAbort = new AbortController();

  els.toPaper.disabled = true;
  els.toPaper.classList.remove('ready');
  els.inkPct.textContent = '0%';
  els.inkFill.style.width = '0%';
  els.rollerHint.style.opacity = '';
  els.rollerHint.classList.remove('hide');

  inkCtl = createInkStep({
    design: state.ink,
    canvas: els.inkCanvas,
    pctEl: els.inkPct,
    fillEl: els.inkFill,
    button: els.toPaper,
    hintEl: els.rollerHint,
    seed: state.seed,
    inkColor: TONE_INK[state.tone] || TONE_INK.black,
    signal: inkAbort.signal,
    onDone: ({ block }) => {
      state.blockSnap = block;
      go('paper');
    },
  });
}

// —— 覆纸 ——
function enterPaper() {
  if (!state.ink) {
    go('wish');
    return;
  }
  if (paperCtl) {
    paperCtl.destroy();
    paperCtl = null;
  }
  if (paperAbort) paperAbort.abort();
  paperAbort = new AbortController();

  const paperUrl = state.meta && state.meta.paperUrl;
  if (paperUrl) {
    document.documentElement.style.setProperty(
      '--paper-tex',
      `url("${paperUrl}")`
    );
  } else {
    document.documentElement.style.removeProperty('--paper-tex');
  }

  const board = els.paperBoard;
  const ctx = board.getContext('2d');
  ctx.clearRect(0, 0, board.width, board.height);
  if (state.blockSnap) {
    ctx.drawImage(state.blockSnap, 0, 0, board.width, board.height);
  } else {
    const { wood, layer } = makeBlock(state.ink, board.width, board.height, state.seed);
    ctx.drawImage(wood, 0, 0);
    ctx.drawImage(layer, 0, 0);
  }

  paperCtl = createPaperStep({
    stage: els.paperStage,
    sheet: els.paperSheet,
    button: els.paperAuto,
    signal: paperAbort.signal,
    onDone: () => go('rub'),
  });
}

// —— 拓印 ——
function enterRub() {
  if (!state.print || !state.ink) {
    go('wish');
    return;
  }
  if (rubCtl) {
    rubCtl.destroy();
    rubCtl = null;
  }
  if (rubAbort) rubAbort.abort();
  rubAbort = new AbortController();

  els.toPeel.disabled = true;
  els.toPeel.classList.remove('ready');
  els.toPeel.textContent = '揭纸';
  els.peelSheet.hidden = true;
  els.peelSheet.className = 'peel-sheet';
  els.rubPct.textContent = '未拓';
  els.rubFill.style.width = '0%';
  els.rubTool.classList.remove('on');

  rubCtl = createRubStep({
    print: state.print,
    ink: state.ink,
    canvas: els.rubCanvas,
    tool: els.rubTool,
    pctEl: els.rubPct,
    fillEl: els.rubFill,
    button: els.toPeel,
    peelEl: els.peelSheet,
    signal: rubAbort.signal,
    onPeelStart: () => markStage(6),
    onPeel: () => go('result'),
  });
}

// —— 成印 ——
function enterResult() {
  if (!state.print || !state.meta) return;
  try {
    els.resultImg.src = state.print.toDataURL('image/png');
  } catch (e) {
    console.warn(e);
  }
  els.resultWish.textContent = state.theme.wish;
  els.resultMeta.replaceChildren();
  const bits = [
    `祈愿 · ${state.theme.label}`,
    `印色 · ${state.meta.tone || '墨'}`,
    state.meta.numberText,
  ];
  bits.forEach((text) => {
    const span = document.createElement('span');
    span.textContent = text;
    els.resultMeta.appendChild(span);
  });
  sfx.stamp();
}

async function download() {
  if (!state.print || !state.meta) return;
  const blob = await new Promise((resolve) =>
    state.print.toBlob(resolve, 'image/png')
  );
  if (!blob) {
    toast('保存失败，请长按图片保存');
    return;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `甲马-${state.theme.label}-${state.meta.number}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2500);
  toast('已存下这枚印');
}

async function share() {
  if (!state.print || !state.meta) return;
  const title = state.meta.title || state.theme.title;
  const text = `我用一张照片刻了一枚甲马 · ${title}`;
  try {
    const blob = await new Promise((resolve) =>
      state.print.toBlob(resolve, 'image/png')
    );
    if (blob && navigator.canShare) {
      const file = new File([blob], 'jiama.png', { type: 'image/png' });
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: '我的甲马', text });
        return;
      }
    }
  } catch (e) {
    if (e && e.name === 'AbortError') return;
  }
  try {
    await navigator.clipboard.writeText(`${text}\n甲马 · 一念成印`);
    toast('分享文案已复制');
  } catch (e) {
    toast('长按图片即可保存分享');
  }
}

function resetAll() {
  if (carveToken) carveToken++;
  clearTimeout(carveTimer);
  clearTimeout(analyzeTimer);
  if (inkCtl) {
    inkCtl.destroy();
    inkCtl = null;
  }
  if (paperCtl) {
    paperCtl.destroy();
    paperCtl = null;
  }
  if (rubCtl) {
    rubCtl.destroy();
    rubCtl = null;
  }
  if (inkAbort) inkAbort.abort();
  if (paperAbort) paperAbort.abort();
  if (rubAbort) rubAbort.abort();
  inkAbort = paperAbort = rubAbort = null;
  sfx.stopAll();

  if (state.photoUrl && state.photoUrl.startsWith('blob:')) {
    URL.revokeObjectURL(state.photoUrl);
  }

  state.photo = null;
  state.photoUrl = null;
  state.importedImage = null;
  state.crop = { zoom: 1, ox: 0, oy: 0 };
  state.theme = THEMES[0];
  state.tone = 'black';
  state.fontStyle = 'carved';
  state.analysis = null;
  state.seed = 1;
  state.mask = null;
  state.print = null;
  state.ink = null;
  state.meta = null;
  state.blockSnap = null;
  state.providerUsed = 'local';

  els.resultImg.removeAttribute('src');
  els.resultMeta.replaceChildren();
  els.wishCanvas.getContext('2d').clearRect(0, 0, 720, 540);
  els.uploadEmpty.hidden = false;
  els.uploadChange.hidden = true;
  els.uploadWell.classList.remove('has-photo');
  els.toAnalyze.disabled = true;
  els.peelSheet.hidden = true;
  els.peelSheet.className = 'peel-sheet';
  els.rubTool.classList.remove('on');
  if (els.titleInput) els.titleInput.value = '';
  if (els.fontStyle) els.fontStyle.value = 'carved';
  document.documentElement.style.removeProperty('--paper-tex');
  updateThemeChips();
  updateTitlePlaceholder();
  updateToneChips();
  go('wish');
}

// —— 绑定 ——
function bindUI() {
  els.startBtn.addEventListener('click', () => {
    sfx.init();
    sfx.stamp();
    go('wish');
  });

  els.uploadWell.addEventListener('click', () => {
    els.fileInput.click();
  });

  els.fileInput.addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    await onFile(file);
    e.target.value = '';
  });

  if (els.importBtn && els.importInput) {
    els.importBtn.addEventListener('click', () => {
      els.importInput.click();
    });

    els.importInput.addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      e.target.value = '';
      await onImport(file);
    });
  }

  $$('.tone-chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.dataset.tone || 'black';
      state.tone = TONE_INK[next] ? next : 'black';
      updateToneChips();
      sfx.tick();
    });
  });
  updateToneChips();

  if (els.fontStyle) {
    els.fontStyle.addEventListener('change', () => {
      state.fontStyle = els.fontStyle.value || 'carved';
      sfx.tick();
    });
  }

  const presetWrap = document.getElementById('title-presets');
  if (presetWrap) {
    presetWrap.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-title]');
      if (!btn) return;
      if (els.titleInput) els.titleInput.value = btn.dataset.title || '';
      sfx.tick();
    });
  }

  els.toAnalyze.addEventListener('click', () => {
    if (!state.photo) {
      toast('先放入一张照片');
      return;
    }
    sfx.tick();
    go('analyze');
  });

  els.rechoose.addEventListener('click', () => go('wish'));
  els.toCarve.addEventListener('click', () => go('carve'));
  els.toInk.addEventListener('click', () => go('ink'));

  els.carveFallback.addEventListener('click', () => {
    if (carveSettled) return;
    localCarve(carveToken);
  });

  els.downloadBtn.addEventListener('click', download);
  els.restartBtn.addEventListener('click', resetAll);
  els.shareBtn.addEventListener('click', share);

  els.soundBtn.addEventListener('click', () => {
    soundMuted = !soundMuted;
    sfx.init();
    sfx.setMuted(soundMuted);
    saveSoundPref();
    updateSoundBtn();
    if (!soundMuted) sfx.tick();
  });

  document.addEventListener(
    'pointerdown',
    () => {
      sfx.init();
    },
    { once: true, passive: true }
  );
}

// —— 初始化 ——
function init() {
  buildRail();
  buildThemes();
  bindUI();
  bindCrop();
  loadSoundPref();
  if (window.JiamaPaper && window.JiamaPaper.load) {
    window.JiamaPaper.load().then(function (ok) {
      if (!ok) {
        toast('纸张纹理未加载：请用本地 http 服务打开，当前用程序纸');
      }
    });
  }
  go('intro');

  getAIHealth().then((health) => {
    state.ai = health;
    updateMode();
  });

  // 给启动诊断脚本一个成功标记
  window.__JIAMA_BOOTED__ = true;
  const bootError = document.getElementById('boot-error');
  if (bootError) bootError.hidden = true;
}

init();
})();
