/* The shopping list's downloads (IPTorrents, run by the computer), the seeding list, and a queue for when the
   computer can't be reached (asleep, off): requests made then are kept here AND posted to the computer's private
   ntfy topic, so it runs them as soon as it wakes, even before this phone reaches it again. (~/BabelIPT/CONTRACT.md v1.1) */
const Ipt = (() => {
  /* ---------------------------------------------------------------- the queue */
  const QF = "iptqueue.json";
  const queue = () => load(QF, []);
  const putQueue = (l) => store(QF, l);
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID()
    : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => { const r = (Math.random() * 16) | 0; return (c === "x" ? r : (r & 3) | 8).toString(16); }));
  const ROUTE = { wish: () => "/sync/cat/wish", check: () => "/sync/ipt/check", approve: () => "/sync/ipt/approve",
    remove: () => "/sync/seeding/remove", undo: () => "/sync/seeding/undo", scope: (a) => `/sync/item/${a.item_id}/edit`,
    stop: () => "/sync/ipt/stop" };
  const bodyOf = (op, a) => (op === "scope" ? { want_scope: a.want_scope } : a);
  const wire = ({ _posted, ...r }) => r;          // (what goes out: the request without this phone's own notes)
  const REPOST = 10 * 3600;                       // ntfy.sh keeps a message ~12 hours: posted again after 10
  const QUEUED = "Queued — will run when your computer wakes";

  async function sha(s) {
    const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
    return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
  }
  // the computer's queue topic: as it last said (GET /sync/queue/topic), or worked out from this phone's token
  async function topic() {
    const tok = S.conn.token;
    if (!tok) return null;
    const th = (await sha(tok)), kept = load("iptq-topic.json", null);
    if (kept && kept.for === th.slice(0, 16) && kept.topic) return kept;
    return { topic: "babel-q-" + (await sha("babel-q:" + th)).slice(0, 24), server: "https://ntfy.sh" };
  }
  async function learnTopic() {
    try {
      const d = await api("GET", "/sync/queue/topic");
      if (d && d.topic) store("iptq-topic.json", { topic: d.topic, server: d.server || "https://ntfy.sh", for: (await sha(S.conn.token)).slice(0, 16) });
    } catch (e) {}
  }
  async function post(req) {
    try {
      const t = await topic();
      if (!t) return false;
      const url = `${(t.server || "https://ntfy.sh").replace(/\/$/, "")}/${t.topic}`, body = JSON.stringify(wire(req));
      if (A && A.webget) { const r = await bridge("webget", "POST", url, body, JSON.stringify({ Cache: "yes" })); return r.status >= 200 && r.status < 300; }
      const r = await fetch(url, { method: "POST", body });         // (iPhone: ntfy keeps messages by default; no extra header, no preflight)
      return r.ok;
    } catch (e) { return false; }
  }
  // what's still waiting: posted (again) to the topic if it never got there or ntfy has dropped it by now
  async function repost() {
    if (repost.busy) return;
    repost.busy = true;
    try {
      const l = queue();
      let changed = false;
      for (const x of l) if (!x._posted || now() - x._posted > REPOST) { if (await post(x)) { x._posted = now(); changed = true; } }
      if (changed) { const cur = queue(); for (const c of cur) { const m = l.find((x) => x.id === c.id); if (m && m._posted) c._posted = m._posted; } putQueue(cur); }
    } finally { repost.busy = false; }
  }
  /* send a request to the computer; if it can't be reached, queue it (here and on ntfy) → {queued: true} */
  async function send(op, args) {
    if (!S.conn.token) throw new Error("Pair this phone with your computer first (Settings).");
    const r = await bridge("request", "POST", ROUTE[op](args), JSON.stringify(bodyOf(op, args)));
    if (r.route) S.route = r.route;
    if (r.status) {
      let d = {};
      try { d = JSON.parse(r.text || "{}"); } catch (e) {}
      if (r.status >= 400) { const e = new Error(d.error || `Error ${r.status}`); e.status = r.status; throw e; }
      return d;
    }
    S.route = "";
    const req = { v: 1, id: uuid(), ts: now(), op, args };
    putQueue([...queue(), req]);
    if (await post(req)) { const l = queue(), m = l.find((x) => x.id === req.id); if (m) { m._posted = now(); putQueue(l); } }
    paint();
    return { queued: true, id: req.id };
  }
  /* the computer is reachable again: everything still queued goes straight to it (ones that came through ntfy are "already") */
  async function flush() {
    const l = queue();
    if (!l.length || !S.conn.token) return;
    const r = await bridge("request", "POST", "/sync/queue/apply", JSON.stringify({ requests: l.map(wire) }));
    if (!r.status || r.status >= 400) return;
    let d = {};
    try { d = JSON.parse(r.text || "{}"); } catch (e) { return; }
    const failed = d.failed || {}, done = new Set([...(d.applied || []), ...(d.already || []), ...Object.keys(failed)]);
    if (!done.size) return;
    putQueue(queue().filter((x) => !done.has(x.id)));
    // the wishes shown here meanwhile: the computer's real ones come with the sync
    let gone = false;
    for (const [id, it] of Object.entries(S.items)) if (it._qid && done.has(it._qid)) { delete S.items[id]; gone = true; }
    if (gone) saveLibrary(true);
    const why = Object.values(failed);
    if (why.length) toast(why.length === 1 ? why[0] : `${why.length} queued requests couldn't be done: ${why[0]}`);
    refresh();
  }
  const queuedFor = (pred) => queue().some((x) => pred(x));

  /* ---------------------------------------------------------------- the shopping list's checks */
  let ST = load("ipt-status.json", null);       // the computer's last /sync/ipt/status (kept for when it's away)
  // (kept answers belong to the pairing they came with: a phone paired again, or with another computer, drops them)
  const pairKey = () => (S.conn && S.conn.token ? String(S.conn.token).slice(-6) : "");
  const keep = (name, d) => { if (d && typeof d === "object") d._for = pairKey(); store(name, d); };
  function own() {
    if (ST && ST._for && ST._for !== pairKey()) ST = null;          // (made here since: no _for yet, and it's this pairing's)
    if (SEED && SEED._for && SEED._for !== pairKey()) SEED = null;
  }
  let polling = 0, onPaint = null;
  const stOf = (id) => (ST && ST.items && ST.items[String(id)]) || null;
  const LIVE = ["searching", "found", "downloading"];
  // checks just asked for: shown as searching until the computer's own answer says it has started (or moved on),
  // so a status answer that was already on its way doesn't flip them back for a moment
  const marks = {};
  function remark() {
    if (!ST) return;
    ST.items = ST.items || {};
    for (const [id, t] of Object.entries(marks)) {
      const s = ST.items[id];
      if (now() - t > 8 || (s && (LIVE.includes(s.state) || (s.at || 0) >= t))) { delete marks[id]; continue; }
      ST.items[id] = { ...(s || {}), item_id: +id, state: "searching", message: "", options: [] };
    }
  }
  async function refresh() {
    try {
      ST = await api("GET", "/sync/ipt/status");
      ST._for = pairKey();
      remark();
      keep("ipt-status.json", ST);
    } catch (e) { return ST; }
    paint();
    // still looking or downloading: asked again in a few seconds while the list is on screen
    const live = ST.busy || Object.values(ST.items || {}).some((s) => LIVE.includes(s.state));
    clearTimeout(polling);
    if (live && onPaint) polling = setTimeout(refresh, 4000);
    return ST;
  }
  function paint() { if (onPaint) try { onPaint(); } catch (e) { console.error("shopping list", e); } }
  // (the catalogue's shopping list says what to repaint when something changes; null when it's closed)
  function watch(fn) { onPaint = fn; if (fn) refresh(); else clearTimeout(polling); }

  const LABEL = { idle: "", searching: "Searching…", found: "Found", downloading: "Downloading", pending: "Pending your approval",
    not_found: "Not found", error: "Problem", done: "Arrived" };
  const gb = (b) => (b >= 1e12 ? (b / 1e12).toFixed(1).replace(/\.0$/, "") + " TB" : b >= 1e9 ? (b >= 1e11 ? Math.round(b / 1e9) : (b / 1e9).toFixed(1).replace(/\.0$/, "")) + " GB" : b >= 1e6 ? Math.round(b / 1e6) + " MB" : b ? Math.round(b / 1e3) + " KB" : "");
  const scopeText = (sc) => !sc || sc.mode === "all" ? "All seasons" : sc.mode === "complete" ? "Complete-series pack"
    : `Season${(sc.seasons || []).length === 1 ? "" : "s"} ${(sc.seasons || []).join(", ")}`;
  const isTv = (i) => i.kind === "tv";

  // the candidates waiting for an OK (PDFs never download by themselves: they always land here)
  // (a book found inside an author's collection: titled by the book's file; size = the book's, the pack's only for information)
  const optsHtml = (id, options) => `<div class="ipt-opts">${options.map((o) => {
    const ins = o.inside, warn = (w) => (w ? `<small class="ipt-space">⚠ ${esc(w)}</small>` : "");
    // Whole collection = the books that would really come (wanted one included; owned ones, duplicates, other languages left out)
    const wc = ins ? (ins.whole_count != null ? +ins.whole_count : +ins.count || 0) : 0;
    const ws = ins ? (ins.whole_size != null ? gb(+ins.whole_size) : ins.pack_size ? gb(ins.pack_size) : o.pack_size || "") : "";
    const whole = ins && wc > 1;
    const buttons = ins
      ? `<span class="ipt-two"><button class="btn sm primary" data-ipt-approve="${id}" data-opt="${esc(o.id)}" data-mode="file">Just this book</button>
          ${whole ? `<button class="btn sm" data-ipt-approve="${id}" data-opt="${esc(o.id)}" data-mode="pack">Whole collection (${esc([`${wc} new books`, ws].filter(Boolean).join(", "))})</button>` : ""}</span>
          ${whole ? warn(ins.pack_space_warning && `Whole collection: ${ins.pack_space_warning}`) : `<small class="ipt-note">Only this book is downloaded</small>`}`
      : `<button class="btn sm primary" data-ipt-approve="${id}" data-opt="${esc(o.id)}">Approve</button>`;
    return `<div class="ipt-opt${ins ? " ipt-inside" : ""}">
        <b>${esc(ins ? ins.file || o.name : o.name)}</b><small>${esc([o.size || gb(o.bytes), (o.format || "").toUpperCase(), o.quality, o.season != null ? `Season ${o.season}${o.pack ? " pack" : ""}` : "", o.seeders != null ? `${o.seeders} seeder${o.seeders === 1 ? "" : "s"}` : ""].filter(Boolean).join(" · "))}</small>
        ${o.reason ? `<small class="ipt-why">${esc(o.reason)}</small>` : ""}${/pdf/i.test(o.format || "") ? `<small class="ipt-why">A PDF: these always wait for your OK</small>` : ""}
        ${warn(o.space_warning)}${buttons}</div>`; }).join("")}
        <button class="btn sm" data-ipt-dismiss="${id}">None of these</button></div>`;
  /* one entry of the list: its poster, what it is, where its check stands, and (waiting for you) the choices.
     i = the wanted item; e = the computer's word on it; a show already arriving has no wanted item any more (i = null) */
  const KIND = { book: "Book", graphic: "Comic", movie: "Film", tv: "Show" };
  const KINDS = [["", "Everything"], ["book", "Books"], ["graphic", "Comics & manga"], ["movie", "Films"], ["tv", "Shows"]];
  const GROUPS = [["choose", "Needs your choice", "Approve one, or say none of these"], ["moving", "On its way", ""], ["todo", "To get", "Press Check to look for them"], ["missing", "Not found yet", "Try again another day"], ["plan", "Plan to watch", "For later: these aren't looked for"]];
  let kind = "";
  const planned = (i) => !!(i && i.want_scope && i.want_scope.plan);
  function groupOf(i, e) {
    if (planned(i)) return "plan";
    const st = (e && e.state) || "idle";
    return st === "idle" ? "todo" : st === "pending" ? "choose" : ["searching", "found", "downloading", "done"].includes(st) ? "moving" : "missing";
  }
  function entry({ i, e }) {
    const id = i ? i.id : e.item_id, kd = i ? i.kind : e.kind, title = i ? i.title : e.title || "", tv = kd === "tv", st = (e && e.state) || "idle", sc = i ? i.want_scope : e.scope;
    const qCheck = queuedFor((x) => x.op === "check" && (x.args.all || +x.args.item_id === +id)), qApprove = queuedFor((x) => x.op === "approve" && +x.args.item_id === +id), qWish = !!(i && i._qid);
    const seasons = tv ? scopeText(sc) + (sc && sc.airing ? " · new episodes as they air" : "") : "";
    const line = qWish || qCheck || qApprove ? `<span class="ipt-st st-queued">⏳ ${esc(QUEUED)}</span>`
      : st !== "idle" && !planned(i) ? `<span class="ipt-st st-${esc(st)}">${esc(LABEL[st] || st)}${st === "downloading" && e.progress != null ? ` ${Math.round(e.progress * 100)}%` : ""}${e.message ? ` · <i>${esc(e.message)}</i>` : ""}</span>` : "";
    const bar = st === "downloading" && e.progress != null ? `<span class="ipt-bar"><i style="width:${Math.round(e.progress * 100)}%"></i></span>` : "";
    const busy = LIVE.includes(st) || qCheck || qWish;
    return `<li class="ipt-e shop-card ${i ? "" : "ipt-coming"}"><button class="ipt-cov" ${i ? `data-item="${id}"` : "disabled"} aria-label="${esc(title)}">${cover(i || showCoverOf(e), false)}</button>
      <div class="shop-main"><span class="shop-kind k-${esc(kd)}">${KIND[kd] || "Item"}</span><${i ? `button data-item="${id}"` : "span"} class="shop-t">${esc(title)}</${i ? "button" : "span"}><small class="shop-by">${esc([i ? byline(i) : "Episodes are already here; more to come", seasons].filter(Boolean).join(" · "))}</small>${line}${bar}
        <span class="ipt-acts">${planned(i) ? `<button class="shop-b go" data-ipt-follow="${id}">▶ Watch & follow</button>` : busy ? "" : `<button class="shop-b" data-ipt-check="${id}">${st === "idle" ? "Check" : "Check again"}</button>`}${tv && i && !qWish && !planned(i) ? `<button class="shop-b" data-ipt-scope="${id}">Seasons…</button>` : ""}${tv && !planned(i) && !qWish && e ? Shows.afterChip((i && i.series) || title, e.after) : ""}${i ? (tv || qWish ? "" : `<button class="shop-b quiet" data-ipt-own="${id}">I own it</button>`) : `<button class="shop-b quiet" data-ipt-stop="${id}">Stop</button>`}</span></div>
      ${i && !qWish ? `<button class="shop-x" data-ipt-off="${id}" aria-label="Take ${esc(title)} off your list">✕</button>` : ""}${st === "pending" && !qApprove && (e.options || []).length ? optsHtml(id, e.options) : ""}</li>`;
  }
  /* the whole list, in the order it needs you */
  function list(wished) {
    own();
    const all = [...wished.map((i) => ({ i, e: stOf(i.id) })), ...comingList().filter((s) => !wished.some((i) => +i.id === +s.item_id)).map((e) => ({ i: null, e }))], kindOf = (x) => (x.i ? x.i.kind : x.e.kind);
    if (!all.length) return `<div class="shop-empty"><b>Nothing on your list yet</b><p>Browse the departments: “＋ Add to list” on a book or film, “Plan to watch” or “Watch & follow” on a show.</p></div>`;
    if (kind && !all.some((x) => kindOf(x) === kind)) kind = "";
    const l = all.filter((x) => !kind || kindOf(x) === kind);
    return `${head(wished)}<div class="shop-kinds">${KINDS.filter(([k]) => !k || all.some((x) => kindOf(x) === k)).map(([k, n]) => `<button class="${kind === k ? "on" : ""}" data-ipt-kind="${k}">${n} <b>${k ? all.filter((x) => kindOf(x) === k).length : all.length}</b></button>`).join("")}</div>
      ${GROUPS.map(([g, n, why]) => { const m = l.filter((x) => groupOf(x.i, x.e) === g); return m.length ? `<section class="shop-sec g-${g}"><h2>${n} <b>${m.length}</b>${why ? `<small>${why}</small>` : ""}</h2><ol>${m.map(entry).join("")}</ol></section>` : ""; }).join("")}`;
  }
  async function offList(id) {
    const it = S.items[id]; if (!it) return;
    if (!(await askKeep(`Take “${it.title}” off your list?`, "It isn't looked for any more. Nothing in your library changes.", [["Take it off", true, "danger"], ["Keep it", false]]))) return;
    try { await api("POST", `/sync/item/${+id}/remove`, {}); delete S.items[id]; saveLibrary(true); paint(); toast("Off your list"); sync(); }
    catch (e) { toast(e.offline ? "This needs your computer: it can't be reached." : e.message); }
  }
  async function ownIt(id) {
    try { await api("POST", `/sync/item/${+id}/own`, {}); const it = S.items[id]; if (it) { it.wanted = 0; it.physical = 1; } saveLibrary(true); paint(); toast("On your shelf as a physical copy"); sync(); }
    catch (e) { toast(e.offline ? "This needs your computer: it can't be reached." : e.message); }
  }
  // above the list: Check all, and why checks can't run right now (VPN down, not signed in)
  function head(list) {
    own();
    const qAll = queuedFor((x) => x.op === "check" && x.args.all);
    const warn = ST && ST.vpn && ST.vpn.up === false ? "The VPN is down: checks run only through it."
      : ST && ST.signed_in === false ? "Not signed in to IPTorrents in Firefox on the computer."
      : ST && ST.error ? ST.error : "";
    const busy = ST && ST.busy;
    const cur = busy && ST.current != null ? stOf(ST.current) || S.items[ST.current] : null;
    return list.length || comingList().length ? `<div class="ipt-head">${qAll ? `<span class="ipt-st st-queued">⏳ ${esc(QUEUED)}</span>`
      : `<button class="btn sm ipt-all" data-ipt-check-all${busy ? " disabled" : ""}>${busy ? "Checking…" : "Check all"}</button>`}
      ${cur && cur.title ? `<small class="ipt-cur">Now: ${esc(cur.title)}</small>` : ""}
      ${ST && ST.checked_at ? `<small>Last checked ${esc(ago(ST.checked_at))}</small>` : ""}${warn ? `<small class="ipt-warn">${esc(warn)}</small>` : ""}</div>` : "";
  }

  /* shows still coming in: the wanted row was replaced by the first real episodes, but the computer keeps following
     the show (its seasons, new episodes as they air). Only /sync/ipt/status knows them (claimed: true). */
  const comingList = () => Object.values((ST && ST.items) || {}).filter((s) => s.claimed && s.state !== "done"
    && !queuedFor((x) => x.op === "stop" && +x.args.item_id === +s.item_id)).sort((a, b) => String(a.title).localeCompare(String(b.title)));
  // a show still coming in has no wanted row any more: its poster is the one on its episodes (or its title, as a placeholder)
  function showCoverOf(s) {
    const k = String(s.title || "").trim().toLowerCase();
    const ep = Object.values(S.items).find((x) => x.kind === "tv" && x.has_cover && String(x.series || "").trim().toLowerCase() === k);
    return ep ? { ...ep, title: s.title, progress: 0, has_file: 0 } : { id: s.item_id, title: s.title || "", kind: "tv", has_cover: 0 };
  }
  async function stop(itemId) {
    const s = stOf(itemId);
    const ok = await askKeep("Stop following it?", `${s && s.title ? s.title + ": " : ""}no more seasons or episodes will be looked for. What has arrived stays in your library.`,
      [["Stop", true, "danger"], ["Keep following", false]]);
    if (!ok) return;
    try {
      const r = await send("stop", { item_id: +itemId });
      if (r.queued) toast(QUEUED);
      else { toast("Stopped"); if (s) { s.state = "done"; s.message = "Stopped"; keep("ipt-status.json", ST); } }
      paint();
      if (!r.queued) setTimeout(refresh, 800);
    } catch (e) { toast(e.message); }
  }

  async function check(itemId) {
    // shown as searching straight away (the computer answers once it has started); put back if it can't start
    own();
    if (!ST) ST = { items: {} };
    ST.items = ST.items || {};
    const before = JSON.stringify(ST);
    const ids = itemId ? [itemId] : Object.values(S.items).filter((x) => x.wanted && !x.has_file).map((x) => x.id);
    for (const id of ids) { const s = ST.items[String(id)]; if (!s || !LIVE.includes(s.state)) { ST.items[String(id)] = { ...(s || {}), item_id: +id, state: "searching", message: "", options: [] }; marks[String(id)] = now(); } }
    ST.busy = true;
    paint();
    try {
      const r = await send("check", itemId ? { item_id: +itemId } : { all: true });
      if (r.queued) { for (const id of ids) delete marks[String(id)]; ST = JSON.parse(before); paint(); return toast(QUEUED); }
      if (r.busy) toast("A check is already running: it covers this too");
      setTimeout(refresh, 1500);
    } catch (e) { for (const id of ids) delete marks[String(id)]; ST = JSON.parse(before); paint(); toast(e.message); }
  }
  /* a show about to be downloaded: keep it, or delete it once watched? Asked once per show and person, as on the computer
     (shows.py). false = cancelled. A computer that's asleep, or too old to know, isn't asked about: the download goes ahead. */
  async function ensureAfter(title) {
    let had;
    try { had = (await api("GET", "/sync/shows/after?title=" + encodeURIComponent(title))).rule; } catch (e) { return true; }
    if (had) return true;
    const rule = await askKeep(`When you've finished “${title}”`, "Keep it till further notice, or delete it? A deleted show still waits until its torrents have seeded for 3 weeks.",
      [["📌 Keep it", "keep"], ["🗑 Delete when finished", "delete"]]);
    if (!rule) return false;
    await api("POST", "/sync/shows/after", { title, rule });
    return true;
  }
  async function approve(itemId, optionId, dismiss, mode) {
    try {
      const it = S.items[itemId] || stOf(itemId) || ((Shows._air() || {}).shows || []).find((x) => +x.item_id === +itemId);
      if (!dismiss && it && (it.kind === "tv" || it.season) && it.mine !== false && !(await ensureAfter(it.series || it.title))) return;
      const r = await send("approve", dismiss ? { item_id: +itemId, dismiss: true } : { item_id: +itemId, option_id: String(optionId), ...(mode ? { mode } : {}) });
      if (r.queued) return toast(QUEUED);
      if (r.status) { ST = ST || { items: {} }; ST.items = ST.items || {}; ST.items[String(itemId)] = r.status; keep("ipt-status.json", ST); }
      toast(dismiss ? "Taken off the list of choices" : mode === "pack" ? "The whole collection is downloading" : "Sent to download");
      paint();
      setTimeout(refresh, 1500); Shows.changed();
    } catch (e) { toast(e.message); }
  }

  /* ---------------------------------------------------------------- TV: which seasons */
  // the question asked when a show goes on the list (or its Seasons… button): resolves to want_scope, or null (= don't add).
  // The real seasons come from the computer (GET /sync/ipt/show-info; it can take a few seconds the first time); without
  // them (unknown show, computer asleep, too slow) the seasons are typed: "1, 3-4". (CONTRACT v1.5, the season picker)
  async function showInfo(title, year, url) {
    if (!S.conn.token) return null;
    const q = `title=${encodeURIComponent(title || "")}${year ? `&year=${encodeURIComponent(year)}` : ""}${url ? `&url=${encodeURIComponent(url)}` : ""}`;
    try {
      return await Promise.race([api("GET", "/sync/ipt/show-info?" + q), new Promise((ok) => setTimeout(() => ok(null), 15000))]);
    } catch (e) { return null; }
  }
  const parseSeasons = (txt) => {
    const out = new Set();
    for (const part of String(txt || "").split(/[,\s]+/)) {
      const m = part.match(/^(\d{1,2})(?:-(\d{1,2}))?$/);
      if (!m) continue;
      const a = +m[1], b = m[2] ? +m[2] : a;
      for (let k = Math.min(a, b); k <= Math.max(a, b) && k - Math.min(a, b) < 60; k++) if (k > 0) out.add(k);
    }
    return [...out].sort((x, y) => x - y);
  };
  const shortDay = (d) => { const t = new Date(d + "T12:00:00"); return isNaN(t) ? d : t.toLocaleDateString([], { month: "short", day: "numeric" }); };
  // "Still running · 3 seasons · next episode S03E01 on Jan 15" / "Between seasons · 2 seasons · more announced" / "Ended · 5 seasons (2008–2012)"
  function infoLine(inf, airingHint) {
    if (!inf) return "";
    const ss = inf.seasons || [], out = ss.filter((x) => !x.upcoming), n = out.length;
    const cnt = n ? `${n} season${n === 1 ? "" : "s"}` : "";
    const nx = inf.next_episode && inf.next_episode.season != null
      ? `next episode S${String(inf.next_episode.season).padStart(2, "0")}E${String(inf.next_episode.number || 1).padStart(2, "0")}${inf.next_episode.airdate ? ` on ${shortDay(inf.next_episode.airdate)}` : ""}` : "";
    if (inf.status === "running") return ["Still running", cnt, nx].filter(Boolean).join(" · ");
    if (inf.status === "ended") {
      const ys = out.map((x) => x.year).filter(Boolean);
      return ["Ended", cnt + (ys.length ? ` (${Math.min(...ys)}${Math.max(...ys) !== Math.min(...ys) ? `–${Math.max(...ys)}` : ""})` : "")].filter(Boolean).join(" · ");
    }
    if (airingHint) return ["Between seasons", cnt, nx || "more announced"].filter(Boolean).join(" · ");
    return "";
  }
  const airingNow = (inf) => !!inf && (inf.status === "running" || !!inf.next_episode || (inf.seasons || []).some((x) => x.upcoming));

  function askScope(title, cur, opt = {}) {
    return new Promise((done) => {
      const isNew = !cur;
      const sc = cur || { mode: "all", seasons: [], airing: false }, picked = new Set(sc.seasons || []);
      let airTouched = false, info = null, typed = false;
      const w = document.createElement("div");
      w.className = "keep-ask ipt-scope";
      w.innerHTML = `<form class="ka-card" role="dialog"><h3>Which seasons of “${esc(title)}”?</h3>
        <p class="ipt-info"><span class="ipt-spin"></span> Looking up seasons…</p>
        <label class="ipt-r"><input type="radio" name="m" value="all" ${sc.mode === "all" ? "checked" : ""}><span><b>Every season</b><small>Season packs first</small></span></label>
        <label class="ipt-r"><input type="radio" name="m" value="seasons" ${sc.mode === "seasons" ? "checked" : ""}><span><b>Only these seasons</b><small class="ipt-hint">Tick the ones you want</small></span></label>
        <div class="ipt-seas"></div>
        <label class="ipt-r"><input type="radio" name="m" value="complete" ${sc.mode === "complete" ? "checked" : ""}><span><b>One complete-series pack</b><small>One download with every season</small></span></label>
        <label class="ipt-r ipt-air"><input type="checkbox" name="airing" ${sc.airing ? "checked" : ""}><span><b>Still airing</b><small>Fetch new episodes as they come out</small></span></label>
        <div class="ka-row"><button class="btn primary">OK</button><button type="button" class="btn" data-x>Cancel</button></div></form>`;
      const f = w.querySelector("form"), box = w.querySelector(".ipt-seas"), line = w.querySelector(".ipt-info");
      const end = (v) => { w.remove(); done(v); };
      // the seasons: a checkbox per real season, or (nothing known) a text box
      function fill() {
        const ss = (info && info.seasons) || [];
        if (ss.length) {
          typed = false;
          const known = new Set(ss.map((x) => x.n));
          const extra = [...picked].filter((n) => !known.has(n)).map((n) => ({ n }));
          box.innerHTML = [...ss, ...extra].map((x) => `<label class="ipt-sea"><input type="checkbox" data-n="${x.n}" ${picked.has(x.n) ? "checked" : ""}>
            <span>${esc([`Season ${x.n}`, x.year, x.episodes ? `${x.episodes} episode${x.episodes === 1 ? "" : "s"}` : ""].filter(Boolean).join(" · "))}${x.upcoming ? ` <em>not out yet</em>` : ""}</span></label>`).join("");
        } else {
          typed = true;
          box.innerHTML = `<input class="ipt-stext" name="stext" inputmode="text" autocomplete="off" placeholder="1, 3-4" value="${esc([...picked].join(", "))}">`;
        }
      }
      fill();
      w.addEventListener("change", (e) => {
        const c = e.target.closest("[data-n]");
        if (c) { const k = +c.dataset.n; c.checked ? picked.add(k) : picked.delete(k); if (c.checked) f.m.value = "seasons"; }
        if (e.target.name === "airing") airTouched = true;
      });
      w.addEventListener("input", (e) => { if (e.target.name === "stext" && e.target.value.trim()) f.m.value = "seasons"; });
      w.addEventListener("click", (e) => { if (e.target.closest("[data-x]") || e.target === w) end(null); });
      f.onsubmit = (e) => {
        e.preventDefault();
        const mode = f.m.value || "all", airing = f.airing.checked;
        const seasons = typed ? parseSeasons(f.stext && f.stext.value) : [...picked].sort((a, b) => a - b);
        if (mode === "seasons" && !seasons.length) return toast(typed ? "Type the seasons you want, e.g. 1, 3-4" : "Tick the seasons you want");
        end({ mode, seasons: mode === "seasons" ? seasons : [], airing });
      };
      document.body.append(w);
      showInfo(opt.title || title, opt.year, opt.url).then((inf) => {
        if (!w.isConnected) return;
        info = inf && Array.isArray(inf.seasons) ? inf : null;
        const hint = airingNow(info);
        // a new show: "Still airing" ticked when it's running or more is announced (unless the user already chose)
        if (isNew && !airTouched) f.airing.checked = hint;
        const t = infoLine(info, hint);
        line.innerHTML = t ? esc(t) : info ? "" : esc(S.conn.token ? "Couldn't look up its seasons: type them if you only want some." : "");
        line.hidden = !line.innerHTML;
        if (typed && f.stext) { const v = f.stext.value; picked.clear(); parseSeasons(v).forEach((n) => picked.add(n)); }
        fill();
      });
    });
  }
  async function changeScope(itemId) {
    const it = S.items[itemId];
    if (!it) return;
    const sc = await askScope(it.series || it.title, it.want_scope || { mode: "all", seasons: [], airing: false }, { year: it.year, url: it.url });
    if (!sc) return;
    try {
      const r = await send("scope", { item_id: +itemId, want_scope: sc });
      it.want_scope = sc;
      saveLibrary(true);
      toast(r.queued ? QUEUED : "Seasons changed");
      paint();
    } catch (e) { toast(e.message); }
  }
  // a show (or a TV anime) going on the list: asks which seasons first
  const needsScope = (r) => r.cat === "tv" || (r.cat === "animation" && r.form !== "movie" && !/film|movie/i.test(r.form || ""));
  /* add to the shopping list (the catalogue's ＋ button): → {id} | {queued: true}; null if the question was cancelled */
  async function wish(r) {
    let body = { ...r };
    if (needsScope(r) && !r.want_scope) {
      const sc = await askScope(r.title, null, { year: r.year, url: r.link });
      if (!sc || !(await ensureAfter(r.title))) return null;
      body.want_scope = sc;
    }
    const res = await send("wish", body);
    if (res.queued) {        // on this phone's list straight away; the computer adds it for real when it wakes
      const id = -Date.now();
      S.items[id] = { id, title: r.title, authors: r.authors || [], year: r.year, kind: { manga: "graphic", comic: "graphic", movie: "movie", tv: "tv" }[r.cat] || (needsScope(r) ? "tv" : "book"),
        wanted: 1, has_file: 0, has_cover: 0, added_at: now(), want_scope: body.want_scope || null, _local: true, _qid: res.id };
      saveLibrary(true);
    }
    return res;
  }

  /* ---------------------------------------------------------------- the seeding list */
  let SEED = load("seeding.json", null);
  function seedRow(t) {
    const qRm = queuedFor((x) => x.op === "remove" && x.args.hash === t.hash), qUndo = queuedFor((x) => x.op === "undo" && x.args.hash === t.hash);
    const pend = t.removal && !qUndo;
    const days = (d) => `${Math.ceil(d)} day${Math.ceil(d) === 1 ? "" : "s"}`;
    const badge = t.safe ? `<span class="sd-b safe">Safe to remove</span>` : `<span class="sd-b">${esc(days(t.days_left || 0))} to go</span>`;
    const src = t.ipt ? "IPT" : t.nyaa ? "Nyaa" : t.category || "";
    // a removal is either the whole torrent (Remove), or episodes of it marked ✓ Finished one by one (by: "items"): then
    // nothing goes until every item of the torrent is asked for AND it has seeded long enough
    const wait = pend && t.removal.by === "items" ? t.removal.waiting_for || [] : [];
    let act, note = "";
    if (qRm || qUndo) act = `<span class="ipt-st st-queued">⏳ ${esc(QUEUED)}</span>`;
    else if (pend && wait.length) {
      const asked = +t.removal.asked || 0;
      act = `<span class="ipt-st st-pending">Removal asked for ${asked} of ${asked + wait.length} — waiting for ${wait.length} more</span>
        <button class="btn sm" data-sd-undo="${esc(t.hash)}">Undo</button><button class="btn sm danger" data-sd-rm="${esc(t.hash)}">Remove all (when allowed)</button>`;
      note = `<small class="sd-wait">Waiting for: ${esc(wait.map((x) => x.title).slice(0, 4).join(", "))}${wait.length > 4 ? ` and ${wait.length - 4} more` : ""}</small>`;
    } else if (pend) act = `<span class="ipt-st st-pending">Removal pending${t.removal.days_left ? ` (${esc(days(t.removal.days_left))} left)` : ""}</span><button class="btn sm" data-sd-undo="${esc(t.hash)}">Undo</button>`;
    else act = `<button class="btn sm danger" data-sd-rm="${esc(t.hash)}">Remove</button>`;
    return `<div class="sd-row${pend || qRm ? " pend" : ""}"><div class="sd-t"><b>${esc(t.name)}</b>
      <small>${esc([src, t.partial ? `part of a pack: ${gb(t.partial.size)} of ${gb(t.partial.total)}` : gb(t.size), `seeded ${(+t.seeding_days || 0).toFixed(1)} days`, t.ratio != null ? `ratio ${(+t.ratio).toFixed(2)}` : ""].filter(Boolean).join(" · "))}</small>
      ${(t.items || []).length ? `<small class="sd-it">In Babel: ${esc(t.items.map((x) => x.title).slice(0, 3).join(", "))}${t.items.length > 3 ? ` and ${t.items.length - 3} more` : ""}</small>` : ""}${note}</div>
      <div class="sd-a">${badge}${act}</div></div>`;
  }
  // the computer's disk(s): a bar and "412 GB free of 1.2 TB" (amber under 15 % free, red under 5 %)
  function storageHtml(st) {
    const disks = (st && st.disks) || [], reserve = st && st.reserve != null ? +st.reserve : 5e9;   // (red: below what the computer keeps spare)
    return disks.length ? `<div class="sd-disks">${disks.map((k) => {
      const free = Math.max(0, +k.free || 0), total = +k.total || 0, f = total ? free / total : 1;
      const lvl = free < reserve || f < 0.05 ? "red" : f < 0.15 ? "amber" : "";
      return `<div class="sd-disk ${lvl}"><span class="sd-dl"><b>${esc(k.label || k.path || "Disk")}</b><small>${esc(gb(free) || "0 KB")} free of ${esc(gb(total))}</small></span>
        <span class="sd-bar"><i style="width:${total ? Math.round((1 - f) * 100) : 0}%"></i></span></div>`; }).join("")}</div>` : "";
  }
  function seedHtml(err) {
    own();
    const d = SEED;
    if (!d) return `<p class="empty ct-none">${esc(err || "Asking your computer…")}</p>`;
    const list = (d.torrents || []).slice().sort((a, b) => (b.safe - a.safe) || (a.days_left || 0) - (b.days_left || 0));
    return `<p class="ct-lead">Everything your computer is sharing. A torrent is safe to remove after ${d.safe_days || 21} days of seeding. Remove deletes the torrent, its files and the Babel item for good (your journal keeps its entry); before then it waits, and you can undo it.</p>
      ${err ? `<p class="hint sd-off">${esc(err)} (this is the last list it sent)</p>` : ""}${d.qbt === false ? `<p class="hint sd-off">qBittorrent isn't running on the computer.</p>` : ""}
      ${storageHtml(d.storage)}
      ${(() => { const n = list.filter((t) => t.removal).length; return n ? `<p class="hint sd-count">${n} removal${n === 1 ? "" : "s"} pending</p>` : ""; })()}
      <div class="sd-list">${list.length ? list.map(seedRow).join("") : `<p class="empty ct-none">Nothing is seeding.</p>`}</div>`;
  }
  async function seeding(fill) {
    fill(seedHtml());
    try { SEED = await api("GET", "/sync/seeding"); SEED._for = pairKey(); keep("seeding.json", SEED); fill(seedHtml()); }
    catch (e) { fill(seedHtml(e.offline ? "Can't reach your computer right now" : e.message)); }
  }
  let seedFill = null;
  async function seedAct(op, hash) {
    const t = SEED && (SEED.torrents || []).find((x) => x.hash === hash);
    if (op === "remove") {
      const ok = await askKeep("Remove it for good?", `${t ? t.name + ": " : ""}the torrent, its files and the Babel item are deleted, with no copy kept. ${t && !t.safe ? `It has ${Math.ceil(t.days_left || 0)} more days to seed first, so it waits until then (you can undo it).` : ""}`,
        [["Remove", true, "danger"], ["Keep it", false]]);
      if (!ok) return;
    }
    try {
      const r = await send(op, { hash });
      if (r.queued) toast(QUEUED);
      else if (op === "remove") toast(r.removed ? "Removed" : `Removal pending: ${Math.ceil(r.days_left || 0)} days of seeding left`);
      else toast(r.items ? `Removal cancelled (and ${r.items} episode request${r.items === 1 ? "" : "s"})` : "Removal cancelled");
      if (t && !r.queued) {
        if (op === "undo") t.removal = null;
        else if (r.removed) SEED.torrents = SEED.torrents.filter((x) => x !== t);
        else t.removal = { requested_at: now(), days_left: r.days_left, by: "torrent", waiting_for: [] };
      }
      if (seedFill) seedFill(seedHtml());
      if (seedFill && !r.queued) seeding(seedFill);
    } catch (e) { toast(e.message); }
  }

  document.addEventListener("click", (e) => {
    const t = e.target;
    const ca = t.closest("[data-ipt-check-all]"); if (ca) return check(null);
    const c = t.closest("[data-ipt-check]"); if (c) return check(c.dataset.iptCheck);
    const a = t.closest("[data-ipt-approve]"); if (a) return approve(a.dataset.iptApprove, a.dataset.opt, false, a.dataset.mode || "");
    const d = t.closest("[data-ipt-dismiss]"); if (d) return approve(d.dataset.iptDismiss, null, true);
    const sc = t.closest("[data-ipt-scope]"); if (sc) return changeScope(sc.dataset.iptScope);
    const kd = t.closest("[data-ipt-kind]"); if (kd) { kind = kd.dataset.iptKind; return paint(); }
    const of = t.closest("[data-ipt-off]"); if (of) return offList(of.dataset.iptOff);
    const ow = t.closest("[data-ipt-own]"); if (ow) return ownIt(ow.dataset.iptOwn);
    const fo = t.closest("[data-ipt-follow]"); if (fo) { const i = S.items[fo.dataset.iptFollow]; if (i) Shows.put({ title: i.title, cat: "tv", year: i.year || "", link: i.url || "", authors: [], list: "planned" }, "watching"); return; }
    const so = t.closest("[data-ipt-stop]"); if (so) return stop(so.dataset.iptStop);
    const rm = t.closest("[data-sd-rm]"); if (rm) return seedAct("remove", rm.dataset.sdRm);
    const un = t.closest("[data-sd-undo]"); if (un) return seedAct("undo", un.dataset.sdUndo);
  });

  // after each sync: reachable → flush the queue and learn the topic; not → make sure the queue is on ntfy
  async function afterSync(ok) {
    if (!S.conn.token) return;
    if (ok) { await flush(); if (!load("iptq-topic.json", null) || now() - (afterSync.learnt || 0) > 86400) { afterSync.learnt = now(); learnTopic(); } }
    else if (queue().length) repost();
  }
  return { ensureAfter, send, flush, afterSync, queue, list, options: optsHtml, watch, refresh, wish, askScope, seeding: (fill) => { seedFill = fill; return seeding(fill); },
    unwatchSeeding: () => { seedFill = null; }, QUEUED, _topic: topic, _storage: storageHtml };
})();
