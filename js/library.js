/* 27 Dec 2026: the Library as drawers of cards, and beside it My list: what you're in the middle of, what's up next, on hold,
   and what's on this phone. My list is drawn as the Journal's Now page was (its cards: Journal.listCard). */
window.Library = (() => {
  const svg = (d) => `<svg aria-hidden="true" viewBox="0 0 24 24">${d}</svg>`;
  const PHONE = svg('<rect x="7" y="3" width="10" height="18" rx="2"/><path d="M11 18h2"/>'), DOWN = svg('<path d="M6 9l6 6 6-6"/>'), FIND = svg('<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>');
  // drawer: its name, and which shelf and kind of the library it holds
  const DRAWERS = [["show", "TV shows", "video", "tv"], ["book", "Books", "books", "book"], ["film", "Films", "video", "movie"], ["comic", "Comics", "books", "graphic"], ["article", "Articles", "articles", "all"], ["music", "Music", "music", "all"]];
  const Z = { page: "lib", tab: "now", drawer: "", by: {}, ...load("library-page.json", {}) };
  const keep = () => store("library-page.json", { page: Z.page, tab: Z.tab, drawer: Z.drawer, by: Z.by });
  let finding = false;
  const drawer = (k) => DRAWERS.find((d) => d[0] === k);
  const dividers = (d) => [...(d[2] === "music" ? [] : [["none", "No dividers"]]), ...LIB.groups[d[2]].filter(([k]) => k !== "none")];
  const by = (d) => (dividers(d).some(([k]) => k === Z.by[d[0]]) ? Z.by[d[0]] : dividers(d)[0][0]);
  function groupsOf(d) { S.area = d[2]; S.kind = d[3]; S.groupBy = by(d); return libList(); }

  /* ---------------- a drawer's cards: a series or a show is one card */
  function line(it, run) {
    if (it.kind === "tv") {
      const eps = run.map((i) => S.items[i]), n = Pages.nextOf(eps), ns = new Set(eps.map((x) => x.season ?? 1)), at = n || eps[eps.length - 1], st = Pages.state(at), begun = eps.some((x) => pct(x) > 1);
      const where = n && begun ? `${Pages.seasonName(n.season ?? 1)}, episode ${n.episode ?? "?"} next` : ns.size > 1 ? `${ns.size} seasons` : Pages.seasonName(at.season ?? 1);
      return [where, !n ? "Watched" : st === "next" ? "Up next" : st === "hold" ? "On hold" : st === "dropped" ? "Dropped" : ""];
    }
    const st = W.status(it);
    return [run.length > 1 ? `${it.series_index ? `#${+it.series_index} ` : ""}${it.title || ""}` : byline(it) || it.journal || "", st[0] === "new" ? "" : st[1]];
  }
  function card(it, run) {
    const many = run.length > 1 || it.kind === "tv", here = run.some((i) => hereAny(S.items[i]));
    if (many) Deck.stacks[it.id] = { k: seriesKey(it.series), n: run.length, ids: run };
    return `<button class="dr-card" ${many ? `data-lay-series="${it.id}"` : `data-item="${it.id}"`}>${cover(it, false)}<span class="t"><b>${esc((many && it.series) || it.title || "Untitled")}</b><small>${esc(line(it, run).filter(Boolean).join(" · "))}</small></span>${here ? `<i aria-label="On this phone">${PHONE}</i>` : ""}</button>`;
  }
  function cards(groups, max, named) {
    let html = "", n = 0, more = false;
    for (const [name, items] of groups) {
      if (n >= max) { more = true; break; }
      if (named) html += `<h3>${esc(name)}</h3>`;
      for (let i = 0; i < items.length;) {
        const it = items[i], k = inSeries(it) ? seriesKey(it.series) : ""; let j = i + 1;
        if (k) while (j < items.length && inSeries(items[j]) && seriesKey(items[j].series) === k && items[j].kind === it.kind) j++;
        if (n >= max) { more = true; break; }
        const run = items.slice(i, j); n++; i = j;
        html += card(run.find((x) => W.status(x)[0] !== "done") || run[0], run.map((x) => x.id));
      }
    }
    return { html, more, n };
  }
  const said = (d) => [(LIB.sorts.find(([k]) => k === S.sort) || LIB.sorts[0])[1], by(d) === "none" || d[2] === "music" ? "" : "by " + dividers(d).find(([k]) => k === by(d))[1].toLowerCase(), S.coll ? (S.coll === "wish" ? "Wishlist" : collName(S.coll)) : ""].filter(Boolean).join(" · ");
  function inside(d) {
    const g = groupsOf(d), r = d[2] === "music" ? null : cards(g, S.limit, by(d) !== "none");
    return `<div class="dr-in"><button class="dr-set" data-dr-set="${d[0]}"><span>${esc(said(d))}</span>${DOWN}</button>
      ${!g.length ? `<p class="dr-none">Nothing here.${S.coll ? ` <button class="btn sm" data-lib-clear>Show everything</button>` : ""}</p>` : r ? r.html + (r.more ? `<button class="btn more" id="more">Show more</button>` : "") : `<div class="dr-music">${Jukebox.html(g)}</div>`}</div>`;
  }
  function found() {
    const all = DRAWERS.map((d) => { const g = groupsOf(d); return [d, g]; }).filter(([, g]) => g.length);
    return all.length ? all.map(([d, g]) => { const r = d[2] === "music" ? null : cards([["", g.flatMap(([, l]) => l).filter((x, i, l) => l.indexOf(x) === i)]], S.limit, false); return `<section class="dr k-${d[0]} on"><h2>${d[1]}</h2><div class="dr-in">${r ? r.html + (r.more ? `<button class="btn more" id="more">Show more</button>` : "") : `<div class="dr-music">${Jukebox.html(g)}</div>`}</div></section>`; }).join("")
      : `<p class="empty">Nothing matches “${esc(S.q)}”.</p>`;
  }
  function body() {
    if (S.q.trim()) return found();
    const html = DRAWERS.map((d) => `<section class="dr k-${d[0]} ${Z.drawer === d[0] ? "on" : ""}" id="dr-${d[0]}"><button class="dr-top" data-dr="${d[0]}" aria-expanded="${Z.drawer === d[0]}"><b>${d[1]}</b><i aria-hidden="true"></i></button>${Z.drawer === d[0] ? inside(d) : ""}</section>`).join("");
    const d = drawer(Z.drawer); if (d) { S.area = d[2]; S.kind = d[3]; }
    return html + `<button class="btn dr-send" id="sendPc">⬆ Send a file to your computer</button>`;
  }
  const head = () => `<header class="lt"><button data-lt="lib" ${Z.page === "lib" ? 'aria-current="page"' : ""}>Library</button><button data-lt="list" ${Z.page === "list" ? 'aria-current="page"' : ""}>My list</button>
    ${Z.page === "lib" ? `<button class="tk-rnd ${finding || S.q ? "on" : ""}" data-lt-find aria-label="Search the Library" aria-expanded="${!!(finding || S.q)}">${FIND}</button>` : ""}</header>`;
  function render(v) {
    Deck.stacks = {};
    if (Z.page === "list") v.innerHTML = head() + list();
    else v.innerHTML = `${uploadsHtml()}${head()}${finding || S.q ? `<input id="q" class="lt-q" type="search" placeholder="Title, author, show" aria-label="Search the Library" value="${esc(S.q)}">` : ""}<div id="libBody">${body()}</div>`;
    if (window.Pick) Pick.paint();
  }
  function order(k) {
    const d = drawer(k), opt = (l, cur) => l.map(([a, n]) => `<option value="${esc(a)}" ${String(cur) === String(a) ? "selected" : ""}>${esc(n)}</option>`).join("");
    handyCard("dr-ask", `<h3>${esc(d[1])}</h3><label class="field"><span>In order</span><select id="sort">${opt(LIB.sorts, S.sort)}</select></label>
      <label class="field"><span>Dividers</span><select data-dr-by="${k}">${opt(dividers(d), by(d))}</select></label>
      <label class="field"><span>Only show</span><select id="libColl">${opt([["", "Everything"], ["wish", "Wishlist"], ...(S.colls || []).map((c) => [c.id, c.name])], S.coll || "")}</select></label>
      <div class="ka-row"><button class="btn primary" data-x>Done</button></div>`);
  }

  /* ---------------- My list */
  const TABS = [["now", "Now"], ["next", "Up next"], ["hold", "On hold"], ["here", "On phone"]];
  const STATE = { now: "reading", next: "next", hold: "hold" };
  const nameOf = (l) => [l.kind, String(l.title || "").trim().toLowerCase(), l.season ?? ""].join("|");
  function rows(tab) {
    const l = S.log.filter((x) => x.kind !== "writing" && Journal.statusOf(x) === STATE[tab] && !(tab === "now" && x.kind !== "show" && x.item_id && S.items[x.item_id] && pct(S.items[x.item_id]) >= 98));
    if (tab !== "next") return l.sort((a, b) => (b.updated_at || 0) - (a.updated_at || 0));
    const o = S.nextOrder || [], at = (x) => { const i = o.indexOf(nameOf(x)); return i < 0 ? 1e6 : i; };          // (your order; new ones go to the end)
    return l.sort((a, b) => at(a) - at(b) || (a.updated_at || 0) - (b.updated_at || 0));
  }
  function first(l) { S.nextOrder = [nameOf(l), ...rows("next").map(nameOf).filter((k) => k !== nameOf(l))].slice(0, 300); saveState(); }
  function marquee(n) {
    const tk = S.jstyle === "tickets", bits = Z.tab === "here"
      ? [[fmtSize(Object.values(S.files).reduce((a, b) => a + b, 0) || 1), "on this " + (WEB ? "device" : "phone")], ...(A && A.freeSpace && A.freeSpace() ? [[fmtSize(A.freeSpace()), "free"]] : [])]
      : [[rows("now").length, tk ? "now showing" : "in progress"], [rows("next").length, tk ? "coming soon" : "up next"]];
    return tk ? `<div class="tk-marquee"><i class="tk-bulbs"></i><b>Babel's Picture House</b><span>${bits.map(([a, b]) => `<em>${a}</em> ${b}`).join(" <s>·</s> ")}</span><i class="tk-bulbs"></i></div>` : `<div class="jn-sum">${bits.map(([a, b]) => `<span><b>${a}</b> ${b}</span>`).join("")}</div>`;
  }
  /* what's on the phone, as the same tickets: a season is one, the songs are one */
  function hereCards() {
    refreshFiles();
    const { by: size } = OnPhone.sizes(), sort = load("phone-sort", "recent"), g = new Map();
    for (const it of Object.values(S.items)) {
      if (isCopy(it) || it.kind === "broadcast" || !hereAny(it)) continue;
      const k = it.kind === "tv" && it.series ? `t${seriesKey(it.series)}|${it.season ?? 1}` : it.kind === "music" ? "m" : "i" + it.id;
      if (!g.has(k)) g.set(k, []); g.get(k).push(it);
    }
    const all = [...g].map(([k, l]) => ({ k, l: k[0] === "t" ? l.sort(seriesOrder) : l, size: l.reduce((s, x) => s + (size[x.id] || 0) + (copyOf(x) ? size[copyOf(x).id] || 0 : 0), 0), at: Math.max(...l.map((x) => x.opened_at || x.added_at || 0)) })).sort((a, b) => (sort === "size" ? b.size - a.size : b.at - a.at));
    const html = all.slice(0, S.limit).map(({ k, l, size }) => {
      const tv = k[0] === "t", mu = k === "m", n = tv ? Pages.nextOf(l) || l[0] : l[0], many = l.length;
      const kind = tv ? "show" : mu ? "other" : n.kind === "movie" ? "movie" : "book", name = tv ? `TV show · ${Pages.seasonName(n.season ?? 1)}` : mu ? "Music" : { movie: "Film", graphic: n.format === "manga" ? "Manga" : "Comic", article: "Article" }[n.kind] || (n.kind === "tv" ? "TV show" : "Book");
      const go = mu ? "data-ml-music" : tv ? `data-pg-show="${n.id}"` : `data-item="${n.id}"`;
      return Journal.stub(kind, tv ? n.series : mu ? "Music" : n.title, `<button class="jn-cov" ${go}>${mu ? `<span class="cov j-ico" style="--c:#7a2453"><span class="ph">♪</span></span>` : cover(n, false)}</button><div class="jn-t"><small class="jn-k">${esc(name)}</small><button class="jn-title" ${go}>${esc(tv ? n.series : mu ? "Songs on this phone" : n.title || "Untitled")}</button>
        <small class="jn-pp">${tv ? `${many} episode${many > 1 ? "s" : ""}, ` : mu ? `${many} song${many > 1 ? "s" : ""}, ` : ""}${fmtSize(size || 1)}</small>
        <div class="jn-acts">${mu ? "" : `<button class="btn sm primary" data-open="${n.id}">▶ ${tv && n.episode != null ? "Episode " + n.episode : verb(n)}</button>`}<button class="btn sm" data-ml-off="${l.map((x) => x.id).join(",")}">Take off</button></div></div>`);
    }).join("");
    return { n: all.length, sort, html: html + (all.length > S.limit ? `<button class="btn more" id="more">Show more</button>` : "") };
  }
  function list() {
    const tab = Z.tab, tabs = `<div class="seg j-books j-pages ml-tabs">${TABS.map(([k, n]) => `<button data-ml="${k}" class="${k === tab ? "on" : ""}" aria-pressed="${k === tab}">${n}</button>`).join("")}</div>`;
    let html;
    if (tab === "here") {
      const coming = Later.list(), done = OnPhone.finished(), h = hereCards();
      html = `${coming.length ? `<h3 class="j-month">On its way</h3><div class="list" id="dlList">${coming.map(dlRow).join("")}</div>` : ""}
        ${done.length ? `<button class="btn jn-add" data-ph-clear>Clear out what you've finished</button>` : ""}
        ${h.n > 1 ? `<div class="chips ml-sort">${[["recent", "Last opened"], ["size", "Biggest first"]].map(([k, n]) => `<button data-ph-sort="${k}" class="${h.sort === k ? "on" : ""}">${n}</button>`).join("")}</div>` : ""}
        ${h.html || `<p class="empty">Nothing on this ${WEB ? "device" : "phone"} yet. Get something from the Library and it's kept here, for when you're offline.</p>`}`;
    } else {
      const l = rows(tab);
      html = l.length ? l.map((x, i) => Journal.listCard(x, tab, i)).join("") : `<p class="empty">${{ now: "Nothing in progress. Open something in the Library.", next: "Nothing up next. Hold a cover in the Library to put it here.", hold: "Nothing on hold." }[tab]}</p>`;
      if (tab !== "hold") html += `<button class="btn jn-add" id="jNew">＋ Add something that isn't in the Library</button>`;
    }
    return `<div class="jv jn ml">${tabs}${marquee()}${html}</div>`;
  }
  function show(page, tab) { Z.page = page; if (tab) Z.tab = tab; S.limit = 60; keep(); }

  document.addEventListener("click", (e) => {
    const t = e.target.closest?.("[data-lt],[data-lt-find],[data-dr],[data-dr-set],[data-ml],[data-ml-off],[data-ml-music],[data-lib-clear]"); if (!t) return;
    const d = t.dataset, top = () => { $("#view").scrollTop = 0; };
    if (d.lt) { if (d.lt === "lib" && Z.page === "lib") return; show(d.lt); finding = false; S.q = ""; render2(); return top(); }
    if ("ltFind" in d) { finding = !(finding || S.q); S.q = ""; S.limit = 60; render2(); if (finding) $("#q")?.focus(); return; }
    if (d.dr) {
      Z.drawer = Z.drawer === d.dr ? "" : d.dr; S.limit = 60; keep(); render2();
      const el = $("#dr-" + d.dr), v = $("#view"); if (Z.drawer && el) { const y = el.getBoundingClientRect().top - v.getBoundingClientRect().top; if (y < 64 || y > v.clientHeight * .5) v.scrollTop += y - 64; }
      return;
    }
    if (d.drSet) return order(d.drSet);
    if (d.ml) { show("list", d.ml); render2(); return top(); }
    if (d.mlOff) { const l = d.mlOff.split(",").map((i) => S.items[i]).filter(Boolean); Gone.take(l.flatMap((x) => [x, copyOf(x)]).filter((x) => x && onPhone(x)), "Taken off the phone. It stays on the computer."); return render2(); }
    if ("mlMusic" in d) { show("lib"); Z.drawer = "music"; keep(); render2(); return top(); }
    if ("libClear" in d) { S.coll = ""; saveState(); return render2(); }
  });
  document.addEventListener("change", (e) => { const k = e.target.dataset && e.target.dataset.drBy; if (k) { Z.by[k] = e.target.value; keep(); render2(); } });
  const render2 = () => window.render();
  return { render, show, first, rows, get here() { return Z.page === "list" && Z.tab === "here"; }, get now() { return Z.page === "list" && Z.tab !== "here"; } };
})();
