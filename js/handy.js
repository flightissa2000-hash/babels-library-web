/* Smaller things that make the phone handier: collections, the sleep timer, the page of
   what's on the phone, and links and text shared from other apps. */

/* a window at the bottom of the screen */
function handyCard(cls, html) {
  const w = document.createElement("div");
  w.className = "keep-ask handy " + cls; w.innerHTML = `<div class="ka-card" role="dialog">${html}</div>`;
  w.addEventListener("click", (e) => { if (e.target === w || e.target.closest("[data-x]")) w.close(); });
  w.close = () => { if (w.isConnected) { w.remove(); if (w.onclosed) w.onclosed(); } };
  document.body.append(w);
  return w;
}
{ // Back closes the one on top
  const back0 = window.Native.onBack;
  window.Native.onBack = () => { const w = [...document.querySelectorAll(".keep-ask.handy")].pop(); if (w) { w.close(); return true; } return back0 ? back0() : false; };
}

/* ---------------------------------------------------------------- collections: which ones something is in, and new ones */
window.Colls = (() => {
  // (what's in each comes whole with every sync: being put in one doesn't change the thing itself)
  let queue = null, busy = false;
  const ops = () => (queue ||= load("coll-ops.json", [])), kept = () => store("coll-ops.json", ops());
  /* put things in a list, or take them out: at once here, and on the computer as soon as it can be reached */
  function put(c, ids, remove) {
    c = +c; ids = ids.filter((i) => S.items[i]);
    for (const i of ids) { const it = S.items[i]; it.collections = (it.collections || []).filter((x) => +x !== c).concat(remove ? [] : [c]); }
    ops().push({ c, items: ids, remove: !!remove }); kept(); saveLibrary(true); clearTimeout(put.t); put.t = setTimeout(flush, 600);
  }
  async function flush() {
    if (busy || !ops().length || !S.conn.token) return;
    busy = true;
    try {
      while (ops().length) {
        const o = ops()[0]; let d = null;
        try { d = await api("POST", `/sync/collections/${o.c}/items`, { items: o.items, remove: o.remove }); } catch (e) { if (e.offline) return; }      // (refused: that list is gone; the next sync shows it)
        queue = ops().filter((x) => x !== o); kept(); if (d && !ops().length) { take(d); saveLibrary(true); }
      }
    } finally { busy = false; }
  }
  function take(d) {
    if (d.collections) S.colls = d.collections;
    if (!d.in_collections) return;
    const at = {};
    for (const [c, ids] of Object.entries(d.in_collections)) for (const i of ids) (at[i] ||= []).push(Number(c));
    for (const o of ops()) for (const i of o.items) at[i] = (at[i] || []).filter((c) => c !== o.c).concat(o.remove ? [] : [o.c]);      // (changed here, still on its way)
    for (const it of Object.values(S.items)) it.collections = at[it.id] || [];
    if (S.coll && S.coll !== "wish" && !S.colls.some((c) => String(c.id) === String(S.coll))) { S.coll = ""; saveState(); }
  }
  const failed = (e) => toast(e.offline ? "New lists are made on the computer, and it can't be reached right now." : e.message === "not found" ? "Babel on your computer needs its update first." : e.message);
  async function send(path, body) { take(await api("POST", "/sync/collections" + path, body)); saveLibrary(true); }
  /* which things a choice is about: a volume of a series can bring the rest */
  function open(it) {
    const rest = inSeries(it) ? Object.values(S.items).filter((x) => !isCopy(x) && x.kind === it.kind && inSeries(x) && seriesKey(x.series) === seriesKey(it.series)) : [it];
    let whole = it.kind === "tv" && rest.length > 1, w = null;
    const ids = () => (whole ? rest.map((x) => x.id) : [it.id]), isIn = (c) => ids().every((i) => (S.items[i].collections || []).map(String).includes(String(c.id)));
    const paint = () => {
      w.querySelector(".ka-card").innerHTML = `<h3>Your lists</h3><p>${esc(it.title || "")}</p>
        ${rest.length > 1 ? `<label class="check"><input type="checkbox" data-cl-whole ${whole ? "checked" : ""}> ${it.kind === "tv" ? "The whole show" : "The whole series"} (${rest.length})</label>` : ""}
        <div class="cl-list">${S.colls.map((c) => `<div><label class="check"><input type="checkbox" data-cl="${c.id}" ${isIn(c) ? "checked" : ""}> <span>${esc(c.name)}</span></label><button class="btn sm" data-cl-more="${c.id}" aria-label="Rename or delete ${esc(c.name)}">⋯</button></div>`).join("") || `<p class="hint">No lists of your own yet: make the first one.</p>`}</div>
        <form class="cl-new"><input name="n" maxlength="80" placeholder="New list" aria-label="New list's name" autocomplete="off"><button class="btn">Add</button></form>
        <div class="ka-row"><button class="btn primary" data-x>Done</button></div>`;
    };
    w = handyCard("cl", ""); paint();
    w.onclosed = () => { if (S.tab === "library") render(); };
    w.addEventListener("change", async (e) => {
      if (e.target.matches("[data-cl-whole]")) { whole = e.target.checked; return paint(); }
      const id = e.target.dataset.cl; if (!id) return;
      put(id, ids(), !e.target.checked);
      paint();
    });
    w.addEventListener("submit", async (e) => {
      e.preventDefault(); const n = e.target.n.value.trim(); if (!n) return;
      try { await send("", { name: n, items: ids() }); toast(`Added to ${n}`); } catch (err) { failed(err); }
      paint();
    });
    w.addEventListener("click", async (e) => {
      const m = e.target.closest("[data-cl-more]"); if (!m) return;
      const c = S.colls.find((x) => String(x.id) === m.dataset.clMore); if (!c) return;
      const a = await askKeep(c.name, "What's in it stays in your library either way.", [["Rename", "name"], ["Delete the list", "del", "danger"], ["Cancel", null]]);
      if (!a) return;
      const n = a === "name" ? await askText("Rename the list", "Its new name", c.name) : ""; if (a === "name" && !n) return;
      try { await send("/" + c.id, a === "del" ? { delete: true } : { name: n }); } catch (err) { failed(err); }
      paint();
    });
  }
  document.addEventListener("click", (e) => { const b = e.target.closest?.("[data-colls]"); if (b) { const it = S.items[b.dataset.colls]; if (it) open(it); } });
  return { take, open, send, failed, put, flush, button: (it) => (S.conn.token ? `<button class="btn sm" data-colls="${it.id}">🗂 Your lists${(it.collections || []).length ? ` (${it.collections.length})` : ""}</button>` : "") };
})();

/* ---------------------------------------------------------------- the sleep timer: music and audiobooks stop by themselves
   (looked at while something plays, not with a clock of its own: the phone holds those back with the screen off) */
window.Nap = (() => {
  let at = 0, end = false;
  const OPTS = [[0, "Off"], [15, "15 min"], [30, "30 min"], [45, "45 min"], [60, "1 h"]];
  const auds = () => [Listen.audio, Jukebox.audio].filter(Boolean);
  const left = () => Math.max(0, at - Date.now());
  const note = () => (end ? "Stops at the end of this one" : at ? `Stops in ${Math.max(1, Math.ceil(left() / 60000))} min` : "");
  const row = (unit) => `<div class="nap" data-unit="${unit}"><span>🌙 Sleep timer <em>${note()}</em></span><div class="chips">${OPTS.map(([m, n]) => `<button data-nap="${m}" class="${m ? "" : !at && !end ? "on" : ""}">${n}</button>`).join("")}<button data-nap="end" class="${end ? "on" : ""}">End of the ${unit}</button></div></div>`;
  const paint = () => document.querySelectorAll(".nap").forEach((n) => { const h = row(n.dataset.unit); if (n._h !== h) { n.outerHTML = h; const x = document.querySelector(`.nap[data-unit="${n.dataset.unit}"]`); if (x) x._h = h; } });
  const off = () => { at = 0; end = false; auds().forEach((a) => (a.volume = 1)); paint(); };
  function tick(a) {
    if (!at || a.paused) return;
    const l = left();
    if (!l) { a.pause(); off(); return toast("Good night: the sleep timer stopped it"); }
    a.volume = l < 20000 ? Math.max(0.05, l / 20000) : 1;         // (fades out over the last 20 seconds)
    const e = document.querySelector(".nap em"); if (e && e.textContent !== note()) e.textContent = note();
  }
  setTimeout(() => auds().forEach((a) => {
    a.addEventListener("timeupdate", () => tick(a));
    a.addEventListener("play", () => { if (at && !left()) off(); });       // (it ran out while paused: playing again is a new start)
  }), 0);
  document.addEventListener("click", (e) => {
    const b = e.target.closest?.("[data-nap]"); if (!b) return;
    const v = b.dataset.nap; off();
    if (v === "end") end = true; else if (+v) at = Date.now() + v * 60000;
    paint(); if (note()) toast(note());
  });
  return { row, set: (ms) => { off(); at = Date.now() + ms; }, atEnd() { if (!end) return false; off(); toast("Good night: the sleep timer stopped it"); return true; }, get on() { return !!at || end; } };
})();

/* ---------------------------------------------------------------- what's on the phone, by size, and clearing out */
window.OnPhone = (() => {
  const KINDS = [["video", "🎬", "TV and films"], ["books", "📚", "Books and articles"], ["audio", "🎧", "Audiobooks"], ["music", "🎵", "Music"], ["other", "📦", "Other"]];
  const KEY = "phone-sort";
  function sizes() {               // every file the app holds, by what it belongs to (a video's other languages count with it)
    const by = {}, tot = {};
    for (const [n, size] of Object.entries(S.files)) {
      const ab = n.match(/^ab(\d+)-/), m = ab || n.match(/^(\d+)\./), it = m && S.items[m[1]];
      const k = ab ? "audio" : !it ? "other" : isVideo(it) || (it.kind === "broadcast" && it.format === "video") ? "video" : it.kind === "music" ? "music" : it.kind === "broadcast" ? "other" : "books";
      tot[k] = (tot[k] || 0) + size;
      if (it && !ab) by[it.id] = (by[it.id] || 0) + size;
    }
    return { by, tot };
  }
  /* finished here, and still on the computer: safe to take off */
  const finished = () => Object.values(S.items).filter((it) => onPhone(it) && it.has_file && it.kind !== "music" && it.kind !== "broadcast" && !(window.Reader.open && Reader.current && Reader.current() === it.id) && (it.watched || (it.progress || 0) >= 0.98));
  function clear() {
    const { by } = sizes(), l = finished().sort((a, b) => (by[b.id] || 0) - (by[a.id] || 0)); if (!l.length) return;
    const w = handyCard("ph-ask", `<h3>Clear what you've finished</h3><p>They stay on the computer, with your place and notes. Untick any you want to keep here.</p>
      <div class="cl-list">${l.map((it) => `<label class="check"><input type="checkbox" value="${it.id}" ${it.favorite ? "" : "checked"}> <span>${esc(it.kind === "tv" ? `${it.series || it.title} · S${it.season || 1} E${it.episode ?? "?"}` : it.title)}${it.favorite ? " ★" : ""}</span><small>${fmtSize(by[it.id] || 0)}</small></label>`).join("")}</div>
      <div class="ka-row"><button class="btn danger" data-go></button><button class="btn" data-x>Cancel</button></div>`);
    const picked = () => [...w.querySelectorAll("input:checked")].map((x) => S.items[x.value]).filter(Boolean), go = w.querySelector("[data-go]");
    const say = () => { const p = picked(); go.disabled = !p.length; go.textContent = p.length ? `Take ${p.length} off the ${WEB ? "device" : "phone"} (${fmtSize(p.reduce((s, x) => s + (by[x.id] || 0), 0))})` : "Nothing ticked"; };
    w.addEventListener("change", say); say();
    go.onclick = () => { const p = picked(); w.close(); Gone.take(p); setTimeout(() => S.tab === "library" && window.render(), 150); };
  }
  document.addEventListener("click", (e) => {
    if (e.target.closest?.("[data-ph-clear]")) return clear();
    const s = e.target.closest?.("[data-ph-sort]"); if (s) { store(KEY, s.dataset.phSort); window.render(); }
  });
  return { finished, sizes };
})();

/* ---------------------------------------------------------------- a link or some text shared to Babel from another app (Android) */
window.Shared = (() => {
  function text(body, title) {
    body = String(body || "").trim(); title = String(title || "").trim(); if (!body && !title) return;
    document.querySelectorAll(".sh-in").forEach((x) => x.close());
    const url = (body.match(/https?:\/\/[^\s<>"]+/) || [""])[0], rest = body.replace(url, "").replace(/\s+/g, " ").trim();
    const name = (title || rest || url).slice(0, 160), jot = [title && !body.includes(title) ? title : "", body].filter(Boolean).join("\n");
    const look = (url ? title || rest : body).split("\n")[0].replace(/^["“]|["”]$/g, "").slice(0, 120);
    const w = handyCard("sh-in", `<h3>Put it in Babel</h3><p>${esc(name)}${url && name !== url ? `<br><small>${esc(url.replace(/^https?:\/\/(www\.)?/, "").slice(0, 70))}</small>` : ""}</p>
      <div class="ka-row">${url ? `<button class="btn primary" data-s="save">📰 Save the article to my library</button>` : ""}
        <button class="btn ${url ? "" : "primary"}" data-s="jot">🗒 Jot it down</button>${look ? `<button class="btn" data-s="find">🔍 Look for it in my library and the catalogue</button>` : ""}
        ${url ? `<button class="btn" data-s="open">◍ Open it in Babel's browser</button>` : ""}<button class="btn" data-x>Cancel</button></div>`);
    w.addEventListener("click", async (e) => {
      const k = e.target.closest("[data-s]")?.dataset.s; if (!k) return;
      if (k === "save") {
        const b = e.target.closest("button"); b.disabled = true; b.textContent = "Saving…";
        try { await api("POST", "/sync/savearticle", { url }); toast("Saved: your computer is filing it"); setTimeout(() => sync(), 8000); }
        catch (err) { b.disabled = false; b.textContent = "📰 Save the article to my library"; return toast(err.offline ? "Your computer can't be reached. Jot it down instead?" : err.message); }
      }
      w.close();
      if (k === "jot") { Jots.add(jot); toast("Jotted down"); }
      if (k === "find") Find.open(look);
      if (k === "open") A.openBrowser(url);
    });
  }
  return { text };
})();
