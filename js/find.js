/* Find: one search over everything on your shelves and everything you've written (⌕ in the top bar): the library, your
   highlights and notes, jots and Keepers, and the journal. With nothing typed, "Highlights" lists every one you've
   made, book by book; tapping one opens the book at that place. */
window.Find = (() => {
  const F = { on: false, q: "", cat: "all", more: {} };
  const CATS = [["all", "Everything"], ["lib", "Library"], ["ann", "Highlights"], ["jot", "Jots"], ["log", "Journal"]];
  const plain = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const words = () => plain(F.q).split(/\s+/).filter(Boolean);
  const has = (ws, ...t) => { const h = plain(t.flat().filter(Boolean).join(" ")); return ws.every((w) => h.includes(w)); };
  const cut = (t, ws, n = 150) => {           // the part of a long text that has what you typed
    t = String(t || "").replace(/\s+/g, " ").trim();
    const p = plain(t), at = ws.length && p.length === t.length ? Math.max(0, p.indexOf(ws[0])) : 0, from = at > n * 0.6 ? at - 40 : 0;
    return (from ? "…" : "") + t.slice(from, from + n) + (t.length > from + n ? "…" : "");
  };
  const mark = (t, ws) => {
    if (!ws.length) return esc(t);
    const p = plain(t); if (p.length !== t.length) return esc(t);
    const on = new Uint8Array(t.length);
    for (const w of ws) for (let i = p.indexOf(w); i >= 0; i = p.indexOf(w, i + w.length)) on.fill(1, i, i + w.length);
    let out = "", i = 0;
    while (i < t.length) { let j = i; while (j < t.length && on[j] === on[i]) j++; out += on[i] ? `<mark>${esc(t.slice(i, j))}</mark>` : esc(t.slice(i, j)); i = j; }
    return out;
  };
  const thumb = (it) => `<span class="fd-th" style="--c:${colorFor(it)}">${it.has_cover ? `<img alt="" loading="lazy" src="/cover/${it.id}?v=${esc(it.cover_v || 0)}" onerror="this.remove()">` : esc(W.title(it)[0] || "")}</span>`;

  /* ---------------- what's found ---------------- */
  function library(ws) {
    if (!ws.length) return [];
    const groups = new Map(), first = plain(F.q.trim());
    for (const it of Object.values(S.items)) {
      if (isCopy(it) || it.kind === "broadcast" || !has(ws, it.title, it.series, it.authors, it.album, it.album_artist, it.genre, it.year)) continue;
      const k = it.kind === "tv" && it.series ? "t" + seriesKey(it.series) : it.kind === "music" && it.album ? "m" + plain(it.album) + plain(it.album_artist) : "i" + it.id;
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(it);
    }
    const rows = [...groups].map(([k, l]) => {
      let it = l[0], name = W.title(it), sub = byline(it) || it.year || "";
      if (k[0] === "t") { const s = l.sort(seriesOrder), go = s.find((x) => !x.watched && x.has_file) || s[0], one = l.length === 1; it = go; name = one ? go.title || go.series : go.series; sub = one ? byline(go) : `${l.length} episodes`; }
      if (k[0] === "m") { const songs = l.filter((x) => has(ws, x.title)); name = songs.length && songs.length < 3 && !has(ws, it.album) ? songs[0].title : it.album; sub = `${it.album_artist || (it.authors || [])[0] || ""}${name === it.album ? ` · ${l.length} song${l.length > 1 ? "s" : ""}` : ` · ${it.album}`}`; }
      const t = plain(name);
      return { it, name, sub, music: k[0] === "m", rank: (t === first ? 0 : t.startsWith(first) ? 1 : has(ws, name) ? 2 : 3), at: Math.max(...l.map((x) => x.opened_at || x.added_at || 0)) };
    });
    return rows.sort((a, b) => a.rank - b.rank || b.at - a.at);
  }
  const libRow = (r, ws) => `<button class="fd-r" ${r.music ? `data-fd-album="${r.it.id}"` : `data-item="${r.it.id}"`}>${thumb(r.it)}<span><b>${mark(r.name, ws)}</b><small>${esc([r.music ? "Music" : W.kindName(r.it), r.sub].filter(Boolean).join(" · "))}</small></span>
    ${hereAny(r.it) ? `<em>on ${WEB ? "this device" : "the phone"}</em>` : r.it.wanted && !r.it.has_file ? "<em>★ wishlist</em>" : ""}</button>`;
  const place = (a) => { const l = a.locator || {}, p = l.page || (l.rects || [{}])[0].p; return p ? `p. ${p}` : l.label || ""; };
  function notes(ws) {
    const l = Object.values(Ann.map()).filter((a) => S.items[a.item_id] && (a.quote || a.note || (a.title && (a.locator || {}).type !== "bookmark")));
    return l.filter((a) => { const it = S.items[a.item_id]; return !ws.length || has(ws, a.quote, a.note, a.title, it.title, it.authors); });
  }
  const annRow = (a, ws, book) => `<div class="fd-a" style="--hl:var(--hl-${["yellow", "green", "blue", "pink"].includes(a.color) ? a.color : "yellow"})"><button data-fd-ann="${esc(a.id)}">
      ${a.quote ? `<q>${mark(cut(a.quote, ws, ws.length ? 260 : 600), ws)}</q>` : ""}${a.note || (!a.quote && a.title) ? `<span>${mark(cut(a.note || a.title, ws, 400), ws)}</span>` : ""}
      <small>${esc([book ? S.items[a.item_id].title : "", place(a)].filter(Boolean).join(" · "))}</small></button><button class="fd-c" data-fd-copy="${esc(a.id)}" aria-label="Copy">⧉</button></div>`;
  function annsHtml(list, ws, n) {
    if (ws.length) return list.sort((a, b) => b.created_at - a.created_at).slice(0, n).map((a) => annRow(a, ws, true)).join("");
    const by = new Map();
    for (const a of list) { if (!by.has(a.item_id)) by.set(a.item_id, []); by.get(a.item_id).push(a); }
    const pos = (a) => { const l = a.locator || {}; return l.page || (l.rects || [{}])[0].p || 0; };
    return [...by].sort((x, y) => Math.max(...y[1].map((a) => a.created_at || 0)) - Math.max(...x[1].map((a) => a.created_at || 0))).slice(0, n).map(([id, l], i) => `<details class="fd-book" ${i < 2 ? "open" : ""}>
      <summary>${thumb(S.items[id])}<span><b>${esc(S.items[id].title)}</b><small>${esc(byline(S.items[id]) || "")}${byline(S.items[id]) ? " · " : ""}${l.length} highlight${l.length > 1 ? "s" : ""}</small></span></summary>
      ${l.sort((a, b) => pos(a) - pos(b) || a.created_at - b.created_at).map((a) => annRow(a, ws)).join("")}
      <div class="btns"><button class="btn sm" data-fd-copybook="${id}">⧉ Copy them all</button><button class="btn sm" data-item="${id}">About the book</button></div></details>`).join("");
  }
  const jotText = (j) => [j.name, j.body, ...(j.parts || []).flatMap((p) => [p.n, p.t])].filter(Boolean).join(" ").replace(/(^|\n)\s*[-*] \[[ xX]\]/g, " ·");
  const jots = (ws) => (ws.length ? Jots.list().filter((j) => has(ws, jotText(j))).sort((a, b) => !!b.keep - !!a.keep || b.created_at - a.created_at) : []);
  const jotRow = (j, ws) => `<button class="fd-r" data-fd-jot="${esc(j.id)}"><span class="fd-ic">${j.keep ? "📌" : j.todo ? "☑" : "🗒"}</span><span>${j.keep ? `<b>${mark(j.name, ws)}</b>` : ""}<i>${mark(cut(jotText({ ...j, name: "" }), ws), ws)}</i><small>${esc(new Date(j.created_at * 1000).toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" }))}</small></span></button>`;
  function journal(ws) {
    if (!ws.length || !Prof.isMain()) return [];
    const by = {}; for (const e of Object.values(S.journal)) (by[e.log_id] ||= []).push(e);
    return S.log.filter(inJournal).map((l) => ({ l, e: (by[l.id] || []).find((e) => has(ws, e.body)), t: has(ws, l.title) })).filter((x) => x.e || x.t).sort((a, b) => b.t - a.t || (b.l.updated_at || 0) - (a.l.updated_at || 0));
  }
  const logRow = (x, ws) => `<button class="fd-r" data-fd-log="${esc(x.l.id)}"><span class="fd-ic">${{ book: "📖", movie: "🎬", show: "📺", game: "🎮" }[x.l.kind] || "📔"}</span><span><b>${mark(String(x.l.title || ""), ws)}</b>${x.e ? `<i>${mark(cut(x.e.body, ws), ws)}</i>` : ""}</span></button>`;

  /* ---------------- how it's drawn ---------------- */
  function results() {
    const ws = words(), out = [];
    const sec = (k, title, list, draw, n) => {
      if (F.cat !== "all" && F.cat !== k) return;
      if (!list.length) return;
      const lim = (F.cat === k ? 60 : n) + (F.more[k] || 0), units = k === "ann" && !ws.length ? new Set(list.map((a) => a.item_id)).size : list.length;
      out.push(`<section><h3>${title} <small>${list.length}</small></h3>${draw(list, lim)}${units > lim ? `<button class="btn sm" data-fd-more="${k}">Show more</button>` : ""}</section>`);
    };
    const rows = (f) => (l, n) => l.slice(0, n).map((x) => f(x, ws)).join("");
    if (ws.length || F.cat !== "all") {
      sec("lib", "Library", library(ws), rows(libRow), 8);
      sec("jot", "Jots", jots(ws), rows(jotRow), 5);
      sec("ann", "Highlights and notes", notes(ws), (l, n) => annsHtml(l, ws, n), 6);
      sec("log", "Journal", journal(ws), rows(logRow), 5);
    }
    if (!ws.length && F.cat === "all") return `<div class="fd-start"><button data-fd-cat="ann"><i>🖍</i><b>All my highlights</b><small>${notes([]).length} so far, book by book</small></button>
      ${window.Remote && S.conn.token ? `<button data-remote><i>🖥</i><b>On the computer</b><small>See what's playing, pause it, turn it up</small></button>` : ""}
      ${window.Projects && S.conn.token && +Prof.cur === 1 ? `<button data-projects><i>🧭</i><b>Projects</b><small>What's next in the Workstation; tick off steps, add photos</small></button>` : ""}
      <button data-fd-phone><i>📁</i><b>${WEB ? "On this device" : "On this phone"}</b><small>${Object.keys(S.files).length ? fmtSize(Object.values(S.files).reduce((a, b) => a + b, 0)) : "Nothing yet"} · clear out what you've finished</small></button></div>`;
    const none = out.length ? "" : `<p class="empty">${ws.length ? "Nothing of yours matches." : F.cat === "ann" ? "No highlights yet. Hold on a word while you read, and pick a colour." : "Type something to look for."}</p>`;
    return out.join("") + none + (ws.length && ["all", "lib"].includes(F.cat) ? `<button class="btn fd-ct" data-fd-ct>Look for “${esc(F.q.trim().slice(0, 40))}” in the catalogue</button>` : "");
  }
  function paint() {
    const w = $("#findWin"); if (!w || !F.on) return;
    const html = results(), b = w.querySelector(".fd-body");
    if (b._h !== html) { b._h = html; b.innerHTML = html; }
    w.querySelectorAll(".chips [data-fd-cat]").forEach((x) => x.classList.toggle("on", x.dataset.fdCat === F.cat));
  }
  function open(q, cat) {
    if (q != null) F.q = q; if (cat) F.cat = cat; else if (!F.on) F.cat = "all";
    F.more = {}; F.on = true;
    let w = $("#findWin");
    if (!w) { w = document.createElement("div"); w.id = "findWin"; w.className = "find-win"; document.body.append(w); }
    w.innerHTML = `<div class="fd-top"><button class="back" data-fd-x aria-label="Close">‹</button><input type="search" id="fdQ" placeholder="Search everything" aria-label="Search everything" value="${esc(F.q)}" autocomplete="off" enterkeyhint="search"></div>
      <div class="chips">${CATS.filter(([k]) => k !== "log" || Prof.isMain()).map(([k, n]) => `<button data-fd-cat="${k}">${n}</button>`).join("")}</div><div class="fd-body"></div>`;
    w.hidden = false; w.scrollTop = 0;
    document.body.classList.add("find-on");
    if (A && A.browserHide) A.browserHide();
    if (A && A.widgetsHide) A.widgetsHide();
    paint();
    if (!cat) w.querySelector("#fdQ").focus();
  }
  function close(quiet) {
    if (!F.on) return;
    F.on = false; F.q = ""; const w = $("#findWin"); if (w) { w.hidden = true; w.innerHTML = ""; }
    document.body.classList.remove("find-on");
    if (!quiet) render();
  }
  async function goTo(a) {
    if (!a) return paint();                    // (gone, or just given its number by the computer)
    const it = S.items[a.item_id]; if (!it) return;
    const c = copyOf(it), at = onPhone(it) ? it : null;
    if (!at) { openSheet(it.id); return toast(c && onPhone(c) ? "This highlight is in the original, which isn't on the phone." : "Get the book from your computer to open it at this place."); }
    await Reader.start(at);
    Reader.show(a.id);
  }
  const say = (a) => [a.quote ? `“${a.quote}”` : "", a.note || (!a.quote && a.title) || ""].filter(Boolean).join("\n") + (place(a) ? ` (${place(a)})` : "");
  async function copy(t) { try { await navigator.clipboard.writeText(t); } catch (e) { const x = document.createElement("textarea"); x.value = t; document.body.append(x); x.select(); document.execCommand("copy"); x.remove(); } toast("Copied"); }

  document.addEventListener("click", (e) => {
    const t = e.target;
    if (t.closest?.("#findBtn")) return open("");
    if (!F.on || !t.closest?.("#findWin")) return;
    if (t.closest("[data-fd-x]")) return close();
    const c = t.closest("[data-fd-cat]"); if (c) { F.cat = c.dataset.fdCat; F.more = {}; return paint(); }
    const m = t.closest("[data-fd-more]"); if (m) { F.more[m.dataset.fdMore] = (F.more[m.dataset.fdMore] || 0) + 40; return paint(); }
    const a = t.closest("[data-fd-ann]"); if (a) return goTo(Ann.map()[a.dataset.fdAnn]);
    const cp = t.closest("[data-fd-copy]"); if (cp) return copy(say(Ann.map()[cp.dataset.fdCopy]));
    const cb = t.closest("[data-fd-copybook]");
    if (cb) { const it = S.items[cb.dataset.fdCopybook]; return copy(`${it.title}${byline(it) ? `, ${byline(it)}` : ""}\n\n` + notes([]).filter((x) => x.item_id === it.id).sort((x, y) => x.created_at - y.created_at).map(say).join("\n\n")); }
    const al = t.closest("[data-fd-album]"); if (al) return Jukebox.album(S.items[al.dataset.fdAlbum]);
    const j = t.closest("[data-fd-jot]"); if (j) { const q = F.q, id = j.dataset.fdJot; close(true); return Jots.look(q, id); }
    const l = t.closest("[data-fd-log]"); if (l) return Journal.open(l.dataset.fdLog);
    if (t.closest("[data-fd-ct]")) { const q = F.q.trim(); close(true); return Catalogue.find(q); }
    if (t.closest("[data-fd-phone]")) { close(true); return setTab("phone"); }
  });
  let typing = 0;
  document.addEventListener("input", (e) => { if (e.target.id === "fdQ") { F.q = e.target.value; F.more = {}; clearTimeout(typing); typing = setTimeout(paint, 90); } });
  document.addEventListener("keydown", (e) => { if (e.target.id === "fdQ" && e.key === "Enter") { e.preventDefault(); e.target.blur(); } });
  const back0 = window.Native.onBack;
  window.Native.onBack = () => { if (F.on && $("#sheet").hidden && !Reader.open && !document.querySelector(".keep-ask")) { close(); return true; } return back0 ? back0() : false; };
  return { open, close, paint, get on() { return F.on; } };
})();
