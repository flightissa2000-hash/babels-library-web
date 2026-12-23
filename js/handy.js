/* Smaller things that make the phone handier: the remote for the computer, collections, the sleep timer, the page of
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

/* ---------------------------------------------------------------- on the computer: play things there, and control it */
window.Remote = (() => {
  let w = null, st = null, timer = null, busy = 0, asked = 0;
  const clock = (s) => { s = Math.max(0, Math.round(s || 0)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(s % 60).padStart(2, "0"); };
  const cov = (x) => { const it = x.id && S.items[x.id]; return it && it.has_cover ? `<img alt="" src="/cover/${it.id}?v=${esc(it.cover_v || 0)}" onerror="this.remove()">` : ""; };
  const b = (k, a, v, label, name, cls = "") => `<button class="rc-b ${cls}" data-rc="${k}" data-a="${a}" ${v == null ? "" : `data-v="${v}"`} aria-label="${name}">${label}</button>`;
  function block(k, x) {
    const vid = k === "video", vmax = vid ? 130 : 1, pick = (a, l, name) => { const on = l.find((t) => t.selected || t.sel || t.on);
      return `<label><span>${name}</span><select data-rc="video" data-a="${a}">${a === "subs" ? `<option value="off">Off</option>` : ""}${l.map((t) => `<option value="${t.id}" ${t === on ? "selected" : ""}>${esc(t.label || t.title || t.lang || t.id)}</option>`).join("")}</select></label>`; };
    return `<section class="rc-now"><div class="rc-head">${cov(x)}<div><b>${esc(x.title || "Playing")}</b><small>${esc(x.sub || "")}</small></div></div>
      <input type="range" class="rc-seek" data-rc="${k}" data-a="${vid ? "seekto" : "seek"}" min="0" max="1" step="0.001" value="${x.duration ? x.time / x.duration : 0}" aria-label="Where it is">
      <div class="rc-times"><span>${clock(x.time)}</span><span>${x.duration ? clock(x.duration) : ""}</span></div>
      <div class="rc-row">${b(k, "prev", null, "⏮", "Previous")}${vid ? b(k, "seek", -10, "↺10", "Back 10 seconds") : ""}${b(k, vid ? "pause" : "toggle", null, x.paused ? "▶" : "❚❚", x.paused ? "Play" : "Pause", "pp")}${vid ? b(k, "seek", 30, "30↻", "Forward 30 seconds") : ""}${b(k, "next", null, "⏭", "Next")}</div>
      ${x.skip ? `<button class="btn primary rc-skip" data-rc="video" data-a="skip">${esc(x.skip)}</button>` : ""}
      ${x.volume == null ? "" : `<label class="rc-vol"><i>🔊</i><input type="range" data-rc="${k}" data-a="volume" min="0" max="${vmax}" step="${vid ? 1 : 0.01}" value="${x.volume}" aria-label="The computer's volume"></label>`}
      ${vid && (x.audio.length > 1 || x.subs.length) ? `<div class="rc-picks">${x.audio.length > 1 ? pick("audio", x.audio, "Sound") : ""}${x.subs.length ? pick("subs", x.subs, "Subtitles") : ""}</div>` : ""}
      <div class="btns">${vid ? `<button class="btn sm" data-rc="video" data-a="fullscreen">⛶ Full screen</button>` : ""}<button class="btn sm" data-rc="${k}" data-a="stop">■ Stop</button></div></section>`;
  }
  function paint(msg) {
    if (!w) return;
    const box = w.querySelector(".rc-body");
    if (box.querySelector("input:active") || (box.contains(document.activeElement) && document.activeElement.tagName === "SELECT")) return;      // (never under a finger)
    const html = msg ? `<p class="hint">${esc(msg)}</p>` : st.other ? `<p class="hint">The computer is on ${esc(st.other)}'s profile right now, so its player is theirs.</p>`
      : (st.video ? block("video", st.video) : "") + (st.music ? block("music", st.music) : "")
        || `<p class="hint">${st.app ? "Nothing's playing there. Open a film, an episode, an album or a book here and tap “Play on the computer”." : "Babel isn't open on the computer."}</p>`;
    if (box._h !== html) { box._h = html; box.innerHTML = html; }
  }
  async function look() {
    const n = ++asked;
    try { const s = await api("GET", "/sync/remote"); if (n !== asked || !w || Date.now() < busy) return; st = s; paint(); }
    catch (e) { if (n === asked && w) paint(e.offline ? "Your computer can't be reached. Is it on?" : e.message === "not found" ? "Babel on your computer needs its update first." : e.message); }
  }
  function open() {
    if (w) return;
    w = handyCard("rc", `<h3>🖥 On the computer</h3><div class="rc-body"><p class="hint">Asking your computer…</p></div><div class="ka-row"><button class="btn" data-x>Close</button></div>`);
    w.onclosed = () => { w = null; st = null; clearInterval(timer); };
    look(); timer = setInterval(() => { if (!document.hidden) look(); }, 2000);
  }
  async function send(body) {
    busy = Date.now() + 700; asked++;
    try { await api("POST", "/sync/remote", body); } catch (e) { busy = 0; toast(e.offline ? "Your computer can't be reached." : e.message === "not found" ? "Babel on your computer needs its update first." : e.message); return false; }
    setTimeout(look, 750);
    return true;
  }
  async function play(it) {
    const ok = await send(it.kind === "music" ? { do: "songs", ids: [it.id] } : { do: "open", id: it.id });
    if (!ok) return;
    toast(`${isVideo(it) || it.kind === "music" ? "Playing" : "Opened"} on the computer`);
    if (isVideo(it) || it.kind === "music") open();
  }
  const can = (it) => !!(S.conn.token && it && it.has_file);
  const button = (it) => (can(it) ? `<button class="btn sm" data-rc-open="${it.id}">🖥 ${isVideo(it) || it.kind === "music" ? "Play" : "Open"} on the computer</button>` : "");
  document.addEventListener("click", (e) => {
    const t = e.target;
    if (t.closest?.("[data-remote]")) return open();
    const o = t.closest?.("[data-rc-open]"); if (o) { const it = S.items[o.dataset.rcOpen]; if (it) { o.disabled = true; play(it).finally(() => (o.disabled = false)); } return; }
    const c = t.closest?.("button[data-rc]"); if (!c) return;
    const k = c.dataset.rc, a = c.dataset.a, x = st && st[k];
    if (x && (a === "pause" || a === "toggle")) { x.paused = !x.paused; paint(); }
    if (x && a === "seek") { x.time = Math.max(0, x.time + Number(c.dataset.v)); paint(); }
    send({ do: k, action: a, value: c.dataset.v == null ? undefined : Number(c.dataset.v) });
  });
  document.addEventListener("change", (e) => {
    const c = e.target.closest?.("input[data-rc],select[data-rc]"); if (!c) return;
    const v = c.tagName === "SELECT" ? c.value : Number(c.value), x = st && st[c.dataset.rc];
    if (x && c.classList.contains("rc-seek")) x.time = v * (x.duration || 0);
    c.blur(); send({ do: c.dataset.rc, action: c.dataset.a, value: v });
  });
  return { open, play, button, songs: (ids, shuffle) => send({ do: "songs", ids, shuffle }).then((ok) => { if (ok) { toast("Playing on the computer"); open(); } }) };
})();

/* ---------------------------------------------------------------- collections: which ones something is in, and new ones */
window.Colls = (() => {
  // (what's in each comes whole with every sync: being put in one doesn't change the thing itself)
  function take(d) {
    if (d.collections) S.colls = d.collections;
    if (!d.in_collections) return;
    const at = {};
    for (const [c, ids] of Object.entries(d.in_collections)) for (const i of ids) (at[i] ||= []).push(Number(c));
    for (const it of Object.values(S.items)) it.collections = at[it.id] || [];
    if (S.coll && S.coll !== "wish" && !S.colls.some((c) => String(c.id) === String(S.coll))) { S.coll = ""; saveState(); }
  }
  const failed = (e) => toast(e.offline ? "Collections are kept on the computer, and it can't be reached right now." : e.message === "not found" ? "Babel on your computer needs its update first." : e.message);
  async function send(path, body) { take(await api("POST", "/sync/collections" + path, body)); saveLibrary(true); }
  /* which things a choice is about: a volume of a series can bring the rest */
  function open(it) {
    const rest = inSeries(it) ? Object.values(S.items).filter((x) => !isCopy(x) && x.kind === it.kind && inSeries(x) && seriesKey(x.series) === seriesKey(it.series)) : [it];
    let whole = it.kind === "tv" && rest.length > 1, w = null;
    const ids = () => (whole ? rest.map((x) => x.id) : [it.id]), isIn = (c) => ids().every((i) => (S.items[i].collections || []).map(String).includes(String(c.id)));
    const paint = () => {
      w.querySelector(".ka-card").innerHTML = `<h3>Collections</h3><p>${esc(it.title || "")}</p>
        ${rest.length > 1 ? `<label class="check"><input type="checkbox" data-cl-whole ${whole ? "checked" : ""}> ${it.kind === "tv" ? "The whole show" : "The whole series"} (${rest.length})</label>` : ""}
        <div class="cl-list">${S.colls.map((c) => `<div><label class="check"><input type="checkbox" data-cl="${c.id}" ${isIn(c) ? "checked" : ""}> <span>${esc(c.name)}</span></label><button class="btn sm" data-cl-more="${c.id}" aria-label="Rename or delete ${esc(c.name)}">⋯</button></div>`).join("") || `<p class="hint">No collections yet: make the first one.</p>`}</div>
        <form class="cl-new"><input name="n" maxlength="80" placeholder="New collection" aria-label="New collection's name" autocomplete="off"><button class="btn">Add</button></form>
        <div class="ka-row"><button class="btn primary" data-x>Done</button></div>`;
    };
    w = handyCard("cl", ""); paint();
    w.onclosed = () => { if (S.tab === "library") render(); };
    w.addEventListener("change", async (e) => {
      if (e.target.matches("[data-cl-whole]")) { whole = e.target.checked; return paint(); }
      const id = e.target.dataset.cl; if (!id) return;
      try { await send(`/${id}/items`, { items: ids(), remove: !e.target.checked }); } catch (err) { failed(err); }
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
      const a = await askKeep(c.name, "What's in it stays in your library either way.", [["Rename", "name"], ["Delete the collection", "del", "danger"], ["Cancel", null]]);
      if (!a) return;
      const n = a === "name" ? (prompt("Its new name", c.name) || "").trim() : ""; if (a === "name" && !n) return;
      try { await send("/" + c.id, a === "del" ? { delete: true } : { name: n }); } catch (err) { failed(err); }
      paint();
    });
  }
  document.addEventListener("click", (e) => { const b = e.target.closest?.("[data-colls]"); if (b) { const it = S.items[b.dataset.colls]; if (it) open(it); } });
  return { take, open, button: (it) => (S.conn.token ? `<button class="btn sm" data-colls="${it.id}">🗂 Collections${(it.collections || []).length ? ` (${it.collections.length})` : ""}</button>` : "") };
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
  function render(v, items) {
    refreshFiles();
    const { by, tot } = sizes(), used = Object.values(tot).reduce((a, b) => a + b, 0), sort = load(KEY, "recent"), free = A && A.freeSpace ? A.freeSpace() : 0;
    const size = (it) => (by[it.id] || 0) + (copyOf(it) ? by[copyOf(it).id] || 0 : 0);
    const here = items.filter(hereAny).sort(sort === "size" ? (a, b) => size(b) - size(a) : (a, b) => (b.opened_at || 0) - (a.opened_at || 0));
    const coming = Object.keys(S.downloads).map((id) => S.items[id]).filter(Boolean), done = finished(), dsize = done.reduce((s, it) => s + (by[it.id] || 0), 0);
    v.innerHTML = `<div class="panel ph-store"><h3>Storage</h3><p class="hint">${used ? fmtSize(used) : "Nothing"} on the ${WEB ? "device" : "phone"}${free ? ` · ${fmtSize(free)} free` : ""}</p>
        ${used ? `<div class="ph-bar">${KINDS.map(([k]) => (tot[k] ? `<i class="k-${k}" style="width:${(100 * tot[k]) / used}%"></i>` : "")).join("")}</div><ul>${KINDS.filter(([k]) => tot[k]).map(([k, ic, n]) => `<li><i class="k-${k}"></i>${ic} ${n}<b>${fmtSize(tot[k])}</b></li>`).join("")}</ul>` : ""}
        ${done.length ? `<button class="btn primary" data-ph-clear>🧹 Clear what you've finished (${done.length}, ${fmtSize(dsize)})</button>` : ""}</div>
      ${coming.length ? `<section class="sec"><h2>Downloading</h2><div class="list" id="dlList">${coming.map(row).join("")}</div></section>` : ""}
      <section class="sec"><h2>On this ${WEB ? "device" : "phone"}</h2>${here.length ? `<div class="chips">${[["recent", "Last opened"], ["size", "Biggest first"]].map(([k, n]) => `<button data-ph-sort="${k}" class="${sort === k ? "on" : ""}">${n}</button>`).join("")}</div>
        <div class="list">${here.slice(0, 300).map((it) => `<div class="ph-row">${row(it)}<small>${fmtSize(size(it))}</small></div>`).join("")}</div>` : `<p class="hint">Files you get from the computer are kept here so you can read and watch offline.</p>`}</section>`;
  }
  function clear() {
    const { by } = sizes(), l = finished().sort((a, b) => (by[b.id] || 0) - (by[a.id] || 0)); if (!l.length) return;
    const w = handyCard("ph-ask", `<h3>Clear what you've finished</h3><p>They stay on the computer, with your place and notes. Untick any you want to keep here.</p>
      <div class="cl-list">${l.map((it) => `<label class="check"><input type="checkbox" value="${it.id}" ${it.favorite ? "" : "checked"}> <span>${esc(it.kind === "tv" ? `${it.series || it.title} · S${it.season || 1} E${it.episode ?? "?"}` : it.title)}${it.favorite ? " ★" : ""}</span><small>${fmtSize(by[it.id] || 0)}</small></label>`).join("")}</div>
      <div class="ka-row"><button class="btn danger" data-go></button><button class="btn" data-x>Cancel</button></div>`);
    const picked = () => [...w.querySelectorAll("input:checked")].map((x) => S.items[x.value]).filter(Boolean), go = w.querySelector("[data-go]");
    const say = () => { const p = picked(); go.disabled = !p.length; go.textContent = p.length ? `Take ${p.length} off the ${WEB ? "device" : "phone"} (${fmtSize(p.reduce((s, x) => s + (by[x.id] || 0), 0))})` : "Nothing ticked"; };
    w.addEventListener("change", say); say();
    go.onclick = () => { const p = picked(); p.forEach(removeFile); w.close(); refreshFiles(); toast(`${p.length} taken off`); setTimeout(() => S.tab === "phone" && window.render(), 150); };
  }
  document.addEventListener("click", (e) => {
    if (e.target.closest?.("[data-ph-clear]")) return clear();
    const s = e.target.closest?.("[data-ph-sort]"); if (s) { store(KEY, s.dataset.phSort); window.render(); }
  });
  return { render, finished, sizes };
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
