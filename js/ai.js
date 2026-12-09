// AI 接口客户端：没有后端 / 没有 Key 时静默退回本地木刻（传统脚本）
(function () {
  'use strict';

async function getAIHealth() {
  // 直接双击 HTML 运行时没有后端，直接走本地木刻，避免控制台报错
  if (location.protocol === 'file:') {
    return { provider: 'none', label: '本地木刻' };
  }
  try {
    const r = await fetch('/api/health', { cache: 'no-store' });
    if (!r.ok) return { provider: 'none', label: '本地木刻' };
    const j = await r.json();
    if (!j || !j.provider || j.provider === 'none') {
      return { provider: 'none', label: '本地木刻' };
    }
    return j;
  } catch (e) {
    return { provider: 'none', label: '本地木刻' };
  }
}

async function generateAI({ image, theme, title, tone, note, bottom }) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 95000);
  try {
    const r = await fetch('/api/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        image,
        theme: theme ? theme.label : '',
        title: title || (theme ? theme.title : ''),
        bottom: bottom || (theme ? theme.bottom : ''),
        tone: tone === 'red' ? 'red' : 'black',
        note: note || '',
      }),
      signal: ctrl.signal,
    });
    let j = null;
    try {
      j = await r.json();
    } catch (e) {
      j = {};
    }
    if (!r.ok) {
      throw new Error((j && (j.message || j.error)) || `AI 服务返回 ${r.status}`);
    }
    if (!j || !j.image) throw new Error('AI 未返回图像');
    return { image: j.image, provider: j.provider || 'ai' };
  } finally {
    clearTimeout(timer);
  }
}

  window.getAIHealth = getAIHealth;
  window.generateAI = generateAI;
})();
