/* Shows in the phone's catalogue, as on the computer (ipt.js there): Plan to watch / Watch & follow, what happens once
   you've watched one (keep or delete), the Still airing page, a show's episodes, and what's coming out.
   Anime comes from Nyaa: the phone puts it on your list, but following (which downloads) is started on the computer. */
const Shows = (() => {
  const Z = { air: null, airTimer: 0, airAsked: 0, coming: "week", mineOnly: false, ep: null, epTimer: 0 };
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const LISTED = { planned: "Planned", watching: "Watching", onhold: "On hold", completed: "Completed", dropped: "Dropped" };
  const note = (t) => `<p class="empty ct-none">${t}</p>`;
  const pad2 = (n) => String(n).padStart(2, "0"), code = (s, e) => `S${pad2(s)}E${pad2(e)}`;
  const when = (iso) => (iso ? `${MON[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}` : "");
  const until = (iso) => {
    const d = new Date(), t = Math.round((new Date(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5);
    return t < 0 ? "out already" : t === 0 ? "today" : t === 1 ? "tomorrow" : t < 14 ? `in ${t} days` : `in ${Math.round(t / 7)} weeks`;
  };
  const ymd = (t) => { const d = new Date(t * 1000); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; };
  const cat = () => $("#view");

  /* ---------------------------------------------------------------- onto your list */
  function buttons(r, i) {
    const on = r.list === "watching" || r.list === "completed", here = r.have === "owned" && !r.mal;     // (episodes of it are here: nothing to plan)
    return `<span class="shb">${r.list ? `<span class="shb-on">✓ ${LISTED[r.list] || "Listed"}</span>` : here ? "" : `<button class="shb-plan" data-ct-put="planned" data-i="${i}">＋ Plan to watch</button>`}${on || r.mal ? "" : `<button class="shb-go" data-ct-put="watching" data-i="${i}">▶ Watch & follow</button>`}</span>`;
  }
  /* → true when it's on the list (or queued for when the computer wakes) */
  async function put(r, status) {
    try {
      const body = { status, show: r };
      if (status === "watching") {
        const sc = await Ipt.askScope(r.title, null, { year: r.year, url: r.link || r.url || "" });
        if (!sc || !(await Ipt.ensureAfter(r.title))) return false;
        body.scope = sc;
      }
      let res;
      try { res = await api("POST", "/sync/shows/list", body); }
      catch (e) {
        if (!e.offline && e.status !== 404) throw e;
        if (r.mal) throw new Error(e.offline ? "Your anime list needs your computer: it can't be reached." : "Babel on your computer needs its update first.");
        res = await Ipt.wish({ ...r, want_scope: status === "planned" ? { mode: "all", seasons: [], airing: false, plan: true } : body.scope });      // (asleep: it waits in the queue)
      }
      if (!res) return false;
      r.list = status; r._list = true; r._at = Date.now(); Catalogue.retag(r);
      toast(res.queued ? "On your list · " + Ipt.QUEUED : res.warning ? `On your list, but it wasn't looked for: ${res.warning}` : status === "planned" ? `On ${res.where === "anime" ? "your anime list" : "your list"}, under Plan to watch`
        : res.started === false ? "Following it. Another check is running: press Check in a moment" : "Following it: your computer is looking for it");
      sync(); Ipt.refresh();
      if (Z.ep && Z.ep.r === r) paintEps();
      return true;
    } catch (e) { toast(e.message); return false; }
  }
  /* the Bulletin's one button: which of the two? */
  async function ask(r) {
    if (r.mal) return put(r, "planned");
    const s = await askKeep(r.title, "Put it on your list for later, or get it and follow its new episodes?", [["＋ Plan to watch", "planned"], ["▶ Watch & follow", "watching", "primary"], ["Cancel", null]]);
    return s ? put(r, s) : false;
  }

  /* ---------------------------------------------------------------- keep it, or delete it once watched */
  const afterText = (a) => (!a || !a.rule ? "Keep or delete after?" : a.asked ? "🗑 Finished: goes after 3 weeks of seeding" : a.goes_at ? `🗑 Finished: goes ${when(ymd(a.goes_at))}` : a.rule === "delete" ? "🗑 Delete when finished" : "📌 Keep");
  const afterChip = (title, a, mal) => `<button class="aft ${(a && a.rule) || "none"}" data-sh-after="${esc(title)}" ${mal ? `data-mal="${+mal}"` : ""}>${afterText(a)}</button>`;
  async function askAfter(b) {
    const title = b.dataset.shAfter;
    const rule = await askKeep(`When you've finished “${title}”`, "Keep it till further notice, or delete it? A deleted show still waits until its torrents have seeded for 3 weeks.", [["📌 Keep it", "keep"], ["🗑 Delete when finished", "delete"]]);
    if (!rule) return;
    try { const a = await api("POST", "/sync/shows/after", { title, rule, ...(b.dataset.mal ? { mal: +b.dataset.mal } : {}) }); if (b.isConnected) b.outerHTML = afterChip(title, a && a.rule ? a : { rule }, b.dataset.mal); toast(rule === "keep" ? "It stays till you say otherwise" : "It goes once you've finished it"); Ipt.refresh(); }
    catch (e) { toast(e.offline ? "This needs your computer: it can't be reached." : e.message); }
  }

  /* ---------------------------------------------------------------- Still airing */
  const STATE = { searching: "Searching…", found: "Found", downloading: "Downloading", pending: "Needs your choice", not_found: "Not found", error: "Couldn't check", done: "Arrived" };
  const stateHtml = (e) => (!e || !STATE[e.state] ? "" : `<span class="ipt-state s-${e.state}">${STATE[e.state]}${e.state === "downloading" && e.progress != null ? ` ${Math.floor(e.progress * 100)}%` : ""}</span>${e.message && e.state !== "searching" && e.message !== STATE[e.state] ? `<small class="air-msg">${esc(e.message)}</small>` : ""}`);
  const cell = (n, c) => `<i class="${c}">${n}</i>`;
  const who = (x) => (x.by || []).map((p) => `<span class="air-by">${esc(p.face)} ${esc(p.name)}</span>`).join("");
  const firsts = (x) => { const f = {}; for (const o of (x.options || []).filter((o) => o.episode)) f[`${o.season}-${o.episode}`] ??= o.id; return Object.values(f); };
  function tvRow(x) {
    const eps = (x.options || []).filter((o) => o.episode), nx = x.next_episode, sn = x.season, ids = firsts(x), sure = eps.length && eps.every((o) => o.reason === "New episode");
    const i = Catalogue.reg({ cat: "tv", title: x.title, year: x.year || "", authors: [], list: "watching", link: "", have: "", poster: x.poster || 0 });
    const miss = sn ? sn.aired - sn.have.length - sn.sent.length : 0;
    const count = sn ? [`${sn.have.length} here`, sn.sent.length ? `${sn.sent.length} on the way` : "", miss > 0 ? `${miss} not here` : ""].filter(Boolean).join(" · ") : "";
    return `<section class="air-row ${x.state === "pending" ? "new" : ""}" data-air="${x.item_id}"><button class="air-pic" data-ct-info="${i}"><i>${esc(x.title)}</i>${x.poster ? `<img alt="" src="/cover/${+x.poster}" onerror="this.remove()">` : ""}</button>
      <div class="air-main"><h3>${esc(x.title)}</h3>${who(x)}
        <p class="air-nx">${nx && nx.season ? `Next: <b>${code(nx.season, nx.number || 0)}</b> ${nx.airdate ? `${when(nx.airdate)}, <em>${until(nx.airdate)}</em>` : "no date yet"}` : x.status === "ended" ? "The show has <b>ended</b>" : "Next episode: no date yet"}</p>
        <p class="air-sn">${sn ? `<b>Season ${sn.n}</b> ${count}` : x.newest ? `Newest here ${code(...x.newest)}` : "Nothing here yet"}</p></div>
      ${sn && sn.count ? `<div class="air-strip">${Array.from({ length: sn.count }, (_, k) => k + 1).map((n) => cell(n, sn.have.includes(n) ? "have" : sn.sent.includes(n) ? "sent" : n <= sn.aired ? "miss" : "soon")).join("")}</div>` : ""}
      ${x.state === "pending" && ids.length ? `<div class="air-st"><span class="ipt-state s-pending">${ids.length} new episode${ids.length !== 1 ? "s" : ""}</span></div>` : STATE[x.state] ? `<div class="air-st">${stateHtml(x)}</div>` : ""}
      <div class="air-act">${ids.length > 1 && sure ? `<button class="shop-b go" data-air-every="${x.item_id}">Get all ${ids.length} new episodes</button>` : ""}<button class="shop-b" data-air-one="${x.item_id}" ${Z.air.busy ? "disabled" : ""}>Check</button><button class="shop-b" data-ct-info="${i}">All episodes</button>${x.mine ? afterChip(x.title, x.after) : ""}<button class="shop-b quiet" data-air-off="${esc(x.title)}" data-others="${esc((x.by || []).filter((p) => p.id !== 1).map((p) => p.name).join(" and "))}">Not airing any more</button></div>
      ${x.state === "pending" && (x.options || []).length ? Ipt.options(x.item_id, x.options) : ""}</section>`;
  }
  const animeDay = (x) => (x.next ? ymd(x.next.at) : x.airing === "NOT_YET_RELEASED" && x.start && x.start[1] && x.start[2] ? `${x.start[0]}-${pad2(x.start[1])}-${pad2(x.start[2])}` : "");
  function animeRow(x) {
    const f = x.follow, day = animeDay(x), soon = x.airing === "NOT_YET_RELEASED", i = Catalogue.reg({ ...comingItem({ ...x, english: x.title, mine: "watching" }), why: "" });
    const count = [x.have.length ? `${x.have.length} here` : "", x.sent.length ? `${x.sent.length} on the way` : "", x.missing ? `${x.missing} not here` : "", x.progress ? `seen up to ${x.progress}` : ""].filter(Boolean).join(" · ");
    return `<section class="air-row anime"><button class="air-pic" data-ct-info="${i}"><i>${esc(x.title)}</i>${x.cover ? `<img alt="" referrerpolicy="no-referrer" src="${esc(x.cover)}" onerror="this.remove()">` : ""}</button>
      <div class="air-main"><h3>${esc(x.title)}</h3><span class="air-kind">Anime</span>${who(x)}
        <p class="air-nx">${x.airing === "FINISHED" ? "The show has <b>ended</b>" : `${soon ? "Starts" : "Next"}: ${x.next ? `<b>Ep ${x.next.ep}</b> ` : ""}${day ? `${when(day)}, <em>${until(day)}</em>` : "no date yet"}`}</p>
        <p class="air-sn">${soon ? "<b>Hasn't started yet</b>" : `<b>${x.aired}${x.count > x.aired ? ` of ${x.count}` : ""} out</b> ${count}`}</p></div>
      ${!soon && x.count ? `<div class="air-strip">${x.first > 1 ? "<em>…</em>" : ""}${Array.from({ length: x.last - x.first + 1 }, (_, k) => x.first + k).map((n) => cell(n, x.have.includes(n) ? "have" : x.sent.includes(n) ? "sent" : n > x.aired ? "soon" : n <= x.progress ? "seen" : "miss")).join("")}${x.last < x.count ? "<em>…</em>" : ""}</div>` : ""}
      ${f && (f.busy || f.error || f.paused) ? `<div class="air-st"><span class="ipt-state ${f.error && !f.busy ? "s-error" : ""}">${f.busy ? "Looking on Nyaa…" : f.error ? esc(f.error) : "Paused"}</span></div>` : ""}
      <div class="air-act">${f && x.missing ? `<button class="shop-b go" data-air-anime="${esc(f.id)}" ${f.busy || f.paused ? "disabled" : ""}>Check for new episodes</button>` : ""}<button class="shop-b" data-ct-info="${i}">About it</button>${x.mine ? afterChip(x.title, x.after, x.mal) : ""}</div></section>`;
  }
  function airHtml(err) {
    const a = Z.air;
    if (!a) return note(err ? esc(err) : "Looking at your shows…");
    const soon = (x) => (x.state === "pending" ? "0" : (x.next_episode || {}).airdate || (x.status === "ended" ? "9" : "8"));     // what needs you, then whatever airs next
    const all = [...a.shows.map((x) => [soon(x), x.title, tvRow, x]), ...a.anime.map((x) => [animeDay(x) || (x.airing === "FINISHED" ? "1" : "8"), x.title, animeRow, x])].sort((x, y) => (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : x[1].localeCompare(y[1])));
    return `${err ? `<p class="ipt-warn">${esc(err)} (this is what it last said)</p>` : ""}<div class="shop-bar2"><button class="shop-b go" data-air-check ${a.busy || !a.shows.length ? "disabled" : ""}>${a.busy ? "Checking…" : a.anime.length ? "Check TV for new episodes" : "Check for new episodes"}</button>${a.vpn && a.vpn.up ? `<span class="ipt-vpn on">VPN ✓</span>` : `<span class="ipt-vpn off">VPN down</span>`}</div>
      ${a.error ? `<p class="ipt-warn">${esc(a.error)}</p>` : ""}${a.animeErr ? `<p class="ipt-warn">Your anime couldn't be loaded just now.</p>` : ""}
      ${all.length ? all.map((r) => r[2](r[3])).join("") : note("No shows here yet. Tap “Watch & follow” on a show in the catalogue, or pick one you have below.")}
      ${(a.others || []).length ? `<div class="air-add"><label>Follow another show you have<select id="airPick"><option value="">Choose…</option>${a.others.map((t) => `<option>${esc(t)}</option>`).join("")}</select></label><button class="shop-b" data-air-on>Follow</button></div>` : ""}`;
  }
  const openAir = () => $("#airBox") && S.tab === "catalogue";
  function drawAir(err) { const b = $("#airBox"); if (!b || document.activeElement?.id === "airPick") return; const h = airHtml(err); if (h !== b._html) { b._html = h; b.innerHTML = h; } }
  async function loadAir() {
    clearTimeout(Z.airTimer);
    if (!openAir()) return;
    try {
      const [tv, an] = await Promise.all([api("GET", "/sync/ipt/airing"), api("GET", "/sync/nyaa/airing").catch(() => null)]);
      Z.air = { ...tv, anime: an ? an.shows : [], animeErr: !an };
    } catch (e) { return drawAir(e.offline ? "Your computer can't be reached right now." : e.status === 404 ? "Babel on your computer needs its update first." : e.message); }
    drawAir();
    const a = Z.air, moving = a.busy || a.anime.some((x) => (x.follow || {}).busy) || a.shows.some((x) => x.state === "searching" || (x.state === "downloading" && (x.progress ?? 1) < 1));
    if (openAir()) Z.airTimer = setTimeout(loadAir, moving ? 4000 : 45000);
  }
  function airingPage(body) {
    body.innerHTML = `<div class="ct-promo"><b>Still airing</b><span>The TV shows and anime you follow while they're on. New TV episodes wait for your OK.</span></div><div id="airBox"></div>`;
    drawAir(); loadAir();
    if (Date.now() - Z.airAsked < 6e5) return;      // (air dates move: the anime list asks AniList again now and then)
    Z.airAsked = Date.now();
    api("POST", "/sync/nyaa/list/refresh", {}).then((r) => { if (r.updated) loadAir(); }).catch(() => {});
  }
  const leave = () => clearTimeout(Z.airTimer);
  async function act(fn, btn) {
    if (btn) btn.disabled = true;
    try { await fn(); } catch (e) { toast(e.offline ? "This needs your computer: it can't be reached." : e.message); }
    if (btn && btn.isConnected) btn.disabled = false;
    if (openAir()) { const b = $("#airBox"); b._html = ""; loadAir(); }
    if (Z.ep) paintEps();
  }

  /* ---------------------------------------------------------------- a show's episodes (on its page) */
  function episodes(el, r) {
    Z.ep = null; clearTimeout(Z.epTimer);
    if (r.mal) return animeBox(el, r);
    el.innerHTML = `<p class="hint">Looking up the episodes…</p>`;
    Z.ep = { el, r, open: null, data: null };
    paintEps();
  }
  async function paintEps() {
    clearTimeout(Z.epTimer);
    const z = Z.ep; if (!z || !z.el.isConnected || $("#sheet").hidden) return;
    const asked = Date.now();
    let d;
    try { d = await api("GET", "/sync/ipt/show?" + new URLSearchParams({ title: z.r.title, year: z.r.year || "", url: z.r.link || "" })); }
    catch (e) { if (z.el.isConnected && !z.data) z.el.innerHTML = e.offline || e.status === 404 ? "" : `<p class="hint">${esc(e.message)}</p>`; return; }
    if (Z.ep !== z || !z.el.isConnected) return;
    z.data = d;
    if (!(z.r._at > asked) && (z.r.list || "") !== (d.list || "")) {      // (an answer from before you put it on your list doesn't undo that)
      z.r.list = d.list || ""; Catalogue.retag(z.r); }
    const seasons = d.seasons.filter((x) => !x.upcoming || x.have.length), e = d.entry;
    if (!d.known) { z.el.innerHTML = seasons.length ? `<p class="hint">${seasons.length} season${seasons.length !== 1 ? "s" : ""} out. “Watch & follow” asks which of them to get.</p>` : ""; return; }
    if (z.open) z.open = new Set([...z.el.querySelectorAll("details[open]")].map((x) => +x.dataset.sn));
    const nx = d.next_episode || {}, newest = Math.max(...seasons.map((x) => x.n)), k = seriesKey(z.r.title);
    const file = (sn, n) => Object.values(S.items).find((i) => i.kind === "tv" && i.has_file && i.season === sn && i.episode === n && seriesKey(i.series) === k);
    const row = (x) => {
      const all = Array.from({ length: x.count }, (_, i) => i + 1), miss = all.filter((n) => !x.have.includes(n) && !x.sent.includes(n)), later = Array.from({ length: Math.max(0, (x.episodes || 0) - x.count) }, (_, i) => x.count + i + 1);
      const open = z.open ? z.open.has(x.n) : x.n === newest || (miss.length && x.have.length);
      return `<details data-sn="${x.n}" ${open ? "open" : ""}><summary><b>Season ${x.n}</b><small>${x.count ? (miss.length ? `${x.have.length} of ${x.count} here` : x.sent.length ? "on its way" : later.length ? `all ${x.count} so far` : "complete") : `${x.have.length} here`}</small></summary>
        <div class="ep-grid">${all.map((n) => { const f = x.have.includes(n) && file(x.n, n); return f ? `<button class="ep-c have" data-item="${f.id}">${n}</button>` : x.have.includes(n) ? `<span class="ep-c have">${n}</span>` : x.sent.includes(n) ? `<span class="ep-c sent">${n}</span>` : `<button class="ep-c" data-ep-get="${x.n}" data-ep="${n}" ${d.busy ? "disabled" : ""}>${n}</button>`; }).join("")}${later.map((n) => `<span class="ep-c later">${n}</span>`).join("")}</div>
        ${nx.season === x.n && nx.airdate ? `<p class="hint">Episode ${nx.number} comes ${when(nx.airdate)}.</p>` : ""}
        ${miss.length || !x.count ? `<button class="btn sm" data-ep-get="${x.n}" ${x.have.length && miss.length ? `data-ep="${miss.join(",")}"` : ""} ${d.busy ? "disabled" : ""}>${x.have.length || x.sent.length ? (miss.length ? `Get the ${miss.length} missing` : "Look for more") : "Get the season"}</button>` : ""}</details>`;
    };
    z.el.innerHTML = `<div class="ep-box"><h4>Episodes</h4>${seasons.some((x) => x.have.length) ? `<p class="hint ep-key"><i class="ep-c have"></i> here: tap to open <i class="ep-c"></i> tap to get <i class="ep-c later"></i> not out yet</p>` : ""}
      ${e && STATE[e.state] && e.state !== "done" ? `<p class="air-st">${stateHtml(e)}</p>` : ""}${e && e.state === "pending" && (e.options || []).length ? Ipt.options(e.item_id, e.options) : ""}
      ${seasons.length ? seasons.slice().reverse().map(row).join("") : `<p class="hint">No episode list was found for this show.</p>`}
      <label class="ep-air"><input type="checkbox" data-ep-air ${d.airing ? "checked" : ""}> Still airing: follow its new episodes</label>${afterChip(z.r.title, d.after)}</div>`;
    z.open = z.open || new Set();
    if (d.busy || (e && (e.state === "searching" || (e.state === "downloading" && (e.progress ?? 1) < 1)))) Z.epTimer = setTimeout(paintEps, 4000);
  }
  async function animeBox(el, r) {
    const asked = Date.now();
    let v, a;
    try { [v, a] = await Promise.all([api("GET", `/sync/nyaa/info/${+r.mal}`), api("GET", "/sync/shows/after?" + new URLSearchParams({ title: r.title, mal: r.mal }))]); } catch (e) { return; }
    if (!el.isConnected) return;
    if (!(r._at > asked) && (r.list || "") !== (v.mine || "")) { r.list = v.mine || ""; Catalogue.retag(r); }
    const next = v.next ? `Episode ${v.next.ep} comes ${when(ymd(v.next.at))}.` : { FINISHED: `Finished${v.episodes ? ` · ${v.episodes} episodes` : ""}.`, NOT_YET_RELEASED: "Not out yet." }[v.airing] || "";
    el.innerHTML = `<div class="ep-box"><h4>${v.mine ? "On your anime list" : "Episodes"}</h4>${v.mine ? `<p><b>${LISTED[v.mine] || ""}</b>${v.entry ? ` · seen ${v.entry.progress || 0}${v.episodes ? ` of ${v.episodes}` : ""}` : ""}${v.followed ? " · new episodes are followed" : ""}</p>` : ""}${next ? `<p>${esc(next)}</p>` : ""}
      ${v.mine ? `<div class="btns"><button class="btn sm" data-sh-anime>Open the Anime tab</button>${afterChip(r.title, a, r.mal)}</div>` : ""}${v.followed ? "" : `<p class="hint">Anime is followed and downloaded from your computer: press “Watch & follow” there.</p>`}</div>`;
  }

  /* ---------------------------------------------------------------- Coming out */
  const comingItem = (m) => ({ cat: "animation", form: m.format === "MOVIE" ? "movie" : "tv", title: m.english || m.romaji, mal: m.mal, al: m.al, year: m.year || (m.start || [])[0] || "", cover: m.cover || m.thumb,
    link: m.al ? `https://anilist.co/anime/${m.al}` : "", genres: m.genres || [], authors: [], list: m.mine || "", why: m.start && m.start[1] ? `From ${MON[m.start[1] - 1]}${m.start[2] ? " " + m.start[2] : ""}` : "" });
  function comingPage(el) {
    el.innerHTML = `<div class="ct-promo"><b>Coming out</b><span>What airs this week, and the anime of next season.</span></div><div class="shop-kinds"><button data-com="week">This week</button><button data-com="season">Next season</button><button data-com-mine>Only my shows</button></div><div id="comBox"></div>`;
    paintComing();
  }
  async function paintComing() {
    const box = $("#comBox"), k = Z.coming; if (!box) return;
    document.querySelectorAll("[data-com]").forEach((b) => b.classList.toggle("on", b.dataset.com === k));
    document.querySelector("[data-com-mine]").classList.toggle("on", Z.mineOnly);
    box.innerHTML = note("Asking AniList…");
    let d;
    try { d = await api("GET", k === "week" ? "/sync/nyaa/schedule" : "/sync/nyaa/season"); } catch (e) { if (box.isConnected) box.innerHTML = note(esc(e.message)); return; }
    if (!box.isConnected || Z.coming !== k) return;
    const l = d.items.filter((m) => !Z.mineOnly || m.mine), t = Date.now() / 1000, days = {};
    if (!l.length) { box.innerHTML = note(Z.mineOnly ? "None of the shows on your list." : "Nothing listed."); return; }
    if (k === "season") { box.innerHTML = `<div class="ct-grid">${l.map((m) => Catalogue.card(comingItem(m))).join("")}</div>`; return; }
    for (const m of l) (days[new Date(m.at * 1000).toDateString()] ??= []).push(m);
    box.innerHTML = Object.values(days).map((g) => `<section><div class="ct-rowh"><h2>${new Date(g[0].at * 1000).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}</h2></div>${g.map((m) => {
      const r = comingItem(m), i = Catalogue.reg(r);
      return `<article class="com ${m.mine ? "mine" : ""}"><button class="com-pic" data-ct-info="${i}">${r.cover ? `<img loading="lazy" alt="" referrerpolicy="no-referrer" src="${esc(m.thumb || r.cover)}" onerror="this.remove()">` : ""}</button><div><small>${new Date(m.at * 1000).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })} · Ep ${m.ep}${m.episodes ? ` of ${m.episodes}` : ""}${m.at < t ? " · out" : ""}</small><button class="com-t" data-ct-info="${i}">${esc(r.title)}</button><span data-ct-tag="${i}">${buttons(r, i)}</span></div></article>`; }).join("")}</section>`).join("");
  }

  document.addEventListener("click", async (e) => {
    const t = e.target, b = (s) => t.closest(s);
    let x;
    if ((x = b("[data-sh-after]"))) return askAfter(x);
    if (b("[data-sh-anime]")) { $("#sheet").hidden = true; const go = document.createElement("button"); go.dataset.bcTab = "anime"; setTab("broadcast"); go.hidden = true; document.body.append(go); go.click(); go.remove(); return; }
    if ((x = b("[data-com]"))) { Z.coming = x.dataset.com; return paintComing(); }
    if (b("[data-com-mine]")) { Z.mineOnly = !Z.mineOnly; return paintComing(); }
    if ((x = b("[data-air-check]"))) return act(() => api("POST", "/sync/ipt/check", { airing: true }), x);
    if ((x = b("[data-air-one]"))) return act(() => api("POST", "/sync/ipt/check", { item_id: +x.dataset.airOne }), x);
    if ((x = b("[data-air-anime]"))) return act(async () => { await api("POST", "/sync/nyaa/check", { id: x.dataset.airAnime }); toast("Your computer is looking for new episodes"); }, x);
    if ((x = b("[data-air-every]"))) return act(async () => {
      const id = +x.dataset.airEvery, sh = Z.air.shows.find((s) => +s.item_id === id), ids = firsts(sh);
      if (sh.mine && !(await Ipt.ensureAfter(sh.title))) return;
      for (const o of ids) await api("POST", "/sync/ipt/approve", { item_id: id, option_id: String(o) });
      toast(`${ids.length} episodes sent to download`);
    }, x);
    if ((x = b("[data-air-off]"))) {
      const title = x.dataset.airOff;
      const ok = await askKeep("Stop following it?", `${x.dataset.others ? `${x.dataset.others} asked for “${title}” too: it stops for everyone. ` : `“${title}”: `}new episodes won't be looked for. What's here stays.`, [["Stop following", true, "danger"], ["Keep following", false]]);
      return ok ? act(async () => { await api("POST", "/sync/ipt/airing", { title, airing: false }); toast("Off your Still airing list"); }, x) : undefined;
    }
    if ((x = b("[data-air-on]"))) { const title = $("#airPick").value; $("#airPick").blur(); return title ? act(async () => { await api("POST", "/sync/ipt/airing", { title, airing: true }); toast("On your Still airing list"); }, x) : toast("Choose a show first"); }
    if ((x = b("[data-ep-get]")) && Z.ep) return act(async () => {
      const r = Z.ep.r;
      if (!(await Ipt.ensureAfter(r.title))) return;
      const a = await api("POST", "/sync/ipt/grab", { title: r.title, year: r.year || "", season: +x.dataset.epGet, episodes: x.dataset.ep ? x.dataset.ep.split(",").map(Number) : null });
      toast(a.busy ? "Another check is running: try again in a moment" : "Your computer is looking for it");
    }, x);
  });
  document.addEventListener("change", (e) => {
    if (!e.target.matches("[data-ep-air]") || !Z.ep) return;
    const r = Z.ep.r, on = e.target.checked;
    act(async () => { await api("POST", "/sync/ipt/airing", { title: r.title, year: r.year || "", airing: on }); toast(on ? "On your Still airing list" : "Off your Still airing list"); });
  });
  return { buttons, put, ask, afterChip, airingPage, leave, episodes, comingPage, comingItem, changed() { if (openAir()) loadAir(); if (Z.ep) paintEps(); }, _air: () => Z.air };
})();
