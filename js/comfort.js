/* 25 Dec 2026: the things that make the phone easier to live with. Keep the next ones ready, picking
   several things in the Library, holding a cover, text size, your own tabs, tips, and the small floating video window. */

/* ---------------------------------------------------------------- keep the next few of a show or series on the phone.
   Off until it's switched on for one; looked at after every sync. S.keep: key -> how many */
window.Keep = (() => {
  const key = (it) => (it && inSeries(it) && it.kind !== "music" ? `${it.kind === "tv" ? "tv" : it.kind === "movie" ? "movie" : "book"}|${seriesKey(it.series)}` : "");
  const done = (x) => !!x.watched || pct(x) >= 98;
  const all = (k) => Object.values(S.items).filter((x) => x.has_file && !isCopy(x) && key(x) === k).sort(seriesOrder);
  const skips = () => (S.keepSkip ||= []);
  function next(k, n) {
    const l = all(k), last = l.reduce((a, b) => ((b.opened_at || 0) > (a ? a.opened_at || 0 : 0) ? b : a), null);
    return l.slice(last ? l.indexOf(last) : 0).filter((x) => !done(x)).slice(0, n);
  }
  function html(it) {
    const k = key(it), l = k && it.has_file ? all(k) : [], n = (S.keep || {})[k] || 0;
    if (l.length < 2 || Eink.no(l[0])) return "";      // (an e-reader fetches no videos by itself)
    return `<button class="ip-row keep-row" data-keep-ask="${esc(k)}"><span>Keep the next ones here</span><b>${n ? `Next ${n}` : "Off"}${Pages.I.down}</b></button>`;
  }
  function set(k, n) {
    S.keep = { ...(S.keep || {}) };
    if (n) S.keep[k] = n; else delete S.keep[k];
    saveState();
    const el = document.querySelector(".keep-row"), it = all(k)[0];
    if (el && it) el.outerHTML = html(it);
    if (n) { toast(`The next ${n === 1 ? "one is" : n + " are"} kept on the ${WEB ? "device" : "phone"}, whenever your computer can be reached`); run(); }
  }
  let busy = false, again = false;
  async function run() {
    if (!A || !S.conn.token) return;
    if (busy) { again = true; return; }
    busy = true;
    try {
      const clear = [], asked = load("keepasked.json", []);
      for (const [k, n] of Object.entries(S.keep || {})) {
        for (const x of next(k, n)) if (!Eink.no(x) && !hereAny(x) && !S.downloads[x.id] && !Later.q()[x.id] && !skips().includes(x.id)) await getFile(x, true);
        clear.push(...all(k).filter((x) => onPhone(x) && done(x) && !asked.includes(x.id) && !(Reader.open && Reader.current() === x.id)));
      }
      if (clear.length) ask(clear, asked);
    } finally { busy = false; }
    if (again) { again = false; return run(); }
  }
  async function ask(l, asked) {           // (asked once for each, and never over something you're doing)
    if (Reader.open || document.hidden || !["home", "library"].includes(S.tab) || document.querySelector(".keep-ask") || !$("#sheet").hidden || (window.Pick && Pick.on)) return;
    const size = l.reduce((s, x) => s + (S.files[fileName(x)] || 0), 0), names = [...new Set(l.map((x) => x.series))];
    store("keepasked.json", [...asked, ...l.map((x) => x.id)].slice(-2000));
    const a = await askKeep(`Finished with ${l.length === 1 ? `“${l[0].title}”` : `${l.length} from ${names.length === 1 ? names[0] : names.length + " series"}`}`,
      `Take ${l.length === 1 ? "it" : "them"} off the ${WEB ? "device" : "phone"} to make room (${fmtSize(size)})? ${l.length === 1 ? "It stays" : "They stay"} on the computer.`, [[`Take ${l.length === 1 ? "it" : "them"} off`, true, "primary"], ["Keep here", null]]);
    if (a) { Gone.take(l); if (["home", "library"].includes(S.tab)) render(); }
  }
  return { html, run, set, next, key,
    // taken off by hand: it isn't fetched again by itself
    skip(it) { if ((S.keep || {})[key(it)] && !done(it) && !skips().includes(it.id)) { S.keepSkip = [...skips(), it.id].slice(-500); saveState(); } },
    unskip(it) { if (skips().includes(it.id)) { S.keepSkip = skips().filter((x) => x !== it.id); saveState(); } } };
})();

/* ---------------------------------------------------------------- hold a cover for the things you do most; Select picks several */
window.Pick = (() => {
  const sel = new Set();
  let on = false, bar = null, held = false;
  const idsOf = (el) => { const id = el.dataset.item || el.dataset.laySeries, st = (el.dataset.laySeries || el.dataset.stack) && Deck.stacks[id]; return st ? st.ids : [Number(id)]; };
  const cards = () => document.querySelectorAll("#view [data-item], #view [data-lay-series]");
  const list = () => [...sel].map((i) => S.items[i]).filter(Boolean);
  function paint() {
    if (!on && !paint.was) return;
    paint.was = on;
    cards().forEach((c) => { const l = on ? idsOf(c) : [], n = l.filter((i) => sel.has(i)).length; c.classList.toggle("picked", n > 0); c.classList.toggle("some", n > 0 && n < l.length); });
    document.documentElement.classList.toggle("picking", on);
    if (!on) { if (bar) bar.remove(); bar = null; return; }
    if (!bar) { bar = document.createElement("div"); bar.className = "pick-bar"; bar.setAttribute("role", "toolbar"); document.body.append(bar); }
    const l = list(), d = l.length ? "" : "disabled", here = l.some(hereAny), away = l.some((x) => x.has_file && !hereAny(x));
    bar.innerHTML = `<div class="pick-top"><b>${l.length} selected</b><button class="btn sm" data-pk="x">Done</button></div>
      <div class="pick-acts"><button class="btn sm" data-pk="get" ${away ? "" : "disabled"}>⬇ Get</button><button class="btn sm" data-pk="coll" ${S.conn.token ? d : "disabled"}>🗂 Collection</button><button class="btn sm" data-pk="fin" ${d}>✓ Finished</button><button class="btn sm" data-pk="fav" ${d}>★ Favourite</button><button class="btn sm danger" data-pk="off" ${here ? "" : "disabled"}>Take off the ${WEB ? "device" : "phone"}</button></div>`;
  }
  function start(ids = []) { on = true; sel.clear(); ids.forEach((i) => sel.add(i)); paint(); }
  function stop() { on = false; sel.clear(); paint(); }
  function toggle(ids) { const all = ids.every((i) => sel.has(i)); ids.forEach((i) => (all ? sel.delete(i) : sel.add(i))); paint(); }
  function collect(l) {
    const w = handyCard("cl", `<h3>Put ${l.length} in a collection</h3><div class="im-list">${S.colls.map((c) => `<button class="btn" data-c="${c.id}">${esc(c.name)}</button>`).join("")}</div>
      <form class="cl-new"><input name="n" maxlength="80" placeholder="New collection" aria-label="New collection's name" autocomplete="off"><button class="btn">Add</button></form><div class="ka-row"><button class="btn" data-x>Cancel</button></div>`);
    w.addEventListener("click", async (e) => {
      const b = e.target.closest("[data-c]"); if (!b) return;
      const c = S.colls.find((x) => String(x.id) === b.dataset.c), add = l.filter((x) => !(x.collections || []).map(String).includes(String(c.id))).map((x) => x.id);
      w.close();
      try { if (add.length) await Colls.send(`/${c.id}/items`, { items: add, remove: false }); } catch (err) { return Colls.failed(err); }
      stop(); toast(`Added to ${c.name}`, add.length ? () => Colls.send(`/${c.id}/items`, { items: add, remove: true }).then(render).catch(Colls.failed) : null); render();
    });
    w.addEventListener("submit", async (e) => {
      e.preventDefault(); const n = e.target.n.value.trim(); if (!n) return;
      try { await Colls.send("", { name: n, items: l.map((x) => x.id) }); } catch (err) { return Colls.failed(err); }
      w.close(); stop(); toast(`Added to ${n}`); render();
    });
  }
  function finishOne(it) {
    if (it.kind === "tv") return Pages.tick(it, true).undo;         // (and the ones before it)
    if (Prof.isMain() && it.kind !== "music") return markStatus(it, "finished");
    const vid = isVideo(it), was = { progress: it.progress || 0, ...(vid ? { watched: it.watched ? 1 : 0, watched_at: it.watched_at || null } : {}) };
    change(it.id, vid ? { progress: 1, watched: 1, watched_at: now() } : { progress: 1 });
    return () => change(it.id, was);
  }
  function finish(l) {
    const undo = l.map(finishOne);
    stop(); render(); toast(`Marked ${l.length === 1 ? "" : l.length + " "}finished`, () => { undo.reverse().forEach((f) => f()); render(); });
  }
  function favs(l) {
    const add = l.filter((x) => !x.favorite), to = add.length ? 1 : 0, ch = add.length ? add : l;
    ch.forEach((x) => change(x.id, { favorite: to })); stop(); render();
    toast(to ? `${ch.length} added to favourites` : `${ch.length} taken off favourites`, () => { ch.forEach((x) => change(x.id, { favorite: to ? 0 : 1 })); render(); });
  }
  const ACT = { x: stop, coll: collect, fin: finish, fav: favs,
    get(l) { const g = l.filter((x) => x.has_file && !hereAny(x) && !S.downloads[x.id]); stop(); getFiles(g).then(render); },
    off(l) { const g = l.flatMap((x) => [x, copyOf(x)]).filter((x) => x && onPhone(x)); stop(); Gone.take(g); render(); } };
  /* My list, from a held cover: a show goes on it as the season you're up to */
  const mine = (l) => (l[0].kind === "tv" ? Pages.nextOf([...l].sort(seriesOrder)) || l[0] : l[0]);
  function put(it, k) {
    const r = Journal.rowOf(it), was = r ? { status: r.status || "", finished: r.finished || null } : { status: "", finished: null }, off = r && Journal.statusOf(r) === k;
    Journal.setFields(Journal.forItem(it), { status: off ? "" : k, ...(was.finished ? { finished: null } : {}) });
    render(); toast(off ? "Taken off My list" : `On My list: ${{ reading: "Now", next: "Up next", hold: "On hold" }[k]}`, () => { Journal.setFields(Journal.forItem(it), was); render(); });
  }
  /* the little window for one cover (or a whole series) */
  function quick(ids) {
    const l = ids.map((i) => S.items[i]).filter(Boolean), it = l[0], one = l.length === 1; if (!it) return;
    const here = one && hereAny(it), fin = one && (it.watched || pct(it) >= 98);
    const w = handyCard("im", `<h3>${esc(one ? it.title || "Untitled" : `${it.series} (${l.length})`)}</h3><div class="im-list">
      ${here ? `<button class="btn primary" data-q="open">▶ ${verb(it)}</button>` : l.some((x) => x.has_file && !hereAny(x)) ? `<button class="btn primary" data-q="get">⬇ Get ${one ? "from computer" : "the ones that aren't here"}</button>` : ""}
      ${fin ? "" : `<button class="btn" data-q="fin">✓ Mark ${one ? "" : "all "}${isVideo(it) ? "watched" : "finished"}</button>`}
      ${Prof.isMain() && it.kind !== "music" && (one || it.kind === "tv") ? `<div class="pk-ml" role="group" aria-label="Put it on My list"><b>Put it on My list</b>${[["reading", "Now"], ["next", "Up next"], ["hold", "On hold"]].map(([k, n]) => { const r = Journal.rowOf(mine(l)), on = r && Journal.statusOf(r) === k; return `<button class="btn ${on ? "primary" : ""}" data-q="ml" data-ml-to="${k}" aria-pressed="${!!on}">${n}</button>`; }).join("")}</div>` : ""}
      <button class="btn" data-q="fav">${l.every((x) => x.favorite) ? "★ Take off favourites" : "☆ Favourite"}</button>
      ${S.conn.token ? `<button class="btn" data-q="coll">🗂 Collection…</button>` : ""}
      ${l.some(hereAny) ? `<button class="btn danger" data-q="off">Take ${one ? "it" : "them"} off the ${WEB ? "device" : "phone"}</button>` : ""}
      ${S.tab === "library" ? `<button class="btn" data-q="sel">☑ Select more…</button>` : ""}
      <button class="btn" data-x>Close</button></div>`);
    w.addEventListener("click", (e) => {
      const q = e.target.closest("[data-q]")?.dataset.q; if (!q) return;
      w.close();
      if (q === "ml") return put(mine(l), e.target.closest("[data-ml-to]").dataset.mlTo);
      if (q === "open") return readHere(it);
      if (q === "sel") return start(ids);
      if (q === "coll" && one) return Colls.open(it);
      if (q === "get" && one) return getFiles([it]).then(render);
      ACT[q](l);
    });
  }
  let timer = 0, x0 = 0, y0 = 0;
  const off = () => { clearTimeout(timer); timer = 0; };
  document.addEventListener("pointerdown", (e) => {
    held = false; off();
    const c = e.target.closest?.("[data-item], [data-lay-series]");
    if (!c || on || !e.isPrimary || !c.closest("#view, #sheet") || c.closest(".ip-art, .jx, .keep-ask") || (c.classList.contains("pc") && !c.classList.contains("front"))) return;
    const it = S.items[c.dataset.item || c.dataset.laySeries]; if (!it || it.kind === "music" || it.kind === "broadcast") return;
    x0 = e.clientX; y0 = e.clientY;
    timer = setTimeout(() => { timer = 0; held = true; if (navigator.vibrate) navigator.vibrate(15); quick(idsOf(c)); }, 520);
  }, true);
  document.addEventListener("pointermove", (e) => { if (timer && Math.hypot(e.clientX - x0, e.clientY - y0) > 10) off(); }, true);
  for (const k of ["pointerup", "pointercancel"]) document.addEventListener(k, off, true);
  document.addEventListener("scroll", off, true);
  document.addEventListener("contextmenu", (e) => { if (e.target.closest?.("[data-item], [data-lay-series]")) e.preventDefault(); });
  // (window, before everything else's: the tap that ends a hold opens nothing; while picking, a tap picks)
  window.addEventListener("click", (e) => {
    if (held) { held = false; if (e.isTrusted) { e.preventDefault(); e.stopImmediatePropagation(); return; } }
    if (!on) return;
    const p = e.target.closest?.("[data-pk]"); if (p) { e.stopImmediatePropagation(); return ACT[p.dataset.pk](list()); }
    const c = e.target.closest?.("#view [data-item], #view [data-lay-series]");
    if (c && !(c.classList.contains("pc") && !c.classList.contains("front"))) { e.preventDefault(); e.stopImmediatePropagation(); toggle(idsOf(c)); }
  }, true);
  const tab0 = setTab; setTab = (t) => { if (on) stop(); return tab0(t); };
  const back0 = Native.onBack; Native.onBack = () => { if (on && !document.querySelector(".keep-ask")) { stop(); return true; } return back0 ? back0() : false; };
  return { paint, start, stop, quick, get on() { return on; }, get sel() { return [...sel]; } };
})();

{ // Back closes a question that's open (as a tap beside it does), never what's under it
  const back0 = Native.onBack;
  Native.onBack = () => { const w = [...document.querySelectorAll(".keep-ask")].pop(); if (w && !w.classList.contains("handy")) { w.click(); return true; } return back0 ? back0() : false; };
}

/* ---------------------------------------------------------------- Settings → Look: text size and your own tabs; the Tips page */
window.Comfort = (() => {
  const size = () => Math.max(85, Math.min(150, Number(S.textSize) || 100));
  function applySize() { document.documentElement.style.fontSize = size() === 100 ? "" : size() + "%"; }
  const bar = $("#tabs"), first = [...bar.querySelectorAll("[data-tab]")].map((b) => b.dataset.tab);
  const order = () => { const o = ((S.tabSet || {}).order || []).map((k) => (k === "settings" ? "work" : k)).filter((k) => first.includes(k)); return [...o, ...first.filter((k) => !o.includes(k))]; };
  const hidden = () => ((S.tabSet || {}).hide || []).filter((k) => k !== "home");
  function applyTabs() {
    const end = $("#navHide"), h = hidden();
    order().forEach((k, i) => { const b = bar.querySelector(`[data-tab="${k}"]`); b.style.setProperty("--k", i); b.hidden = h.includes(k); bar.insertBefore(b, end); });
  }
  const label = (k) => { const b = bar.querySelector(`[data-tab="${k}"]`); return [b.querySelector("b").innerHTML, b.querySelector("span").textContent]; };
  const tabRows = () => { const o = order(), h = hidden(); return o.map((k, i) => { const [ic, n] = label(k); return `<div class="tb-row"><label class="check"><input type="checkbox" data-tb-show="${k}" ${h.includes(k) ? "" : "checked"} ${k === "home" ? "disabled" : ""}> <i>${ic}</i> ${esc(n)}</label>
    <button class="btn sm" data-tb-move="${k}" data-by="-1" aria-label="Move ${esc(n)} up" ${i ? "" : "disabled"}>↑</button><button class="btn sm" data-tb-move="${k}" data-by="1" aria-label="Move ${esc(n)} down" ${i < o.length - 1 ? "" : "disabled"}>↓</button></div>`; }).join(""); };
  const look = () => `<h4 class="pick-h">Text size <small>everywhere in the app; books have their own in Aa</small></h4>
      <label class="vs-row tx-row"><span aria-hidden="true">A</span><input type="range" id="textSize" min="85" max="150" step="5" value="${size()}" aria-label="Text size"><b id="textSizeV">${size()}%</b></label>
      <h4 class="pick-h">Your tabs <small>which ones show, and in what order</small></h4>
      <div class="tb-list" id="tbList">${tabRows()}</div>`;
  const setTabs = (o, h) => { S.tabSet = { order: o, hide: h }; saveState(); applyTabs(); const l = $("#tbList"); if (l) l.innerHTML = tabRows(); };
  document.addEventListener("input", (e) => { if (e.target.id === "textSize") { S.textSize = Number(e.target.value); $("#textSizeV").textContent = size() + "%"; clearTimeout(applySize.t); applySize.t = setTimeout(() => { applySize(); saveState(); }, 180); } });
  document.addEventListener("change", (e) => { const k = e.target.dataset && e.target.dataset.tbShow; if (k) setTabs(order(), e.target.checked ? hidden().filter((x) => x !== k) : [...hidden(), k]); });
  document.addEventListener("click", (e) => {
    const b = e.target.closest?.("[data-tb-move]"); if (!b) return;
    const o = order(), i = o.indexOf(b.dataset.tbMove), j = i + Number(b.dataset.by); if (j < 0 || j >= o.length) return;
    [o[i], o[j]] = [o[j], o[i]]; setTabs(o, hidden());
  });
  const phone = WEB ? "device" : "phone";
  const TIPS = [
    ["Home", [["Swipe sideways", "between On this " + phone + " and the Bulletin"], ["Tap a small cover", "to bring it up; a swipe up or down on the big one does it too"], ["Tap your picture at the top, then ⚙", "for these settings"]]],
    ["Library", [["Hold a cover", "to read it, get it, put it on My list, mark it finished or add it to a collection"], ["Hold a cover, then Select more…", "to pick several and get, collect or finish them together"], ["The line at the top of an open drawer", "changes its order, its dividers, or shows one collection"], ["My list", "has what you're in the middle of, up next, on hold, and on this " + phone], ["Tap the pill at the top left", "to sync now"]]],
    ["An item's page", [["Tap a stamp", "to say where you are with it; tap it again to take it off"], ["⋯", "has collections, the computer's screen, other apps, citations and the cover"], ["Hold the cover", "to choose another one"], ["✎", "edits the details; nothing changes until Save"]]],
    ["Reading", [["Tap the left or right edge, or swipe", "to turn the page; tap the middle for the bars"], ["Hold a word, then drag", "to highlight, write a note or look it up"], ["Aa", `has text size, typeface, line spacing${!WEB && A && A.readBright ? ", margins and brightness" : " and margins"}`]]],
    ["Watching", [["Double-tap the left or right half", "to go 10 seconds back or on"], ["Tap the picture", "to show or hide the buttons"], ...(!WEB && A && A.floatOpen ? [["⧉, or just leave the app", "keeps the video playing in a small window"]] : [])]],
    ...(WEB ? [] : [["Around the app", [["Open “Babel Resume” (a side-key double press can do it)", "to go straight back to what you had open last"], ["Tap your picture at the top", "for the quick panel; hold a tile there for the phone's own page"], ["The small tab on the right edge", "pulls the app's tabs out: keep your finger down and slide to one, or let go and tap; drag it up or down to move it"], ["The round button in the corner", "is there while the tabs are out and fans out your pinned apps: hold it, slide to one, let go"], ["Hold an app in Add-ons", "for its menu"]]]]),
  ];
  const tips = () => `<div class="panel set-grp tips">${TIPS.map(([h, l]) => `<h4>${esc(h)}</h4><dl>${l.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join("")}</dl>`).join("")}</div>`;
  applySize(); applyTabs();
  return { look, tips, applySize, applyTabs };
})();

/* ---------------------------------------------------------------- the small floating video window (Android: FloatVideo.java) */
window.Float = (() => {
  const can = !!(A && A.floatOpen);
  let v = null, conf = null, t = 0, showing = false, waits = [];
  const state = () => { try { return JSON.parse(A.floatState()); } catch (e) { return {}; } };
  const at = () => { if (v) A.floatAt(v.currentTime || 0, !v.paused && !v.ended && !S.noFloat); };
  const push = () => { clearTimeout(t); t = setTimeout(() => { if (!v || !conf) return; try { const c = conf(); if (c) A.floatReady(JSON.stringify(c)); at(); } catch (e) { console.error(e); } }, 250); };
  /* where the window got to: kept like any other place (each word of it used once) */
  function back() {
    if (!can) return;
    const st = state(), done = load("floatseen.json", {});
    showing = !!st.open;
    for (const [id, s] of Object.entries(st.seen || {})) {
      const it = S.items[id]; if (!it || !(s.d > 0) || s.at <= (done.at || 0)) continue;
      change(it.id, { opened_at: Math.round(s.at), last_location: String(Math.round(s.t)), progress: s.end ? 1 : Math.min(1, s.t / s.d), ...(s.end ? { watched: 1, watched_at: now() } : {}) });
    }
    const upto = Math.max(done.at || 0, ...Object.values(st.seen || {}).map((s) => s.at || 0)), over = !st.open && st.sid && st.sid !== done.sid;
    store("floatseen.json", { at: upto, sid: over ? st.sid : done.sid });
    if (!showing) { waits.forEach((f) => f()); waits = []; }
    if (over && st.back && S.items[st.now] && !Reader.open) Reader.start(S.items[st.now]);      // (made big again)
  }
  function open() {
    if (!can || !v || !conf) return false;
    clearTimeout(t);
    const c = conf(); if (!c) return false;
    A.floatReady(JSON.stringify(c)); at();
    if (!A.floatOpen()) { toast("This phone can't show a floating window"); return false; }
    return true;         // (the player closes when the window says it's up: "floated")
  }
  function close() { if (can && showing) A.floatClose(); }
  if (can) {
    const media0 = Native.media, resume0 = Native.onResume, home0 = Native.homeButton;
    Native.media = (cmd) => { if (cmd === "float") return back(); if (cmd === "floated") { showing = true; if (Reader.open) Reader.close(); return; } return media0 && media0(cmd); };
    Native.onResume = () => { if (resume0) resume0(); back(); };
    // Babel is the home screen: its Home button leaves the player too
    Native.homeButton = () => { if (v && !v.paused && !S.noFloat) open(); if (home0) home0(); };
    setTimeout(() => { for (const a of [window.Jukebox && Jukebox.audio, window.Listen && Listen.audio]) if (a) a.addEventListener("play", close); back(); }, 1200);
  }
  return { open, close, back, changed: () => { if (can && v) push(); }, get showing() { return showing; },
    follow(el, c) { if (!can) return; v = el; conf = c; for (const k of ["loadedmetadata", "play", "ratechange"]) el.addEventListener(k, push); for (const k of ["timeupdate", "pause", "seeked"]) el.addEventListener(k, () => { if (v === el) at(); }); },
    gone() { if (!can) return; clearTimeout(t); v = conf = null; A.floatReady(""); },
    // before a video is opened in the app: the window closes, and its place is this one's
    async finish(it) {
      if (!can || !showing) return it;
      await new Promise((ok) => { waits.push(ok); A.floatClose(); setTimeout(ok, 1500); });
      showing = false;
      return S.items[it.id] || it;
    } };
})();
render();
