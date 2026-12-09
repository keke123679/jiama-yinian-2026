// 覆纸：把纸从上方拖下来盖在版上（传统脚本）
(function () {
  'use strict';

function createPaperStep({ stage, sheet, button, signal, onDone }) {
  let H = 480;
  let dragging = false;
  let startY = 0;
  let progress = 0;
  let finished = false;
  let timer = 0;

  // 留出约一成纸边，让用户知道可以往下拉
  const baseOffset = () => -H * 0.9;

  function apply(p, animate) {
    progress = clamp(p, 0, 1);
    const off = baseOffset() * (1 - progress);
    const rot = -2.8 * (1 - progress);
    sheet.style.transition = animate
      ? 'transform .58s cubic-bezier(.22,.84,.24,1)'
      : 'none';
    sheet.style.transform = `translate3d(0, ${off}px, 0) rotate(${rot}deg)`;
  }

  function reset() {
    H = stage.getBoundingClientRect().height || stage.clientHeight || 480;
    dragging = false;
    finished = false;
    clearTimeout(timer);
    sheet.style.transition = 'none';
    apply(0, false);
    void sheet.offsetHeight;
  }

  function finish() {
    if (finished || signal.aborted) return;
    finished = true;
    sfx.paper();
    apply(1, true);
    timer = setTimeout(() => {
      if (signal.aborted) return;
      onDone();
    }, 640);
  }

  function snapBack() {
    apply(0, true);
  }

  function pointerPos(e) {
    return e.clientY;
  }

  function down(e) {
    if (finished || signal.aborted) return;
    dragging = true;
    startY = pointerPos(e);
    sheet.style.transition = 'none';
    try {
      stage.setPointerCapture(e.pointerId);
    } catch (err) {
      /* ignore */
    }
    e.preventDefault();
  }

  function move(e) {
    if (!dragging) return;
    const dy = pointerPos(e) - startY;
    const p = clamp(dy / (H * 0.58), 0, 1);
    apply(p, false);
    if (p > 0.05 && !sheet.classList.contains('lifted')) {
      sheet.classList.add('lifted');
    }
    e.preventDefault();
  }

  function up(e) {
    if (!dragging) return;
    dragging = false;
    try {
      stage.releasePointerCapture(e.pointerId);
    } catch (err) {
      /* ignore */
    }
    if (progress > 0.26) finish();
    else snapBack();
  }

  stage.addEventListener('pointerdown', down, { signal });
  stage.addEventListener('pointermove', move, { signal });
  stage.addEventListener('pointerup', up, { signal });
  stage.addEventListener('pointercancel', up, { signal });
  button.addEventListener('click', finish, { signal });

  signal.addEventListener('abort', () => {
    finished = true;
    clearTimeout(timer);
  });

  reset();

  // 屏幕方向变化时重算
  const onResize = () => {
    if (!finished) reset();
  };
  window.addEventListener('resize', onResize, { signal });

  return {
    destroy() {
      finished = true;
      clearTimeout(timer);
    },
  };
}

  window.createPaperStep = createPaperStep;
})();
