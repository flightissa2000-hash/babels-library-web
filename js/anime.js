/* The Anime tab of the Broadcast Desk on the phone: the computer's Nyaa Desk, passed through the computer
   (/sync/nyaa/... answers the same as the computer's own tab). Your shows as posters on shelves (Catch Up, Ready to
   Binge, Upcoming, Source elsewhere); tap one for its episodes and what it's about. Episodes play from the phone:
   ⬇ brings one over first, like the Slop tab's videos. Downloading from Nyaa (⤓) happens on the computer, through
   its qBittorrent and VPN. */
const AnimeTab = (() => {
  const Z = { view: "watch", shelf: null, list: null, desk: null, page: null, pageData: null, info: [], infoData: {}, infoAv: {},
              sched: "week", week: null, season: null, onlyMine: false, listStatus: "watching", listFind: "", search: null,
              busy: {}, timer: 0, seq: 0, headFn: null, offline: false, synOpen: false,
              pageCache: {}, stack: [], started: false, warmed: new Set() };
  const KEPT = "an-shelf", KEPT_LIST = "an-list", KEPT_DESK = "an-desk";   // the last answers, shown at once next time
  const STAT = { watching: "Watching", planned: "Plan to Watch", onhold: "On-Hold", completed: "Completed", dropped: "Dropped" };
  const AV = { babel: ["▶", "In Babel"], nyaa: ["⤓", "On Nyaa: can download"], untrusted: ["⚠", "Only untrusted uploads on Nyaa"],
               none: ["✕", "Not on Nyaa: source it elsewhere"], notyet: ["⏳", "Not out yet"] };
  const VIEWS = [["watch", "Watching"], ["lists", "My lists"], ["coming", "Coming out"], ["dl", "Downloads"]];
  const note = (t) => `<p class="empty">${t}</p>`;
  const call = (m, p, b) => api(m, "/sync/nyaa" + p, b);
  const titleOf = (e) => e.english || e.romaji || e.title || "MAL #" + e.mal;
  const ago = (t) => { if (!t) return "never"; const s = Date.now() / 1000 - t; return s < 90 ? "just now" : s < 3600 ? Math.round(s / 60) + " min ago" : s < 86400 ? Math.round(s / 3600) + " h ago" : Math.round(s / 86400) + " d ago"; };
  const until = (t) => { const s = t - Date.now() / 1000; if (s <= 0) return "out now"; const d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60); return "in " + (d ? d + "d " + h + "h" : h ? h + "h " + m + "m" : m + "m"); };
  const when = (t) => new Date(t * 1000).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" });
  const inDays = (t) => { const d = Math.ceil((t - Date.now() / 1000) / 86400); return d <= 0 ? "today" : d === 1 ? "tomorrow" : `in ${d} days`; };
  const dateTxt = (a) => a ? new Date(a[0], (a[1] || 1) - 1, a[2] || 1).toLocaleDateString([], a[2] ? { month: "short", day: "numeric", year: "numeric" } : { month: "short", year: "numeric" }) : "";
  const startTxt = (e) => dateTxt(e.start);
  const gb = (b) => b >= 1e12 ? (b / 1e12).toFixed(2) + " TB" : (b / 1e9).toFixed(b >= 1e11 ? 0 : 1) + " GB";
  const img = (u, cls) => u ? `<img ${cls ? `class="${cls}"` : ""} loading="lazy" alt="" referrerpolicy="no-referrer" src="${esc(u)}" onerror="this.remove()">` : "";
  const seasonTxt = (e) => e.season && e.year ? `${e.season[0] + e.season.slice(1).toLowerCase()} ${e.year}` : e.year || "";
  function airTxt(e) {
    if (e.next) return `Ep ${e.next.ep} ${until(e.next.at)} · ${when(e.next.at)}`;
    if (e.airing === "NOT_YET_RELEASED") return e.start ? "Starts " + startTxt(e) : "Not out yet";
    if (e.airing === "FINISHED") return "Finished" + (e.episodes ? ` · ${e.episodes} ep${e.episodes > 1 ? "s" : ""}` : "");
    return e.airing === "RELEASING" ? "Airing" : "";
  }
  const avState = (e) => (e.avail || {}).state || "";
  const avMark = (e) => { const a = AV[avState(e)]; return `<i class="an-av ${a ? avState(e) : "unknown"}">${a ? a[0] : "?"}</i>`; };
  const newCount = (e) => Math.max(0, (e.aired || 0) - (e.progress || 0));
  const sourceElsewhere = (e) => ["none", "untrusted"].includes(avState(e)) && !(e.eps || []).some((c) => c.state === "ready" || c.state === "downloading");
  const relDays = (t) => { const d = (t - Date.now() / 1000) / 86400, a = Math.abs(d); const x = a < 1 ? Math.max(1, Math.round(a * 24)) + " hours" : Math.round(a) + " days"; return d >= 0 ? "next " + x : x + " ago"; };

  // ---------------------------------------------------------------- loading: what's kept shows at once, the computer's answer replaces it
  const same = (x, y) => { try { return JSON.stringify(x) === JSON.stringify(y); } catch (e) { return false; } };
  const kept = (k) => { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch (e) { return null; } };
  const keepIt = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  async function fetchInto(key, path, store, empty) {      // true when the answer changed what's on screen
    try {
      const r = await call("GET", path); Z.offline = false;
      if (same(Z[key], r)) return false;
      Z[key] = r; if (store) keepIt(store, r); return true;
    } catch (e) {
      if (Z[key] && !Z[key].error) { Z.offline = true; return true; }
      Z[key] = { error: e.message, ...empty }; return true;
    }
  }
  const managed = new Set(kept("an-managed") || []);
  function noteManaged(shows) {
    const n = managed.size;
    for (const e of shows || []) for (const c of e.eps || []) if (c.managed && c.item) managed.add(c.item);
    if (managed.size !== n) keepIt("an-managed", [...managed].slice(-3000));
  }
  async function loadShelf() {
    const ch = await fetchInto("shelf", "/shelf", KEPT, { shows: [] });
    noteManaged((Z.shelf || {}).shows);
    const fresh = ((Z.shelf || {}).shows || []).map((e) => e.mal).filter((m) => m && !Z.warmed.has(m));
    if (fresh.length) { fresh.forEach((m) => Z.warmed.add(m)); call("POST", "/info/warm", { mals: fresh.slice(0, 60) }).catch(() => {}); }   // show pages ready before they're opened
    return ch;
  }
  const loadDesk = () => fetchInto("desk", "", KEPT_DESK, {});
  const loadList = () => fetchInto("list", "/list", KEPT_LIST, { shows: [], counts: {} });
  async function loadPage() {
    const mal = Z.page; if (!mal) return false;
    let d;
    try { d = await call("GET", `/list/${mal}/episodes`); Z.pageCache[mal] = d; noteManaged([d.show]); }
    catch (e) { d = Z.pageData && Z.pageData.show && !Z.pageData.stub ? Z.pageData : { error: e.message }; }
    if (Z.page !== mal || same(Z.pageData, d)) return false;
    Z.pageData = d; return true;
  }
  async function ensureInfo(mal, fresh) {
    if (!mal || (Z.infoData[mal] && !fresh && !Z.infoData[mal].error) || Z["il" + mal]) return;
    Z["il" + mal] = true;
    try { Z.infoData[mal] = await call("GET", `/info/${mal}` + (fresh ? "?fresh=1" : "")); } catch (e) { Z.infoData[mal] = { error: e.message }; }
    delete Z["il" + mal];
    if (Z.page === mal || Z.info.includes(mal)) redraw();
  }
  function prefetch() {          // Coming out is there before it's opened (the computer keeps AniList's answers too)
    for (const [k, p] of [["week", "/schedule"], ["season", "/season"]]) if (!Z[k]) call("GET", p).then((r) => { Z[k] = r; if (Z.view === "coming") redraw(); }).catch(() => {});
  }
  const shown = () => S.tab === "broadcast" && $("#view .an-root") && $("#sheet").hidden;
  function redraw() { if (shown()) render($("#view"), Z.headFn); }
  async function busy(key, fn) {
    Z.busy[key] = true; redraw();
    try { return await fn(); } catch (e) { toast(e.message); } finally { delete Z.busy[key]; redraw(); }
  }
  const reload = async () => { await Promise.all([loadShelf(), Z.page ? loadPage() : null, Z.list ? loadList() : null]); };
  const refreshAll = () => Promise.all([loadShelf(), loadDesk(), loadList()]).then((ch) => { Z.at = Date.now(); if (ch.some(Boolean)) redraw(); });

  // ---------------------------------------------------------------- getting around: Back (and the phone's back button), the trail, scroll
  const depth = () => (Z.page ? 1 : 0) + Z.info.length;
  const rootTop = () => { const r = $("#view .an-root"); return r ? r.offsetTop : 0; };
  function toTop(always) { const v = $("#view"), t = rootTop(); if (always || v.scrollTop > t) v.scrollTop = t; }
  function deeper() { Z.stack.push($("#view").scrollTop); }
  function back() {
    if (!depth()) return false;
    const y = Z.stack.pop();
    if (Z.info.length) { Z.info.pop(); Z.synOpen = false; }
    else { Z.page = null; Z.pageData = null; loadShelf().then((ch) => ch && redraw()); }
    redraw();
    if (y != null) $("#view").scrollTop = y;
    return true;
  }
  function backTo(level) { while (depth() > level && back()) { /* one step at a time */ } }
  const entryOf = (mal) => [...((Z.shelf || {}).shows || []), ...((Z.list || {}).shows || [])].find((x) => x.mal === mal);

  // ---------------------------------------------------------------- pieces
  function poster(e, sub) {
    const ready = (e.eps || []).filter((c) => c.state === "ready").length, dl = (e.eps || []).some((c) => c.state === "downloading" || c.state === "queued");
    const nw = newCount(e), total = e.episodes || null, prog = e.progress || 0;
    const pr = total ? prog / total : e.aired ? prog / e.aired : 0;
    sub = sub ?? (e.next ? relDays(e.next.at) : e.airing === "NOT_YET_RELEASED" ? (e.start ? "starts " + startTxt(e) : "not out yet")
      : ready ? `${ready} in Babel` : dl ? "downloading…" : e.airing === "FINISHED" ? "finished" : "");
    const pw = Math.min(100, Math.round(pr * 100)), nwW = nw && (total || e.aired) ? Math.min(100 - pw, Math.round(nw / (total || e.aired) * 100)) : 0;
    return `<button class="an-poster" data-an-page="${e.mal}"><span class="an-pic"><b class="an-blank">${esc(titleOf(e)[0])}</b>${img(e.cover)}
        ${nw ? `<i class="an-badge ${ready ? "ready" : ""}">${nw} new</i>` : ""}${ready ? `<i class="an-play">▶</i>` : ""}${avMark(e)}
        ${e.status === "watching" || prog ? `<i class="an-count ${total && prog >= total ? "done" : ""}">${prog}/${total || "?"}</i>` : ""}</span>
      <b class="an-t">${esc(titleOf(e))}</b><small>${esc(sub)}</small><i class="an-pbar"><b style="width:${pw}%"></b>${nwW ? `<b class="new" style="width:${nwW}%"></b>` : ""}</i></button>`;
  }
  const shelfRow = (title, shows, sub) => !shows.length ? "" : `<section class="nz-row an-shelf"><h2><small>${esc(sub)}</small><span>${esc(title)} <i class="an-n">${shows.length}</i></span></h2><div class="nz-strip an-strip" data-keep="an:${esc(title)}">${shows.map((e) => poster(e)).join("")}</div></section>`;
  function miniStrip(items, label) {
    if (!items || !items.length) return "";
    return `<section class="an-isec"><h4>${label}</h4><div class="nz-strip an-strip">${items.map((r) => `<button class="an-poster mini" data-an-info="${r.mal}"><span class="an-pic"><b class="an-blank">${esc(titleOf(r)[0])}</b>${img(r.thumb || r.cover)}</span>
      ${r.relation ? `<small class="an-kick">${esc(r.relation)}</small>` : ""}<b class="an-t">${esc(titleOf(r))}</b><small>${esc([r.format, r.year].filter(Boolean).join(" · "))}</small></button>`).join("")}</div></section>`;
  }
  function infoBlock(v) {
    if (!v) return note("Looking it up…");
    if (v.error) return note(esc(v.error));
    const fact = (k, x) => x ? `<div><small>${k}</small><b>${esc(String(x))}</b></div>` : "";
    const long = (v.description || "").length > 420;
    const ext = (u, label) => `<button class="btn sm" data-go-url="${esc(u)}">${esc(label)} ↗</button>`;
    return `<div class="an-info">
      ${v.description ? `<section class="an-isec"><h4>Synopsis</h4><p class="an-syn ${long && !Z.synOpen ? "clip" : ""}">${esc(v.description)}</p>${long && !Z.synOpen ? `<button class="an-more" data-an-syn>Read more ▾</button>` : ""}</section>` : ""}
      <div class="an-facts">${fact("Score", v.score ? v.score + " / 100" : "")}${fact("Studio", (v.studios || []).join(", "))}${fact("Source", v.source)}
        ${fact("Episodes", v.episodes ? v.episodes + (v.duration ? ` × ${v.duration} min` : "") : v.duration ? `? × ${v.duration} min` : "")}
        ${fact("Aired", [dateTxt(v.start), v.end ? dateTxt(v.end) : v.airing === "RELEASING" ? "now" : ""].filter(Boolean).join(" – "))}
        ${fact("Status", { FINISHED: "Finished", RELEASING: "Airing", NOT_YET_RELEASED: "Not out yet", CANCELLED: "Cancelled", HIATUS: "On hiatus" }[v.airing] || "")}
        ${fact("Popularity", v.popularity ? v.popularity.toLocaleString() + " on AniList" : "")}</div>
      ${(v.genres || []).length || (v.tags || []).length ? `<div class="an-chips">${(v.genres || []).map((g) => `<span class="an-chip on">${esc(g)}</span>`).join("")}${(v.tags || []).map((t) => `<span class="an-chip">${esc(t)}</span>`).join("")}</div>` : ""}
      <section class="an-isec"><h4>Where to watch</h4><div class="an-btns">${(v.streams || []).map((x) => ext(x.url, x.site)).join("")}${v.trailer ? ext(v.trailer, "▶ Trailer") : ""}${ext("https://kuroiru.co/anime/" + v.mal, "Kuroiru")}</div></section>
      ${miniStrip(v.relations, "Seasons and related")}${miniStrip(v.recommendations, "If you like this")}</div>`;
  }
  const addBtns = (r) => r.mine ? `<span class="an-chip on">${STAT[r.mine]}${r.followed ? " · following" : ""}</span>`
    : `<button class="btn sm" data-an-add="${r.mal}:planned" ${Z.busy["a" + r.mal] ? "disabled" : ""}>＋ Plan to watch</button><button class="btn sm primary" data-an-add="${r.mal}:watching" ${Z.busy["a" + r.mal] ? "disabled" : ""}>Watch & follow</button>`;

  // ---------------------------------------------------------------- episodes (play from the phone: bring it over first)
  const leaveTxt = (t) => { const x = t - Date.now() / 1000; if (x <= 90) return "leaving now"; if (x < 3600) return `leaves in ${Math.ceil(x / 60)} min`; if (x < 86400) return `leaves in ${Math.round(x / 3600)} h`; const dd = Math.round(x / 86400); return dd === 1 ? "leaves tomorrow" : `leaves in ${dd} days`; };
  const inBabel = (c) => c.item && (c.state === "ready" || c.state === "watched");
  function epCard(e, c) {
    const it = c.item ? S.items[c.item] : null;
    const playable = inBabel(c);
    const here = it && onPhone(it), dl = it && S.downloads[it.id] && S.dlState[S.downloads[it.id]];
    const p = Math.round((c.progress || 0) * 100), qp = Math.round((c.pct || 0) * 100);
    const done = c.state === "watched";
    const tags = [];
    if (c.kept) tags.push(`<span class="bc-tag kept">📌 Kept</span>`);
    else if (c.leaves_at && (c.finished || e.status === "dropped" || c.leaves_at - Date.now() / 1000 < 5 * 86400)) tags.push(`<span class="bc-tag soon">${leaveTxt(c.leaves_at)}</span>`);
    const line = { ready: p > 0 && p < 92 ? `${p}% watched` : here ? "On the phone" : "In your library", watched: "Finished",
                   downloading: `Computer downloading… ${qp}%`, queued: "Waiting for qBittorrent" }[c.state] || "";
    const dlBtn = !playable || !it ? "" : here ? `<span class="bc-here">On phone</span><button class="btn sm bc-del" data-an-del="${c.item}" aria-label="Delete it from the phone">🗑</button>`
      : dl ? `<span class="bc-here">⬇ ${dl.total > 0 ? Math.round(100 * dl.done / dl.total) + "%" : "…"}</span>` : `${streamBtn(it)}<button class="btn sm" data-an-play="${c.item}">⬇ Get${it.file_size ? " · " + fmtSize(it.file_size) : ""}</button>`;
    return `<div class="nz-card bc-card vid an-ep st-${c.state} ${c.leaves_at && !c.kept && tags.length ? "leaving" : ""}">
      <button class="bc-hit" ${playable ? `data-an-play="${c.item}"` : "disabled"}>
        <span class="nz-pic"><span class="bc-blank"><i>${c.ep}</i></span>${img(e.cover)}<b class="an-epnum">${c.ep}</b>
          ${playable && here ? `<i class="an-epplay">▶</i>` : ""}${done ? `<i class="bc-seen">✓</i>` : ""}
          ${c.state === "ready" && p > 0 ? `<i class="bc-prog"><b style="width:${p}%"></b></i>` : ""}
          ${c.state === "downloading" ? `<i class="bc-prog an-qdl"><b style="width:${qp}%"></b></i>` : ""}</span>
        ${tags.length ? `<span class="bc-tags">${tags.join("")}</span>` : ""}<b>Episode ${c.ep}</b><small>${esc(line)}</small></button>
      ${playable ? `<span class="bc-acts">${dlBtn}<button class="btn sm bc-done ${done ? "on" : ""}" data-an-done="${c.item}" aria-label="${done ? "Finished: tap if you haven't" : "I've finished it"}" ${Z.busy["f" + c.item] ? "disabled" : ""}>✓</button>${c.managed ? `<button class="btn sm ${c.kept ? "on" : ""}" data-an-keep="${c.item}:${c.kept ? 0 : 1}" aria-label="${c.kept ? "Kept: tap to let it go" : "Keep it for good"}">📌</button>` : ""}</span>` : ""}</div>`;
  }
  async function finish(id) {
    const e = Z.pageData && Z.pageData.show, c = e && (e.eps || []).find((x) => x.item === id);
    const done = !(c && c.state === "watched");
    return busy("f" + id, async () => {
      const r = await call("POST", `/episode/${id}/finish`, { done });
      const it = S.items[id]; if (it) { it.watched = done ? 1 : 0; it.watched_at = done ? Date.now() / 1000 : null; }
      toast(!done ? "Not finished" : r.kept ? "Finished. It's 📌 kept, so it stays." : r.leaves_at ? "Finished. It leaves within the hour (phone too)." : "Finished.");
      await reload();
    });
  }
  /* ⬇ Get episodes: every episode of this show that's in your library and not on the phone yet; tick the ones you want */
  async function pickSheet(e) {
    const can = (e.eps || []).filter((c) => inBabel(c));
    if (can.some((c) => !S.items[c.item])) { toast("Syncing with your computer…"); try { await sync(); } catch (x) {} }
    const rows = can.map((c) => ({ c, it: S.items[c.item] })).filter((r) => r.it && !onPhone(r.it) && !S.downloads[r.it.id]);
    if (!rows.length) return toast("Every episode in your library is already on the phone.");
    const sh = $("#sheet");
    const total = () => [...sh.querySelectorAll("[data-pick]:checked")].reduce((n, b) => n + (S.items[b.dataset.pick].file_size || 0), 0);
    const count = () => sh.querySelectorAll("[data-pick]:checked").length;
    sh.innerHTML = `<div class="sheet-bar"><button class="back" data-close>‹</button><h2>Get episodes</h2></div>
      <div class="an-root an-pick"><p class="an-soft">${esc(titleOf(e))}: what's in your library and not on this phone yet.</p>
        <label class="an-pickall"><input type="checkbox" id="anPickAll"> All</label>
        ${rows.map(({ c, it }) => `<label class="an-pickrow"><input type="checkbox" data-pick="${it.id}" ${c.state === "watched" ? "" : "checked"}><b>Episode ${c.ep}</b><small>${c.state === "watched" ? "finished · " : ""}${it.file_size ? fmtSize(it.file_size) : ""}</small></label>`).join("")}
        <button class="btn primary an-pickgo" id="anPickGo"></button></div>`;
    const sum = () => { const n = count(); sh.querySelector("#anPickAll").checked = n === rows.length; $("#anPickGo").textContent = n ? `⬇ Get ${n} episode${n > 1 ? "s" : ""} · ${fmtSize(total())}` : "Pick some episodes"; $("#anPickGo").disabled = !n; };
    sh.hidden = false; sh.scrollTop = 0; sum();
    sh.querySelector("#anPickAll").onchange = (ev) => { sh.querySelectorAll("[data-pick]").forEach((b) => { b.checked = ev.target.checked; }); sum(); };
    sh.querySelectorAll("[data-pick]").forEach((b) => { b.onchange = sum; });
    $("#anPickGo").onclick = async () => {
      const list = [...sh.querySelectorAll("[data-pick]:checked")].map((b) => S.items[b.dataset.pick]);
      closeSheet(); await getFiles(list); toast(`Getting ${list.length} episode${list.length > 1 ? "s" : ""} on the phone`); redraw();
    };
  }
  async function play(id) {
    let it = S.items[id];
    if (!it) { toast("Syncing with your computer…"); try { await sync(); } catch (e) {} it = S.items[id]; }
    if (!it) return toast("The phone doesn't know this episode yet: sync, then try again.");
    if (onPhone(it)) return Reader.start(it);
    if (S.downloads[it.id]) return toast("It's on its way to the phone.");
    const go = await askKeep("Bring it to the phone?", `Episodes play from the phone once they're downloaded${it.file_size ? " (" + fmtSize(it.file_size) + ")" : ""}. They leave the phone when your computer removes them.`, [...(canStream(it) ? [["▶ Stream", "stream", "primary"]] : []), ["⬇ Get it", true, canStream(it) ? "" : "primary"], ["Not now", false]]);
    if (go === "stream") return streamIt(it);
    if (go) { await getFile(it); redraw(); }
  }

  // ---------------------------------------------------------------- views
  function watchView() {
    const L = Z.shelf;
    if (!L) return note("Opening your shows…");
    if (L.error) return note(esc(L.error));
    if (!L.shows.length) return note("Nothing on Watching yet. Move a show to Watching from My lists, or pick one in Coming out.");
    const by = (a, b) => titleOf(a).localeCompare(titleOf(b));
    const catchUp = [], binge = [], upcoming = [], elsewhere = [];
    for (const e of L.shows) {
      const done = e.episodes && (e.progress || 0) >= e.episodes;
      if (!done && (e.airing === "FINISHED" || newCount(e) > 0) && sourceElsewhere(e)) elsewhere.push(e);
      else if (e.airing === "FINISHED") (done ? upcoming : binge).push(e);
      else if (newCount(e) > 0) catchUp.push(e);
      else upcoming.push(e);
    }
    const readyFirst = (a, b) => ((b.eps || []).some((c) => c.state === "ready") - (a.eps || []).some((c) => c.state === "ready")) || by(a, b);
    catchUp.sort((a, b) => readyFirst(a, b) || (a.next ? a.next.at : 9e9) - (b.next ? b.next.at : 9e9));
    binge.sort(readyFirst);
    const nx = (e) => e.next ? e.next.at : e.airing === "NOT_YET_RELEASED" ? 9e9 : 1e10;
    upcoming.sort((a, b) => nx(a) - nx(b) || by(a, b));
    return shelfRow("Catch Up", catchUp, "airing, and you're behind") + shelfRow("Ready to Binge", binge, "the whole season is out")
      + shelfRow("Upcoming in Watchlist", upcoming, "caught up, or not started") + shelfRow("Source elsewhere", elsewhere.sort(by), "nothing trusted on Nyaa")
      + `<p class="an-legend">▶ in Babel · ⤓ on Nyaa · ⚠ untrusted only · ✕ not on Nyaa · ⏳ not out yet · ? not checked</p>`;
  }
  function pageView() {
    const D = Z.pageData, e = D && D.show;
    if (!D) return note("Opening…");
    if (D.error) return note(esc(D.error));
    const eps = e.eps ? e.eps.filter((c) => inBabel(c) || c.state === "downloading" || c.state === "queued") : null;
    const outN = (e.eps || []).filter((c) => c.state === "out").length;
    const getN = (eps || []).filter((c) => inBabel(c) && S.items[c.item] && !onPhone(S.items[c.item]) && !S.downloads[c.item]).length;
    const kuroiru = `<button class="btn sm" data-go-url="https://kuroiru.co/anime/${e.mal}">See it on Kuroiru ↗</button>`;
    return `<div class="an-hero">${img(e.cover, "an-heroimg")}<div class="an-herotxt">
        <small class="an-kick">${esc([e.format, seasonTxt(e), (e.genres || []).slice(0, 2).join(", ")].filter(Boolean).join(" · "))}</small>
        <h2>${esc(titleOf(e))}</h2>${e.romaji && e.romaji !== titleOf(e) ? `<p class="an-romaji">${esc(e.romaji)}</p>` : ""}<p>${esc(airTxt(e))}</p>
        <div class="an-prog"><button class="btn sm" data-an-step="-1" aria-label="One less watched">−</button><span>Watched ${e.progress || 0}${e.episodes ? " of " + e.episodes : ""}</span><button class="btn sm" data-an-step="1" aria-label="One more watched">＋</button></div></div></div>
      <div class="an-btns">${getN ? `<button class="btn sm primary" data-an-pick>⬇ Get ${getN} episode${getN > 1 ? "s" : ""}</button>` : ""}
        <select class="an-stat" data-an-status aria-label="Which list it's on">${Object.entries(STAT).map(([k, v]) => `<option value="${k}" ${e.status === k ? "selected" : ""}>${v}</option>`).join("")}</select>
        <button class="btn sm" data-an-remove>Remove from list</button></div>
      <p class="an-avline">${avMark(e)} ${AV[avState(e)] ? AV[avState(e)][1] : "Availability not checked yet"}${(e.avail || {}).at ? ` · checked ${ago(e.avail.at)}` : ""}
        <button class="btn sm" data-an-avail ${Z.busy["av" + e.mal] ? "disabled" : ""}>${Z.busy["av" + e.mal] ? "Looking…" : "Check again"}</button></p>
      ${e.follow && e.follow.note ? `<p class="an-soft">ⓘ ${esc(e.follow.note)}</p>` : ""}
      ${e.status === "dropped" ? `<p class="an-soft">Dropped: Check doesn't get it any more. Its episodes leave your computer after the seeding period.</p>` : ""}
      <section class="nz-row an-sec"><h2><span>Episodes${eps && eps.length ? ` <i class="an-n">${eps.length}</i>` : ""}</span></h2>
        ${!eps ? note("Loading the episodes…") : eps.length ? `<div class="an-epgrid">${eps.map((c) => epCard(e, c)).join("")}</div>` : ""}
        ${eps && (outN || !eps.length) ? `<div class="an-out"><p>${outN ? `${outN} episode${outN > 1 ? "s are" : " is"} out but not in your library yet. ${e.status === "dropped" ? "" : "<b>↻ Check</b> brings new episodes of the shows you follow into your library."}` : "Nothing of this show is in your library."}</p>${kuroiru}</div>` : ""}</section>
      <section class="nz-row an-sec"><h2>About this show</h2>${infoBlock(Z.infoData[e.mal])}</section>`;
  }
  function infoView() {
    const mal = Z.info[Z.info.length - 1], v = Z.infoData[mal];
    if (!v || v.error) return infoBlock(v);
    const av = Z.infoAv[mal] || (v.entry && v.entry.avail);
    return `<div class="an-hero ${v.banner ? "banner" : ""}" ${v.banner ? `style="--banner:url('${esc(v.banner.replace(/'/g, ""))}')"` : ""}>${img(v.cover, "an-heroimg")}<div class="an-herotxt">
        <small class="an-kick">${esc([v.format, seasonTxt(v), (v.studios || [])[0]].filter(Boolean).join(" · "))}</small>
        <h2>${esc(titleOf(v))}</h2>${v.romaji && v.romaji !== titleOf(v) ? `<p class="an-romaji">${esc(v.romaji)}</p>` : ""}<p>${esc(airTxt(v))}</p></div></div>
      <div class="an-btns">${v.mine ? `<span class="an-chip on">On ${STAT[v.mine]}${v.followed ? " · following" : ""}</span><button class="btn sm primary" data-an-page="${mal}">Open my show page</button>` : addBtns(v)}
        <button class="btn sm" data-an-iav="${mal}" ${Z.busy["iav" + mal] ? "disabled" : ""}>${Z.busy["iav" + mal] ? "Looking on Nyaa…" : av ? "Check Nyaa again" : "Can I download it?"}</button></div>
      ${av ? `<p class="an-avline">${avMark({ avail: av })} ${(AV[av.state] || ["", "?"])[1]}${av.at ? ` · checked ${ago(av.at)}` : ""}</p>` : ""}
      <section class="nz-row an-sec"><h2>About this show</h2>${infoBlock(v)}</section>`;
  }
  function listsView() {
    const L = Z.list;
    if (!L) return note("Opening your lists…");
    if (L.error && !L.shows.length) return note(esc(L.error));
    if (!L.shows.length) return note("Your lists are empty: import your Kuroiru export on the computer's Anime tab.");
    const q = Z.listFind.trim().toLowerCase();
    const shows = L.shows.filter((e) => q ? [e.english, e.romaji, e.title, ...(e.synonyms || [])].some((n) => n && n.toLowerCase().includes(q)) : e.status === Z.listStatus)
      .sort((a, b) => titleOf(a).localeCompare(titleOf(b)));
    const fresh = shows.map((e) => e.mal).filter((m) => !Z.warmed.has(m)).slice(0, 60);
    if (fresh.length) { fresh.forEach((m) => Z.warmed.add(m)); call("POST", "/info/warm", { mals: fresh }).catch(() => {}); }
    return `<div class="an-seg an-listbar" data-keep="an:lstat">${Object.entries(STAT).map(([k, v]) => `<button class="${!q && Z.listStatus === k ? "on" : ""}" data-an-lstat="${k}">${v} <b>${L.counts[k] || 0}</b></button>`).join("")}</div>
      <input class="an-find" type="search" id="anFind" placeholder="Find on your lists" value="${esc(Z.listFind)}">
      <div class="an-wall" id="anWall">${shows.length ? shows.map((e) => poster(e, [e.format, e.episodes ? e.episodes + " eps" : "", e.progress ? `seen ${e.progress}` : ""].filter(Boolean).join(" · "))).join("") : note(q ? "Nothing matches." : "Nothing here.")}</div>`;
  }
  function comingView() {
    const ns = Z.list && Z.list.next_season ? `${Z.list.next_season[0][0] + Z.list.next_season[0].slice(1).toLowerCase()} ${Z.list.next_season[1]}` : "Next season";
    const d = Z[Z.sched];
    let body;
    if (!d) body = note("Asking AniList…");
    else if (d.error) body = note(esc(d.error));
    else if (Z.sched === "week") {
      const days = {};
      d.items.filter((r) => !Z.onlyMine || r.mine).forEach((r) => { const k = new Date(r.at * 1000).toDateString(); (days[k] = days[k] || []).push(r); });
      body = Object.keys(days).length ? Object.values(days).map((rs) => `<section class="an-day"><h3>${esc(new Date(rs[0].at * 1000).toLocaleDateString([], { weekday: "long", month: "short", day: "numeric" }))}</h3>
        ${rs.map((r) => `<div class="an-air ${r.mine ? "mine" : ""}"><button class="an-airhit" data-an-info="${r.mal}">${img(r.thumb || r.cover, "an-thumb")}<span><b>${esc(titleOf(r))}</b>
          <small>${esc(new Date(r.at * 1000).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }))} · Ep ${r.ep}${r.episodes ? " / " + r.episodes : ""} · ${r.at * 1000 > Date.now() ? until(r.at) : "aired"}</small></span></button>
          ${r.mine ? `<span class="an-chip on">${STAT[r.mine]}</span>` : ""}</div>`).join("")}</section>`).join("") : note(Z.onlyMine ? "None of your shows air this week." : "Nothing airing.");
    } else {
      const items = d.items.filter((r) => !Z.onlyMine || r.mine);
      body = `<div class="an-wall">${items.map((r) => `<button class="an-poster" data-an-info="${r.mal}"><span class="an-pic"><b class="an-blank">${esc(titleOf(r)[0])}</b>${img(r.cover)}${r.mine ? `<i class="an-badge ready">${esc(STAT[r.mine])}</i>` : ""}</span>
        <b class="an-t">${esc(titleOf(r))}</b><small>${esc([r.format, r.start ? startTxt(r) : ""].filter(Boolean).join(" · "))}</small></button>`).join("")}</div>`;
    }
    return `<div class="an-chips"><span class="an-seg"><button class="${Z.sched === "week" ? "on" : ""}" data-an-sched="week">This week</button><button class="${Z.sched === "season" ? "on" : ""}" data-an-sched="season">${esc(ns)}</button></span>
      <label class="an-only"><input type="checkbox" data-an-only ${Z.onlyMine ? "checked" : ""}> Only my shows</label></div>${body}`;
  }
  function dlView() {
    const d = Z.desk;
    if (!d) return note("Opening…");
    if (d.error) return note(esc(d.error));
    const D = d.disks || { drives: [] };
    const drives = D.drives.map((x) => { const p = x.used / x.total, low = x.free < 50e9 || p > 0.9;
      return `<div class="an-drive ${low ? "low" : ""}"><div><b>${esc(x.label)}</b><span>${gb(x.free)} free of ${gb(x.total)}</span></div><i class="an-bar"><b style="width:${Math.round(p * 100)}%"></b></i></div>`; }).join("");
    const hs = d.history || [];
    return `${drives}${D.nyaa_count ? `<p class="an-soft">${D.nyaa_count} torrents from this tab in qBittorrent: ${gb(D.nyaa_bytes)}</p>` : ""}
      ${hs.length ? hs.map((x) => `<div class="an-res"><b>${esc(x.title)}</b><small>${esc(x.folder || "")} · ${ago(x.at)}</small>
        ${x.state === "waiting" ? `<span class="an-chip">waiting for qBittorrent</span>` : x.progress != null ? `<i class="an-bar"><b style="width:${Math.round(x.progress * 100)}%"></b></i><small>${Math.round(x.progress * 100)}%${x.progress >= 1 ? " · in Babel" : ""}</small>` : `<small>sent</small>`}</div>`).join("") : note("Nothing grabbed yet.")}`;
  }

  function bar() {
    const st = (Z.desk && Z.desk.status) || {};
    const looking = st.checking || st.busy;
    const trail = [VIEWS.find(([k]) => k === Z.view)[1]];
    if (Z.page) trail.push(Z.pageData && Z.pageData.show ? titleOf(Z.pageData.show) : "…");
    Z.info.forEach((m) => trail.push(Z.infoData[m] && !Z.infoData[m].error ? titleOf(Z.infoData[m]) : "…"));
    return `<div class="an-top">
      <nav class="an-views" data-keep="an:views">${VIEWS.map(([k, l]) => `<button class="${Z.view === k ? "on" : ""}" data-an-view="${k}">${l}${k === "watch" && Z.shelf && Z.shelf.shows && Z.shelf.shows.length ? ` <b>${Z.shelf.shows.length}</b>` : ""}</button>`).join("")}</nav>
      ${depth() ? `<div class="an-crumbs"><button class="btn sm" data-an-back>‹ Back</button><span class="an-trail">${trail.map((t, i) => i < trail.length - 1 ? `<button data-an-to="${i}">${esc(t)}</button><i>›</i>` : `<b>${esc(t)}</b>`).join("")}</span></div>`
        : `<div class="an-where"><span>${Z.offline ? "<i>last copy · the computer isn't answering</i>" : looking ? `<i class="bc-busy">checking${st.busy ? " " + esc(st.busy) : ""}…</i>` : "checked " + ago(st.last_check)}${st.qbt_up === false ? " · qBittorrent off" : ""}</span>
        <button class="btn sm" data-an-check ${looking ? "disabled" : ""} aria-label="Check now">↻ Check</button></div>`}</div>`;
  }
  async function render(v, headFn, flip) {
    Z.headFn = headFn;
    if (!Z.started) {             // the last copy at once, then the computer's answer
      Z.started = true;
      Z.shelf = Z.shelf || kept(KEPT); Z.list = Z.list || kept(KEPT_LIST); Z.desk = Z.desk || kept(KEPT_DESK);
      refreshAll().finally(prefetch);
    } else if (!depth() && Date.now() - (Z.at || 0) > 20000) { Z.at = Date.now(); refreshAll(); }
    const st = (Z.desk && Z.desk.status) || {};
    const looking = st.checking || st.busy;
    const body = Z.info.length ? infoView() : Z.page ? pageView() : { watch: watchView, lists: listsView, coming: comingView, dl: dlView }[Z.view]();
    if (S.tab !== "broadcast") return;
    v.style.setProperty("--an-stick", -(parseFloat(getComputedStyle(v).paddingTop) || 0) + "px");
    keepPaint(v, headFn(flip) + `<div class="an-root">${bar()}${body}</div>`);
    clearTimeout(Z.timer);
    const moving = looking || Object.keys(S.downloads).length || (Z.shelf && (Z.shelf.shows || []).some((e) => (e.eps || []).some((c) => c.state === "downloading" || c.state === "queued")));
    if (moving) Z.timer = setTimeout(async () => {
      if (!shown() || document.activeElement?.tagName === "INPUT") return;
      const ch = await Promise.all([loadDesk(), loadShelf(), Z.page ? loadPage() : null]);
      if (ch.some(Boolean) || Object.keys(S.downloads).length) redraw(); else render($("#view"), Z.headFn);
    }, 6000);
  }

  // ---------------------------------------------------------------- taps
  function openPage(mal) {      // opens at once from what's already here; the episodes fill in when they arrive
    mal = +mal;
    if (Z.info.length) { Z.info = []; Z.stack = []; }
    deeper();
    const e = entryOf(mal);
    Z.page = mal; Z.pageData = Z.pageCache[mal] || (e ? { show: { ...e, eps: e.eps || null }, stub: true } : null);
    redraw(); toTop(true);
    loadPage().then((ch) => ch && redraw()); ensureInfo(mal);
  }
  function openInfo(mal) { deeper(); Z.info.push(+mal); Z.synOpen = false; redraw(); toTop(true); ensureInfo(+mal); }
  async function dropShow(e, sel) {
    const days = Math.round(((Z.shelf && Z.shelf.seed_days) || (Z.desk && Z.desk.settings && Z.desk.settings.seed_days) || 30));
    const mine = (e.lib_items || (e.eps || []).map((c) => c.item)).map((id) => S.items[id]).filter((it) => it && (onPhone(it) || S.downloads[it.id]));
    if (!(await askKeep(`Drop ${titleOf(e)}?`, `Check stops getting it. ${mine.length ? `Its ${mine.length} episode${mine.length > 1 ? "s" : ""} on this phone ${mine.length > 1 ? "are" : "is"} deleted now, and its` : "Its"} episodes leave your computer after the seeding period (${days} days).`, [["Drop it", true, "danger"], ["Cancel", false]]))) { sel.value = e.status; return; }
    mine.forEach((it) => { try { removeFile(it); } catch (x) {} });
    await patchShow(e.mal, { status: "dropped" });
    toast(`Dropped ${titleOf(e)}${mine.length ? `: ${mine.length} episode${mine.length > 1 ? "s" : ""} deleted from the phone` : ""}`);
  }
  const patchShow = (mal, data) => busy("s" + mal, async () => { await call("PATCH", "/list/" + mal, data); await reload(); });
  document.addEventListener("click", async (ev) => {
    const t = ev.target;
    if (!t.closest || !t.closest(".an-root")) return;
    const d = (sel) => t.closest(`[${sel}]`);
    let x;
    if ((x = d("data-an-view"))) {
      const k = x.dataset.anView, again = Z.view === k && !depth();
      Z.view = k; Z.page = null; Z.pageData = null; Z.info = []; Z.stack = [];
      if (k === "lists") loadList().then((ch) => ch && redraw());
      if (k === "dl") loadDesk().then((ch) => ch && redraw());
      if (k === "watch") loadShelf().then((ch) => ch && redraw());
      if (k === "coming") prefetch();
      redraw(); return toTop(again);
    }
    if ((x = d("data-an-to"))) return backTo(+x.dataset.anTo);
    if (d("data-an-check")) return busy("check", async () => {
      await call("POST", "/check", {}); toast("Looking for new episodes of your shows…"); await loadDesk();
      // only after you tapped Check: follow it until it's done, then show what came in
      for (let i = 0; i < 100 && Z.desk && Z.desk.status && (Z.desk.status.checking || Z.desk.status.busy); i++) { await new Promise((r) => setTimeout(r, 3000)); await loadDesk(); }
      await reload();
    });
    if ((x = d("data-an-page"))) return openPage(x.dataset.anPage);
    if ((x = d("data-an-info"))) return openInfo(x.dataset.anInfo);
    if (d("data-an-back")) return back();
    if (d("data-an-syn")) { Z.synOpen = true; return redraw(); }
    if ((x = d("data-an-play"))) return play(+x.dataset.anPlay);
    if ((x = d("data-an-del"))) { const it = S.items[x.dataset.anDel]; if (it) { removeFile(it); toast("Deleted from the phone. It's still on your computer."); } return redraw(); }
    const e = Z.pageData && Z.pageData.show;
    if (e && (x = d("data-an-step"))) return patchShow(e.mal, { progress: Math.max(0, (e.progress || 0) + +x.dataset.anStep) });
    if ((x = d("data-an-keep"))) { const [id, on] = x.dataset.anKeep.split(":"); return busy("k" + id, async () => { await call("POST", `/episode/${id}/keep`, { kept: on === "1" }); toast(on === "1" ? "Kept for good" : "It'll leave 30 days after watching"); await reload(); }); }
    if (e && d("data-an-pick")) return pickSheet(e);
    if ((x = d("data-an-done"))) return finish(+x.dataset.anDone);
    if (e && d("data-an-avail")) return busy("av" + e.mal, async () => { await call("POST", "/list/availability", { force: true, mals: [e.mal] }); await reload(); });
    if (e && d("data-an-remove")) {
      if (!(await askKeep(`Take ${titleOf(e)} off your lists?`, "It stops being followed, so Check won't download it. Episodes already in your library stay.", [["Remove", true, "danger"], ["Cancel", false]]))) return;
      return busy("rm" + e.mal, async () => { await call("DELETE", "/list/" + e.mal); toast(`${titleOf(e)} is off your lists`); Z.page = null; Z.pageData = null; Z.stack = []; delete Z.pageCache[e.mal]; await Promise.all([loadShelf(), loadList()]); });
    }
    if ((x = d("data-an-iav"))) { const mal = +x.dataset.anIav; return busy("iav" + mal, async () => { Z.infoAv[mal] = await call("POST", `/info/${mal}/availability`, {}); }); }
    if ((x = d("data-an-add"))) {
      const [mal, status] = x.dataset.anAdd.split(":");
      const r = Z.infoData[mal] || [...((Z.week || {}).items || []), ...((Z.season || {}).items || [])].find((y) => String(y.mal) === mal);
      if (!r) return;
      return busy("a" + mal, async () => {
        const media = { romaji: r.romaji, english: r.english, synonyms: r.synonyms, airing: r.airing, episodes: r.episodes, format: r.format, season: r.season, year: r.year,
                        start: r.start, next: r.next, cover: r.cover, genres: r.genres, al: r.al, fetched: r.fetched };
        await call("POST", "/list/add", { mal: +mal, status, media });
        toast(status === "watching" ? `Following ${titleOf(r)}: Check gets it when it's out.` : `${titleOf(r)} is on Plan to Watch.`);
        r.mine = status; if (status === "watching") r.followed = true;
        await Promise.all([loadList(), loadShelf()]);
      });
    }
    if ((x = d("data-an-lstat"))) { Z.listStatus = x.dataset.anLstat; Z.listFind = ""; redraw(); return toTop(); }
    if ((x = d("data-an-sched"))) { Z.sched = x.dataset.anSched; prefetch(); return redraw(); }
  });
  document.addEventListener("change", (ev) => {
    const t = ev.target;
    if (!t.closest || !t.closest(".an-root")) return;
    if (t.matches("[data-an-only]")) { Z.onlyMine = t.checked; return redraw(); }
    if (t.matches("[data-an-status]") && Z.pageData && Z.pageData.show) {
      const e = Z.pageData.show;
      if (t.value === "dropped" && e.status !== "dropped") return dropShow(e, t);
      return patchShow(e.mal, { status: t.value });
    }
  });
  document.addEventListener("input", (ev) => {        // typing never redraws the box itself (keeps the keyboard's word)
    if (ev.target.id !== "anFind") return;
    Z.listFind = ev.target.value;
    const w = $("#anWall"); if (!w) return;
    const tmp = document.createElement("div"); tmp.innerHTML = listsView(); const nw = tmp.querySelector("#anWall");
    if (nw) w.innerHTML = nw.innerHTML;
  });
  return { render, back: () => shown() && back(), managed: (id) => managed.has(+id), forget() { Z.shelf = null; Z.desk = null; Z.list = null; Z.started = false; Z.pageCache = {}; } };
})();
