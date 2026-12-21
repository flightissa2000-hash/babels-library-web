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
  let polling = 0, onPaint = null;
  const stOf = (id) => (ST && ST.items && ST.items[String(id)]) || null;
  const LIVE = ["searching", "found", "downloading"];
  async function refresh() {
    try {
      ST = await api("GET", "/sync/ipt/status");
      store("ipt-status.json", ST);
    } catch (e) { return ST; }
    paint();
    // still looking or downloading: asked again in a few seconds while the list is on screen
    const live = ST.busy || Object.values(ST.items || {}).some((s) => LIVE.includes(s.state));
    clearTimeout(polling);
    if (live && onPaint) polling = setTimeout(refresh, 4000);
    return ST;
  }
  function paint() { if (onPaint) try { onPaint(); } catch (e) {} }
  // (the catalogue's shopping list says what to repaint when something changes; null when it's closed)
  function watch(fn) { onPaint = fn; if (fn) refresh(); else clearTimeout(polling); }

  const LABEL = { idle: "", searching: "Searching…", found: "Found", downloading: "Downloading", pending: "Pending your approval",
    not_found: "Not found", error: "Problem", done: "Arrived" };
  const gb = (b) => (b >= 1e9 ? (b / 1e9).toFixed(1) + " GB" : b >= 1e6 ? Math.round(b / 1e6) + " MB" : b ? Math.round(b / 1e3) + " KB" : "");
  const scopeText = (sc) => !sc || sc.mode === "all" ? "All seasons" : sc.mode === "complete" ? "Complete-series pack"
    : `Season${(sc.seasons || []).length === 1 ? "" : "s"} ${(sc.seasons || []).join(", ")}`;
  const isTv = (i) => i.kind === "tv";

  // the candidates waiting for an OK (PDFs never download by themselves: they always land here)
  const optsHtml = (id, options) => `<div class="ipt-opts">${options.map((o) => `<div class="ipt-opt">
        <b>${esc(o.name)}</b><small>${esc([o.size || gb(o.bytes), o.quality, (o.format || "").toUpperCase(), o.season != null ? `Season ${o.season}${o.pack ? " pack" : ""}` : "", o.seeders != null ? `${o.seeders} seeder${o.seeders === 1 ? "" : "s"}` : ""].filter(Boolean).join(" · "))}</small>
        ${o.reason ? `<small class="ipt-why">${esc(o.reason)}</small>` : ""}${/pdf/i.test(o.format || "") ? `<small class="ipt-why">A PDF: these always wait for your OK</small>` : ""}
        <button class="btn sm primary" data-ipt-approve="${id}" data-opt="${esc(o.id)}">Approve</button></div>`).join("")}
        <button class="btn sm" data-ipt-dismiss="${id}">None of these</button></div>`;
  // one entry on the yellow pad: what it is, where its check stands, and (waiting for you) the choices
  function entry(i) {
    const s = stOf(i.id), st = (s && s.state) || "idle";
    const qCheck = queuedFor((x) => x.op === "check" && (x.args.all || +x.args.item_id === +i.id));
    const qApprove = queuedFor((x) => x.op === "approve" && +x.args.item_id === +i.id);
    const qWish = !!i._qid;
    const sc = i.want_scope;
    const sub = [byline(i), isTv(i) ? scopeText(sc) + (sc && sc.airing ? " · new episodes as they air" : "") : ""].filter(Boolean).join(" · ");
    let line = "";
    if (qWish || qCheck || qApprove) line = `<span class="ipt-st st-queued">⏳ ${esc(QUEUED)}</span>`;
    else if (st !== "idle") line = `<span class="ipt-st st-${esc(st)}">${esc(LABEL[st] || st)}${st === "downloading" && s.progress != null ? ` ${Math.round(s.progress * 100)}%` : ""}${s.message ? ` · <i>${esc(s.message)}</i>` : ""}</span>`;
    const bar = st === "downloading" && s.progress != null ? `<span class="ipt-bar"><i style="width:${Math.round(s.progress * 100)}%"></i></span>` : "";
    const opts = st === "pending" && !qApprove && (s.options || []).length ? optsHtml(i.id, s.options) : "";
    const busy = LIVE.includes(st) || qCheck || qWish;
    return `<li class="ipt-e"><button data-item="${i.id}"><b>${esc(i.title)}</b><small>${esc(sub)}</small></button>${line}${bar}${opts}
      <span class="ipt-acts">${busy ? "" : `<button class="ipt-a" data-ipt-check="${i.id}">${st === "idle" ? "Check" : "Check again"}</button>`}${isTv(i) && !qWish ? `<button class="ipt-a" data-ipt-scope="${i.id}">Seasons…</button>` : ""}</span></li>`;
  }
  // above the list: Check all, and why checks can't run right now (VPN down, not signed in)
  function head(list) {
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
  function comingRow(s) {
    const st = s.state || "idle", qCheck = queuedFor((x) => x.op === "check" && (x.args.all || +x.args.item_id === +s.item_id));
    const sc = s.scope, sub = [scopeText(sc) + (sc && sc.airing ? " · new episodes as they air" : "")].filter(Boolean).join(" · ");
    const line = qCheck ? `<span class="ipt-st st-queued">⏳ ${esc(QUEUED)}</span>`
      : st !== "idle" ? `<span class="ipt-st st-${esc(st)}">${esc(LABEL[st] || st)}${st === "downloading" && s.progress != null ? ` ${Math.round(s.progress * 100)}%` : ""}${s.message ? ` · <i>${esc(s.message)}</i>` : ""}</span>` : "";
    const bar = st === "downloading" && s.progress != null ? `<span class="ipt-bar"><i style="width:${Math.round(s.progress * 100)}%"></i></span>` : "";
    const opts = st === "pending" && (s.options || []).length ? optsHtml(s.item_id, s.options) : "";
    const busy = LIVE.includes(st) || qCheck;
    return `<li class="ipt-e ipt-coming"><span class="ipt-ct"><b>${esc(s.title || "")}</b><small>${esc(sub)}</small></span>${line}${bar}${opts}
      <span class="ipt-acts">${busy ? "" : `<button class="ipt-a" data-ipt-check="${s.item_id}">Check</button>`}<button class="ipt-a" data-ipt-stop="${s.item_id}">Stop</button></span></li>`;
  }
  function coming() {
    const l = comingList();
    return l.length ? `<div class="ipt-cin"><div class="ct-pad-top"><b>Still coming in</b><span>${l.length}</span></div>
      <p class="ipt-cin-lead">Shows that have started arriving; new seasons and episodes keep coming until you stop them.</p><ol>${l.map(comingRow).join("")}</ol></div>` : "";
  }
  async function stop(itemId) {
    const s = stOf(itemId);
    const ok = await askKeep("Stop following it?", `${s && s.title ? s.title + ": " : ""}no more seasons or episodes will be looked for. What has arrived stays in your library.`,
      [["Stop", true, "danger"], ["Keep following", false]]);
    if (!ok) return;
    try {
      const r = await send("stop", { item_id: +itemId });
      if (r.queued) toast(QUEUED);
      else { toast("Stopped"); if (s) { s.state = "done"; s.message = "Stopped"; store("ipt-status.json", ST); } }
      paint();
      if (!r.queued) setTimeout(refresh, 800);
    } catch (e) { toast(e.message); }
  }

  async function check(itemId) {
    // shown as searching straight away (the computer answers once it has started); put back if it can't start
    if (!ST) ST = { items: {} };
    ST.items = ST.items || {};
    const before = JSON.stringify(ST);
    const ids = itemId ? [itemId] : Object.values(S.items).filter((x) => x.wanted && !x.has_file).map((x) => x.id);
    for (const id of ids) { const s = ST.items[String(id)]; if (!s || !LIVE.includes(s.state)) ST.items[String(id)] = { ...(s || {}), item_id: +id, state: "searching", message: "", options: [] }; }
    ST.busy = true;
    paint();
    try {
      const r = await send("check", itemId ? { item_id: +itemId } : { all: true });
      if (r.queued) { ST = JSON.parse(before); paint(); return toast(QUEUED); }
      if (r.busy) toast("A check is already running: it covers this too");
      setTimeout(refresh, 1500);
    } catch (e) { ST = JSON.parse(before); paint(); toast(e.message); }
  }
  async function approve(itemId, optionId, dismiss) {
    try {
      const r = await send("approve", dismiss ? { item_id: +itemId, dismiss: true } : { item_id: +itemId, option_id: String(optionId) });
      if (r.queued) return toast(QUEUED);
      if (r.status) { ST = ST || { items: {} }; ST.items = ST.items || {}; ST.items[String(itemId)] = r.status; store("ipt-status.json", ST); }
      toast(dismiss ? "Taken off the list of choices" : "Sent to download");
      paint();
      setTimeout(refresh, 1500);
    } catch (e) { toast(e.message); }
  }

  /* ---------------------------------------------------------------- TV: which seasons */
  // the question asked when a show goes on the list (or its Seasons… button): resolves to want_scope, or null
  function askScope(title, cur) {
    return new Promise((done) => {
      const sc = cur || { mode: "all" }, picked = new Set(sc.seasons || []);
      const w = document.createElement("div");
      w.className = "keep-ask ipt-scope";
      const n = Math.max(10, ...picked);
      w.innerHTML = `<form class="ka-card" role="dialog"><h3>Which seasons of “${esc(title)}”?</h3>
        <label class="ipt-r"><input type="radio" name="m" value="all" ${sc.mode === "all" ? "checked" : ""}><span><b>All seasons</b><small>Season packs where there are any</small></span></label>
        <label class="ipt-r"><input type="radio" name="m" value="seasons" ${sc.mode === "seasons" ? "checked" : ""}><span><b>Specific seasons</b><small>Tap the ones you want</small></span></label>
        <div class="ipt-nums">${Array.from({ length: n }, (_, k) => k + 1).map((k) => `<button type="button" data-n="${k}" class="${picked.has(k) ? "on" : ""}">${k}</button>`).join("")}<button type="button" data-more>＋</button></div>
        <label class="ipt-r"><input type="radio" name="m" value="complete" ${sc.mode === "complete" ? "checked" : ""}><span><b>Complete-series pack</b><small>One download with every season</small></span></label>
        <label class="ipt-r ipt-air"><input type="checkbox" name="airing" ${sc.airing ? "checked" : ""}><span><b>Still airing</b><small>New episodes are picked up as they air</small></span></label>
        <div class="ka-row"><button class="btn primary">OK</button><button type="button" class="btn" data-x>Cancel</button></div></form>`;
      const f = w.querySelector("form"), nums = w.querySelector(".ipt-nums");
      const end = (v) => { w.remove(); done(v); };
      w.addEventListener("click", (e) => {
        const b = e.target.closest("[data-n]");
        if (b) { const k = +b.dataset.n; picked.has(k) ? picked.delete(k) : picked.add(k); b.classList.toggle("on"); f.m.value = "seasons"; return; }
        if (e.target.closest("[data-more]")) { const k = nums.querySelectorAll("[data-n]").length + 1; e.target.closest("[data-more]").insertAdjacentHTML("beforebegin", `<button type="button" data-n="${k}">${k}</button>`); return; }
        if (e.target.closest("[data-x]") || e.target === w) end(null);
      });
      f.onsubmit = (e) => {
        e.preventDefault();
        const mode = f.m.value || "all", airing = f.airing.checked;
        if (mode === "seasons" && !picked.size) return toast("Tap the seasons you want");
        end(mode === "seasons" ? { mode, seasons: [...picked].sort((a, b) => a - b), airing } : { mode, airing });
      };
      document.body.append(w);
    });
  }
  async function changeScope(itemId) {
    const it = S.items[itemId];
    if (!it) return;
    const sc = await askScope(it.series || it.title, it.want_scope);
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
    if (needsScope(r)) {
      const sc = await askScope(r.title);
      if (!sc) return null;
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
      <small>${esc([src, gb(t.size), `seeded ${(+t.seeding_days || 0).toFixed(1)} days`, t.ratio != null ? `ratio ${(+t.ratio).toFixed(2)}` : ""].filter(Boolean).join(" · "))}</small>
      ${(t.items || []).length ? `<small class="sd-it">In Babel: ${esc(t.items.map((x) => x.title).slice(0, 3).join(", "))}${t.items.length > 3 ? ` and ${t.items.length - 3} more` : ""}</small>` : ""}${note}</div>
      <div class="sd-a">${badge}${act}</div></div>`;
  }
  function seedHtml(err) {
    const d = SEED;
    if (!d) return `<p class="empty ct-none">${esc(err || "Asking your computer…")}</p>`;
    const list = (d.torrents || []).slice().sort((a, b) => (b.safe - a.safe) || (a.days_left || 0) - (b.days_left || 0));
    return `<p class="ct-lead">Everything your computer is sharing. A torrent is safe to remove after ${d.safe_days || 21} days of seeding. Remove deletes the torrent, its files and the Babel item for good (your journal keeps its entry); before then it waits, and you can undo it.</p>
      ${err ? `<p class="hint sd-off">${esc(err)} (this is the last list it sent)</p>` : ""}${d.qbt === false ? `<p class="hint sd-off">qBittorrent isn't running on the computer.</p>` : ""}
      ${(() => { const n = list.filter((t) => t.removal).length; return n ? `<p class="hint sd-count">${n} removal${n === 1 ? "" : "s"} pending</p>` : ""; })()}
      <div class="sd-list">${list.length ? list.map(seedRow).join("") : `<p class="empty ct-none">Nothing is seeding.</p>`}</div>`;
  }
  async function seeding(fill) {
    fill(seedHtml());
    try { SEED = await api("GET", "/sync/seeding"); store("seeding.json", SEED); fill(seedHtml()); }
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
    const a = t.closest("[data-ipt-approve]"); if (a) return approve(a.dataset.iptApprove, a.dataset.opt);
    const d = t.closest("[data-ipt-dismiss]"); if (d) return approve(d.dataset.iptDismiss, null, true);
    const sc = t.closest("[data-ipt-scope]"); if (sc) return changeScope(sc.dataset.iptScope);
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
  return { send, flush, afterSync, queue, entry, head, coming, watch, refresh, wish, askScope, seeding: (fill) => { seedFill = fill; return seeding(fill); },
    unwatchSeeding: () => { seedFill = null; }, QUEUED, _topic: topic };
})();
