/* 31 Dec 2026: My list, as lists on coloured cards: Now, Up next and On hold; the articles, which are kept apart from
   the rest; what's on this phone; and lists of your own. Your own lists are the Library's collections, so they're on
   the computer too; something can be in several. Inside a list, things are put in order by dragging them (S.listOrder:
   {profile: {list: {l: [names], ts}}}; the computer keeps it, so every device has the same order). */
window.MyList = (() => {
  const svg = (d, w = 2) => `<svg aria-hidden="true" viewBox="0 0 24 24" style="stroke-width:${w}">${d}</svg>`;
  const PLUS = svg('<path d="M12 5v14M5 12h14"/>'), BACK = svg('<path d="M15 5l-7 7 7 7"/>'), TICK = svg('<path d="M5 13l4.5 4.5L19 7"/>', 3), PLAY = svg('<path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/>'), GET = svg('<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>', 2.4);
  const HERE = `<svg class="sl-here" role="img" aria-label="On this ${WEB ? "device" : "phone"}" viewBox="0 0 24 24"><rect x="6" y="2" width="12" height="20" rx="2.5"/><path d="M9 12l2.3 2.3L15.200 10"/></svg>`;
  const DOTS = `<svg aria-hidden="true" class="sl-dots" viewBox="0 0 16 24">${[5, 12, 19].map((y) => `<circle cx="4" cy="${y}" r="2"/><circle cx="12" cy="${y}" r="2"/>`).join("")}</svg>`;
  const PIPE = [["now", "Now", "reading"], ["next", "Up next", "next"], ["hold", "On hold", "hold"]], ST = Object.fromEntries(PIPE.map(([k, , s]) => [k, s]));
  const PAPER = { now: ["#f9d8c4", "#7a1f14"], next: ["#f0d79a", "#5c3a08"], hold: ["#cfe0c3", "#1f4a26"], art: ["#cfdbe6", "#1f4668"], here: ["#c9ebe0", "#0d4a3a"] };
  const OWN = [["#dccbec", "#43235f"], ["#f5c6cf", "#6d1730"], ["#c3d8f2", "#173a66"], ["#e4dfa8", "#4a4508"], ["#cfe6ea", "#124650"], ["#e9d5c0", "#5a3413"]];
  const lists = () => [...(S.colls || [])].sort((a, b) => a.id - b.id);
  const paper = (k) => { const [a, b] = PAPER[k] || OWN[Math.max(0, lists().findIndex((c) => "c" + c.id === k)) % OWN.length]; return `--sp:${a};--si:${b}`; };
  const cut = (e) => (e.it && e.it.kind === "article");
  const same = (a, b) => String(a) === String(b);

  /* ---------------- the order */
  const pid = () => String(Prof.cur ?? 0), clock = () => now() + (S.skew || 0);
  const orders = () => ((S.listOrder ||= {})[pid()] ||= {});
  const order = (k) => (orders()[k] || {}).l || (k === "next" || k === "art-next" ? S.nextOrder || [] : []);
  let sendT = 0;
  function setOrder(k, l) { orders()[k] = { l: [...new Set(l)].slice(0, 500), ts: clock() }; saveState(); clearTimeout(sendT); sendT = setTimeout(send, 1500); }
  async function send() {
    if (!S.conn.token) return;
    const p = pid(); try { const r = await api("POST", "/sync/lists", { order: orders() }); if (p === pid()) merge(r); } catch (e) {}       // (not now: the next sync sees that ours is newer)
  }
  /* after a sync: each list has whichever order is newer, ours or the computer's (an older computer sends none) */
  function merge(d) {
    if (!d.list_order) return;
    const mine = orders(); let ours = false;
    for (const [k, v] of Object.entries(d.list_order)) if (!(mine[k] && mine[k].ts > v.ts)) mine[k] = v;
    for (const [k, v] of Object.entries(mine)) if (v.ts > ((d.list_order[k] || {}).ts || 0) + .01 && v.ts <= clock() + 5) ours = true;
    saveState(); if (ours && d.items) { clearTimeout(sendT); sendT = setTimeout(send, 1500); }
  }

  /* ---------------- what's in each list. e = {key, log, it (what its cover plays), all (the things it stands for), title, sub} */
  const nameOf = (l) => [l.kind, String(l.title || "").trim().toLowerCase(), l.season ?? ""].join("|");
  const live = (l) => S.log.find((x) => same(x.id, l.id)) || S.log.find((x) => nameOf(x) === nameOf(l)) || l;      // (a sync puts new rows in the old ones' place)
  const season = (n) => Pages.seasonName(n ?? 1);
  const how = (it) => { const p = it ? pct(it) : 0; return p >= 98 ? (isVideo(it) ? "Watched" : "Finished") : p > 1 ? p + "%" : ""; };
  const who = (it) => (it.kind === "tv" ? "" : it.kind === "movie" ? it.year || "Film" : byline(it).replace(/ · \d{4}$/, "") || it.journal || "");
  const tvSub = (it, n) => season(n) + (it && it.episode != null && it.kind === "tv" ? `, episode ${it.episode}` : "");
  function fromLog(l) {
    const it = Journal.itemFor(l);
    return { key: nameOf(l), log: l, it, title: l.title, sub: l.kind === "show" ? tvSub(it, l.season) : it ? [who(it), how(it)].filter(Boolean).join(", ") : Journal.kindName(l) };
  }
  const wide = (it) => { const l = it.kind === "tv" ? Pages.seasonOf(it) : []; return l.length ? l : [it]; };
  function fromItem(it) {
    const all = wide(it), at = it.kind === "tv" ? Pages.nextOf(all) || all[0] : it;
    return { key: it.kind === "tv" ? `t|${seriesKey(it.series)}|${it.season ?? 1}` : "i|" + it.id, it: at, all, title: it.kind === "tv" ? it.series || it.title : it.title || "Untitled",
      sub: it.kind === "tv" ? (Pages.nextOf(all) ? tvSub(at, it.season) : season(it.season) + ", watched") : [who(it), how(it)].filter(Boolean).join(", ") };
  }
  const sorted = (l, k, late) => { const o = order(k), at = new Map(o.map((x, i) => [x, i])), lost = late ? 1e6 : -1; return l.sort((a, b) => (at.get(a.key) ?? lost) - (at.get(b.key) ?? lost)); };
  /* k: now, next or hold; art: only the articles, or only the rest */
  function pipe(k, art) {
    const l = S.log.filter((x) => x.kind !== "writing" && Journal.statusOf(x) === ST[k] && !(k === "now" && x.kind !== "show" && x.item_id && S.items[x.item_id] && pct(S.items[x.item_id]) >= 98));
    // (what you haven't placed yourself: on Now and On hold the latest first, on Up next at the end)
    l.sort((a, b) => (k === "next" ? 1 : -1) * ((a.updated_at || 1e12) - (b.updated_at || 1e12)));
    return sorted(l.map(fromLog).filter((e) => !!cut(e) === !!art), (art ? "art-" : "") + k, k === "next");
  }
  function own(k) {
    const g = new Map();
    for (const it of Object.values(S.items)) if (!isCopy(it) && (it.collections || []).some((c) => same("c" + c, k))) { const e = fromItem(it); if (!g.has(e.key)) g.set(e.key, e); }
    return sorted([...g.values()].sort((a, b) => a.it.id - b.it.id), k, true);
  }
  const arts = () => PIPE.flatMap(([k]) => pipe(k, true));
  const nameList = (k) => (PIPE.find((p) => p[0] === k) || [])[1] || (k === "art" ? "Articles" : k === "here" ? "On this " + (WEB ? "device" : "phone") : (lists().find((c) => "c" + c.id === k) || {}).name || "");

  /* ---------------- all of them, as cards */
  const pic = (e) => (e.song ? `<span class="cov j-ico" style="--c:#7a2453"><span class="ph">♪</span></span>` : e.log ? Journal.logCover(e.log, e.it) : cover(e.it, false));
  function card(k, l, big) {
    const names = big ? `<span class="sl-names">${l.slice(0, 3).map((e) => `<span><b>${esc(e.title)}</b><small>${esc(e.log && e.log.kind === "show" && e.it ? `Episode ${e.it.episode ?? "?"}` : e.it ? how(e.it) : "")}</small></span>`).join("")}</span>` : "";
    return `<button class="sl-card ${big ? "big" : ""}" style="${paper(k)}" data-sl="${esc(k)}"><span class="sl-covs">${l.slice(0, 3).map(pic).join("") || `<em>${{ now: "Nothing in progress", next: "Nothing up next", hold: "Nothing on hold", art: "No articles yet", here: "Nothing here yet" }[k] || "Empty"}</em>`}</span>${names}<b class="sl-n">${esc(nameList(k))}</b></button>`;
  }
  function home(head) {
    return `${head().replace("</header>", `<button class="tk-rnd" data-sl-add="next" aria-label="Add something to Up next">${PLUS}</button></header>`)}<div class="sl-home">${card("now", pipe("now"), true)}${card("next", pipe("next"))}${card("hold", pipe("hold"))}${card("art", arts())}${card("here", here().all)}
      ${lists().map((c) => card("c" + c.id, own("c" + c.id))).join("")}<button class="sl-card sl-new" data-sl-new>${PLUS}<b>New list</b></button></div>`;
  }

  /* ---------------- one of them */
  const go = (e) => (!e.it ? `data-log="${esc(e.log.id)}"` : e.it.kind === "tv" ? `data-pg-show="${e.it.id}"` : `data-item="${e.it.id}"`);
  function play(e) {            // what tapping the cover does: play it, or fetch it
    const it = e.it, v = it && verb(it) + " " + e.title;
    if (!it || (!it.has_file && !hereAny(it))) return [go(e), "", e.title];
    if (hereAny(it)) return [`data-open="${it.id}"`, PLAY, v];
    if (canStream(it)) return [`data-stream="${it.id}"`, PLAY, v];
    return S.downloads[it.id] || Later.q()[it.id] ? [go(e), "", e.title] : [`data-get="${it.id}"`, GET, "Get " + e.title];
  }
  const way = (it) => it && !hereAny(it) && (S.downloads[it.id] || Later.q()[it.id]);
  function row(e, n, end) {
    const [act, mark, say] = e.song ? ["data-sl-music", "", "Your songs"] : play(e), p = e.it && !e.song ? pct(e.it) : 0, to = e.song ? "data-sl-music" : go(e);
    return `<div class="sl-row" data-key="${esc(e.key)}">${end ? "" : `<button class="sl-grab" aria-label="Move ${esc(e.title)} up or down">${n ? `<b>${n}</b>` : ""}${DOTS}</button>`}
      <button class="sl-cov" ${act} aria-label="${esc(say)}">${pic(e)}${p > 1 && p < 98 ? `<span class="sl-bar"><i style="width:${p}%"></i></span>` : ""}${mark ? `<span class="sl-play">${mark}</span>` : ""}</button>
      <button class="sl-t" ${to}><b>${esc(e.title)}</b><small>${!end && e.it && hereAny(e.it) ? HERE : ""}${esc([e.sub, way(e.it) ? "on its way" : ""].filter(Boolean).join(", "))}</small></button>${end || `<button class="btn sl-w" data-sl-where aria-label="Which lists ${esc(e.title)} is in">Lists</button>`}</div>`;
  }
  let shown = new Map();         // key -> what's on the page, for its buttons
  const group = (sec, title, l, num, none) => `${title ? `<h2>${title}</h2>` : ""}<div class="sl-sec" data-sec="${sec}">${l.slice(0, S.limit).map((e, i) => { shown.set(e.key, e); return row(e, num ? i + 1 : 0); }).join("")}${l.length ? "" : `<p class="sl-none">${none}</p>`}</div>${l.length > S.limit ? `<button class="btn more" id="more">Show more</button>` : ""}`;
  function inside(k) {
    if (k === "here") return onPhonePage();
    if (k === "art") return PIPE.map(([p, n]) => group("art-" + p, n, pipe(p, true), p === "next", { now: "No article in progress.", next: "Nothing up next. Tap ＋ to choose some.", hold: "Nothing on hold." }[p])).join("");
    if (ST[k]) return group(k, "", pipe(k), k === "next", { now: "Nothing in progress. Open something in the Library.", next: "Nothing up next. Tap ＋, or hold a cover in the Library.", hold: "Nothing on hold." }[k]);
    const l = own(k), a = l.filter(cut), b = l.filter((e) => !cut(e));
    return !l.length ? `<p class="sl-none">Nothing in it yet. Tap ＋ to choose.</p>` : (b.length ? group(k, "", b) : "") + (a.length ? group(k, b.length ? "Articles" : "", a) : "");
  }
  /* what's on the phone: a season is one row, the songs are one */
  function here() {
    refreshFiles();
    const { by: size } = OnPhone.sizes(), sort = load("phone-sort", "recent"), g = new Map();
    for (const it of Object.values(S.items)) {
      if (isCopy(it) || it.kind === "broadcast" || !hereAny(it)) continue;
      const k = it.kind === "tv" && it.series ? `t|${seriesKey(it.series)}|${it.season ?? 1}` : it.kind === "music" ? "m" : "i|" + it.id;
      if (!g.has(k)) g.set(k, []); g.get(k).push(it);
    }
    const all = [...g].map(([key, l]) => {
      if (key[0] === "t") l.sort(seriesOrder);
      const n = l.length, it = key[0] === "t" ? Pages.nextOf(l) || l[0] : l[0], song = key === "m";
      const bytes = l.reduce((s, x) => s + (size[x.id] || 0) + (copyOf(x) ? size[copyOf(x).id] || 0 : 0), 0), at = Math.max(...l.map((x) => x.opened_at || x.added_at || 0));
      return { key, it, l, song, bytes, at, title: song ? "Music" : key[0] === "t" ? it.series : it.title || "Untitled", sub: [song ? `${n} song${n > 1 ? "s" : ""}` : key[0] === "t" ? `${season(it.season)}, ${n} episode${n > 1 ? "s" : ""}` : "", fmtSize(bytes || 1)].filter(Boolean).join(", ") };
    }).sort((a, b) => (sort === "size" ? b.bytes - a.bytes : b.at - a.at));
    return { all, sort };
  }
  function onPhonePage() {
    const { all, sort } = here(), coming = Later.list(), free = A && A.freeSpace && A.freeSpace();
    const used = fmtSize(Object.values(S.files).reduce((a, b) => a + b, 0) || 1);
    const rows = (l) => l.map((e) => row(e, 0, `<button class="btn sl-w" data-sl-off="${e.l.map((x) => x.id).join(",")}">Take off</button>`)).join("");
    const cutHere = all.slice(0, S.limit), a = cutHere.filter((e) => !e.song && cut(e)), b = cutHere.filter((e) => e.song || !cut(e));
    return `<p class="sl-used">${used} used${free ? `, ${fmtSize(free)} free` : ""}</p>
      ${coming.length ? `<h2>On its way</h2><div class="list sl-dl" id="dlList">${coming.map(dlRow).join("")}</div>` : ""}
      ${OnPhone.finished().length ? `<button class="btn sl-wide" data-ph-clear>Clear out what you've finished</button>` : ""}
      ${all.length > 1 ? `<div class="sl-sort">${[["recent", "Last opened"], ["size", "Biggest first"]].map(([k, n]) => `<button data-ph-sort="${k}" class="${sort === k ? "on" : ""}" aria-pressed="${sort === k}">${n}</button>`).join("")}</div>` : ""}
      ${rows(b)}${a.length ? (b.length ? "<h2>Articles</h2>" : "") + rows(a) : ""}${all.length > S.limit ? `<button class="btn more" id="more">Show more</button>` : ""}
      ${all.length ? "" : `<p class="sl-none">Nothing on this ${WEB ? "device" : "phone"} yet. Get something from the Library and it's kept here, for when you're offline.</p>`}`;
  }
  let cur = "", late = false;
  function render(v, k, head) {
    if (drag) { late = true; return; }                    // (a sync came in while something is being dragged: after it's put down)
    if (k && !nameList(k)) { Library.show("list"); k = ""; }        // (that list is gone)
    cur = k; shown = new Map();
    if (!k) { v.innerHTML = home(head); return; }
    v.innerHTML = `<div class="sl-in" style="${paper(k)}"><header><button data-sl="" aria-label="All my lists">${BACK}</button><h1>${esc(nameList(k))}</h1>${k === "here" ? "" : `<button data-sl-add="${esc(k)}" aria-label="Add something">${PLUS}</button>`}${k[0] === "c" ? `<button data-sl-more aria-label="Rename or delete this list">⋯</button>` : ""}</header>${inside(k)}</div>`;
  }

  /* ---------------- which lists something is in */
  function setState(e, k) {              // on Now, Up next or On hold; the one it's already on takes it off
    const l = e.log ? live(e.log) : Journal.forItem(e.it), off = Journal.statusOf(l) === ST[k];
    Journal.setFields(l, { status: off ? "" : ST[k], ...(l.finished ? { finished: null } : {}) }); e.log = l;
    if (!off) { const lk = (cut(e) ? "art-" : "") + k, me = nameOf(l), rest = pipe(k, cut(e)).map((x) => x.key).filter((x) => x !== me); setOrder(lk, k === "next" ? [...rest, me] : [me, ...rest]); }
  }
  /* put on a list some other way (a held cover, its page): it gets its place there and then, not when the computer hears of it */
  function placed(l, st) {
    const k = (PIPE.find((p) => p[2] === st) || [])[0]; if (!k) return;
    const e = fromLog(l), lk = (cut(e) ? "art-" : "") + k; if (order(lk).includes(e.key)) return;
    const rest = pipe(k, cut(e)).map((x) => x.key).filter((x) => x !== e.key); setOrder(lk, k === "next" ? [...rest, e.key] : [e.key, ...rest]);
  }
  const isIn = (all, c) => all.every((x) => ((S.items[x.id] || x).collections || []).some((i) => same(i, c)));
  function where(e) {
    const art = cut(e), it = e.it, all = it && S.items[it.id] ? wide(it) : [];
    const row = () => e.log && live(e.log) || (it && Journal.rowOf(it)) || null;
    let scoring = false;
    const line = (k, n, on, act) => `<button class="sl-to ${on ? "on" : ""}" style="${paper(k)}" ${act} aria-pressed="${on}"><span>${esc(n)}</span>${on ? TICK : ""}</button>`;
    const paint = () => {
      const r = row(), st = r ? Journal.statusOf(r) : "", up = cur && cur !== "here" && shown.has(e.key), sc = r && Journal.scored(r);
      w.querySelector(".ka-card").innerHTML = `<div class="sl-wh">${pic(e)}<h3>Where does ${esc(e.title)} go?</h3></div>
        ${art ? `<h4>Articles</h4>` : ""}<div class="sl-three">${PIPE.map(([k, n, s]) => line(k, n, st === s, `data-to="${k}"`)).join("")}</div>
        ${all.length ? `<h4>Your lists</h4>${lists().map((c) => line("c" + c.id, c.name, isIn(all, c.id), `data-c="${c.id}"`)).join("")}<button class="sl-to new" data-make>${PLUS}<span>New list</span></button>` : ""}
        <div class="sl-acts">${up ? `<button class="btn" data-a="top">↑ Move to the top</button>` : ""}<button class="btn" data-a="fin">✓ Finished</button>${sc !== false ? `<button class="btn" data-a="score">★ ${r && r.score != null ? +r.score : "Score"}</button>` : ""}<button class="btn" data-a="write">✎ Write about it</button></div>
        ${scoring ? `<div class="sl-ten">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => `<button data-n="${n}" class="${r && +r.score === n ? "on" : ""}">${n}</button>`).join("")}</div>` : ""}
        <button class="btn primary sl-wide" data-x>Done</button>`;
    };
    const w = handyCard("sl-ask", ""); paint(); w.onclosed = () => window.render();
    w.addEventListener("click", async (ev) => {
      const b = ev.target.closest("button"); if (!b) return; const d = b.dataset;
      if (d.to) { setState(e, d.to); return paint(); }
      if (d.c) { Colls.put(d.c, all.map((x) => x.id), isIn(all, d.c)); return paint(); }
      if ("make" in d) { await make(all.map((x) => x.id)); return paint(); }
      if (d.n) { const l = row() || Journal.forItem(it); Journal.setFields(l, { score: +l.score === +d.n ? null : +d.n }); scoring = false; return paint(); }
      if (d.a === "score") { scoring = !scoring; return paint(); }
      if (d.a === "top") { const sec = [...document.querySelectorAll(".sl-sec")].find((s) => [...s.children].some((x) => x.dataset.key === e.key)); if (sec) save(sec.dataset.sec, [e.key, ...keysOf(sec.dataset.sec).filter((x) => x !== e.key)]); w.close(); return; }
      if (d.a === "fin") { w.close(); return Journal.move(row() || Journal.forItem(it), "finished"); }
      if (d.a === "write") { w.close(); if (it) return Journal.write(it); return Journal.open(row().id); }
    });
  }
  async function make(items = []) {
    const n = await askText("New list", "Its name", "", "Make it"); if (!n) return null;
    if (lists().some((c) => c.name.toLowerCase() === n.toLowerCase())) { toast(`You already have a list called ${n}`); return null; }
    try { const had = new Set(lists().map((c) => c.id)); await Colls.send("", { name: n, items }); return lists().find((c) => !had.has(c.id)) || null; } catch (e) { Colls.failed(e); return null; }
  }

  /* ---------------- ＋: things from the Library, tapped onto this list */
  function add(k) {
    const st = k === "art" ? "next" : ST[k] ? k : "", c = st ? null : k.slice(1), only = k === "art" ? cut : k !== "next" || cur ? (st ? (e) => !cut(e) : () => true) : () => true;
    const on = (e) => (st ? (() => { const r = Journal.rowOf(e.it); return !!r && Journal.statusOf(r) === ST[st]; })() : isIn(wide(e.it), c));
    const g = new Map();
    for (const it of Object.values(S.items)) if (!isCopy(it) && it.kind !== "broadcast" && it.kind !== "music" && !(typeof AnimeTab !== "undefined" && AnimeTab.managed(it.id))) { const key = it.kind === "tv" ? `t|${seriesKey(it.series)}|${it.season ?? 1}` : "i|" + it.id, was = g.get(key); if (!was || (it.added_at || 0) > (was.added_at || 0)) g.set(key, it); }
    const pool = [...g.values()].sort((a, b) => (b.added_at || 0) - (a.added_at || 0)).map((it) => ({ it, text: [it.title, it.series, byline(it), it.journal].join(" ").toLowerCase() })).filter((x) => only(x));
    const w = handyCard("sl-ask sl-pick", `<h3>Add to ${esc(k === "art" ? "Articles, up next" : nameList(k))}</h3><input type="search" placeholder="${k === "art" ? "Find an article" : "Find it in the Library"}" aria-label="Find it in the Library" autocomplete="off"><div class="sl-found"></div>
      ${st && k !== "art" ? `<button class="btn sl-wide" data-out>It isn't in the Library</button>` : ""}<button class="btn primary sl-wide" data-x>Done</button>`);
    const box = w.querySelector(".sl-found"), q = w.querySelector("input"); let hits = [];
    const paint = () => {
      const words = q.value.trim().toLowerCase().split(/\s+/).filter(Boolean); hits = pool.filter((x) => words.every((y) => x.text.includes(y))).slice(0, 40).map((x) => fromItem(x.it));
      box.innerHTML = hits.map((e, i) => { const y = on(e); return `<button data-i="${i}" class="${y ? "on" : ""}" aria-pressed="${y}">${cover(e.it, false)}<span><b>${esc(e.title)}</b><small>${esc([cut(e) && k !== "art" && st ? "Goes in Articles" : "", e.it.kind === "tv" ? season(e.it.season) : who(e.it)].filter(Boolean).join(", "))}</small></span>${y ? TICK : PLUS}</button>`; }).join("") || `<p class="sl-none">Nothing matches.</p>`;
    };
    paint(); q.oninput = paint; w.onclosed = () => window.render();
    w.addEventListener("click", (ev) => {
      if (ev.target.closest("[data-out]")) { w.close(); return Journal.newLog(ST[st]); }
      const b = ev.target.closest("[data-i]"), e = b && hits[b.dataset.i]; if (!e) return;
      if (st) setState(e, st); else Colls.put(c, wide(e.it).map((x) => x.id), on(e));
      const y = box.scrollTop; paint(); box.scrollTop = y;
    });
  }

  /* ---------------- dragging: by the dots, into any place on the page (in Articles, also from one part to another) */
  let drag = null;
  const secs = () => [...document.querySelectorAll(".sl-in .sl-sec")];
  const keysOf = (sec) => (sec.startsWith("art-") ? pipe(sec.slice(4), true) : ST[sec] ? pipe(sec) : own(sec)).map((e) => e.key);
  // (part of a long list, or one half of your own list, is on the page: the rest keeps its place)
  function save(sec, seen) { const all = keysOf(sec), s = new Set(seen), q = [...seen]; const l = all.filter((k) => s.has(k)).length === seen.length ? all.map((k) => (s.has(k) ? q.shift() : k)) : [...seen, ...all.filter((k) => !s.has(k))]; setOrder(sec, l); }
  function put(e, from, to, seen) {
    if (from !== to) { const l = live(e.log), k = to.slice(4); Journal.setFields(l, { status: ST[k] }); toast(`${e.title}: ${{ now: "on Now", next: "up next", hold: "on hold" }[k]}`); }
    save(to, seen);
  }
  document.addEventListener("pointerdown", (ev) => {
    const g = ev.target.closest?.(".sl-grab"); if (!g || drag || ev.button > 0) return;
    ev.preventDefault(); const row = g.closest(".sl-row"), sec = row.parentElement, r = row.getBoundingClientRect(), e = shown.get(row.dataset.key); if (!e) return;
    const ghost = row.cloneNode(true), hole = document.createElement("div"), view = $("#view");
    ghost.classList.add("sl-ghost"); ghost.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;${row.closest(".sl-in").getAttribute("style")}`; hole.className = "sl-hole"; hole.style.height = r.height + "px";
    document.body.append(ghost); row.after(hole); row.classList.add("sl-lift");                    // (the row stays where it is, folded flat: taking it away would end the touch)
    drag = { id: ev.pointerId, y: ev.clientY, dy: ev.clientY - r.top }; const from = sec.dataset.sec, own2 = secs().filter((s) => s === sec || (cur === "art" && s.dataset.sec !== from));
    const place = () => {
      ghost.style.top = drag.y - drag.dy + "px";
      const s = own2.find((x) => drag.y < x.getBoundingClientRect().bottom) || own2[own2.length - 1];
      // (it goes past a row once its edge is over that row's middle, both ways, so coming back puts it back)
      const top = drag.y - drag.dy, before = [...s.querySelectorAll(".sl-row:not(.sl-lift)")].find((x) => { const q = x.getBoundingClientRect(); return (hole.compareDocumentPosition(x) & 4 ? top + r.height : top) < q.top + q.height / 2; });
      if (before) { if (hole.nextElementSibling !== before) before.before(hole); } else if (hole.parentElement !== s || [...s.querySelectorAll(".sl-row:not(.sl-lift)")].some((x) => hole.compareDocumentPosition(x) & 4)) s.append(hole);
    };
    let raf = 0; const roll = () => { const b = view.getBoundingClientRect(), n = drag.y < b.top + 90 ? -9 : drag.y > b.bottom - 90 ? 9 : 0; if (n) { view.scrollTop += n; place(); } raf = requestAnimationFrame(roll); }; raf = requestAnimationFrame(roll);
    const mv = (q) => { if (q.pointerId !== drag.id) return; drag.y = q.clientY; place(); };
    const end = (q) => {
      if (q.pointerId !== drag.id) return;
      cancelAnimationFrame(raf); for (const [t, f] of [["pointermove", mv], ["pointerup", end], ["pointercancel", end]]) document.removeEventListener(t, f, true);
      const s = hole.parentElement, seen = q.type === "pointercancel" ? null : [...s.children].filter((x) => x === hole || (x.matches(".sl-row") && x !== row)).map((x) => (x === hole ? e.key : x.dataset.key));
      ghost.remove(); hole.remove(); row.classList.remove("sl-lift"); drag = null; const y = view.scrollTop, was = keysOf(from);
      if (seen && (s !== sec || seen.join("\n") !== was.filter((k) => seen.includes(k)).join("\n"))) put(e, from, s.dataset.sec, seen); else if (!late) return;
      late = false; window.render(); view.scrollTop = y;
    };
    for (const [t, f] of [["pointermove", mv], ["pointerup", end], ["pointercancel", end]]) document.addEventListener(t, f, true);
  });
  document.addEventListener("keydown", (ev) => {              // (a keyboard: the arrows move it)
    const g = ev.target.closest?.(".sl-grab"), n = { ArrowUp: -1, ArrowDown: 1 }[ev.key]; if (!g || !n) return;
    ev.preventDefault(); const row = g.closest(".sl-row"), sec = row.parentElement.dataset.sec, l = [...row.parentElement.querySelectorAll(".sl-row")].map((x) => x.dataset.key), i = l.indexOf(row.dataset.key), j = i + n; if (j < 0 || j >= l.length) return;
    [l[i], l[j]] = [l[j], l[i]]; save(sec, l); window.render(); [...document.querySelectorAll(".sl-row")].find((x) => x.dataset.key === l[j])?.querySelector(".sl-grab").focus();
  });

  document.addEventListener("click", async (ev) => {
    const t = ev.target.closest?.("[data-sl],[data-sl-new],[data-sl-add],[data-sl-more],[data-sl-where],[data-sl-off],[data-sl-music]"); if (!t) return;
    const d = t.dataset, to = (k) => { Library.show("list", k); window.render(); $("#view").scrollTop = 0; };
    if ("sl" in d) return to(d.sl);
    if ("slNew" in d) { const c = await make(); if (c) { to("c" + c.id); add("c" + c.id); } return; }
    if (d.slAdd) return add(d.slAdd);
    if ("slWhere" in d) { const e = shown.get(t.closest(".sl-row").dataset.key); if (e) where(e); return; }
    if ("slMusic" in d) return Library.music();
    if (d.slOff) { const l = d.slOff.split(",").map((i) => S.items[i]).filter(Boolean); Gone.take(l.flatMap((x) => [x, copyOf(x)]).filter((x) => x && onPhone(x)), "Taken off the phone. It stays on the computer."); return window.render(); }
    const c = lists().find((x) => "c" + x.id === cur); if (!c) return;
    const a = await askKeep(c.name, "What's in it stays in your library either way.", [["Rename", "name"], ["Delete the list", "del", "danger"], ["Cancel", null]]); if (!a) return;
    const n = a === "name" ? await askText("Rename the list", "Its new name", c.name) : ""; if (a === "name" && !n) return;
    try { await Colls.send("/" + c.id, a === "del" ? { delete: true } : { name: n }); if (a === "del") Library.show("list"); } catch (e) { Colls.failed(e); }
    window.render();
  });
  return { render, merge, placed, where: (it) => where(fromItem(it)) };
})();
