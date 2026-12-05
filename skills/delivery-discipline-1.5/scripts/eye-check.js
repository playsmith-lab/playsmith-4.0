/**
 * DELIVERY DISCIPLINE · eye-check 1.5
 *
 * Paste into DevTools console, or inject with Playwright/ego:
 *   const result = await page.evaluate(EYE_CHECK_SOURCE);
 *
 * It checks the 7 things a human notices in 30 seconds:
 *   1. horizontal scroll
 *   2. first-screen has content
 *   3. text overflow
 *   4. images loaded
 *   5. tap targets not tiny on both axes (<32px × <32px; touch viewports; inline links exempt)
 *   6. fixed/absolute elements not parked off-screen (absolute: horizontal only; clipped ancestors skipped)
 *   7. console errors captured after install
 *
 * It does NOT judge aesthetics, copy, or game feel.
 */
(function () {
  if (!window.__EYE_ERRORS) {
    window.__EYE_ERRORS = [];
    const orig = console.error;
    console.error = function () {
      try {
        window.__EYE_ERRORS.push(Array.prototype.map.call(arguments, String).join(" ").slice(0, 240));
      } catch (_) {}
      return orig.apply(console, arguments);
    };
    window.addEventListener("error", function (e) {
      window.__EYE_ERRORS.push(String(e.message || e).slice(0, 240));
    });
    window.addEventListener("unhandledrejection", function (e) {
      window.__EYE_ERRORS.push("unhandledrejection: " + String(e.reason).slice(0, 200));
    });
  }

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const isTouch = vw <= 768 || (window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
  const doc = document.documentElement;
  const checks = [];
  const add = (id, ok, detail) => checks.push({ id, ok, detail });

  // 1. horizontal scroll
  add(
    "no-horizontal-scroll",
    doc.scrollWidth <= vw + 1,
    `scrollWidth=${doc.scrollWidth} viewport=${vw}`
  );

  // 2. first screen has content
  const topText = (document.body && document.body.innerText || "").trim();
  add("first-screen-content", topText.length >= 20, `text=${topText.length}`);

  // 3. text overflow (ignore intentional scroll containers)
  const overflowing = [];
  const all = document.body ? document.body.querySelectorAll("*") : [];
  for (const el of all) {
    if (overflowing.length >= 5) break;
    const cs = getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden" || cs.opacity === "0") continue;
    if (cs.overflowX === "auto" || cs.overflowX === "scroll" || cs.overflowY === "auto" || cs.overflowY === "scroll") continue;
    if (el.clientWidth <= 0) continue;
    const txt = (el.innerText || "").trim();
    if (!txt) continue; // empty decorative element (e.g. a color swatch) has no text to overflow
    if (el.scrollWidth > el.clientWidth + 2 && el.children.length === 0) {
      overflowing.push(`${el.tagName.toLowerCase()}.${String(el.className || "").split(" ")[0] || "-"} ${el.scrollWidth}>${el.clientWidth}`);
    }
  }
  add("no-text-overflow", overflowing.length === 0, overflowing.join(" | ") || "none");

  // 4. images loaded
  const broken = [];
  for (const img of document.images) {
    if (img.complete && img.naturalWidth === 0) broken.push((img.currentSrc || img.src || "").slice(-48));
    if (broken.length >= 5) break;
  }
  add("images-loaded", broken.length === 0, broken.join(" | ") || "none");

  // 5. tap targets (touch only; inline text links are exempt per WCAG 2.5.8)
  if (!isTouch) {
    add("tap-targets-32", true, "skipped: desktop pointer, not a touch target");
  } else {
    const small = [];
    const interactive = document.querySelectorAll("button, a[href], input, select, textarea, [role=button]");
    for (const el of interactive) {
      if (small.length >= 5) break;
      const cs = getComputedStyle(el);
      if (cs.display === "none" || cs.visibility === "hidden") continue;
      if (el.tagName === "A" && cs.display === "inline") continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (r.width < 32 && r.height < 32) small.push(`${el.tagName.toLowerCase()} ${Math.round(r.width)}x${Math.round(r.height)}`);
    }
    add("tap-targets-32", small.length === 0, small.join(" | ") || "none");
  }

  // 6. fixed/absolute elements parked off-screen.
  //    - fixed: both axes matter
  //    - absolute: only horizontal overflow is a layout bug; below-the-fold is normal
  //    - skip elements clipped by an ancestor (overflow:hidden/clip)
  const clippedByAncestor = (el) => {
    let p = el.parentElement;
    while (p && p !== document.body) {
      const pcs = getComputedStyle(p);
      if (
        pcs.overflow === "hidden" || pcs.overflow === "clip" ||
        pcs.overflowX === "hidden" || pcs.overflowX === "clip"
      ) return true;
      p = p.parentElement;
    }
    return false;
  };
  const offscreen = [];
  for (const el of all) {
    if (offscreen.length >= 5) break;
    const cs = getComputedStyle(el);
    if (cs.position !== "fixed" && cs.position !== "absolute") continue;
    if (cs.display === "none" || cs.visibility === "hidden" || cs.opacity === "0") continue;
    if (cs.position === "absolute" && clippedByAncestor(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    const horizontalOff = r.right < -4 || r.left > vw + 4;
    const verticalOff = r.bottom < -4 || r.top > vh + 4;
    const off = cs.position === "fixed" ? (horizontalOff || verticalOff) : horizontalOff;
    if (off) {
      offscreen.push(`${el.tagName.toLowerCase()}.${String(el.className || "").split(" ")[0] || "-"} @${Math.round(r.left)},${Math.round(r.top)}`);
    }
  }
  add("no-offscreen-fixed", offscreen.length === 0, offscreen.join(" | ") || "none");

  // 7. console errors
  const errs = window.__EYE_ERRORS || [];
  add("no-console-errors", errs.length === 0, errs.slice(0, 3).join(" | ") || "0");

  const failed = checks.filter((c) => !c.ok);
  const verdict = failed.length === 0 ? "PASS" : failed.length <= 2 ? "FIX FIRST" : "BLOCK";
  const result = {
    version: "1.5",
    url: location.href,
    viewport: `${vw}x${vh}`,
    touch: isTouch,
    verdict,
    failed: failed.map((c) => c.id),
    checks,
  };
  window.__EYE_RESULT = result;
  try { console.log("[EYE-CHECK] " + JSON.stringify(result)); } catch (_) {}
  return result;
})();
