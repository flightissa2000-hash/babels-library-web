/* Sideways lists keep their place. Pages are redrawn now and then (a sync, a paper refreshing, the Broadcast Desk
   checking its sources), and a redrawn strip used to start again at the left. This remembers how far each sideways
   list was scrolled (by its kind and the heading above it) and puts a redrawn one back there. Shared by the phone
   (web/js/strips.js) and the computer (static/js/strips.js): keep the two copies the same. */
(() => {
  const pos = new Map();                 // key -> {x, at}
  const kinds = new Set();               // class names of the lists that have been scrolled sideways
  const seen = new WeakSet();            // lists already put back (or met before anything was remembered)
  const hold = new WeakMap();            // list -> until when its own scroll events are ours, not yours
  const FORGET = 20 * 60 * 1000;         // after 20 minutes away a list starts at the beginning again

  const sideways = (el) => el.scrollWidth > el.clientWidth + 2 && /auto|scroll/.test(getComputedStyle(el).overflowX);
  const kind = (el) => el.classList[0] || el.id || el.tagName;
  function heading(el) {
    for (let a = el.parentElement, i = 0; a && i < 5; a = a.parentElement, i++) {
      for (const h of a.querySelectorAll("h1,h2,h3,h4,header,.ct-h2")) if (!el.contains(h) && !h.contains(el)) return h.textContent.trim().slice(0, 80);
    }
    return "";
  }
  function key(el) {
    const k = kind(el), h = heading(el);
    const same = [...document.querySelectorAll("." + CSS.escape(k))].filter((x) => heading(x) === h);
    return `${k}|${h}|${Math.max(0, same.indexOf(el))}`;
  }

  document.addEventListener("scroll", (e) => {
    const el = e.target;
    if (!(el instanceof Element) || !el.scrollLeft && !pos.size) return;
    if ((hold.get(el) || 0) > performance.now()) return;
    if (!sideways(el)) return;
    kinds.add(kind(el)); seen.add(el);
    pos.set(key(el), { x: el.scrollLeft, at: Date.now() });
  }, true);

  function putBack(el, x) {
    hold.set(el, performance.now() + 700);
    const go = () => { if ((hold.get(el) || 0) > performance.now() && Math.abs(el.scrollLeft - x) > 2) el.scrollLeft = x; };
    go(); requestAnimationFrame(go); setTimeout(go, 150); setTimeout(go, 500);       // (again once pictures have sized it)
    const stop = () => hold.set(el, 0);                                                  // you touched it: it's yours
    el.addEventListener("pointerdown", stop, { once: true }); el.addEventListener("touchstart", stop, { once: true, passive: true }); el.addEventListener("wheel", stop, { once: true, passive: true });
  }

  let queued = false;
  function look() {
    queued = false;
    if (!pos.size) return;
    for (const k of kinds) for (const el of document.querySelectorAll("." + CSS.escape(k))) {
      if (seen.has(el)) continue;
      seen.add(el);
      const p = pos.get(key(el));
      if (p && p.x > 0 && Date.now() - p.at < FORGET) putBack(el, p.x);
    }
  }
  new MutationObserver(() => { if (!queued && pos.size) { queued = true; requestAnimationFrame(look); } })
    .observe(document.documentElement, { childList: true, subtree: true });
})();
