#!/usr/bin/env node
/**
 * evidence-probe.js — 生成一段可粘贴进控制台的探针脚本
 *
 * 用法：
 *   node evidence-probe.js            # 打印探针代码
 *   node evidence-probe.js > probe.txt
 *
 * 粘进浏览器控制台后，执行 window.__gazeProbe() 取当前快照。
 */
const probe = `(() => {
  const p = {
    startedAt: Date.now(),
    fps: 0,
    frames: 0,
    errors: [],
    lastErrorAt: null,
  };

  window.addEventListener('error', (e) => {
    p.errors.push({ msg: String(e.message || e.error), at: Date.now() });
    p.lastErrorAt = Date.now();
  });
  window.addEventListener('unhandledrejection', (e) => {
    p.errors.push({ msg: 'unhandledrejection: ' + String(e.reason), at: Date.now() });
    p.lastErrorAt = Date.now();
  });

  let t0 = performance.now();
  const tick = () => {
    p.frames++;
    const now = performance.now();
    if (now - t0 >= 1000) {
      p.fps = p.frames;
      p.frames = 0;
      t0 = now;
    }
    requestAnimationFrame(tick);
  };
  tick();

  window.__gazeProbe = () => ({
    fps: p.fps,
    errorCount: p.errors.length,
    lastError: p.errors[p.errors.length - 1] || null,
    uptimeS: Math.round((Date.now() - p.startedAt) / 1000),
    memMB: performance.memory
      ? Math.round(performance.memory.usedJSHeapSize / 1048576)
      : null,
  });

  return 'probe ready: window.__gazeProbe()';
})();`;

process.stdout.write(probe + "\n");
