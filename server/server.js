// 甲马 · 本地服务：静态文件 + AI 生图代理（无第三方依赖）
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const NODE_MAJOR = Number(process.versions.node.split('.')[0]);
if (NODE_MAJOR < 18) {
  console.error('\n需要 Node.js 18 或更高版本（当前 ' + process.versions.node + '）。\n');
  process.exit(1);
}

function readEnvFile(file) {
  const out = {};
  if (!fs.existsSync(file)) return out;
  const text = fs.readFileSync(file, 'utf8');
  for (const line of text.split(/\r?\n/)) {
    const s = line.trim();
    if (!s || s.startsWith('#')) continue;
    const eq = s.indexOf('=');
    if (eq < 0) continue;
    const k = s.slice(0, eq).trim();
    let v = s.slice(eq + 1).trim();
    if (
      (v.startsWith('"') && v.endsWith('"')) ||
      (v.startsWith("'") && v.endsWith("'"))
    ) {
      v = v.slice(1, -1);
    }
    if (k) out[k] = v;
  }
  return out;
}

const env = {
  ...readEnvFile(path.join(ROOT, '.env')),
  ...readEnvFile(path.join(__dirname, '.env')),
  ...process.env,
};

const PORT = Number(env.PORT || 4173);
const HOST = env.HOST || '127.0.0.1';

function resolveProvider() {
  const raw = String(env.AI_PROVIDER || '').trim().toLowerCase();
  if (raw === 'none') return 'none';
  if (raw === 'ark') return env.ARK_API_KEY ? 'ark' : 'none';
  if (raw === 'gemini') return env.GEMINI_API_KEY ? 'gemini' : 'none';
  if (env.ARK_API_KEY) return 'ark';
  if (env.GEMINI_API_KEY) return 'gemini';
  return 'none';
}

const PROVIDER = resolveProvider();
let lastAIError = '';

function envNumber(name, fallback) {
  const n = Number(env[name]);
  return Number.isFinite(n) ? n : fallback;
}

// 免费实例重启后内存会清零；这是软限制，预算预警仍是最后防线
const AI_COOLDOWN_MS = Math.max(0, envNumber('AI_COOLDOWN_MS', 60000));
const AI_DAILY_LIMIT = Math.max(0, envNumber('AI_DAILY_LIMIT', 5));
const AI_DAY_OFFSET_HOURS = envNumber('AI_DAY_OFFSET_HOURS', 8);
const aiRateStore = new Map();

function dayKey() {
  return new Date(Date.now() + AI_DAY_OFFSET_HOURS * 3600 * 1000)
    .toISOString()
    .slice(0, 10);
}

function clientIp(req) {
  const xf = req.headers['x-forwarded-for'];
  const raw = Array.isArray(xf) ? xf[0] : xf || '';
  return String(raw.split(',')[0] || req.socket.remoteAddress || 'unknown')
    .trim()
    .replace(/^::ffff:/, '');
}

function checkAIRateLimit(ip) {
  const now = Date.now();
  const day = dayKey();
  let rec = aiRateStore.get(ip);

  if (!rec || rec.day !== day) {
    rec = { day: day, count: 0, lastAt: 0 };
    aiRateStore.set(ip, rec);
  }

  if (AI_COOLDOWN_MS > 0 && now - rec.lastAt < AI_COOLDOWN_MS) {
    return {
      ok: false,
      error: 'cooldown',
      message:
        `同一 IP 每 ${Math.round(AI_COOLDOWN_MS / 1000)} 秒只能生成一次，` +
        `请 ${Math.ceil((AI_COOLDOWN_MS - (now - rec.lastAt)) / 1000)} 秒后再试。`,
    };
  }

  if (AI_DAILY_LIMIT > 0 && rec.count >= AI_DAILY_LIMIT) {
    return {
      ok: false,
      error: 'daily_limit',
      message: `单个 IP 每天最多生成 ${AI_DAILY_LIMIT} 次，请明天再试。`,
    };
  }

  rec.lastAt = now;
  rec.count += 1;

  if (aiRateStore.size > 5000) {
    for (const [key, value] of aiRateStore) {
      if (value.day !== day) aiRateStore.delete(key);
    }
  }

  return { ok: true, remaining: AI_DAILY_LIMIT - rec.count };
}

function providerLabel(p) {
  if (p === 'ark') return '豆包 Seedream';
  if (p === 'gemini') return 'Gemini';
  return '本地木刻';
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
};

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(body);
}

function sendText(res, status, text) {
  res.writeHead(status, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Content-Length': Buffer.byteLength(text),
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(text);
}

function readBody(req, limit = 20 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(new Error('too_large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function parseDataUrl(dataUrl) {
  const m = /^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=\s]+)$/i.exec(
    String(dataUrl || '')
  );
  if (!m) throw new Error('图片格式不支持，请用 JPG / PNG');
  return {
    mime: m[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : m[1].toLowerCase(),
    b64: m[2].replace(/\s/g, ''),
  };
}

function buildPrompt(theme, title, tone, bottom) {
  const red = tone === 'red';
  const colorName = red ? '朱砂红' : '黑';
  const titleText = String(title || '甲马').trim() || '甲马';
  const bottomText = String(bottom || '出入平安').trim() || '出入平安';
  return [
    '你是一位云南甲马 / 纸马木刻版画的刻版师。',
    '请把上传图片整体改刻成一张完整的、纵向 3:4 的甲马木刻印面，并且把顶部题名和底部题句直接刻进这张印面里。',
    `顶部题名必须准确刻成「${titleText}」，不多字、不少字、不改字；用粗手刻、黑墨、方硬刀味的甲马刻字，字距可以略不齐，但必须清楚可读。题名下方加一条粗横线。`,
    `底部题句必须准确刻成「${bottomText}」，同样用手刻黑字，下面可加一条粗底线。`,
    '中部把上传图片整体改刻成单色甲马木刻：保留原图主体和构图，扁平、稚拙、略夸张；粗黑块面配白色刻线；深色块面里加入甲马式白刻纹样（云、水、钱、花、谷、点阵、宽折线）；不要生成神像、不要换脸。',
    '四周加粗手刻边框，整张像一张手工纸马印面。',
    `只用${colorName}色油墨和米白色手工纸背景；不要灰阶、不要彩色、不要阴影、不要渐变、不要现代字体、不要水印、不要额外文字。`,
    '线条粗拙、方硬、有刀味；允许断线、错刀、飞白和粗糙边缘，不要光滑矢量或照片感。',
    '主题气质参考：' + (theme || '平安') + '。宁可稚拙粗犷，也不要精致写实。',
  ].join('\n');
}

async function generateArk(image, prompt) {
  const key = env.ARK_API_KEY;
  const url =
    env.ARK_BASE_URL ||
    'https://ark.cn-beijing.volces.com/api/v3/images/generations';
  const model = env.ARK_MODEL || 'doubao-seedream-4-0-250828';
  const size = env.ARK_SIZE || '2K';

  const body = {
    model,
    prompt,
    image,
    size,
    watermark: false,
  };

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 115000);
  try {
    const r = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    const text = await r.text();
    let j;
    try {
      j = JSON.parse(text);
    } catch (e) {
      throw new Error(`Ark 返回了非 JSON 响应（HTTP ${r.status}）`);
    }
    if (!r.ok) {
      throw new Error(
        (j && j.error && j.error.message) || j.message || `Ark HTTP ${r.status}`
      );
    }
    const item = j && j.data && j.data[0];
    if (item && item.b64_json) {
      return `data:image/png;base64,${item.b64_json}`;
    }
    if (item && item.url) {
      const ir = await fetch(item.url);
      if (!ir.ok) throw new Error('下载 Ark 生成图失败');
      const buf = Buffer.from(await ir.arrayBuffer());
      const mime = ir.headers.get('content-type') || 'image/png';
      return `data:${mime};base64,${buf.toString('base64')}`;
    }
    throw new Error('Ark 未返回图像');
  } finally {
    clearTimeout(timer);
  }
}

async function generateGemini(image, prompt) {
  const key = env.GEMINI_API_KEY;
  const model = env.GEMINI_MODEL || 'gemini-2.5-flash-image';
  const parsed = parseDataUrl(image);

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent`;

  const body = {
    contents: [
      {
        role: 'user',
        parts: [
          { text: prompt },
          { inlineData: { mimeType: parsed.mime, data: parsed.b64 } },
        ],
      },
    ],
    generationConfig: { responseModalities: ['TEXT', 'IMAGE'] },
  };

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 115000);
  try {
    const r = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': key,
      },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    const text = await r.text();
    let j;
    try {
      j = JSON.parse(text);
    } catch (e) {
      throw new Error(`Gemini 返回了非 JSON 响应（HTTP ${r.status}）`);
    }
    if (!r.ok) {
      throw new Error(
        (j && j.error && j.error.message) || `Gemini HTTP ${r.status}`
      );
    }
    const parts =
      (j.candidates &&
        j.candidates[0] &&
        j.candidates[0].content &&
        j.candidates[0].content.parts) ||
      [];
    const im = parts.find(
      (p) =>
        (p.inlineData && p.inlineData.data) ||
        (p.inline_data && p.inline_data.data)
    );
    if (!im) throw new Error('Gemini 未返回图像');
    const data = im.inlineData ? im.inlineData.data : im.inline_data.data;
    const mime = im.inlineData
      ? im.inlineData.mimeType
      : im.inline_data.mime_type;
    return `data:${mime || 'image/png'};base64,${data}`;
  } finally {
    clearTimeout(timer);
  }
}

async function handleGenerate(req, res) {
  if (PROVIDER === 'none') {
    sendJson(res, 503, {
      error: 'no_key',
      message:
        '尚未配置 AI Key。请参考 .env.example 填写 ARK_API_KEY 或 GEMINI_API_KEY，并重启服务。',
    });
    return;
  }

  let body;
  try {
    const raw = await readBody(req);
    body = JSON.parse(raw || '{}');
  } catch (e) {
    if (e.message === 'too_large') {
      sendJson(res, 413, { error: 'too_large', message: '图片过大' });
      return;
    }
    sendJson(res, 400, { error: 'bad_json', message: '请求体不是合法 JSON' });
    return;
  }

  const image = body.image;
  if (
    !image ||
    !/^data:image\/(?:png|jpeg|jpg|webp);base64,/i.test(String(image))
  ) {
    sendJson(res, 400, { error: 'bad_image', message: '缺少有效图片' });
    return;
  }

  const rate = checkAIRateLimit(clientIp(req));
  if (!rate.ok) {
    sendJson(res, 429, {
      error: rate.error,
      message: rate.message,
    });
    return;
  }

  const prompt = buildPrompt(body.theme, body.title, body.tone, body.bottom);

  try {
    let out;
    if (PROVIDER === 'ark') out = await generateArk(image, prompt);
    else out = await generateGemini(image, prompt);

    sendJson(res, 200, {
      image: out,
      provider: PROVIDER,
      label: providerLabel(PROVIDER),
    });
  } catch (e) {
    lastAIError = (e && (e.stack || e.message)) || String(e);
    console.error('[AI]', e && e.message ? e.message : e);
    try {
      fs.appendFileSync(
        path.join(ROOT, 'ai-error.log'),
        `[${new Date().toISOString()}] ${lastAIError}\n`
      );
    } catch (err) {
      /* ignore log write failure */
    }
    sendJson(res, 502, {
      error: 'ai_failed',
      message: (e && e.message) || 'AI 生成失败',
    });
  }
}

function serveStatic(req, res, pathname) {
  if (pathname === '/favicon.ico') {
    res.writeHead(204);
    res.end();
    return;
  }

  let rel = decodeURIComponent(pathname);
  if (rel === '/' || rel === '') rel = '/index.html';
  if (rel.indexOf('\0') >= 0) {
    sendText(res, 400, 'Bad request');
    return;
  }

  const base = path.basename(rel);
  if (base.startsWith('.env') || rel.includes('/node_modules/') || rel.includes('/.git/')) {
    sendText(res, 404, 'Not found');
    return;
  }

  const file = path.resolve(ROOT, '.' + rel);
  if (file !== ROOT && !file.startsWith(ROOT + path.sep)) {
    sendText(res, 404, 'Not found');
    return;
  }

  let stat;
  try {
    stat = fs.statSync(file);
  } catch (e) {
    sendText(res, 404, 'Not found');
    return;
  }
  if (stat.isDirectory()) {
    sendText(res, 404, 'Not found');
    return;
  }

  const ext = path.extname(file).toLowerCase();
  const headers = {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Content-Length': stat.size,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  };
  res.writeHead(200, headers);
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  const stream = fs.createReadStream(file);
  stream.on('error', () => res.destroy());
  stream.pipe(res);
}

const server = http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = u.pathname;

    if (pathname === '/api/health') {
      sendJson(res, 200, {
        provider: PROVIDER,
        label: providerLabel(PROVIDER),
        model: PROVIDER === 'ark' ? env.ARK_MODEL : env.GEMINI_MODEL,
        size: PROVIDER === 'ark' ? env.ARK_SIZE : '',
        lastError: lastAIError || '',
        limits: {
          cooldownMs: AI_COOLDOWN_MS,
          dailyPerIp: AI_DAILY_LIMIT,
        },
      });
      return;
    }

    if (pathname === '/api/generate') {
      if (req.method !== 'POST') {
        sendJson(res, 405, { error: 'method', message: '只接受 POST' });
        return;
      }
      await handleGenerate(req, res);
      return;
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      sendText(res, 405, 'Method not allowed');
      return;
    }

    serveStatic(req, res, pathname);
  } catch (e) {
    console.error(e);
    if (!res.headersSent) sendJson(res, 500, { error: 'server_error' });
    else res.end();
  }
});

server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') {
    console.error(
      `\n端口 ${PORT} 已被占用。在 .env 里改 PORT=4174（或设置系统环境变量 PORT）后重启。\n`
    );
  } else {
    console.error(e);
  }
  process.exit(1);
});

server.listen(PORT, HOST, () => {
  const shown = HOST === '0.0.0.0' ? '127.0.0.1' : HOST;
  console.log('');
  console.log('  甲马 · 一念成印');
  console.log(`  http://${shown}:${PORT}`);
  console.log(
    `  AI：${providerLabel(PROVIDER)}${
      PROVIDER === 'none' ? '（未配置 Key，使用本地木刻）' : ''
    }`
  );
  if (HOST === '127.0.0.1') {
    console.log('  手机预览：HOST=0.0.0.0 node server/server.js，再用电脑局域网 IP 打开');
  } else {
    console.log('  手机预览：用电脑局域网 IP + 端口访问（注意 Windows 防火墙放行）');
  }
  console.log('');
});
