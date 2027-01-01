/* On the computer (30 Dec 2026, the user's pick F, "a wall of pictures", with the player as a tape deck like the small one): what's playing there, and under it
   everything on the computer as a wall of covers: a tap puts it on. Also handing over the video you're watching here.
   All of it is GET/POST /sync/remote (app/phoneremote.py on the computer). */
window.Remote = (() => {
  const svg = (d, z = 26) => `<svg aria-hidden="true" viewBox="0 0 24 24" width="${z}" height="${z}">${d}</svg>`;
  const I = { back: svg('<path class="ln" d="M15 6l-6 6 6 6"/>'), play: '<path d="M7 4l13 8-13 8z"/>', pause: '<rect x="6" y="4" width="4.500" height="16" rx="1"/><rect x="13.500" y="4" width="4.500" height="16" rx="1"/>',
    prev: svg('<rect x="5" y="5" width="3" height="14"/><path d="M20 5v14L9 12z"/>', 24), next: svg('<rect x="16" y="5" width="3" height="14"/><path d="M4 5v14l11-7z"/>', 24), vol: svg('<path d="M4 9v6h4l5 4V5L8 9z"/><path class="ln" d="M16 9a4 4 0 0 1 0 6M18.500 6.500a8 8 0 0 1 0 11"/>', 20) };
  const KINDS = [["all", "All"], ["show", "Shows"], ["film", "Films"], ["music", "Music"], ["book", "Books"]];
  let el = null, st = null, err = "", timer = null, busy = 0, asked = 0, kind = "all", wait = null, drag = "", list = [], put = 0, hs = [], beat = 0, turned = 0;
  const clock = (s) => { s = Math.max(0, Math.round(s || 0)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(s % 60).padStart(2, "0"); };
  const q = (s) => el && el.querySelector(s);
  const pic = (it) => (it && it.has_cover ? `<img loading="lazy" alt="" src="/cover/${it.id}?v=${esc(it.cover_v || 0)}" onerror="this.remove()">` : "");
  const ep = (it) => (it.episode != null ? `S${it.season ?? 1} E${it.episode}` : "");
  const watchable = (it) => !!it && (isVideo(it) || (it.kind === "broadcast" && it.format === "video"));
  const placeOf = (it) => { const t = parseFloat(it.last_location) || 0; return t > 5 && pct(it) < 97 ? t : 0; };

  /* ---------------- the wall: a show, a series and an album are one cover each */
  function tiles() {
    const shows = new Map(), runs = new Map(), songs = [], out = { show: [], film: [], music: [], book: [] };
    for (const it of Object.values(S.items)) {
      if (!it.has_file || isCopy(it)) continue;
      if (it.kind === "tv") { const k = seriesKey(it.series) || "i" + it.id; (shows.get(k) || shows.set(k, []).get(k)).push(it); }
      else if (it.kind === "movie") out.film.push({ id: it.id, it, title: it.title, sub: it.year || "", run: [it] });
      else if (it.kind === "music") songs.push(it);
      else if (it.kind === "book" || it.kind === "graphic") { const k = inSeries(it) ? it.kind + seriesKey(it.series) : "i" + it.id; (runs.get(k) || runs.set(k, []).get(k)).push(it); }
    }
    for (const l of shows.values()) { l.sort(seriesOrder); const n = Pages.nextOf(l), at = n || l[0]; out.show.push({ id: at.id, it: at.has_cover ? at : l.find((x) => x.has_cover) || at, title: at.series || at.title, sub: ep(at), run: l, done: !n }); }
    for (const l of runs.values()) { l.sort(seriesOrder); const n = l.find((x) => pct(x) < 98), at = n || l[0]; out.book.push({ id: at.id, it: at, title: at.title, sub: (at.authors || [])[0] || "", run: l, done: !n }); }
    for (const a of Jukebox.albums(songs)) out.music.push({ id: a.tracks[0].id, ids: a.tracks.map((x) => x.id), it: a.cover || a.tracks[0], title: a.title, sub: a.artist, run: a.tracks, sq: true });
    // what you're in the middle of, then what's up next on your list, then the newest, and what's finished last
    for (const k in out) {
      for (const x of out[k]) {
        x.k = k; if (k === "film") x.done = pct(x.run[0]) >= 98;
        const begun = k !== "music" && !x.done && x.run.some((r) => pct(r) > 1);
        x.rank = x.done ? 3 : begun ? 0 : k !== "music" && Pages.state(S.items[x.id]) === "next" ? 1 : 2;
        x.when = Math.max(...x.run.map((r) => (x.rank === 0 || x.rank === 3 ? r.opened_at : r.added_at) || 0));
      }
      out[k].sort((a, b) => a.rank - b.rank || b.when - a.when);
    }
    if (kind !== "all") return out[kind];
    const all = Object.values(out), l = all.flat().filter((x) => x.rank === 0).sort((a, b) => b.when - a.when);
    for (const r of [1, 2, 3]) { const by = all.map((a) => a.filter((x) => x.rank === r)); for (let i = 0; by.some((a) => i < a.length); i++) for (const a of by) if (a[i]) l.push(a[i]); }     // (a kind at a time, so a pile of new albums doesn't push out the films)
    return l;
  }
  const tile = (x, i) => `<button class="pcw-t ${x.sq ? "sq" : ""}" data-pcw="${i}" data-pcw-ids="${(x.ids || x.run.map((r) => r.id)).slice(0, 80).join(" ")}" style="--c:${colorFor(x.it)}">${pic(x.it)}<span><b>${esc(x.title || "Untitled")}</b><small>${esc(x.sub)}</small></span></button>`;
  function wall() {
    list = tiles(); put = 0;
    const box = q(".pcw-wall"), n = Math.max(3, Math.min(8, Math.floor(innerWidth / 150)));
    hs = Array(n).fill(0); box.innerHTML = "<div></div>".repeat(n);
    q(".pcw-mix").hidden = kind !== "music" || !list.length;
    q(".pcw-none").hidden = !!list.length;
    more();
  }
  function more() {
    const cols = q(".pcw-wall").children, html = hs.map(() => "");
    for (const end = Math.min(list.length, put + 60); put < end; put++) { const x = list[put], c = hs.indexOf(Math.min(...hs)); html[c] += tile(x, put); hs[c] += x.sq ? 1 : 1.5; }
    html.forEach((h, c) => cols[c].insertAdjacentHTML("beforeend", h));
    mark();
  }
  function mark() {
    const ids = ready() ? ons().map((x) => String(x.id)) : [];
    for (const t of el.querySelectorAll(".pcw-t")) { const on = t.dataset.pcwIds.split(" ").some((i) => ids.includes(i)); if (t.classList.contains("on") !== on) t.classList.toggle("on", on); }
  }

  /* ---------------- what's on there */
  // a list: a book can have music under it, on a smaller deck of its own; otherwise one thing
  function ons() {
    if (!st) return [];
    const w = wait && { ...wait, waiting: true, time: 0, duration: 0 }, k = w && w.k, as = (n) => (st[n] ? { ...st[n], k: n } : null);
    const v = k ? (k === "video" ? w : null) : as("video"), m = k === "music" ? w : as("music"), b = k === "book" ? w : k === "video" ? null : as("book");
    if (v && (k || !v.paused || !m || m.paused)) return [v];
    return [b, m].filter(Boolean);
  }
  const now0 = () => ons()[0] || null;
  const lastSeen = () => {       // the video you watched last and haven't finished: offered at the top
    const x = Object.values(S.items).filter((it) => watchable(it) && it.has_file && !isCopy(it) && !it.watched && placeOf(it) && now() - (it.opened_at || 0) < 14 * 86400).sort((a, b) => b.opened_at - a.opened_at)[0], on = now0();
    return x && !(on && on.id === x.id) ? x : null;
  };
  const why = () => (err ? [err, ""] : !st ? ["Asking your computer…", ""] : st.other ? [`The computer is on ${st.other}'s profile`, "Its player is theirs until it's switched back."] : !st.app ? ["Babel isn't open on the computer", "Open it there first, then come back here."] : ["Nothing's on the computer", "Tap a cover to put it in."]);
  const ready = () => !!st && !err && !st.other && st.app;
  /* the deck: the small player's cassette (minitape.js), with room for the cover, the time line and the volume. Nothing on: empty, waiting for a tape */
  const reel = (x, full) => `${full ? `<circle cx="${x}" cy="24" r="16" class="pcw-tape"/>` : ""}<g class="pcw-turn" style="transform-origin:${x}px 24px"><circle cx="${x}" cy="24" r="9" fill="#fff"/><path d="M${x} 15v6M${x - 7.8} 28.5l5.2-3M${x + 7.8} 28.5l-5.2-3" stroke="#15172c" stroke-width="3" fill="none"/></g>`;
  const reels = (full) => `<i class="pcw-win"><svg aria-hidden="true" viewBox="0 0 180 48"><rect width="180" height="48" rx="24" fill="#15172c"/>${reel(30, full)}${reel(150, full)}</svg></i>`;
  const empty = (w) => `<section class="pcw-deck none"><div class="pcw-label"><h1>${esc(w[0])}</h1>${w[1] ? `<p>${esc(w[1])}</p>` : ""}${reels(false)}</div></section>`;
  const EJECT = svg('<path d="M12 5l8 9H4z"/><rect x="4" y="17" width="16" height="3"/>', 22), CHEV = (d) => svg(`<path class="ln" d="${d}"/>`, 34);
  const readable = (it) => !!it && ["epub", "pdf", "cbz", "cbr", "cb7", "cbt"].includes(String(it.file_type || "").toLowerCase());
  /* a book open there: its pages turn from here, and its text (a PDF's or a comic's page) gets bigger or smaller */
  function book(x) {
    const it = S.items[x.id], [tc, ta] = Tape.look((x.title || "") + (x.sub || "")), key = (d, html, name, cls = "") => `<button class="${cls}" data-pcw-do="${d}" aria-label="${name}" ${x.waiting ? "disabled" : ""}>${html}</button>`, ahead = x.rtl && !x.scroll ? "left" : "right";
    const page = (d) => key(d, CHEV(x.scroll ? (d === "left" ? "M5 15l7-7 7 7" : "M5 9l7 7 7-7") : d === "left" ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"), d === ahead ? "Next page" : "Page before", d === ahead ? "pp" : "");
    return `<section class="pcw-deck book" data-k="book" style="--tc:${tc};--ta:${ta}"><div class="pcw-label"><div class="pcw-say">${it && it.has_cover ? `<span class="pcw-cov" style="--c:${colorFor(it)}">${pic(it)}</span>` : ""}<div><h1>${esc(x.title || "A book")}</h1><p>${esc(x.sub || "")}</p>${x.waiting ? `<p class="pcw-wait">Opening it…</p>` : `<p data-ch></p>`}</div></div>${reels(true)}</div>
      ${x.waiting ? "" : `<div class="pcw-line"><span data-t></span><input type="range" data-pcw-r="seek" min="0" max="1000" step="1" aria-label="Where you are in it"><span data-d></span></div>`}
      <div class="pcw-keys flip">${page("left")}${page("right")}</div>
      ${x.waiting ? "" : `<div class="pcw-keys size">${key("stop", EJECT, "Close the book")}${key("less", svg('<rect x="4" y="10.500" width="16" height="3"/>', 22), "Smaller")}<span><small>${x.kind === "epub" ? "Text size" : "Page size"}</small><b data-size></b></span>${key("more", svg('<rect x="4" y="10.500" width="16" height="3"/><rect x="10.500" y="4" width="3" height="16"/>', 22), "Bigger")}</div>`}</section>`;
  }
  function top(x, two) {
    if (x.k === "book") return book(x);
    const it = x.id && S.items[x.id], a = it && !it.has_cover && it.kind === "music" ? Jukebox.albums(Object.values(S.items)).find((o) => o.tracks.includes(it)) : null, c = a ? a.cover : it, vid = x.k === "video", [tc, ta] = Tape.look((x.title || "") + (x.sub || ""));
    const key = (d, html, name, cls = "") => `<button class="${cls}" data-pcw-do="${d}" aria-label="${name}" ${x.waiting ? "disabled" : ""}>${html}</button>`;
    return `<section class="pcw-deck ${two ? "two" : ""}" data-k="${x.k}" style="--tc:${tc};--ta:${ta}"><div class="pcw-label"><div class="pcw-say">${c && c.has_cover ? `<span class="pcw-cov ${vid ? "" : "sq"}" style="--c:${colorFor(c)}">${pic(c)}</span>` : ""}<div><h1>${esc(x.title || "Playing")}</h1><p>${esc(x.sub || "")}</p>${x.waiting ? `<p class="pcw-wait">Putting it on…</p>` : ""}</div></div>${reels(true)}</div>
      ${x.waiting ? "" : `<div class="pcw-line"><span data-t></span><input type="range" data-pcw-r="seek" min="0" max="1000" step="1" aria-label="Where it is"><span data-d></span></div>`}
      <div class="pcw-keys">${key("stop", EJECT, "Stop it")}${key("prev", I.prev, "Before")}${key("b10", "−10", "Back 10 seconds")}${key("toggle", svg(I.pause, 28), "Pause", "pp")}${key("f30", "+30", "Forward 30 seconds")}${key("next", I.next, "Next")}</div>
      ${x.skip ? `<button class="pcw-skip" data-pcw-do="skip">${esc(x.skip)}</button>` : ""}
      ${x.waiting ? "" : `${x.volume == null ? "" : `<div class="pcw-line">${I.vol}<input type="range" data-pcw-r="volume" min="0" max="${vid ? 130 : 100}" step="1" aria-label="The computer's volume"></div>`}
      <div class="pcw-words">${vid ? `${x.subs.length || x.audio.length > 1 ? `<button data-pcw-do="picks">Subtitles</button>` : ""}<button data-pcw-do="full">Full screen</button>` : `<button data-pcw-do="shuffle" aria-pressed="${!!x.shuffle}">Shuffle</button>`}</div>`}</section>`;
  }
  const set = (e, k, v) => { if (e && e[k] !== v) e[k] = v; };
  function paint() {
    if (!el) return;
    const l0 = ready() ? ons() : [], x = l0[0] || null, h = q(".pcw-top"), l = ready() && kind !== "music" && kind !== "book" ? lastSeen() : null, w = why();
    const sig = JSON.stringify(x ? l0.map((x) => [x.k, x.id, x.title, x.waiting, x.skip, x.shuffle, x.volume == null, (x.subs || []).length, (x.audio || []).length, x.rtl, x.scroll, x.kind]) : w);
    if (h._s !== sig) { h._s = sig; h.innerHTML = x ? l0.map((o, i) => top(o, i > 0)).join("") : empty(w); mark(); }
    el.classList.toggle("on", !!x); el.classList.toggle("off", !ready());
    const hand = q(".pcw-hand"), hs1 = l ? l.id + "|" + l.last_location : "";
    if (hand._s !== hs1) { hand._s = hs1; hand.hidden = !l; hand.dataset.id = l ? l.id : ""; if (l) { const [tc, ta] = Tape.look(l.kind === "tv" ? (l.series || l.title) + ep(l) : l.title + (l.year || "")); hand.style.setProperty("--tc", tc); hand.style.setProperty("--ta", ta); } hand.innerHTML = l ? `<i style="--c:${colorFor(l)}">${pic(l)}</i><span><b>Keep watching on the computer</b><small>${esc([l.kind === "tv" ? l.series || l.title : l.title, l.kind === "tv" ? ep(l) : "", "from " + clock(placeOf(l))].filter(Boolean).join(", "))}</small></span>` : ""; }
    for (const o of l0) if (!o.waiting) times(o, q(`.pcw-deck[data-k=${o.k}]`));
  }
  const wind = (dk, part) => { const [r1, r2] = dk.querySelectorAll(".pcw-tape"), n = part * 10; if (r1) { r1.setAttribute("r", (21 - n).toFixed(1)); r2.setAttribute("r", (11 + n).toFixed(1)); } };      // (the tape winds from one reel to the other)
  const place = (x, part) => (x.pages ? "Page " + (Math.round(part * (x.pages - 1)) + 1) : Math.round(part * 100) + "%");
  function pages(x, dk) {
    const s = dk.querySelector("[data-pcw-r=seek]"), part = drag === "seek" ? s.value / 1000 : x.part || 0, z = x.size || {};
    wind(dk, part); dk.style.setProperty("--turn", turned * 120 + "deg");
    if (drag !== "seek") { s.value = part * 1000; s.style.setProperty("--p", part * 100 + "%"); }
    set(s, "disabled", !x.jump); set(dk.querySelector("[data-t]"), "textContent", place(x, part)); set(dk.querySelector("[data-d]"), "textContent", x.pages ? String(x.pages) : ""); set(dk.querySelector("[data-ch]"), "textContent", x.chapter || "");
    set(dk.querySelector("[data-size]"), "textContent", (z.now || 100) + "%"); set(dk.querySelector("[data-pcw-do=less]"), "disabled", z.now <= z.min); set(dk.querySelector("[data-pcw-do=more]"), "disabled", z.now >= z.max);
  }
  function times(x, dk) {
    if (!dk) return;
    if (x.k === "book") return pages(x, dk);
    const q = (w) => dk.querySelector(w), s = q("[data-pcw-r=seek]"), v = q("[data-pcw-r=volume]"), p = q(".pp");
    if (!s) return;
    wind(dk, x.duration ? (drag === "seek" ? s.value / 1000 : x.time / x.duration) : 0); dk.classList.toggle("go", !x.paused);
    if (drag !== "seek") { s.value = x.duration ? x.time / x.duration * 1000 : 0; s.style.setProperty("--p", s.value / 10 + "%"); set(q("[data-t]"), "textContent", clock(x.time)); }
    set(q("[data-d]"), "textContent", x.duration ? clock(x.duration) : "");
    if (v && drag !== "volume") { v.value = x.k === "video" ? x.volume : x.volume * 100; v.style.setProperty("--p", v.value / v.max * 100 + "%"); }
    if (p._p !== !!x.paused) { p._p = !!x.paused; p.innerHTML = svg(x.paused ? I.play : I.pause, 28); p.setAttribute("aria-label", x.paused ? "Play" : "Pause"); }
  }

  /* ---------------- asking and telling */
  const said = (e) => (e.offline ? "Your computer can't be reached" : e.message === "not found" ? "Babel on your computer needs its update first" : e.message);
  async function look() {
    const n = ++asked;
    try {
      const s = await api("GET", "/sync/remote"); if (n !== asked || !el || Date.now() < busy) return;
      st = s; err = ""; beat = Date.now();
      if (wait) {
        const x = s[wait.k];
        if (wait.k === "book" && !("book" in s)) { wait = null; toast("It's open on the computer"); }       // (a Babel there from before 30 Dec: no keys for books yet)
        else if (x && wait.ids.includes(x.id) && (wait.k !== "video" || x.duration > 0)) {
          const at = wait.at; wait = null;
          if (at && Math.abs(x.time - at.t) > 6) { x.time = at.t; send({ do: "video", action: "seekto", value: at.t / at.d }); }      // (handed over from here: to the same second)
        } else if (Date.now() > wait.until) { wait = null; toast("It didn't start on the computer. Try it once more."); }
      }
    } catch (e) { if (n !== asked || !el) return; err = said(e); }
    paint();
  }
  async function send(body) {
    busy = Date.now() + 700; asked++;
    try { await api("POST", "/sync/remote", body); } catch (e) { busy = 0; toast(said(e)); return false; }
    setTimeout(look, 750);
    return true;
  }
  async function start(w, body) {
    if (w) { wait = { ...w, until: Date.now() + 20000 }; paint(); const b = q(".pcw-in"); if (b) b.scrollTop = 0; }
    if (w && w.k === "music" && st && st.video) await send({ do: "video", action: "stop" });
    const ok = await send(body);
    if (!ok && w) { wait = null; paint(); }
    return ok;
  }
  const about = (it) => ({ k: "video", id: it.id, ids: [it.id], title: it.kind === "tv" ? it.series || it.title : it.title, sub: it.kind === "tv" ? ep(it) : it.year || "" });
  async function songs(ids, shuffle) {
    // (it takes 500 at most: from a bigger library, a different 500 each time)
    if (shuffle) { ids = [...ids]; for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; } }
    ids = ids.slice(0, 500); const f = S.items[ids[0]]; if (!f) return false;
    open(); return start({ k: "music", id: shuffle ? null : f.id, ids, title: shuffle ? "Your music, shuffled" : f.album || f.title, sub: shuffle ? "" : f.album_artist || (f.authors || [])[0] || "" }, { do: "songs", ids, shuffle: !!shuffle });
  }
  async function play(it) {
    if (it.kind === "music") return songs([it.id]);
    if (watchable(it)) { open(); return start(about(it), { do: "open", id: it.id }); }
    if (readable(it)) { open(); return start({ k: "book", id: it.id, ids: [it.id], title: it.title, sub: (it.authors || [])[0] || "", kind: it.file_type }, { do: "open", id: it.id }); }
    if (await send({ do: "open", id: it.id })) toast(`${it.title || "It"} is open on the computer`);
  }
  /* the video you're watching here goes on there, from the same second. True when the computer took it */
  async function hand(it, t, d) {
    const ops = S.ops.filter((o) => o.id === it.id);
    if (ops.length) try { await api("POST", "/sync/push", { ops, jops: [], aops: [], now: now() }); S.ops = S.ops.filter((o) => !ops.includes(o)); saveOps(); } catch (e) { toast(said(e)); return false; }
    if (!(await send({ do: "open", id: it.id }))) return false;
    open(); wait = { ...about(it), at: t > 5 ? { t, d } : null, until: Date.now() + 20000 }; paint();
    return true;
  }

  /* ---------------- the page */
  function open() {
    if (el) return;
    el = document.createElement("div"); el.className = "pcw"; el.setAttribute("role", "dialog"); el.setAttribute("aria-label", "On the computer");
    el.innerHTML = `<div class="pcw-in"><header class="pcw-head"><button class="pcw-x" aria-label="Back">${I.back}</button><b>On the computer</b></header><div class="pcw-top"></div><button class="pcw-hand" hidden></button>
      <button class="pcw-mix" hidden>${svg(I.play, 20)}Shuffle all my music</button><div class="pcw-wall"></div><p class="pcw-none" hidden>Nothing of this kind on the computer.</p></div>
      <nav class="pcw-nav">${KINDS.map(([k, n]) => `<button data-pcw-k="${k}" aria-pressed="${k === kind}"><span>${n}</span></button>`).join("")}</nav>`;
    document.body.append(el); document.body.classList.add("pcw-on");
    el.addEventListener("click", click);
    el.addEventListener("input", (e) => { const r = e.target.dataset.pcwR; if (!r) return; drag = r; e.target.style.setProperty("--p", e.target.value / e.target.max * 100 + "%"); const dk = e.target.closest(".pcw-deck"), x = ons().find((o) => o.k === dk.dataset.k); if (r === "seek" && x) { set(dk.querySelector("[data-t]"), "textContent", x.k === "book" ? place(x, e.target.value / 1000) : clock(x.duration * e.target.value / 1000)); wind(dk, e.target.value / 1000); } });
    el.addEventListener("change", (e) => { const r = e.target.dataset.pcwR; if (!r) return; const dk = e.target.closest(".pcw-deck"), x = ons().find((o) => o.k === dk.dataset.k); drag = ""; if (!x || !st[x.k]) return; const v = Number(e.target.value), o = st[x.k];
      if (x.k === "book") { o.part = v / 1000; return send({ do: "book", action: "goto", value: o.part }); }
      if (r === "seek") { o.time = v / 1000 * o.duration; send({ do: x.k, action: x.k === "video" ? "seekto" : "seek", value: v / 1000 }); } else { o.volume = x.k === "video" ? v : v / 100; send({ do: x.k, action: "volume", value: o.volume }); } });
    q(".pcw-in").addEventListener("scroll", (e) => { const b = e.target; if (put < list.length && b.scrollTop + b.clientHeight > b.scrollHeight - 900) more(); }, { passive: true });
    paint(); wall(); look();
    let n = 0; timer = setInterval(() => { if (document.hidden) return; const o = !wait && ons().find((x) => x.k !== "book"); if (o && !o.paused && Date.now() > busy) { st[o.k].time = Math.min(o.duration || 1e9, o.time + 1); if (!S.eink) paint(); } if (++n % 2 === 0) look(); }, 1000);
    if (typeof placeBrowser === "function") placeBrowser();
  }
  function close() {
    if (!el) return;
    clearInterval(timer); asked++; el.remove(); el = null; st = null; wait = null; err = ""; drag = "";
    document.body.classList.remove("pcw-on"); if (typeof placeBrowser === "function") placeBrowser();
  }
  function click(e) {
    const t = e.target, d = t.closest("[data-pcw-do]"), x = d && ons().find((o) => o.k === d.closest(".pcw-deck").dataset.k);
    if (t.closest(".pcw-x")) return close();
    const k = t.closest("[data-pcw-k]"); if (k) { kind = k.dataset.pcwK; for (const b of el.querySelectorAll("[data-pcw-k]")) b.setAttribute("aria-pressed", b === k); wall(); paint(); const b = q(".pcw-in"), y = q(".pcw-wall").offsetTop - 60; if (b.scrollTop > y) b.scrollTop = y; return; }
    if (t.closest(".pcw-hand")) { const it = S.items[t.closest(".pcw-hand").dataset.id]; return it && hand(it, placeOf(it), placeOf(it) / Math.max(.0001, it.progress || 0)); }
    if (t.closest(".pcw-mix")) return songs(Object.values(S.items).filter((i) => i.kind === "music" && i.has_file).map((i) => i.id), true);
    const c = t.closest("[data-pcw]"); if (c) { const o = list[c.dataset.pcw]; return ready() && o && !(wait && wait.id === o.id) ? (o.k === "music" ? songs(o.ids) : play(S.items[o.id])) : undefined; }
    if (!d || !x || !st[x.k]) return;
    if (x.k === "book") return leaf(d.dataset.pcwDo);
    const o = st[x.k], a = d.dataset.pcwDo, go = (action, value) => { paint(); send({ do: x.k, action, value }); };
    if (a === "toggle") { o.paused = !o.paused; return go(x.k === "video" ? "pause" : "toggle"); }
    if (a === "b10" || a === "f30") { const by = a === "b10" ? -10 : 30; o.time = Math.max(0, Math.min(o.duration || 1e9, o.time + by)); return x.k === "video" ? go("seek", by) : o.duration && go("seek", o.time / o.duration); }
    if (a === "full") return go("fullscreen");
    if (a === "shuffle") { o.shuffle = !o.shuffle; return go("shuffle"); }
    if (a === "stop") { st[x.k] = null; return go("stop"); }
    if (a === "picks") return picks(o);
    go(a);         // (prev, next, skip)
  }
  function leaf(a) {
    const o = st.book, z = o.size;
    if (a === "stop") { st.book = null; paint(); return send({ do: "book", action: "close" }); }
    if (a === "less" || a === "more") { const by = z.step * (a === "more" ? 1 : -1); z.now = Math.max(z.min, Math.min(z.max, by > 0 ? Math.floor(z.now / z.step) * z.step + by : Math.ceil(z.now / z.step) * z.step + by)); paint(); return send({ do: "book", action: "size", value: z.now }); }
    const on = (a === "right") !== !!(o.rtl && !o.scroll); turned += on ? 1 : -1; paint(); send({ do: "book", action: a });       // (left, right; the place itself comes back from there)
  }
  function picks(v) {
    const sel = (a, l, name) => { const on = l.find((t) => t.selected || t.sel || t.on);
      return `<label class="field"><span>${name}</span><select data-pcw-s="${a}">${a === "subs" ? `<option value="off">Off</option>` : ""}${l.map((t) => `<option value="${esc(t.id)}" ${t === on ? "selected" : ""}>${esc(t.label || t.title || t.lang || t.id)}</option>`).join("")}</select></label>`; };
    const w = handyCard("rcp", `<h3>On the computer</h3>${v.subs.length ? sel("subs", v.subs, "Subtitles") : ""}${v.audio.length > 1 ? sel("audio", v.audio, "Sound") : ""}<div class="ka-row"><button class="btn" data-x>Done</button></div>`);
    w.addEventListener("change", (e) => { const a = e.target.dataset.pcwS; if (a) send({ do: "video", action: a, value: e.target.value }); });
  }

  const can = (it) => !!(S.conn.token && it && it.has_file);
  const button = (it) => (can(it) ? `<button class="btn sm" data-rc-open="${it.id}">🖥 ${watchable(it) || it.kind === "music" ? "Play" : "Open"} on the computer</button>` : "");
  document.addEventListener("click", (e) => {
    const t = e.target;
    if (t.closest?.("[data-remote]")) return open();
    const o = t.closest?.("[data-rc-open]"); if (o) { const it = S.items[o.dataset.rcOpen]; if (it) { o.disabled = true; play(it).finally(() => (o.disabled = false)); } }
  });
  let turn = 0; addEventListener("resize", () => { clearTimeout(turn); turn = setTimeout(() => { if (el && hs.length !== Math.max(3, Math.min(8, Math.floor(innerWidth / 150)))) wall(); }, 200); });
  const back0 = window.Native.onBack;
  window.Native.onBack = () => { if (el && !Reader.open && !document.querySelector(".keep-ask")) { close(); return true; } return back0 ? back0() : false; };
  return { open, close, play, button, songs, hand, can: (it) => can(it) && watchable(it), get on() { return !!el; }, state: () => ({ st, wait, kind, n: list.length }) };
})();
