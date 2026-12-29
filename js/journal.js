/* The journal on the phone: the same reading/watching log as the computer's Journal (status, finish date, score for
   films, and dated review entries), changed here and sent back on the next sync. */
const Journal = (() => {
  const STATUS = [["reading", "Reading"], ["next", "Up next"], ["finished", "Finished"], ["hold", "On hold"], ["dropped", "Dropped"]];
  // the words for each kind: you read a book, watch a film or a show, play a game
  const DOING = { movie: "Watching", show: "Watching", game: "Playing", other: "In progress" };
  const stList = (kind) => STATUS.map(([k, n]) => [k, k === "reading" ? (kind === undefined ? "In progress" : DOING[kind] || "Reading") : n]);
  const stName = (st, kind) => stList(kind).find((s) => s[0] === st)?.[1];
  const SCORED = (kind) => kind === "movie" || kind === "show";
  const KIND_ICON = { book: "📖", movie: "🎬", show: "📺", game: "🎮", other: "✦" };
  const KIND_ORDER = ["book", "movie", "show", "game", "other"];
  const KIND_PLURAL = { book: "Books", movie: "Films", show: "Shows", game: "Games", other: "Notes" };
  /* the pages: Log (what's behind you, as a roll of tickets), Jots (small notes and Keepers: jots.js) and Read (the articles
     you finished). What you're in the middle of is My list, beside the Library (library.js), which draws its cards here. */
  let PAGE = load("jpage.json", "log");
  if (PAGE === "write") PAGE = "jots";
  if (!["log", "jots", "read"].includes(PAGE)) PAGE = "log";
  const setPage = (p) => { PAGE = p; store("jpage.json", PAGE); };
  let scoring = null;     // (My list) the card whose score chips are open
  let confirming = null, confirmT = 0;     // (My list) the card asking "tap again to confirm"
  const cid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  const today = () => new Date().toISOString().slice(0, 10);
  let openId = null;      // the log row on screen
  let openKey = null;     // ...and what else finds it again once a sync gives it the computer's id (its item, title)

  function jop(op) {
    S.jops.push({ ...op, ts: now() });
    saveOps(); saveLibrary(true);
    clearTimeout(jop.t); jop.t = setTimeout(() => sync(), 3000);
  }
  const logById = (id) => S.log.find((l) => String(l.id) === String(id));
  /* TV: one log row per season (older whole-show rows have no season); a show's rows are one entry with a season picker */
  const seasonName = (l) => (l.kind === "show" && l.season != null ? `Season ${l.season}` : "");
  const showKey = (l) => String(l.title || "").trim().toLowerCase();
  const seasonsOf = (l) => (l.kind !== "show" ? [l] : S.log.filter((x) => x.kind === "show" && showKey(x) === showKey(l) && inJournal(x))
    .sort((a, b) => (a.season ?? -1) - (b.season ?? -1)));
  // the open row: by its id, or, when a sync just swapped the phone's temporary row for the computer's, by its item
  function openLog() {
    if (openId == null) return null;
    let l = logById(openId);
    if (!l && openKey) {
      l = (openKey.item_id && S.log.find((x) => x.item_id === openKey.item_id))
        || S.log.find((x) => x.kind === openKey.kind && x.title === openKey.title && !String(x.id).startsWith("c:"));
      if (l) openId = l.id;
    }
    return l || null;
  }
  // after a sync: the computer's ids for rows made here (the open one keeps working)
  function remap(made) {
    const real = (id) => (id != null && String(id).startsWith("c:") && made && made[String(id).slice(2)] != null ? made[String(id).slice(2)] : id);
    openId = real(openId); if (ticket != null) ticket = String(real(ticket));
  }
  const entriesOf = (l) => Object.values(S.journal).filter((j) => String(j.log_id) === String(l.id)).sort((a, b) => (a.created_at || 0) - (b.created_at || 0));
  const statusOf = (l) => l.status || (l.finished ? "finished" : "");
  // a library item's log row, made here if it doesn't exist yet
  // (a TV episode: its season's row; the computer does the same with the item id)
  function rowOf(it) {
    const k = it.kind === "tv" ? String(it.series || it.title || "").trim().toLowerCase() : null, season = it.kind === "tv" ? it.season ?? 1 : null;
    return (k && S.log.find((x) => x.kind === "show" && showKey(x) === k && x.season === season))
      || S.log.find((x) => x.item_id === it.id && (!k || x.season == null || x.season === season))
      || (k && it.season == null && S.log.find((x) => x.kind === "show" && showKey(x) === k && x.season == null)) || null;
  }
  function forItem(it, write) {
    const season = it.kind === "tv" ? it.season ?? 1 : null;
    let l = rowOf(it);
    if (!l) {
      const c = cid();
      l = { id: "c:" + c, item_id: it.id, title: it.kind === "tv" ? it.series || it.title : it.title, kind: it.kind === "movie" ? "movie" : it.kind === "tv" ? "show" : "book", season, status: "", score: null, finished: null, entries: 0, shown: write ? 1 : 0 };
      S.log.push(l);
      jop({ op: "log", item_id: it.id, log_cid: c, fields: write ? { shown: 1 } : {} });
    } else if (write && !l.shown) {
      // opened to write about it: the computer shows it in the journal from now on, finished or not
      l.shown = 1;
      jop({ op: "log", item_id: it.id, fields: { shown: 1 } });
    }
    return l;
  }
  // a change to the row: by its id on the computer, or (still only here) through the item or the phone's id for it
  function setFields(l, fields) {
    Object.assign(l, fields);
    if (fields.finished && !fields.status) l.status = "finished";
    const ref = String(l.id).startsWith("c:") ? (l.item_id ? { item_id: l.item_id, log_cid: String(l.id).slice(2) } : { log_cid: String(l.id).slice(2) }) : { log_id: l.id };
    jop({ op: "log", ...ref, fields });
  }

  // the status picked on an item's own page (tap the one it has to take it off)
  function setStatus(it, k) {
    const l = forItem(it), cur = statusOf(l);
    if (cur === k) return setFields(l, { status: "", ...(k === "finished" ? { finished: null } : {}) });
    setFields(l, { status: k, ...(k === "finished" && !l.finished ? { finished: today() } : {}) });
  }
  const key = (l) => (l.finished ? "1" + l.finished : statusOf(l) === "reading" ? "2" : "0");

  // what the Ticket stubs style draws (the ADMITTED stamp, the punched score, the ticket line); other styles hide them
  const xNo = (t) => { let h = 7; for (const c of String(t || "")) h = (h * 31 + c.charCodeAt(0)) >>> 0; return String(h % 100000).padStart(5, "0"); };
  function extras(l) {
    const st = statusOf(l), sc = SCORED(l.kind) && l.score != null ? +l.score : null;
    return `<span class="jx jx-stamp" data-st="${st || "none"}"${st === "finished" ? ' data-t="Admitted"' : ""}>${esc(st === "finished" ? "Finished" : stName(st, l.kind) || "")}</span>
      ${sc != null ? `<span class="jx jx-holes">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => `<i class="${n <= sc ? "on" : ""}"></i>`).join("")}</span>` : ""}
      <span class="jx jx-admit">${esc({ movie: "Admit one", show: "Admit one · series", game: "1 token", book: "Library slip", other: "Note" }[l.kind] || "Slip")} · No. ${xNo(l.title)}</span>`;
  }
  const seg = () => `<div class="seg j-books j-pages">${[["log", "📔 Log"], ["jots", "🗒 Jots"], ["read", "📰 Read"]].map(([k, n]) => `<button data-jpage="${k}" class="${PAGE === k ? "on" : ""}">${n}</button>`).join("")}</div>`;

  /* a card on My list (it was the Now page's): Play, where it stands (tap, then tap again to finish it), its score, and ⋯ */
  const stub = (kind, title, inner) => `<div class="jn-card k-${kind}"><span class="jx jx-admit">${esc({ movie: "Admit one", show: "Admit one · series", book: "Library slip" }[kind] || "Slip")} · No. ${xNo(title)}</span>${inner}</div>`;
  function itemFor(l) {                 // what its Play button plays: for a season, the episode you're up to
    const it = l.item_id && S.items[l.item_id];
    if (l.kind !== "show") return it || null;
    const one = it && (l.season == null || (it.season ?? 1) === l.season) ? it : Object.values(S.items).find((x) => x.kind === "tv" && !isCopy(x) && String(x.series || "").trim().toLowerCase() === showKey(l) && (l.season == null || (x.season ?? 1) === l.season));
    if (!one) return null;
    const eps = Pages.seasonOf(one); return Pages.nextOf(eps) || eps[0] || one;
  }
  function listCard(l, tab, i) {
    const it = itemFor(l), st = statusOf(l), ents = entriesOf(l), last = ents[ents.length - 1], id = esc(l.id), p = it ? pct(it) : 0, tv = it && it.kind === "tv";
    const kindName = { book: "Book", movie: "Film", show: "TV show", game: "Game", other: "Note" }[l.kind] || "";
    const go = !it ? `data-log="${id}"` : tv ? `data-pg-show="${it.id}"` : `data-item="${it.id}"`, ep = tv && it.episode != null ? `Episode ${it.episode}` : "";
    const play = !it || !it.has_file && !hereAny(it) ? "" : hereAny(it) ? `<button class="btn sm primary" data-open="${it.id}">▶ ${ep || verb(it)}</button>` : canStream(it) ? `<button class="btn sm primary" data-stream="${it.id}">▶ ${ep || verb(it)}</button>`
      : S.downloads[it.id] || Later.q()[it.id] ? `<span class="jn-pp">On its way</span>` : `<button class="btn sm primary" data-get="${it.id}">⬇ ${ep || "Get it"}</button>`;
    const asking = confirming === String(l.id), ask = tab === "next" ? "▶ Start it? Tap to confirm" : "✓ Finished? Tap to confirm";
    const state = tab === "hold" ? `<button class="btn sm" data-jq="start" data-jid="${id}">Pick it up again</button>`
      : `<button class="btn sm jn-state ${asking ? "ask" : ""}" data-jq="state" data-jid="${id}">${asking ? ask : tab === "next" ? "⏳ Up next" : `● ${esc(stName("reading", l.kind))}`}</button>`;
    return `<div class="jn-card jn-${st} k-${l.kind}" style="--c:${colorFor(l)}">${extras(l)}<button class="jn-cov" ${go}>${logCover(l, it)}</button>
      <div class="jn-t"><small class="jn-k">${esc([kindName, seasonName(l), tab === "next" && i === 0 ? "First in line" : ""].filter(Boolean).join(" · "))}</small>
        <button class="jn-title" ${go}>${esc(l.title)}</button>
        ${p > 1 && p < 100 ? `<span class="jn-p"><i style="width:${p}%"></i></span><small class="jn-pp">${ep ? ep + ", " : ""}${p}%</small>` : ""}
        ${last ? `<span class="jn-q">“${esc(last.body.slice(0, 90))}${last.body.length > 90 ? "…" : ""}”</span>` : ""}
        <div class="jn-acts">${play}${state}${tab === "next" && i > 0 ? `<button class="btn sm" data-jq="top" data-jid="${id}" aria-label="Move to the top">↑ First</button>` : ""}${tab === "now" && SCORED(l.kind) ? `<button class="btn sm" data-jq="score" data-jid="${id}">★ ${l.score != null ? +l.score : "Score"}</button>` : ""}<button class="btn sm" data-jq="more" data-jid="${id}" aria-label="More for ${esc(l.title)}">⋯</button></div>
        ${scoring === String(l.id) ? `<div class="jn-score">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => `<button data-jscore="${n}" data-jid="${id}" class="${+l.score === n ? "on" : ""}">${n}</button>`).join("")}${l.score != null ? `<button data-jscore="" data-jid="${id}" aria-label="Take the score off">✕</button>` : ""}</div>` : ""}</div></div>`;
  }
  /* put a row on another of My list's pages (or off it), with Undo */
  function move(l, k) {
    const was = { status: l.status || "", finished: l.finished || null };
    setFields(l, { status: k, ...(k === "finished" ? { finished: l.finished || today() } : was.finished ? { finished: null } : {}) });
    toast(`${l.title}: ${{ reading: "on Now", next: "up next", hold: "on hold", finished: "finished", "": "off your list" }[k]}`, () => { const x = logById(l.id) || S.log.find((y) => y.kind === l.kind && y.title === l.title && y.season === l.season); if (x) setFields(x, was); window.render(); });
    window.render();
  }
  function more(l) {
    const st = statusOf(l), id = l.id;
    const w = handyCard("im", `<h3>${esc(l.title)}${seasonName(l) ? `, ${esc(seasonName(l).toLowerCase())}` : ""}</h3><div class="im-list">
      ${[["reading", "Move to Now"], ["next", "Move to Up next"], ["hold", "Put it on hold"], ["finished", "✓ Finished"]].filter(([k]) => k !== st).map(([k, n]) => `<button class="btn" data-m="${k}">${n}</button>`).join("")}
      <button class="btn" data-m="write">✎ Write about it</button><button class="btn" data-m="">Take it off the list</button><button class="btn" data-x>Close</button></div>`);
    w.addEventListener("click", (e) => { const b = e.target.closest("[data-m]"); if (!b) return; w.close(); const x = logById(id); if (!x) return; if (b.dataset.m === "write") return open(x.id); move(x, b.dataset.m); });
  }

  /* Read: every Broadcast Desk story you marked ✓ Finished, as its title and the link to the original (the
     computer keeps the list; the last copy is kept here for when it can't be reached) */
  let arts = load("bc-journal.json", null);
  async function renderRead(v) {
    const paint = () => {
      if (PAGE !== "read" || S.tab !== "journal") return;
      let html = "", cur = "";
      for (const a of arts || []) {
        const m = new Date((a.at || 0) * 1000).toLocaleDateString([], { month: "long", year: "numeric" });
        if (m !== cur) { html += `${cur ? "</div>" : ""}<h3 class="j-month">${esc(m)}</h3><div class="list ja-list">`; cur = m; }
        let host = ""; try { host = new URL(a.link).hostname.replace(/^www\./, ""); } catch (e) {}
        html += `<div class="ja-row"><button class="ja-t" data-go-url="${esc(a.link)}"><b>${esc(a.title)}</b><small>${esc(a.source || host)} · finished ${esc(new Date((a.at || 0) * 1000).toLocaleDateString([], { day: "numeric", month: "short" }))}</small></button><button class="ja-rm" data-ja-rm="${esc(a.key)}" aria-label="Take it out of the journal">✕</button></div>`;
      }
      if (cur) html += "</div>";
      v.innerHTML = `<div class="jv ja">${seg()}<div class="jn-sum"><span><b>${(arts || []).length}</b> articles read</span></div>
        ${html || `<p class="empty">${arts ? "Nothing here yet." : "Getting the list from your computer…"} Mark a story ✓ Finished on its card in the Broadcast Desk, or at the end of the story, or on its page in the Browser, and it's written in here with a link back to it.</p>`}</div>`;
    };
    arts = load("bc-journal.json", arts);
    paint();
    try { arts = (await api("GET", "/sync/broadcast/journal")).articles || []; store("bc-journal.json", arts); paint(); }
    catch (e) { if (!arts) { arts = []; paint(); } }
  }

  function render(v) {
    if (PAGE === "read") return renderRead(v);
    if (PAGE === "jots") { Jots.render(v, seg()); return corner(); }
    renderLog(v);
  }
  /* ---------------- Log: a roll of ticket stubs, by month. What you're in the middle of (and Up next) is on My list, so it's
     only here when you search or ask for it. A tap opens a ticket where it is: what you wrote, and its score. */
  let ticket = null, filt = false, finding = false;
  let order = "", only = null;          // by score: "" (newest first) | "high" | "low"; only: just the 8s (8 and 8.5), or null
  const ORDERS = [["", "Newest first"], ["high", "Highest score"], ["low", "Lowest score"]];
  const scoreOf = (l) => (SCORED(l.kind) && l.score != null && l.score !== "" ? +l.score : null);
  const scorable = () => S.jkind === "all" || SCORED(S.jkind);
  const FULL = { book: "Book", movie: "Film", show: "TV show", game: "Game", other: "Note" };
  const now2 = (l) => !l.finished && (statusOf(l) === "reading" || statusOf(l) === "next");
  function logRows() {
    const words = S.jq.toLowerCase().split(/\s+/).filter(Boolean), seen = new Set();
    if (!scorable()) { order = ""; only = null; }
    const rows = S.log.filter((l) => inJournal(l) && (S.jkind === "all" || l.kind === S.jkind) && (S.jstatus !== "all" ? statusOf(l) === S.jstatus : words.length || !now2(l))
        && words.every((w) => String(l.title).toLowerCase().includes(w))
        && (!(order || only != null) || (scoreOf(l) != null && (only == null || Math.floor(scoreOf(l)) === only))))
      .sort((a, b) => key(b).localeCompare(key(a)) || (b.updated_at || 0) - (a.updated_at || 0))
      // a show's seasons: one ticket (the most recent of those asked for)
      .filter((l) => { if (l.kind !== "show") return true; const k = showKey(l); if (seen.has(k)) return false; seen.add(k); return true; });
    return order ? rows.sort((a, b) => (order === "high" ? scoreOf(b) - scoreOf(a) : scoreOf(a) - scoreOf(b))) : rows;     // (the same score: newest first)
  }
  function groupOf(l) {
    if (order) return `${scoreOf(l)} out of 10`;
    if (!l.finished) return statusOf(l) ? stName(statusOf(l), S.jkind === "all" ? undefined : l.kind) : "No date";
    const d = new Date(l.finished + "T12:00:00");
    return isNaN(d) ? "No date" : d.toLocaleDateString([], { month: "long", year: d.getFullYear() === new Date().getFullYear() ? undefined : "numeric" });
  }
  function renderLog(v) {
    const kinds = KIND_ORDER.filter((k) => S.log.some((l) => inJournal(l) && l.kind === k));
    if (S.jkind !== "all" && !kinds.includes(S.jkind)) S.jkind = "all";
    const rows = logRows(), sts = stList(S.jkind === "all" ? undefined : S.jkind), st = sts.find((s) => s[0] === S.jstatus);
    const asked = S.jq || S.jkind !== "all" || S.jstatus !== "all" || order || only != null;
    const given = scorable() ? [...new Set(S.log.filter((l) => inJournal(l) && scoreOf(l) != null && (S.jkind === "all" || l.kind === S.jkind)).map((l) => Math.floor(scoreOf(l))))].sort((a, b) => b - a) : [];
    let html = "", cur = "";
    for (const l of rows.slice(0, S.limit)) {
      const g = groupOf(l);
      if (g !== cur) { html += `${cur ? "</div>" : ""}<h3 class="tk-m">${esc(g)}</h3><div class="tk-roll">`; cur = g; }
      html += ticketHtml(l);
    }
    if (cur) html += "</div>";
    if (rows.length > S.limit) html += `<button class="btn more" id="more">Show more</button>`;
    v.innerHTML = `<div class="jv tk">${seg()}
      <div class="tk-bar"><button class="tk-pick${asked && !S.jq ? " set" : ""}" data-tk-filter aria-expanded="${filt}"><span>${esc([S.jkind === "all" ? (st || order || only != null ? "" : "All types") : KIND_PLURAL[S.jkind], st ? st[1] : "", only != null ? `Scored ${only}` : "", order ? ORDERS.find(([k]) => k === order)[1] : ""].filter(Boolean).join(" · "))}</span><i aria-hidden="true">▾</i></button>
        <button class="tk-rnd${finding || S.jq ? " on" : ""}" data-tk-find aria-label="Search the log" aria-pressed="${!!(finding || S.jq)}">${GLASS}</button>
        <button class="tk-rnd add" id="jNew" aria-label="Add to the journal">＋</button></div>
      ${filt ? `<div class="tk-filt"><div>${[["all", "All types"], ...kinds.map((k) => [k, KIND_PLURAL[k]])].map(([k, n]) => `<button data-jkind="${k}" aria-pressed="${S.jkind === k}" class="${S.jkind === k ? "on" : ""}">${n}</button>`).join("")}</div>
        <div>${sts.map(([k, n]) => `<button data-jstatus="${k}" aria-pressed="${S.jstatus === k}" class="${S.jstatus === k ? "on" : ""}">${n}</button>`).join("")}</div>
        ${given.length ? `<div>${ORDERS.map(([k, n]) => `<button data-jorder="${k}" aria-pressed="${order === k}" class="${order === k ? "on" : ""}">${n}</button>`).join("")}</div>
        <div class="tk-sc" role="group" aria-label="Only this score">${given.map((n) => `<button data-jonly="${n}" aria-pressed="${only === n}" class="${only === n ? "on" : ""}" aria-label="Scored ${n}">${n}</button>`).join("")}</div>` : ""}</div>` : ""}
      ${finding || S.jq ? `<input id="jq" class="tk-q" type="search" placeholder="Find a title" aria-label="Find a title" value="${esc(S.jq)}">` : ""}
      <div id="jList">${html || `<p class="empty">${asked ? "Nothing matches." : "Nothing finished yet. What you're in the middle of is on My list, beside the Library."}</p>`}</div></div>`;
  }
  const GLASS = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/></svg>`;
  /* the corner 🎙 sits just above the tab bar (when it's along the bottom) */
  function corner() {
    const tb = document.querySelector(".tabs"), r = tb && tb.getBoundingClientRect();
    const vis = r && r.width > 0 && r.height > 0 && getComputedStyle(tb).visibility !== "hidden";
    const h = vis && r.width > innerWidth * 0.6 && r.bottom >= innerHeight - 2 ? Math.round(r.height) : 0;
    const side = vis && r.height > innerHeight * 0.6 && r.right >= innerWidth - 2 && r.left > innerWidth * 0.5 ? Math.round(innerWidth - r.left) : 0;  // (a rail down the right)
    document.documentElement.style.setProperty("--tabs-h", h + "px");
    document.documentElement.style.setProperty("--tabs-r", side + "px");
  }
  // a journal entry's picture: its own cover (chosen in the journal) first, then the library's, then its kind's icon
  function logCover(l, it, style = "") {
    if (l.cover_v && /^\d+$/.test(String(l.id)))
      return `<span class="cov" style="--c:${colorFor(l)};${style}"><img alt="" src="/net/sync/log/${l.id}/cover?v=${l.cover_v}" onerror="this.parentNode?.classList.add('nocov');this.remove()"><span class="ph">${esc(l.title)}</span></span>`;
    return it ? cover(it, false) : `<span class="cov j-ico" style="--c:${colorFor(l)};${style}"><span class="ph"${style ? ' style="font-size:2rem"' : ""}>${KIND_ICON[l.kind] || "✦"}</span></span>`;
  }
  // choose a cover: search posters, book covers and game boxes by the title, a picture's web address, or one from the phone
  function coverPicker(l) {
    if (!/^\d+$/.test(String(l.id))) return toast("Sync first: the computer hasn't got this entry yet");
    const w = document.createElement("div");
    w.className = "keep-ask j-cpick";
    w.innerHTML = `<div class="ka-card" role="dialog"><h3>A cover for “${esc(l.title)}”</h3>
      <form class="j-cp-row" data-cps><input name="q" value="${esc(l.title)}" placeholder="search for it…" autocomplete="off"><button class="btn primary">Search</button></form>
      <div class="j-cp-grid"><p class="hint">Looking…</p></div>
      <form class="j-cp-row" data-cpu><input name="u" inputmode="url" placeholder="or paste a picture's web address" autocomplete="off"><button class="btn">Use</button></form>
      <div class="ka-row"><label class="btn">📷 A picture on this phone<input type="file" accept="image/*" hidden></label>
        ${l.cover_v ? `<button class="btn danger" data-cpoff>Take the cover off</button>` : ""}<button class="btn" data-x>Cancel</button></div></div>`;
    const grid = w.querySelector(".j-cp-grid");
    let found = [];
    const search = async (q) => {
      grid.innerHTML = `<p class="hint">Looking…</p>`;
      try { found = await api("GET", `/sync/log/covers?kind=${encodeURIComponent(l.kind)}&q=${encodeURIComponent(q)}`); }
      catch (e) { grid.innerHTML = `<p class="hint">${esc(e.offline ? "Choosing a cover needs the computer." : e.message)}</p>`; return; }
      grid.innerHTML = found.length ? found.map((c, i) => `<button class="j-cp-hit" data-cp="${i}"><img loading="lazy" alt="" src="${esc(c.img)}" onerror="this.closest('button').remove()"><b>${esc(c.title)}</b><small>${esc(c.sub || "")}</small></button>`).join("")
        : `<p class="hint">Nothing found. Try other words, or paste a picture's address.</p>`;
    };
    const choose = async (body) => {
      w.querySelector(".ka-card").classList.add("busy");
      try {
        const r = await api("POST", `/sync/log/${l.id}/cover`, body);
        l.cover_v = r.cover_v;
        saveLibrary(true);
        w.remove();
        toast(body.remove ? "Cover taken off" : "Cover saved");
        open(l.id);
      } catch (e) { w.querySelector(".ka-card").classList.remove("busy"); toast(e.offline ? "Choosing a cover needs the computer" : e.message); }
    };
    w.addEventListener("submit", (e) => {
      e.preventDefault();
      if (e.target.matches("[data-cps]")) search(e.target.q.value.trim());
      else if (e.target.u.value.trim()) choose({ url: e.target.u.value.trim() });
    });
    w.addEventListener("click", (e) => {
      const h = e.target.closest("[data-cp]");
      if (h) return choose({ url: found[Number(h.dataset.cp)].img });
      if (e.target.closest("[data-cpoff]")) return choose({ remove: true });
      if (e.target.closest("[data-x]") || e.target === w) w.remove();
    });
    w.querySelector("input[type=file]").addEventListener("change", (e) => {
      const f = e.target.files[0];
      if (!f) return;
      // (a phone photo can be large: sent as a JPEG no wider than 1000px)
      const img = new Image(), url = URL.createObjectURL(f);
      img.onload = () => {
        const k = Math.min(1, 1000 / img.width), c = document.createElement("canvas");
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        choose({ data: c.toDataURL("image/jpeg", 0.88) });
      };
      img.onerror = () => toast("That picture couldn't be opened");
      img.src = url;
    });
    document.body.append(w);
    search(l.title);
  }

  function ticketHtml(l) {
    const it = l.item_id && S.items[l.item_id], id = esc(l.id), on = ticket === String(l.id), st = statusOf(l), more = seasonsOf(l).length - 1;
    const day = l.finished ? new Date(l.finished + "T12:00:00") : null, sc = SCORED(l.kind) && l.score != null ? +l.score : null;
    const line = [FULL[l.kind], seasonName(l), day && !isNaN(day) ? day.toLocaleDateString([], { day: "numeric", month: "short" }) : "", st && st !== "finished" ? stName(st, l.kind) : "", more > 0 ? `+${more} ${more === 1 ? "season" : "seasons"}` : ""].filter(Boolean).map((x) => x.replace(/ /g, "\u00a0")).join(" · ");
    let body = "";
    if (on) {
      const ents = entriesOf(l), last = ents[ents.length - 1];
      body = `<div class="tk-in"><p class="${last ? "" : "none"}">${esc(last ? last.body : "Nothing written yet.")}</p>
        <div class="tk-acts"><button class="go" data-tk-write="${id}">Write</button><button data-log="${id}">Details</button>
          ${!SCORED(l.kind) ? "" : sc == null ? `<button class="end" data-jq="score" data-jid="${id}" aria-expanded="${scoring === String(l.id)}">Score</button>`
            : `<span class="end"><button data-tk-step="-0.5" data-jid="${id}" aria-label="Lower the score">−</button><button data-tk-step="0.5" data-jid="${id}" aria-label="Raise the score">+</button></span>`}</div>
        ${scoring === String(l.id) && sc == null ? `<div class="tk-tens">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => `<button data-jscore="${n}" data-jid="${id}">${n}</button>`).join("")}</div>` : ""}</div>`;
    }
    return `<article class="tkt k-${esc(l.kind)}${on ? " on" : ""}" data-tkt="${id}"><button class="tk-top" data-tk="${id}" aria-expanded="${on}">${logCover(l, it)}
      <span class="t"><b>${esc(l.title)}</b><small>${esc(line)}</small></span>${sc != null ? `<em>${sc}</em>` : ""}</button>${body}</article>`;
  }
  // one ticket drawn again where it is (the page doesn't jump and no other cover loads again)
  function redraw(id) {
    const l = id != null && logById(id), a = l && [...document.querySelectorAll("#view .tkt")].find((x) => x.dataset.tkt === String(id));
    if (a) { const box = document.createElement("div"); box.innerHTML = ticketHtml(l); a.replaceWith(box.firstElementChild); }
  }
  // − and +: half a point at a time; several taps are sent as one change
  function step(l, by) {
    const s = Math.max(0, Math.min(10, +l.score + by)), last = S.jops[S.jops.length - 1];
    if (s === +l.score) return;
    const c = String(l.id).startsWith("c:") ? String(l.id).slice(2) : null;
    if (last && last.op === "log" && (c ? last.log_cid === c : last.log_id === l.id) && Object.keys(last.fields || {}).join() === "score") S.jops.pop();
    setFields(l, { score: s });
  }

  function open(id) {
    const l = logById(id);
    if (!l) return;
    openId = l.id;
    openKey = { item_id: l.item_id, kind: l.kind, title: l.title };
    const it = l.item_id && S.items[l.item_id];
    const st = statusOf(l);
    const ents = entriesOf(l);
    const sh = $("#sheet");
    const seasons = seasonsOf(l);
    sh.innerHTML = `<div class="sheet-bar"><button class="back" data-close>‹</button><h2>${esc(l.title)}${seasonName(l) ? ` · ${esc(seasonName(l))}` : ""}</h2></div>
      <div class="it-body" style="padding-top:14px">
        ${seasons.length > 1 ? `<div class="chips j-seasons">${seasons.map((x) => `<button data-jseason="${esc(x.id)}" class="${x === l ? "on" : ""}">${esc(seasonName(x) || "Whole show / earlier")}${statusOf(x) === "finished" ? " ✓" : ""}</button>`).join("")}</div>` : ""}
        <div class="j-head">${it && !l.cover_v ? `<button class="card" data-item="${it.id}" style="width:96px">${cover(it, false)}</button>` : `<button class="card" data-jcover style="width:96px">${logCover(l, it, "width:96px")}</button>`}
          <div><h3>${esc(l.title)}</h3><p class="hint">${esc({ book: "Book", movie: "Film", show: "TV show", game: "Game", other: "Other" }[l.kind] || "")}${it ? " · in your library" : ""}</p>
            <button class="btn sm" data-jcover>🖼 ${l.cover_v || it?.has_cover ? "Change the cover" : "Add a cover"}</button></div></div>
        <div class="chips j-status">${stList(l.kind).map(([k, n]) => `<button data-jset="${k}" class="${st === k ? "on" : ""}">${n}</button>`).join("")}</div>
        <div class="j-fields">
          <label class="field"><span>Finished on</span><input type="date" id="jFin" value="${esc(l.finished || "")}"></label>
          ${SCORED(l.kind) ? `<label class="field"><span>My score (out of 10)</span><input type="number" id="jScore" min="0" max="10" step="0.5" value="${l.score ?? ""}" placeholder="–"></label>` : ""}
        </div>
        <h3 style="margin:16px 0 6px">Review</h3>
        ${ents.map((e) => `<div class="note j-entry" data-entry="${esc(e.id)}"><small class="hint">${new Date((e.created_at || 0) * 1000).toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" })}</small>
          <div class="j-body">${esc(e.body)}</div><div class="btns" style="margin:6px 0 0"><button class="btn sm" data-jedit="${esc(e.id)}">Edit</button><button class="btn sm danger" data-jdel="${esc(e.id)}">Delete</button></div></div>`).join("") || `<p class="hint">No entries yet.</p>`}
        <textarea id="jText" rows="5" placeholder="What did you think? (adds a dated entry)"></textarea>
        <div class="btns"><button class="btn mic" data-dict-for="#jText" aria-label="Dictate (hold to talk, or tap)">🎙</button><button class="btn primary" id="jAdd">Add entry</button>${l.kind !== "movie" && st !== "finished" ? `<button class="btn" id="jDone">Finished it today</button>` : ""}</div>
      </div>`;
    sh.hidden = false;
    sh.scrollTop = 0;
  }
  /* dictation (dictate.js): what a 🎙 button speaks into */
  function micTarget(mic) {
    const sel = mic.dataset.dictFor;
    if (sel === "#qText") Jots.compose();          // (the Jots page: a blank note to speak into)
    const ta = sel === "near" ? mic.closest(".j-entry")?.querySelector("textarea") : $(sel);
    if (!ta) return null;
    const box = Dictate.intoBox(ta);
    // the big microphone of the Jots page: said into an empty box, it's saved as a note straight away (one hand, no reaching)
    if (mic.classList.contains("jw-fab") && !ta.value.trim())
      box.onEnd = Jots.said;
    return box;
  }
  document.addEventListener("pointerdown", (e) => {
    const mic = e.target.closest?.("[data-dict-for]");
    if (mic) { e.preventDefault(); return Dictate.press(mic, () => micTarget(mic)); }
  });

  function addEntry(l, body) {
    const c = cid();
    S.journal["c:" + c] = { id: "c:" + c, log_id: l.id, body, created_at: now(), updated_at: now() };
    const ref = String(l.id).startsWith("c:") ? { log_cid: String(l.id).slice(2), item_id: l.item_id } : { log_id: l.id };
    jop({ op: "entry_add", cid: c, ...ref, body, created_at: now() });
  }
  /* (for a jot turned into an entry) everything in the journal, what's in progress first */
  const rows = () => S.log.filter(inJournal).sort((a, b) => (statusOf(b) === "reading") - (statusOf(a) === "reading") || (b.updated_at || 0) - (a.updated_at || 0))
    .map((l) => [l.title + (seasonName(l) ? `, ${seasonName(l).toLowerCase()}` : ""), stName(statusOf(l), l.kind) || "", l]);
  // the launcher's and the widget's "note": the Jots page, ready to type
  function quick() { setPage("jots"); window.render(); setTimeout(() => Jots.compose(true), 80); }
  function newLog() {
    const sh = $("#sheet");
    sh.innerHTML = `<div class="sheet-bar"><button class="back" data-close>‹</button><h2>New journal entry</h2></div>
      <div class="it-body" style="padding-top:14px">
        <label class="field"><span>Title</span><input id="nTitle" placeholder="A book, film, show or game"></label>
        <label class="field"><span>What is it?</span><select id="nKind"><option value="book">Book</option><option value="movie">Film</option><option value="show">TV show</option><option value="game">Game</option><option value="other">✦ A note (not media)</option></select></label>
        <div class="chips" id="nStatus">${stList("book").map(([k, n]) => `<button data-nstatus="${k}" class="${k === "reading" ? "on" : ""}">${n}</button>`).join("")}</div>
        <button class="btn primary" id="nMake">Add to journal</button></div>`;
    sh.hidden = false;
  }

  document.addEventListener("click", async (e) => {
    const t = e.target;
    if (Dictate.active && t.closest("#jAdd, [data-jsave], [data-jcancel], [data-close]")) Dictate.end();     // done with that box
    const js = t.closest("[data-jstatus]"); if (js) { S.jstatus = S.jstatus === js.dataset.jstatus ? "all" : js.dataset.jstatus; S.limit = 60; filt = false; return window.render(); }
    const jk = t.closest("[data-jkind]"); if (jk) { S.jkind = jk.dataset.jkind; S.limit = 60; filt = false; return window.render(); }
    const jo = t.closest("[data-jorder]"); if (jo) { order = jo.dataset.jorder; S.limit = 60; filt = false; return window.render(); }
    const jn = t.closest("[data-jonly]"); if (jn) { only = only === +jn.dataset.jonly ? null : +jn.dataset.jonly; S.limit = 60; filt = false; return window.render(); }
    if (t.closest("[data-tk-filter]")) { filt = !filt; return window.render(); }
    if (t.closest("[data-tk-find]")) { finding = !(finding || S.jq); if (!finding) S.jq = ""; S.limit = 60; window.render(); return finding && $("#jq")?.focus(); }
    const tk = t.closest("[data-tk]");
    if (tk) { const was = ticket; ticket = was === tk.dataset.tk ? null : tk.dataset.tk; scoring = null; if (was !== ticket) redraw(was); return redraw(tk.dataset.tk); }
    const ts = t.closest("[data-tk-step]"); if (ts) { const l = logById(ts.dataset.jid); if (l) { step(l, Number(ts.dataset.tkStep)); redraw(l.id); } return; }
    const tw = t.closest("[data-tk-write]"); if (tw) { open(tw.dataset.tkWrite); const b = $("#jText"); if (b) { b.scrollIntoView({ block: "center" }); b.focus(); } return; }
    const jr = t.closest("[data-ja-rm]");
    if (jr) {
      const k = jr.dataset.jaRm;
      api("POST", "/sync/broadcast/journal/remove", { key: k }).then(() => {
        arts = (arts || []).filter((a) => a.key !== k); store("bc-journal.json", arts); toast("Taken out of the journal"); window.render();
      }, (err) => toast(err.message));
      return;
    }
    const jp = t.closest("[data-jpage]"); if (jp) { setPage(jp.dataset.jpage); scoring = ticket = null; filt = finding = false; order = ""; only = null; S.jq = ""; S.limit = 60; $("#view").scrollTop = 0; return window.render(); }
    // (My list) the one-tap buttons on a card
    const qa = t.closest("[data-jq]");
    if (qa) {
      const l = logById(qa.dataset.jid); if (!l) return;
      const a = qa.dataset.jq;
      if (a === "state") {
        if (confirming !== String(l.id)) {       // first tap: ask (it forgets after a few seconds)
          confirming = String(l.id); clearTimeout(confirmT);
          confirmT = setTimeout(() => { confirming = null; if (S.tab === "library" && Library.now) window.render(); }, 6000);
          return window.render();
        }
        confirming = null; clearTimeout(confirmT);
        return move(l, statusOf(l) === "next" ? "reading" : "finished");
      }
      confirming = null;
      if (a === "start") return move(l, "reading");
      if (a === "top") { Library.first(l); toast(`${l.title} is first`); }
      else if (a === "more") return more(l);
      else if (a === "score") { scoring = scoring === String(l.id) ? null : String(l.id); }
      return window.render();
    }
    const sc = t.closest("[data-jscore]");
    if (sc) { const l = logById(sc.dataset.jid); if (l) { setFields(l, { score: sc.dataset.jscore === "" ? null : Number(sc.dataset.jscore) }); scoring = null; toast(sc.dataset.jscore ? `★ ${sc.dataset.jscore} for ${l.title}` : "Score taken off"); } return window.render(); }
    const jss = t.closest("[data-jseason]"); if (jss) return open(jss.dataset.jseason);
    const lg = t.closest("[data-log]"); if (lg) return open(lg.dataset.log);
    if (t.closest("[data-jcover]") && openId != null) { const l = openLog(); if (l) coverPicker(l); return; }
    if (t.closest("#jNew")) return newLog();
    const ns = t.closest("[data-nstatus]"); if (ns) { $$("[data-nstatus]").forEach((b) => b.classList.toggle("on", b === ns)); return; }
    if (t.closest("#nMake")) {
      const title = $("#nTitle").value.trim();
      if (!title) return toast("Give it a title.");
      const kind = $("#nKind").value;
      const other = kind === "other";        // a note about anything: no reading status
      const c = cid(), status = other ? "" : $("[data-nstatus].on")?.dataset.nstatus || "reading";
      const fields = { title, kind, status, finished: status === "finished" ? today() : null };
      S.log.push({ id: "c:" + c, ...fields, score: null, entries: 0, updated_at: now() });
      jop({ op: "log_new", cid: c, fields });
      return open("c:" + c);
    }
    const l = openLog();
    if (!l || $("#sheet").hidden) return;
    const set = t.closest("[data-jset]");
    if (set) { const k = set.dataset.jset; setFields(l, { status: k, ...(k === "finished" && !l.finished ? { finished: today() } : {}) }); return open(l.id); }
    if (t.closest("#jDone")) { setFields(l, { status: "finished", finished: today() }); return open(l.id); }
    if (t.closest("#jAdd")) {
      const body = $("#jText").value.trim();
      if (!body) return toast("Write something first.");
      addEntry(l, body);
      return open(l.id);
    }
    const ed = t.closest("[data-jedit]");
    if (ed) {
      const en = S.journal[ed.dataset.jedit];
      const box = ed.closest(".j-entry");
      box.innerHTML = `<textarea rows="6" class="j-editbox">${esc(en.body)}</textarea><div class="btns"><button class="btn sm mic" data-dict-for="near" aria-label="Dictate (hold to talk, or tap)">🎙</button><button class="btn primary sm" data-jsave="${esc(en.id)}">Save</button><button class="btn sm" data-jcancel>Cancel</button></div>`;
      return;
    }
    if (t.closest("[data-jcancel]")) return open(l.id);
    const sv = t.closest("[data-jsave]");
    if (sv) {
      const en = S.journal[sv.dataset.jsave], body = sv.closest(".j-entry").querySelector("textarea").value.trim();
      if (!body) return toast("An empty entry: use Delete instead.");
      en.body = body; en.updated_at = now();
      if (String(en.id).startsWith("c:")) { const op = S.jops.find((o) => o.cid === String(en.id).slice(2)); if (op) op.body = body; saveOps(); }
      else jop({ op: "entry_edit", id: en.id, body });
      return open(l.id);
    }
    const del = t.closest("[data-jdel]");
    if (del && await askYes("Delete this entry?", "It goes from the computer too.", "Delete")) {
      const id = del.dataset.jdel;
      delete S.journal[id];
      if (String(id).startsWith("c:")) { S.jops = S.jops.filter((o) => o.cid !== id.slice(2)); saveOps(); saveLibrary(true); }
      else jop({ op: "entry_del", id: Number(id) });
      return open(l.id);
    }
  });
  document.addEventListener("change", (e) => {
    if (e.target.id === "nKind") { const s = $("#nStatus"); if (s) { s.hidden = e.target.value === "other"; const rd = s.querySelector("[data-nstatus=reading]"); if (rd) rd.textContent = stName("reading", e.target.value); } return; }
    const l = openLog();
    if (!l) return;
    if (e.target.id === "jFin") setFields(l, { finished: e.target.value || null, ...(e.target.value ? { status: "finished" } : {}) });
    if (e.target.id === "jScore") setFields(l, { score: e.target.value === "" ? null : Math.max(0, Math.min(10, Number(e.target.value))) });
  });
  document.addEventListener("input", (e) => {
    // typing a search: only the list below changes. The box itself is never replaced (a phone keyboard partway
    // through a word loses it when its box is swapped for a new one)
    if (e.target.id === "jq") {
      S.jq = e.target.value; clearTimeout(render.t);
      render.t = setTimeout(() => { const box = document.createElement("div"); render(box); const l = $("#jList"), n = box.querySelector("#jList"); if (l && n) l.replaceWith(n); }, 250);
    }
  });

  // an item's page → "write about it": its row (its season's, for TV), marked as opened to write, then opened
  const write = (it) => open(forItem(it, true).id);
  return { render, listCard, stub, open, page: (p) => { setPage(p); setTab("journal"); }, forItem, rowOf, write, remap, setStatus, statusOf, STATUS, quick, rows, addEntry, setFields, isOpen: () => openId != null && !$("#sheet").hidden, close: () => { openId = null; openKey = null; } };
})();
