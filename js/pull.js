/* The app's tabs, put away until pulled (2026-12-28, the user's pick from the "Tabs and apps" mockups: A's stub and index cards, with B's
   fan for the phone's apps). A stub on the right edge (#navNub) is all that shows: pull it and the cards follow the finger; keep the finger down
   and slide to a card, or let go and tap one. While the cards are out a round button in the bottom left corner (#appsBtn) fans out your apps:
   hold it, slide to one, let go (or tap, then tap). Only for "Pull-out tabs" (html[data-nav=folders]); a big screen (DeX) keeps its bar on top.
   The Browser's page and the Mail widgets are drawn by the phone over this page: Comfort.java draws the stub there and sends its touches here
   (Native.nubTouch), and hands over a picture of what's under it (Native.still) that stands in while the cards are out. */
window.Pull = (() => {
  const R = document.documentElement, W = 178, nub = $("#navNub"), bar = $("#tabs"), scrim = $("#navScrim"), btn = $("#appsBtn"), fan = $("#appsFan"), still = $("#pullStill");
  const act = (o) => { if (A && !WEB && A.browserDo) A.browserDo(JSON.stringify(o)); };
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  let t = 0, apps = false, hot = null, cover = false, ask = 0, visit = false;       // (visit: the small player is out, minitape.js: it needs the room over a web page too)
  const on = () => R.dataset.nav === "folders" && !R.classList.contains("dex");
  const out = () => t > 0 || apps, need = () => out() || visit;
  function guest(on) { if (visit === on) return; visit = on; if (on) under(); else if (!out()) uncover(); }

  /* ---- what the phone draws by itself (a web page, the mail widgets) goes while the cards are out; its picture stays */
  const natives = () => A && !WEB && ((S.tab === "browser" && A.browserShow && window.BrowserTab && BrowserTab.onPage()) || (S.tab === "mail" && !!window.MailTab && !!$("#mlDock")));
  function under() {
    if (cover || ask || !natives()) return;
    const n = ++under.n; ask = n; act({ do: "still" });
    setTimeout(() => { if (ask === n) covered(); }, 350);       // (no picture came: they go anyway)
  }
  under.n = 0;
  function covered() { ask = 0; if (!need()) return; cover = true; placeBrowser(); }
  window.Native.still = (src) => { if (!ask || !src) return; const n = ask; still.onload = () => { if (ask !== n) return; if (need()) still.hidden = false; covered(); }; still.src = src; };
  function uncover() {
    ask = 0;
    if (!cover) return;
    cover = false; placeBrowser();
    setTimeout(() => { if (!cover) { still.hidden = true; still.removeAttribute("src"); } }, 160);
  }

  /* ---- how far out they are (0 to 1); live: under the finger, so nothing eases */
  function set(n, live) {
    const was = out(); t = n;
    R.classList.toggle("pull-live", !!live); R.classList.toggle("tabs-out", t > 0); R.classList.toggle("fan-out", apps);
    R.style.setProperty("--pull", t.toFixed(3));
    btn.hidden = !(out() && has());
    if (out() && !was) { under(); edges(); }
    if (!out()) { heat(null); if (!visit) uncover(); if (was) edges(); }
  }
  function heat(el) { if (el === hot) return; if (hot) hot.classList.remove("hot"); hot = el; if (el) { el.classList.add("hot"); if (navigator.vibrate) navigator.vibrate(5); } }
  const open = () => { shutFan(); set(1); };
  const shut = () => { if (!out()) return; shutFan(); set(0); };

  /* ---- your apps, fanned out from the corner */
  const has = () => !!(window.AddOns && AddOns.fan && AddOns.fan().length);
  function shutFan() { apps = false; heat(null); fan.hidden = true; fan.innerHTML = ""; R.classList.remove("fan-out"); }
  function openFan(live) {
    if (apps) return;
    const l = AddOns.fan(), w = innerWidth, h = innerHeight, b = btn.getBoundingClientRect(), cx = b.left + b.width / 2, cy = b.top + b.height / 2, all = [];
    // rings of five, three (nearest the thumb), then seven more further out where there's room
    const far = Math.min(330, w - cx - 36, cy - 60), k = Math.min(1, (cy - 60) / 250), rings = l.length > 8 && far > 290 ? [[far * .715, 5, 91, 21.5], [far * .43, 3, 94, 38], [far, 7, 91, 14.4]] : [[250 * k, 5, 91, 20.5], [140 * k, 3, 94, 38]];
    for (const [r, n, a0, st] of rings) for (let i = 0; i < n; i++) all.push([r, (a0 + i * st) * Math.PI / 180]);
    fan.classList.toggle("many", rings.length > 2);
    const last = l.slice(-1), use = l.length > all.length ? [...l.slice(0, all.length - 1), ...last] : l;       // (more than fit: All apps, always there, has the rest)
    apps = true;
    const top = Math.max(...use.map((_, i) => all[i][0]));
    fan.innerHTML = `<i class="pf-disc" style="left:${cx - top - 78}px;top:${cy - top - 78}px;width:${2 * top + 156}px;height:${2 * top + 156}px"></i>`
      + use.map((x, i) => { const [r, a] = all[i]; return `<span class="pf-app" style="left:${(cx - r * Math.cos(a)).toFixed(1)}px;top:${(cy - r * Math.sin(a) - 8).toFixed(1)}px">${x}</span>`; }).join("");
    fan.hidden = false; set(t, live);
  }
  const nearest = (x, y) => { let q = null, m = 46; for (const e of fan.querySelectorAll(".pf-app")) { const z = Math.hypot(parseFloat(e.style.left) - x, parseFloat(e.style.top) + 8 - y); if (z < m) { m = z; q = e; } } return q; };

  /* ---- the finger: one at a time, on the stub, the cards, the page behind them, or the apps button */
  let f = null, moved = 0;
  const card = (y) => { const l = [...bar.querySelectorAll("[data-tab]:not([hidden])")]; let q = null, m = 1e9; for (const e of l) { const r = e.getBoundingClientRect(), z = Math.abs((r.top + r.bottom) / 2 - y); if (z < m) { m = z; q = e; } } return q; };
  function start(who, x, y) { f = { who, x, y, from: t, mode: null, nubY: S.nubY || 0.5, slid: false }; moved = 0; }
  function move(x, y) {
    if (!f) return;
    const dx = x - f.x, dy = y - f.y;
    if (!f.mode) {
      if (Math.hypot(dx, dy) < 8) return;
      const flat = Math.abs(dx) >= Math.abs(dy);
      f.mode = f.who === "apps" ? "fan" : flat ? "pull" : f.who === "nub" && !f.from ? "slide" : f.who === "nub" ? "pull" : "none";
      moved = 1;
      if (f.mode === "fan") openFan(true);
    }
    if (f.mode === "slide") { S.nubY = clamp(f.nubY + dy / innerHeight, .1, .9); placeNub(); if (natives() && !f.raf) f.raf = requestAnimationFrame(() => { if (f) f.raf = 0; placeBrowser(); }); return; }
    if (f.mode === "pull") {
      let n = clamp(f.from - dx / W, 0, 1); if (n > .85 && !f.from) n = 1;       // (nearly out is out: no name half off the edge)
      set(Math.max(n, .001), true);
      f.at = n;
      if (f.who === "nub") { if (n > .55 && Math.abs(dy) > 26) f.slid = true; heat(f.slid && n > .55 ? card(y) : null); }
    }
    if (f.mode === "fan") { f.p = [x, y]; heat(nearest(x, y)); }
  }
  function end(stopped) {
    const g = f; f = null;
    if (!g) return;
    if (!g.mode) { if (!stopped && g.native) tap(g.who); return; }
    if (g.mode === "slide") return saveState();
    if (g.mode === "none") return;
    const el = stopped ? null : hot; heat(null);
    if (g.mode === "fan") { const b = el && el.querySelector("button"); if (b) { b.click(); return shut(); } return open(); }       // (let go on nothing: back to the cards)
    if (el) return setTab(el.dataset.tab);
    set((g.from ? g.at > .75 : g.at > .3) ? 1 : 0);
  }
  function tap(who) { if (who === "nub") return t > .5 ? shut() : open(); if (who === "apps") return apps ? open() : openFan(); }
  const at = (e) => (e.target.closest ? (e.target.closest("#navNub") ? "nub" : e.target.closest("#appsBtn") ? "apps" : out() && e.target.closest("#tabs") ? "cards" : out() && e.target.closest("#navScrim") ? "page" : null) : null);
  let pid = null;
  document.addEventListener("pointerdown", (e) => { if (!on() || pid !== null || e.button > 0) return; const w = at(e); if (!w) return; pid = e.pointerId; start(w, e.clientX, e.clientY); }, true);
  document.addEventListener("pointermove", (e) => { if (e.pointerId === pid) move(e.clientX, e.clientY); }, true);
  for (const k of ["pointerup", "pointercancel"]) document.addEventListener(k, (e) => { if (e.pointerId !== pid) return; pid = null; end(k === "pointercancel"); setTimeout(() => { moved = 0; }, 60); }, true);
  // (a pull isn't a tap on what the finger was on)
  document.addEventListener("click", (e) => {
    if (!on() || !e.isTrusted && !e.target.closest?.("#navNub,#appsBtn,#navScrim")) return;
    const w = at(e);
    if (moved && e.target.closest("#navNub,#appsBtn,#tabs,#navScrim")) { moved = 0; e.stopImmediatePropagation(); e.preventDefault(); return; }
    if (w === "nub" || w === "apps") { e.stopImmediatePropagation(); return tap(w); }
    if (w === "page") { e.stopImmediatePropagation(); return shut(); }
    if (apps && e.target.closest("#appsFan button")) setTimeout(shut, 0);
    else if (apps && e.target.closest("#appsFan")) shut();
  }, true);
  // the phone's own stub, over a web page or the mail: 0 down, 1 moved, 2 up, 3 taken away; places as parts of the screen
  window.Native.nubTouch = (k, x, y) => { if (!on()) return; x *= innerWidth; y *= innerHeight; if (k === 0) { start("nub", x, y); f.native = true; } else if (k === 1) move(x, y); else end(k === 3); };

  /* ---- the stub wears the open tab's colour and picture; the phone is told, and which spots on the edge are ours, not its Back swipe */
  function dress() {
    if (!on()) return;
    const c = bar.querySelector("[data-tab].on"), cs = getComputedStyle(c || R), v = c ? cs.getPropertyValue("--tabc").trim() : getComputedStyle(R).getPropertyValue("--accent").trim();
    nub.style.setProperty("--tabc", v); edges();
  }
  function edges() {
    if (!A || WEB || !A.browserDo) return;
    const y = S.nubY || 0.5, w = innerWidth, h = innerHeight, l = !on() ? [] : apps || t ? [[0, h - 90, 90, 90], [w - 60, h * y - 60, 60, 120]] : [[w - 44, h * y - 54, 44, 108]], cs = getComputedStyle(nub), d = window.MiniTape && !out() ? MiniTape.native() : null;
    if (d) l.push([w - 44, d.y * h + 2, 44, d.h * h - 4]);       // (Android gives an edge 200 in all: 108 and 92)
    const s = JSON.stringify({ do: "edge", rects: l.map(([a, b, c, d]) => [a / w, b / h, c / w, d / h]), bg: hex(cs.backgroundColor), ink: hex(cs.color), deck: d, paper: S.eink || R.dataset.theme === "press" || R.dataset.theme === "eink" });
    if (s !== edges.last) { edges.last = s; A.browserDo(s); }
  }
  const hex = (c) => { const m = String(c).match(/[\d.]+/g); if (!m) return "#ffffff"; const k = /^color\(/.test(c) ? 255 : 1; return "#" + m.slice(0, 3).map((x) => Math.round(clamp(Number(x) * k, 0, 255)).toString(16).padStart(2, "0")).join(""); };

  const back0 = window.Native.onBack;
  window.Native.onBack = () => { if (apps && !document.querySelector("#aoMenuOver")) { open(); return true; } if (t && !apps) { shut(); return true; } return back0 ? back0() : false; };
  addEventListener("resize", () => { if (out()) shut(); edges(); });
  setTimeout(dress, 0);
  return { on, out, open, shut, dress, edges, guest, covers: () => cover, state: () => ({ t, apps, cover, hot: hot && (hot.dataset.tab || hot.innerText) }) };
})();
