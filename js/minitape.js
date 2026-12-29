/* The small player (2026-12-29, the user's pick from the "Small audio player" mockups: B, on the right, under the tabs' stub). One for everything
   that's only sound: audiobooks and feed videos (listen.js) and music (jukebox.js) say what they have loaded (MiniTape.put) and where it has got to
   (MiniTape.tick); the one played last is shown. Put away it's a stub on the right edge, its bar how far through it is; pulled (or tapped) a cassette comes
   out with its keys, and the label opens the big player (tape.js). Moved up or down, it takes the tabs' stub with it. Over a web page the phone draws the stub (Comfort.java)
   and sends its touches here (Native.deckTouch). Reading has its own little record instead (jukebox.js). */
window.MiniTape = (() => {
  const R = document.documentElement, W = 300, TALL = 252, STUB = 96, GAP = 10, has = {}, el = document.createElement("div");
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), clock = (s) => { s = Math.max(0, Math.floor(s || 0)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(s % 60).padStart(2, "0"); };
  const ic = (d) => `<svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="currentColor">${d}</svg>`;
  const IC = { play: ic(`<path d="M7 4l13 8-13 8z"/>`), pause: ic(`<rect x="6" y="4" width="4.5" height="16" rx="1"/><rect x="13.5" y="4" width="4.5" height="16" rx="1"/>`), prev: ic(`<rect x="5" y="5" width="3" height="14"/><path d="M20 5v14L9 12z"/>`), next: ic(`<rect x="16" y="5" width="3" height="14"/><path d="M4 5v14l11-7z"/>`), eject: ic(`<path d="M12 5l8 9H4z"/><rect x="4" y="17" width="16" height="3"/>`) };
  const reel = (x) => `<circle cx="${x}" cy="24" r="16" class="mtp-tape"/><g class="mtp-turn" style="transform-origin:${x}px 24px"><circle cx="${x}" cy="24" r="9" fill="#fff"/><path d="M${x} 15v6M${x - 7.8} 28.5l5.2-3M${x + 7.8} 28.5l-5.2-3" stroke="#15172c" stroke-width="3" fill="none"/></g>`;
  el.id = "miniTape"; el.className = "mtp"; el.hidden = true;
  el.innerHTML = `<button class="mtp-stub" data-dk="stub"><span><i class="mtp-hub"></i><i class="mtp-bar"><u></u></i></span></button>
    <section class="mtp-box" aria-label="Playing"><button class="mtp-label" data-dk="full" aria-label="Open the player"><b></b><span><em></em><strong></strong></span><i><svg aria-hidden="true" viewBox="0 0 120 48"><rect width="120" height="48" rx="24" fill="#15172c"/>${reel(27)}${reel(93)}</svg></i></button>
    <div class="mtp-keys"><button data-dk="stop" aria-label="Stop and put it away">${IC.eject}</button><button data-dk="back"></button><button data-dk="toggle"></button><button data-dk="fwd"></button></div></section>`;
  document.body.append(el);
  const $e = (q) => el.querySelector(q), tape = el.querySelectorAll(".mtp-tape"), txt = (n, v) => { if (n.textContent !== v) n.textContent = v; };
  let who = null, last = null, t = 0, spot = null, was = "";

  /* ---- what's in it. o: {title, by, hue (what the big player's colour comes from), playing, song, do: {toggle, back, fwd, stop, full}}; null: nothing loaded */
  function put(k, o) { if (o && (o.playing && !(has[k] && has[k].playing) || !last)) last = k; if (o) has[k] = { at: 0, part: 0, ...has[k], ...o }; else delete has[k]; paint(); }
  function tick(k, at, part) { const o = has[k]; if (!o) return; o.at = at; o.part = clamp(part || 0, 0, 1); if (k === who) time(); }
  function paint() {
    who = has[last] ? last : Object.keys(has)[0] || null;
    const o = has[who];
    if (!o && t) set(0);
    el.hidden = !o;
    if (o) {
      const [c, a] = Tape.look(o.hue); el.style.setProperty("--tc", c); el.style.setProperty("--ta", a); el.classList.toggle("on", !!o.playing);
      txt($e(".mtp-label b"), o.title); txt($e(".mtp-label em"), o.by || ""); $e(".mtp-stub").setAttribute("aria-label", `${o.playing ? "Playing" : "Paused"}: ${o.title}`);
      const key = (d, h, say) => { const b = $e(`[data-dk=${d}]`); if (b.dataset.h !== say) { b.dataset.h = say; b.innerHTML = h; b.setAttribute("aria-label", say); } };
      key("back", o.song ? IC.prev : "−15", o.song ? "Previous song" : "Back 15 seconds"); key("toggle", o.playing ? IC.pause : IC.play, o.playing ? "Pause" : "Play"); key("fwd", o.song ? IC.next : "+30", o.song ? "Next song" : "Forward 30 seconds");
      time();
    }
    place();
  }
  function time() {
    const o = has[who], n = Math.round(o.part * 100), at = clock(S.eink ? Math.floor(o.at / 15) * 15 : o.at);       // (an e-reader's screen: not redrawn each second)
    if (t) txt($e(".mtp-label strong"), at);
    if (time.n === n) return; time.n = n;
    el.style.setProperty("--dk-p", n + "%"); tape[0].setAttribute("r", (21 - n / 10).toFixed(1)); tape[1].setAttribute("r", (11 + n / 10).toFixed(1)); tell();
  }

  /* ---- where: under the tabs' stub (over it when that's down at the bottom), the cassette around the stub's height */
  const foot = () => (WEB ? 34 : 6), pair = () => 60 + GAP + STUB;
  function place() {
    const h = innerHeight, mid = (S.nubY || .5) * h, under = mid + pair() + foot() <= h, y = under ? mid + 60 + GAP : mid - pair(), cut = parseFloat(getComputedStyle(R).getPropertyValue("--cut")) || 0;
    const top = clamp(y - 70, cut + 8, Math.max(cut + 8, h - TALL - foot() - 4)); spot = has[who] ? { y, h: STUB } : null;
    el.style.setProperty("--dk-top", Math.round(top) + "px"); el.style.setProperty("--dk-y", Math.round(y - top) + "px");
    R.classList.toggle("mtp-low", !!spot && y + STUB > h - 110);       // (level with a page's corner buttons: they make room)
    tell();
  }
  // the phone hears of it (its own stub, over web pages; and that a swipe in from there is ours): with the tabs' edges
  function tell() { if (!window.Pull) return; const s = JSON.stringify(native()); if (s !== was) { was = s; Pull.edges(); } }
  const native = () => { const o = has[who]; if (!o || !spot || t || Reader.open) return null; return { y: spot.y / innerHeight, h: STUB / innerHeight, bg: el.style.getPropertyValue("--tc"), trim: el.style.getPropertyValue("--ta"), part: Math.round(o.part * 100) / 100, on: !!o.playing && !S.eink }; };

  /* ---- out and away (0 to 1); live: under the finger */
  function set(n, live) {
    const o = t; t = n;
    el.classList.toggle("live", !!live); el.classList.toggle("out", t > 0); el.classList.toggle("full", t === 1 && !live); el.style.setProperty("--dk", t.toFixed(3));
    if (!!o !== !!t) { R.classList.toggle("mtp-over", !!t); if (t) time(); if (window.Pull) Pull.guest(!!t); tell(); }
  }
  const open = () => { if (has[who]) set(1); }, shut = () => { if (t) set(0); };

  let f = null, pid = null, moved = 0;
  function start(x, y) { f = { x, y, from: t, mode: null, nubY: S.nubY || .5 }; moved = 0; }
  function move(x, y) {
    if (!f) return;
    const dx = x - f.x, dy = y - f.y;
    if (!f.mode) { if (Math.hypot(dx, dy) < 8) return; f.mode = Math.abs(dx) >= Math.abs(dy) ? "pull" : f.from ? "none" : "slide"; moved = 1; }
    if (f.mode === "slide") { S.nubY = clamp(f.nubY + dy / innerHeight, .1, .9); placeNub(); if (!f.raf) f.raf = requestAnimationFrame(() => { if (f) f.raf = 0; placeBrowser(); }); }
    if (f.mode === "pull") { f.at = clamp(f.from - dx / W, 0, 1); set(Math.max(f.at, .001), true); }
  }
  function end(stopped) {
    const g = f; f = null;
    if (!g) return;
    if (!g.mode) { if (!stopped && g.native) open(); return; }
    if (g.mode === "slide") return saveState();
    if (g.mode === "pull") set((g.from ? g.at > .75 : g.at > .25) ? 1 : 0);
  }
  document.addEventListener("pointerdown", (e) => {
    if (pid !== null || e.button > 0) return;
    if (!el.contains(e.target)) { shut(); return; }       // (a touch anywhere else puts it away, and still does what it does)
    pid = e.pointerId; start(e.clientX, e.clientY);
  }, true);
  document.addEventListener("pointermove", (e) => { if (e.pointerId === pid) move(e.clientX, e.clientY); }, true);
  for (const k of ["pointerup", "pointercancel"]) document.addEventListener(k, (e) => { if (e.pointerId !== pid) return; pid = null; end(k === "pointercancel"); setTimeout(() => { moved = 0; }, 60); }, true);
  window.Native.deckTouch = (k, x, y) => { x *= innerWidth; y *= innerHeight; if (k === 0) { start(x, y); f.native = true; } else if (k === 1) move(x, y); else end(k === 3); };
  el.addEventListener("click", (e) => {
    const b = e.target.closest("[data-dk]"), o = has[who];
    if (moved) { moved = 0; return; }
    if (!b || !o) return;
    const k = b.dataset.dk;
    if (k === "stub") return t > .5 ? shut() : open();
    if (k === "full") { shut(); return o.do.full(); }
    if (k !== "stop") return o.do[k]();
    const back = o.do.stop(); shut(); stopped(back);
  });
  /* ejected: your place is kept, and for a moment it can come back (back: what puts it back as it was) */
  function stopped(back) {
    document.querySelector("#mtpBack")?.remove();
    const n = document.createElement("div"); n.id = "mtpBack"; n.className = "ab-undo mtp-back"; n.innerHTML = `<span>Stopped, your place is kept.</span><button class="btn sm">Bring it back</button>`;
    n.querySelector("button").onclick = () => { n.remove(); back(); };
    document.body.append(n); setTimeout(() => n.remove(), 6000);
  }

  const back0 = window.Native.onBack;
  window.Native.onBack = () => { if (t) { shut(); return true; } return back0 ? back0() : false; };
  addEventListener("resize", () => { shut(); place(); });
  setTimeout(() => { for (const p of [typeof Jukebox !== "undefined" && Jukebox, typeof Listen !== "undefined" && Listen]) if (p && p.paint) p.paint(); }, 0);
  return { put, tick, place, open, shut, native, spot: () => (t ? null : spot), out: () => t > 0, state: () => ({ who, last, t, ...(has[who] || {}) }) };
})();
