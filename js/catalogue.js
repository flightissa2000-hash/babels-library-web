/* The catalogue on the phone: the computer's (discover.js), phone-sized. One page for each department (tap its tab, or the
   red word in the masthead for the next one): rows you slide along, then the genres. One search looks in all six. Beside
   them your own pages: the Shopping list (ipt.js) and Still airing (shows.js). The looking up is the computer's. */
const Catalogue = (() => {
  const C = { tab: "shop", view: "", cat: "book", q: "", who: "", subjects: {}, subject: {}, yfrom: "", yto: "", years: false, seq: 0 };
  const CATS = [["book", "Book", "books", "Books", "#f08a6b"], ["manga", "Manga", "manga", "Manga", "#8fc7d9"], ["comic", "Comic", "comics", "Comics", "#9fd18b"],
    ["movie", "Movie", "films", "Movies", "#f2b06b"], ["tv", "TV", "shows", "TV", "#b9a3e8"], ["animation", "Animation", "animation", "Animation", "#e0b4e8"]];
  const YOURS = [["wish", "Shopping list", "#f2d27a"], ["airing", "Still airing", "#e79ab8"]];
  const PROMO = [["sequel", "Sequels just out", "To books on your shelves"], ["author", "New from your authors", ""], ["nyt", "New York Times bestsellers", ""], ["hardcover", "Readers' favourites", "This season, on Hardcover"], ["new", "New", "From this year and last"]];
  const dept = () => CATS.find((d) => d[0] === C.cat) || CATS[0], noun = () => dept()[2];
  const next = () => CATS[(CATS.indexOf(dept()) + 1) % CATS.length];
  const itemNo = (t) => { let h = 7; for (const c of String(t || "")) h = (h * 31 + c.charCodeAt(0)) >>> 0; return `${(h % 9000) + 1000}-${String.fromCharCode(65 + (h % 26))}`; };
  const thisYear = new Date().getFullYear();
  const norm = (t) => String(t || "").toLowerCase().replace(/^(the|a|an)\s+/, "").replace(/[^a-z0-9]+/g, "");
  const same = (x) => norm(x.title);
  const note = (t) => `<p class="empty ct-none">${t}</p>`;
  const wished = () => Object.values(S.items).filter((i) => i.wanted && !i.has_file);
  let flip = false;      // (the word turns over when it changes)

  const pathOf = (path, params) => `/sync/cat/${path}?${new URLSearchParams({ cat: C.cat, ...params })}`;
  const get = (path, params) => api("GET", pathOf(path, params));
  const yq = () => ({ ...(C.yfrom ? { from: C.yfrom } : {}), ...(C.yto ? { to: C.yto } : {}) });
  const kept = (p) => (typeof Online !== "undefined" && Online.recall(p)) || null;      // what came last time, kept on the phone
  const seen = {}, fresh = {};        // path → its last answer this session, and when (asked again only after 10 minutes)
  const coverSrc = (r) => r.poster ? "/cover/" + +r.poster : "/catcover?" + new URLSearchParams({ u: /^https:\/\//.test(r.cover || "") ? r.cover : "", isbn: r.isbn || "", t: r.title || "", a: (r.authors || [])[0] || "" });
  // (a cover the computer is still fetching is asked for twice more before giving up)
  window.ctCover = (im) => { const n = +(im.dataset.n || 0); if (n >= 2) return im.remove(); im.dataset.n = n + 1; im.style.visibility = "hidden"; im.onload = () => { im.style.visibility = ""; }; setTimeout(() => { if (im.isConnected) im.src = im.src.replace(/&try=\d$/, "") + "&try=" + (n + 1); }, 4000 * (n + 1)); };

  /* the entries on screen, by number (the same one keeps its number when a list comes again, so nothing is redrawn for that) */
  const shown = [], at = new Map();
  function reg(r, cat) {
    if (!r.cat) r.cat = cat || C.cat;
    const k = [r.cat, r.title, r.year, r.index, (r.authors || [])[0], r.why].join("|");
    let i = at.get(k); if (i == null) { i = shown.length; at.set(k, i); }
    const was = shown[i];
    if (was && was !== r) { if (was._have && !r.have) r.have = was.have; if (was._list && !r.list) r.list = was.list; }       // (what you just did here isn't undone by an answer that was on its way)
    shown[i] = r;
    return i;
  }
  const isShow = (r) => r.cat === "tv" || (r.cat === "animation" && r.form !== "movie");
  const tagOf = (r, i) => (r.have === "owned" ? `<span class="ct-tag got">In your library</span>` : isShow(r) ? Shows.buttons(r, i) : r.have === "wanted" ? `<span class="ct-tag got">✓ On your list</span>` : `<button class="ct-tag" data-ct-want="${i}">＋ Add to list</button>`);
  // a catalogue entry: the cover (stamped if it's yours or wanted, a NEW! burst if it's from this year or last), its number, and its button
  function card(r, cat) {
    const i = reg(r, cat), isNew = r.year && +r.year >= thisYear - 1;
    return `<div class="ct-card ${r.have ? "have-" + r.have : ""}">${r.have === "owned" ? "" : `<button class="ct-x" data-ct-ignore="${i}" aria-label="Not for me: don't show it again">✕</button>`}${r.why ? `<div class="ct-why">${esc(r.why)}</div>` : ""}
      <button class="ct-cov" data-ct-info="${i}"><img loading="lazy" alt="" src="${esc(coverSrc(r))}" onerror="ctCover(this)"><span>${esc((r.title || "?").slice(0, 40))}</span>
        ${isNew ? `<i class="ct-new">New!</i>` : ""}${r.have === "owned" ? `<i class="ct-stamp">On your shelf</i>` : r.have === "wanted" ? `<i class="ct-stamp want">Wanted</i>` : ""}</button>
      <span class="ct-no">No. ${itemNo(r.title)}${r.index != null ? ` · ${r.cat === "manga" || r.cat === "comic" ? "Vol." : "Book"} ${+r.index}` : ""}${r.rating ? ` · ★ ${(+r.rating).toFixed(1)}` : ""}</span>
      <b>${esc(r.title)}</b><small>${esc([(r.authors || [])[0], r.year].filter(Boolean).join(" · ")) || "&nbsp;"}</small>${r.series ? `<small class="ct-ser">${esc(r.series)}</small>` : ""}
      <span class="ct-foot"><span data-ct-tag="${i}">${tagOf(r, i)}</span><button class="ct-peek" data-ct-info="${i}">More info →</button></span></div>`;
  }
  const retag = (r) => { const i = shown.indexOf(r); document.querySelectorAll(`[data-ct-tag="${i}"]`).forEach((e) => { e.innerHTML = tagOf(r, i); }); };
  const grid = (l, cat) => `<div class="ct-grid">${l.map((r) => card(r, cat)).join("")}</div>`;
  /* one row of a department: a strip you slide along, or all of it */
  const row = (key, title, sub, l, all = "", cat = "") => (l.length ? `<section class="ct-row" data-row="${key}"><div class="ct-rowh"><h2>${esc(title)}</h2>${sub ? `<small>${esc(sub)}</small>` : ""}${all ? `<button data-ct-view="${all}">See all</button>` : l.length > 4 ? `<button data-ct-all>See all</button>` : ""}</div>
      <div class="ct-strip">${l.map((r) => card(r, cat)).join("")}</div></section>` : "");
  // new answers replace a part of the page only when they differ, and a strip stays where you slid it
  function put(box, html) {
    if (!box || box._html === html) return;
    const was = {}; box.querySelectorAll("[data-row]").forEach((r) => { was[r.dataset.row] = [r.querySelector(".ct-strip").scrollLeft, r.classList.contains("all")]; });
    box._html = html; box.innerHTML = html;
    box.querySelectorAll("[data-row]").forEach((r) => { const a = was[r.dataset.row]; if (!a) return; if (a[1]) { r.classList.add("all"); const b = r.querySelector("[data-ct-all]"); if (b) b.textContent = "Show less"; } r.querySelector(".ct-strip").scrollLeft = a[0]; });
  }
  /* a list: last time's at once, then the computer's; one it's still filling in ("pending") is asked for again until it's done */
  function list(p, id, paint) {
    const here = () => id === C.seq && S.tab === "catalogue", old = seen[p] || kept(p);
    if (old) { seen[p] = old; paint(old); }
    if (old && fresh[p] && Date.now() - fresh[p] < 600000) return;
    const ask = async (n) => {
      let r;
      try { r = await api("GET", p); } catch (e) { if (here() && !old && !seen[p]) paint({ items: [], error: e.message }); return; }
      if (!r || !r.items) r = { items: Array.isArray(r) ? r : [] };
      if (r.items.length || !seen[p]) seen[p] = r;
      if (!r.pending) fresh[p] = Date.now();
      if (!here()) return;
      if (r.items.length || !(old && old.items && old.items.length)) paint(r);
      if (r.pending && n < 12) setTimeout(() => { if (here()) ask(n + 1); }, 3500);
    };
    ask(0);
  }

  /* ---------------------------------------------------------------- the page */
  const mine = () => String((S.conn.token || "").slice(-6)) + (typeof Prof !== "undefined" ? Prof.cur : "");
  const key = () => [C.tab, C.tab === "shop" ? C.view : "", C.cat, C.who, C.q, C.yfrom, C.yto, mine()].join("|");
  let owner = "";
  function render(v, again) {
    if (owner !== mine()) { owner = mine(); for (const k in seen) { delete seen[k]; delete fresh[k]; } }          // (another profile: other shelves, other lists)
    // the page is there already (a sheet over it was closed, a sync came in): it stays as it is, with the list's count brought up to date
    if (!again && v._ct === key() && v.querySelector("#ctBody")) {
      const c = v.querySelector(".ct-count"), n = wished().length; if (c) { c.textContent = n || ""; c.hidden = !n; }
      if (C.tab === "wish" && C.pad) C.pad();
      return;
    }
    v._ct = key();
    const [, word] = dept(), nx = next(), season = ["Winter", "Spring", "Summer", "Fall"][Math.floor(new Date().getMonth() / 3)], n = wished().length;
    v.innerHTML = `<div class="ct-head"><header class="ct-mast">
        <div class="ct-issue"><span>${season} ${thisYear} edition</span><span>Mail-order ${esc(noun())} · browse free</span></div>
        <h1><small>Babel's</small> Big <button class="ct-word${flip ? " flip" : ""}" data-ct-next type="button" aria-label="Showing ${esc(noun())}. Tap for ${esc(nx[2])}">${esc(word)}</button> <button class="ct-swap" data-press="news" type="button" aria-label="Catalogue. Tap for the News">Catalogue</button></h1>
        <form class="ct-find" id="ctSearch" role="search"><input id="ctQ" type="search" enterkeyhint="search" aria-label="Search the whole catalogue" placeholder="Search every department…" value="${C.tab === "find" ? esc(C.q) : ""}" autocomplete="off"><button>Search</button></form></header>
      <nav class="ct-views ct-tabs">${CATS.map(([k, , , l, col]) => `<button data-ct-dept="${k}" class="${["shop", "who"].includes(C.tab) && C.cat === k ? "on" : ""}" style="--tab:${col}"><b>${l}</b></button>`).join("")}<span class="ct-gap"></span>
        ${YOURS.map(([k, l, col]) => `<button data-ct-view="${k}" class="${C.tab === k || (k === "wish" && C.tab === "seed") ? "on" : ""}" style="--tab:${col}"><b>${l}</b>${k === "wish" ? `<span class="ct-count" ${n ? "" : "hidden"}>${n || ""}</span>` : ""}</button>`).join("")}</nav></div><div id="ctBody"></div>`;
    flip = false;
    if (window.__pressFlip) { window.__pressFlip = false; requestAnimationFrame(() => { const w = document.querySelector(".ct-swap"); if (w) w.classList.add("flip"); }); }
    requestAnimationFrame(() => { const o = document.querySelector(".ct-tabs .on"); if (o) o.parentElement.scrollLeft = Math.max(0, o.offsetLeft - 60); });      // (the row is wider than the phone)
    const id = ++C.seq, body = $("#ctBody");
    C.pad = null;
    if (C.tab !== "wish") Ipt.watch(null);
    if (C.tab !== "seed") Ipt.unwatchSeeding();
    if (C.tab !== "airing") Shows.leave();
    if (["wish", "seed", "airing"].includes(C.tab) && !S.conn.token) { body.innerHTML = note("This comes from your computer: pair this phone first (Settings)."); return; }
    if (C.tab === "wish") return wishPage(body);
    if (C.tab === "airing") return Shows.airingPage(body);
    if (C.tab === "seed") {
      body.innerHTML = `<button class="ct-back" data-ct-view="wish">← Shopping list</button><div id="ctSeed"></div>`;
      Ipt.seeding((html) => { const b = $("#ctSeed"); if (b && S.tab === "catalogue" && C.tab === "seed") b.innerHTML = html; });
      return;
    }
    if (C.tab === "find") return findPage(body, id);
    const back = `<button class="ct-back" data-ct-view="">← All ${esc(noun())}</button>`;
    if (C.tab === "who") {
      body.innerHTML = `${back}<div class="ct-promo"><b>Everything by ${esc(C.who)}</b><span>All we could find. The ones on your shelves are stamped; add the rest to your list.</span></div><div id="ctWho">${note("Looking through the catalogues…")}</div>`;
      get("byauthor", { name: C.who }).then((r) => { if (id === C.seq) put($("#ctWho"), r.items.length ? grid(r.items) : note(`Nothing more by ${esc(C.who)} in the catalogues we can reach.`)); }).catch((e) => { if (id === C.seq) put($("#ctWho"), note(esc(e.message))); });
      return;
    }
    if (C.view) return viewPage(body, back, id);
    shopPage(body, id);
  }
  function go(tab, view = "") { C.tab = tab; C.view = view; render($("#view"), true); $("#view").scrollTop = 0; }

  /* a department: what's new, what's popular, what goes with your shelves, then the genres */
  function shopPage(body, id) {
    const promos = pathOf("promos", {}), aisle = (s) => pathOf("browse", { subject: s });
    body.innerHTML = `<div id="ctNew">${note(`Fetching new ${esc(noun())}…`)}</div><div id="ctNew2"></div><div id="ctSoon"></div><div id="ctTrend"></div><div id="ctSer"></div><div id="ctAuth"></div><div id="ctShelf"></div>`;
    const above = () => new Set(((seen[promos] || {}).items || []).map(same));
    const trend = (r) => { const a = above(); put($("#ctTrend"), row("trend", "Trending this month", "", r.items.filter((x) => !a.has(same(x))), "trending")); };     // (without what's in the rows above)
    const newer = (r) => { const a = above(), p = (seen[promos] || {}).items || []; put($("#ctNew2"), p.some((x) => x.kind_promo === "new") ? "" : row("p-new", `New ${noun()}`, "Published this year", r.items.filter((x) => !a.has(same(x))), "new")); };
    list(promos, id, (r) => {
      const by = {}; for (const [k] of PROMO) by[k] = r.items.filter((x) => (x.kind_promo || "new") === k);
      PROMO.forEach(([k], n) => {            // (a row of one or two leads the next row instead: its line says why it's there)
        const nx = PROMO.slice(n + 1).find(([q]) => by[q].length);
        if (by[k].length && by[k].length < 4 && nx) { by[nx[0]] = [...by[k], ...by[nx[0]]]; by[k] = []; }
      });
      put($("#ctNew"), PROMO.map(([k, l, sub]) => row("p-" + k, k === "new" ? `New ${noun()}` : l, sub, by[k], k === "new" ? "new" : "")).join("")
        + (r.items.length ? "" : r.error ? note(esc(r.error)) : r.pending ? note(`Fetching new ${esc(noun())}…`) : note("Nothing new lately. Check back soon!")));
      if (C.cat === "book" && seen[aisle("new")]) newer(seen[aisle("new")]);
      if (seen[aisle("trending")]) trend(seen[aisle("trending")]);
    });
    list(aisle("trending"), id, trend);
    if (C.cat === "book") list(aisle("new"), id, newer);
    if (C.cat === "animation" && S.conn.token) api("GET", "/sync/nyaa/schedule").then((r) => {
      if (id === C.seq) put($("#ctSoon"), row("soon", "Coming out this week", "Next episodes", r.items.filter((x) => x.at > Date.now() / 1000).slice(0, 30).map((x) => ({ ...Shows.comingItem(x), why: `${new Date(x.at * 1000).toLocaleString(undefined, { weekday: "short", hour: "numeric", minute: "2-digit" })} · Ep ${x.ep}` })), "coming"));
    }).catch(() => {});
    if (C.cat === "book") {
      list("/sync/cat/series", id, (r) => put($("#ctSer"), row("series", "Complete the set", "The next missing books of series you've started", (r.items || []).flatMap((g) => (g.missing || []).slice(0, 1).map((x) => ({ series: g.series, ...x }))), "series")));
      list("/sync/cat/authors", id, (r) => put($("#ctAuth"), row("authors", "More by your authors", "From the authors you read most", (r.items || []).flatMap((a) => (a.books || []).slice(0, 2)), "authors")));
    }
    shelves(id);
  }
  async function shelves(id) {
    const cat = C.cat, p = pathOf("subjects", {}), clean = (l) => (l || []).filter((x) => !["trending", "new"].includes(x.key));       // (those have their own rows)
    if (!C.subjects[cat]) {
      const old = kept(p);
      if (old && old.length) C.subjects[cat] = clean(old);
      else { try { C.subjects[cat] = clean(await get("subjects", {})); } catch (e) { return; } }
      if (id !== C.seq) return;
    }
    const l = C.subjects[cat], box = $("#ctShelf");
    if (!l.length || !box) return;
    if (!l.some((x) => x.key === C.subject[cat])) C.subject[cat] = l[0].key;
    box.innerHTML = `<div class="ct-rowh"><h2>By genre</h2><small>${C.yfrom || C.yto ? `${esc(C.yfrom || "…")} to ${esc(C.yto || thisYear)}` : "Any year"}</small><button data-ct-yearbar>Choose years</button></div>${yearBar()}
      <div class="ct-genres">${l.map((x) => `<button data-ct-sub="${esc(x.key)}" class="${x.key === C.subject[cat] ? "on" : ""}">${esc(x.label)}</button>`).join("")}<button data-ct-sub="surprise">Surprise me</button></div><div id="ctBrowse"></div>`;
    if (C.toShelf) { C.toShelf = false; box.scrollIntoView({ block: "start" }); }
    browse(id);
  }
  function browse(id) {
    const cat = C.cat, sub = C.subject[cat], turn = (C.turn = (C.turn || 0) + 1), box = $("#ctBrowse");
    box._html = ""; box.innerHTML = note("Stocking this shelf…");
    list(pathOf("browse", { subject: sub, ...yq() }), id, (r) => { if (turn === C.turn) paintBrowse(r, sub); });
  }
  function paintBrowse(r, sub) {
    put($("#ctBrowse"), r.items.length ? `<div class="ct-restock"><span>${r.items.length} ${esc(noun())} on this shelf</span><button class="btn sm" data-ct-restock="${esc(sub)}">↻ Restock</button></div>${grid(r.items)}${r.pending ? note("More arriving…") : ""}`
      : r.error ? note(esc(r.error)) : r.pending ? note("Stocking this shelf…") : note("Nothing new on this shelf."));
  }
  // a span of years for the genres and for a search; empty means any year
  function yearBar() {
    const on = C.yfrom || C.yto;
    return `<form class="ct-years" id="ctYears" ${C.years || on ? "" : "hidden"}><label>From <input name="from" inputmode="numeric" maxlength="4" placeholder="any" value="${esc(C.yfrom)}"></label><label>to <input name="to" inputmode="numeric" maxlength="4" placeholder="${thisYear}" value="${esc(C.yto)}"></label><button>Apply</button>
      ${on ? `<button type="button" data-ct-years="-">Any year</button>` : ""}<span>${[["Last 5 years", thisYear - 4, thisYear], ["2010s", 2010, 2019], ["2000s", 2000, 2009], ["1990s", 1990, 1999], ["Before 1970", "", 1970]].map(([l, a, b]) => `<button type="button" data-ct-years="${a}-${b}">${l}</button>`).join("")}</span></form>`;
  }
  function setYears(a, b) {
    const ok = (v) => (/^\d{4}$/.test(String(v || "").trim()) ? String(v).trim() : "");
    C.yfrom = ok(a); C.yto = ok(b); C.toShelf = C.tab === "shop";
    render($("#view"), true);
  }

  /* one row of a department, in full */
  function viewPage(body, back, id) {
    const v = C.view;
    if (v === "coming") { body.innerHTML = back + `<div id="ctCom"></div>`; return Shows.comingPage($("#ctCom")); }
    if (v === "series" || v === "authors") {
      const ser = v === "series";
      body.innerHTML = `${back}<div class="ct-rowh"><h2>${ser ? "Complete the set" : "More by your authors"}</h2></div><p class="ct-lead">${ser ? "The books missing from each series on your shelves. Series you have in full aren't shown." : "More from the authors you read most."}</p><div id="ctAll">${note("Looking through the catalogues…")}</div>`;
      return list("/sync/cat/" + v, id, (r) => put($("#ctAll"), (r.items || []).map((g) => `<section class="ct-sec"><div class="ct-sech"><b>${esc(ser ? g.series : g.author)}</b><small>${ser ? esc((g.authors || []).join(", ")) + ((g.have || []).length ? ` · you own no. ${g.have.map((x) => +x).join(", ")}` : "") : `${g.books.length} more ${g.books.length === 1 ? "book" : "books"}`}</small></div>${grid((ser ? g.missing : g.books) || [], "book")}</section>`).join("")
        + ((r.items || []).length ? (r.pending ? note("More arriving…") : "") : r.pending ? note("Fetching…") : note(r.error ? esc(r.error) : ser ? (r.complete ? "You have every book of every series we know about!" : "No series on your shelves yet.") : "Nothing more found by your authors yet."))));
    }
    // new / trending: everything (for new: the front page's and the "new this year" shelf together)
    const isNew = v === "new", sub = isNew ? "new" : "trending", got = {};
    body.innerHTML = `${back}<div class="ct-rowh"><h2>${isNew ? `New ${esc(noun())}` : "Trending this month"}</h2><small id="ctN"></small><button data-ct-restock="${sub}">↻ Refresh</button></div><div id="ctAll">${note("Fetching…")}</div>`;
    const show = () => {
      const have = new Set(), l = [...((got.p || {}).items || []), ...((got.a || {}).items || [])].filter((x) => !have.has(same(x)) && have.add(same(x)));
      $("#ctN").textContent = l.length ? `${l.length} ${noun()}` : "";
      put($("#ctAll"), l.length ? grid(l) : (isNew && !got.p) || !got.a || got.a.pending || (got.p || {}).pending ? note("Fetching…") : note(esc((got.a || {}).error || "Nothing here right now.")));
    };
    if (isNew) list(pathOf("promos", {}), id, (r) => { got.p = r; show(); });
    list(pathOf("browse", { subject: sub }), id, (r) => { got.a = r; show(); });
  }
  async function restock(btn) {
    const sub = btn.dataset.ctRestock, whole = !!C.view, id = C.seq, was = btn.textContent, params = { subject: sub, ...(whole ? {} : yq()) };
    btn.disabled = true; btn.textContent = "Restocking…";
    try {
      const r = await api("POST", `/sync/cat/restock?${new URLSearchParams({ cat: C.cat, ...params })}`), p = pathOf("browse", params);
      if (r && r.items && r.items.length) seen[p] = r;
      delete fresh[p];
      if (id !== C.seq) return;
      if (whole) return render($("#view"), true);
      if (r && r.items) paintBrowse(r, sub);
      if (r && r.pending) browse(id);
      const s = $("#ctShelf"); if (s) s.scrollIntoView({ block: "start", behavior: "smooth" });
    } catch (e) { toast(e.offline ? "Restocking needs your computer" : e.message); }
    if (btn.isConnected) { btn.disabled = false; btn.textContent = was; }
  }

  /* the search: every department at once, the open one first; each fills in as it answers */
  function findPage(body, id) {
    const order = [...CATS].sort((a, b) => (b[0] === C.cat) - (a[0] === C.cat)), left = new Set(order.map((c) => c[0])), bad = [];
    let found = 0;
    body.innerHTML = `<div class="ct-rowh"><h2>“${esc(C.q)}”</h2><button data-ct-yearbar>Choose years</button></div><p class="ct-lead" id="ctFinding">Searching every department…</p>${yearBar()}${order.map((c) => `<div data-find="${c[0]}"></div>`).join("")}`;
    for (const [cat, , nn, label] of order) {
      get("search", { cat, q: C.q, ...yq() }).then((r) => {
        const l = Array.isArray(r) ? r : r.items || [];
        if (id !== C.seq) return;
        found += l.length;
        put(body.querySelector(`[data-find="${cat}"]`), row("f-" + cat, label, `${l.length} found`, l.map((x) => ({ ...x, cat: x.cat || cat })), "", cat));
      }).catch(() => bad.push(nn)).finally(() => {
        left.delete(cat);
        const f = $("#ctFinding"); if (id !== C.seq || !f) return;
        f.textContent = left.size ? `Still looking in ${order.filter((c) => left.has(c[0])).map((c) => c[2]).join(", ")}…`
          : (found ? `${found} found` : `Nothing by that name${C.yfrom || C.yto ? " in those years" : ""}. Try fewer words.`) + (bad.length ? ` · couldn't reach ${bad.join(", ")}` : "");
      });
    }
  }

  /* the Shopping list (ipt.js draws it), with what you've hidden from the catalogue at its foot */
  function wishPage(body) {
    body.innerHTML = `<div class="shop"><div class="shop-head"><h2>My shopping list</h2><button class="shop-b" data-ct-view="seed">Seeding & storage</button></div><div id="ctPad"></div><div id="ctIgn"></div>
      <p class="shop-note">Only you see this list. Check looks on IPTorrents, through your computer's VPN: clear matches download by themselves, the rest wait here for your OK. When the real one arrives, it takes the wanted one's place on your shelves.</p></div>`;
    C.pad = () => { const p = $("#ctPad"); if (!p || C.tab !== "wish") return; const html = Ipt.list(wished()); if (html !== p._html) { const open = [...p.querySelectorAll("details[open]")].map((d) => d.dataset.k); p._html = html; p.innerHTML = html; open.forEach((k) => p.querySelector(`details[data-k="${k}"]`)?.setAttribute("open", "")); } };
    C.pad();
    Ipt.watch(() => { if ($("#ctPad") && S.tab === "catalogue" && C.tab === "wish") C.pad(); else Ipt.watch(null); });
    api("GET", "/sync/cat/ignored").then((l) => { const b = $("#ctIgn"); if (b && l.length) b.innerHTML = `<details class="ct-ign"><summary>${l.length} ${l.length === 1 ? "title" : "titles"} hidden from the catalogue</summary>${l.map((x) => `<p>${esc(x.title)} <button data-ct-unignore="${esc(x.title)}">Show again</button></p>`).join("")}</details>`; }).catch(() => {});
  }

  // fetched ahead (after a sync), so the catalogue opens with its covers and lists already here
  async function warm() {
    for (const [path, params] of [["promos", {}], ["browse", { subject: "trending" }], ["subjects", {}]]) {
      const p = pathOf(path, params);
      if (fresh[p] && Date.now() - fresh[p] < 600000) continue;
      try { const r = await get(path, params); if (path !== "subjects" && !r.pending) { fresh[p] = Date.now(); if (r.items && r.items.length) seen[p] = r; }
        for (const x of (r.items || []).slice(0, 10)) { const im = new Image(); im.src = coverSrc(x); } } catch (e) { return; }
    }
  }

  /* ---------------------------------------------------------------- one entry's page */
  const paras = (t) => String(t || "").split(/\n{2,}|\n/).filter((x) => x.trim()).map((x) => `<p>${esc(x)}</p>`).join("");
  const fold = (h, t) => (t ? `<details class="ct-fold" ${t.length < 500 ? "open" : ""}><summary>${h}</summary>${paras(t)}</details>` : "");
  async function info(r) {
    const sh = $("#sheet"), i = reg(r), who = (r.authors || []).join(", "), cat = r.cat;
    sh.innerHTML = `<div class="sheet-bar"><button class="back" data-close>‹</button><h2>${esc(r.title)}</h2></div>
      <div class="it-body ct-info"><div class="ct-info-top"><span class="ct-big"><img alt="" src="${esc(coverSrc(r))}" onerror="ctCover(this)"></span>
        <div><h3>${esc(r.title)}</h3><p>${esc([who, r.year].filter(Boolean).join(" · "))}</p>${r.series ? `<p class="hint">${esc(r.series)}${r.index != null ? " #" + +r.index : ""}</p>` : ""}
        <p id="ctRating" class="hint">${r.rating ? "★ " + (+r.rating).toFixed(1) : ""}</p><p id="ctGenre" class="hint"></p>
        <div data-ct-tag="${i}">${r.have === "owned" && isShow(r) && !r.mal ? `<span class="ct-tag got">In your library</span> ${Shows.buttons(r, i)}` : tagOf(r, i)}</div></div></div>
        <div id="ctEps"></div>
        <div id="ctAbout">${r.blurb ? paras(r.blurb) : `<p class="hint">Looking it up…</p>`}</div>
        <div id="ctSeries"></div>
        <div class="btns" id="ctLinks">${who && ["book", "manga", "comic"].includes(cat) ? `<button class="btn" data-ct-author="${esc((r.authors || [])[0])}">More by ${esc((r.authors || [])[0])}</button>` : ""}</div></div>`;
    sh.hidden = false; sh.scrollTop = 0;
    const box = $("#ctAbout"), here = () => box.isConnected && !sh.hidden;
    if (isShow(r) && S.conn.token) Shows.episodes($("#ctEps"), r);
    seriesOf(r);
    try {
      const d = await get("info", { cat, title: r.title, author: (r.authors || [])[0] || "", wiki: r.wiki || "", isbn: r.isbn || "", link: r.link || "", al: r.al || "", form: r.form || "" });
      if (!here()) return;
      const about = d.intro || d.description || r.blurb;
      box.innerHTML = (about ? paras(about) : "") + fold("Synopsis", d.synopsis) + fold("What critics said", d.reception) || `<p class="hint">No write-up of this one was found.</p>`;
      if (d.genre) $("#ctGenre").textContent = [d.genre, ...(d.genres || []).filter((g) => g.toLowerCase() !== d.genre.toLowerCase()).slice(0, 3)].join(" · ");
      if (d.rating) $("#ctRating").textContent = "★ " + (+d.rating).toFixed(1) + (d.ratings ? ` · ${(+d.ratings).toLocaleString()} ratings` : "");
      const links = [...(d.read || []).map((l) => ({ ...l, label: (isShow(r) || cat === "animation" ? "▶ " : "📖 Read on ") + l.label })), ...(d.links || []), ...(r.link ? [{ label: "See it online", url: r.link }] : [])];
      $("#ctLinks").insertAdjacentHTML("beforeend", links.slice(0, 4).map((l) => `<button class="btn" data-go-url="${esc(l.url)}">${esc(l.label)} ↗</button>`).join(""));
    } catch (e) { if (here() && !r.blurb) box.innerHTML = `<p class="hint">${esc(e.message)}</p>`; }
  }

  // part of a series: every book in it, in order (this one marked; yours and the ones you want too); tap one for its info
  async function seriesOf(r) {
    const cat = r.cat;
    if (!["book", "manga", "comic"].includes(cat)) return;
    let s;
    try { s = await get("seriesof", { cat, title: r.title, author: (r.authors || [])[0] || "", series: r.series || "", index: r.index ?? "" }); } catch (e) { return; }
    const box = $("#ctSeries");
    if (!box || $("#sheet").hidden || !s || !s.books) return;
    const here = (x) => (s.index != null && +x.index === +s.index) || norm(x.title) === norm(r.title);
    const nos = s.books.map((x) => reg({ ...x, cat, series: s.series }));
    if (!r.series) { const h = box.closest(".ct-info")?.querySelector(".ct-info-top .hint"); if (!h) box.closest(".ct-info")?.querySelector(".ct-info-top h3")?.insertAdjacentHTML("afterend", `<p class="hint">${esc(s.series)}${s.index != null ? " #" + +s.index : ""}</p>`); }
    box.innerHTML = `<h3 class="ct-ser-h"><small class="ct-ser-k">Part of a series</small>${esc(s.series)} <small>${s.books.length} books</small></h3>
      <div class="ct-ser-row">${s.books.map((x, i) => `<button class="ct-ser-b ${here(x) ? "here" : ""}" data-ct-info="${nos[i]}">
        <span class="ct-ser-c">${x.cover ? `<img loading="lazy" alt="" src="${esc(x.cover)}" onerror="this.remove()">` : ""}<i>${esc(x.title)}</i></span>
        <b>${x.index != null ? "#" + +x.index + " " : ""}${esc(x.title)}</b><small>${[x.year, x.have === "owned" ? "✓ yours" : x.have === "wanted" ? "wanted" : here(x) ? "this one" : ""].filter(Boolean).join(" · ")}</small></button>`).join("")}</div>`;
  }

  /* onto the list. A show is asked about first, as on the computer: for later, or now with its new episodes? */
  async function want(r, btn) {
    if (!r.cat) r.cat = "book";
    if (isShow(r)) return Shows.ask(r).then((ok) => { if (ok && btn && btn.isConnected) btn.outerHTML = `<span class="ct-tag got">✓ On your list</span>`; });
    try {
      const res = S.conn.token ? await Ipt.wish(r) : await api("POST", "/sync/cat/wish", r);
      if (!res) return;
      r.have = "wanted"; r._have = true;
      if (shown.includes(r)) retag(r);
      if (btn && btn.isConnected) btn.outerHTML = `<span class="ct-tag got">✓ On your list</span>`;
      toast(res.queued ? (S.conn.token ? "On your list · " + Ipt.QUEUED : "On your shopping list (the computer gets it next time it's reached)") : "Added to your shopping list");
      sync();
    } catch (e) { toast(e.message); }
  }
  // ✕ on a card: not for me (the computer stops showing it, here and there)
  async function ignore(r, btn) {
    const el = btn && btn.closest(".ct-card");
    try {
      await api("POST", "/sync/cat/ignore", { title: r.title });
      if (el) { el.classList.add("gone"); setTimeout(() => el.remove(), 260); }
      toast("Won't show that one again");
    } catch (e) { toast(e.offline ? "Needs your computer to hide things" : e.message); }
  }

  document.addEventListener("click", (e) => {
    const t = e.target;
    if (t.closest("[data-ct-next]")) { C.cat = next()[0]; flip = true; return go("shop"); }
    const dp = t.closest("[data-ct-dept]"); if (dp) { if (dp.dataset.ctDept !== C.cat) flip = true; C.cat = dp.dataset.ctDept; return go("shop"); }
    const vw = t.closest("[data-ct-view]"); if (vw) { const k = vw.dataset.ctView; return ["wish", "airing", "seed"].includes(k) ? go(k) : go("shop", k); }
    const al = t.closest("[data-ct-all]"); if (al) { al.textContent = al.closest(".ct-row").classList.toggle("all") ? "Show less" : "See all"; return; }
    const sb = t.closest("[data-ct-sub]");
    if (sb) {
      const l = C.subjects[C.cat] || []; let k = sb.dataset.ctSub;
      if (k === "surprise") { const o = l.filter((x) => x.key !== C.subject[C.cat]); k = (o[Math.floor(Math.random() * o.length)] || l[0]).key; }
      C.subject[C.cat] = k;
      document.querySelectorAll("[data-ct-sub]").forEach((b) => b.classList.toggle("on", b.dataset.ctSub === k));
      return browse(C.seq);
    }
    if (t.closest("[data-ct-yearbar]")) { const y = $("#ctYears"); if (y) { y.hidden = !y.hidden; C.years = !y.hidden; } return; }
    const yr = t.closest("[data-ct-years]"); if (yr) { const [a, b] = yr.dataset.ctYears.split("-"); return setYears(a, b); }
    const rs = t.closest("[data-ct-restock]"); if (rs) return restock(rs);
    const inf = t.closest("[data-ct-info]"); if (inf) return info(shown[+inf.dataset.ctInfo]);
    const w = t.closest("[data-ct-want]"); if (w) { const r = shown[+w.dataset.ctWant]; if (r) want(r, w); return; }
    const pt = t.closest("[data-ct-put]"); if (pt) { const r = shown[+pt.dataset.i]; if (r) { pt.disabled = true; Shows.put(r, pt.dataset.ctPut).finally(() => { pt.disabled = false; retag(r); }); } return; }
    const ig = t.closest("[data-ct-ignore]"); if (ig) { const r = shown[+ig.dataset.ctIgnore]; if (r) ignore(r, ig); return; }
    const ui = t.closest("[data-ct-unignore]"); if (ui) return api("POST", "/sync/cat/ignore", { title: ui.dataset.ctUnignore, undo: true }).then(() => { ui.closest("p").remove(); toast("It can show up again"); }).catch((err) => toast(err.message));
    const au = t.closest("[data-ct-author]"); if (au) { closeSheet(); return byAuthor(au.dataset.ctAuthor, au.dataset.ctKind || (C.cat === "manga" || C.cat === "comic" ? C.cat : "book")); }
  });
  document.addEventListener("submit", (e) => {
    if (e.target.id === "ctYears") { e.preventDefault(); return setYears(e.target.from.value, e.target.to.value); }
    if (e.target.id !== "ctSearch") return;
    e.preventDefault();
    const q = $("#ctQ").value.trim();
    if (!q) return;
    $("#ctQ").blur(); C.q = q; go("find");
  });

  /* everything by an author (from a book's page, or "More by…") */
  function byAuthor(name, cat = "book") {
    C.cat = ["book", "manga", "comic"].includes(cat) ? cat : "book";
    C.tab = "who"; C.view = ""; C.who = name;
    setTab("catalogue");
  }
  // Android's Back: out of a list or one of your pages, to its department
  function back() {
    if (C.tab === "seed") { go("wish"); return true; }
    if (C.tab !== "shop" || C.view) { go("shop"); return true; }
    return false;
  }
  const show = (r) => info(r);       // (the Bulletin's Hot Off the Press opens its posters here)
  return { render, find(q) { C.q = q; C.tab = "find"; C.view = ""; setTab("catalogue"); }, byAuthor, show, want, coverSrc, warm, back, card, reg, retag, isShow, wished, department(cat) { C.cat = cat; C.tab = "shop"; C.view = ""; setTab("catalogue"); } };
})();
