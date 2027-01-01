/* The Broadcast Desk on the phone: the Newsstand's third page (Catalogue → Gazette → Broadcast Desk; tap the
   masthead's last word). The computer follows the sources and keeps the copies; here you see them, read the saved
   stories, and ⬇ bring videos to the phone (they play from the phone only, and leave it when the computer removes
   them). Sources can be added and changed here too. */
/* Repaints the Desk without reloading what's already on screen: pictures that were there are moved into the new
   page instead of being fetched and decoded again, and rows that scroll sideways (data-keep) stay where they were.
   (The Anime tab uses it too.) */
function keepPaint(v, html) {
  const pool = {}, xs = {};
  v.querySelectorAll("img").forEach((i) => { const u = i.getAttribute("src"); if (u && i.complete && i.naturalWidth) (pool[u] = pool[u] || []).push(i); });
  v.querySelectorAll("[data-keep]").forEach((el) => { xs[el.dataset.keep] = el.scrollLeft; });
  const t = document.createElement("template");
  t.innerHTML = html;
  t.content.querySelectorAll("img").forEach((n) => { const o = (pool[n.getAttribute("src")] || []).pop(); if (o) { o.className = n.className; n.replaceWith(o); } });
  v.replaceChildren(t.content);
  v.querySelectorAll("[data-keep]").forEach((el) => { if (xs[el.dataset.keep]) el.scrollLeft = xs[el.dataset.keep]; });
}
const BroadcastTab = (() => {
  const B = { fold: {}, here: (() => { try { return !!localStorage.getItem("bc-here"); } catch (e) { return false; } })(), data: null, adding: false, found: null, look: "", err: "", busy: false, seq: 0, timer: 0, tab: "news", more: null, all: {}, open: (() => { try { return JSON.parse(localStorage.getItem("bc-open")) || {}; } catch (e) { return {}; } })() };
  // two tabs: News (news sites and journals) and Slop (YouTube channels, and any feed you add while you're on it)
  try { { const k = localStorage.getItem("bc-tab"); if (k === "slop" || k === "anime") B.tab = k; } } catch (e) {}
  const TAB = { news: "News", slop: "Slop", anime: "Anime" };
  const RULE = { week: "Past week", month: "Past month", year: "Past year", latest: "Latest" };
  const ago = (t) => { if (!t) return ""; const s = Date.now() / 1000 - t; return s < 3600 ? Math.max(1, Math.round(s / 60)) + " min ago" : s < 86400 ? Math.round(s / 3600) + " h ago" : s < 172800 ? "yesterday" : s < 86400 * 30 ? Math.round(s / 86400) + " days ago" : new Date(t * 1000).toLocaleDateString(); };
  const left = (t) => { const s = t - Date.now() / 1000; if (s <= 3600) return "leaving now"; if (s < 86400) return `leaving in ${Math.round(s / 3600)} h`; const d = Math.round(s / 86400); return d === 1 ? "leaving tomorrow" : `leaving in ${d} days`; };
  const mins = (s) => !s ? "" : s >= 3600 ? `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, "0")}:${String(Math.floor(s % 60)).padStart(2, "0")}` : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  const isYT = (s) => s.type === "youtube";
  const note = (t) => `<p class="nz-note">${t}</p>`;
  const KEPT = "bc-desk";             // the last desk the computer sent, for when it can't be reached
  let things = {};
  /* What a creator put out since you last opened them: New stamps, those creators first, a count on News and Slop.
     Only inside the Desk, nothing on the app's own tabs (the user's wish). Kept on this phone; a feed met for the first time starts with nothing marked. */
  const SEEN = "bc-seen";
  let seen = null; const fresh = {};
  const ids = (s) => s.things.map((t) => t.key);
  function mark() {
    if (!seen) try { seen = JSON.parse(localStorage.getItem(SEEN)) || {}; } catch (e) { seen = {}; }
    let ch = false; for (const s of B.data?.sources || []) if (!seen[s.id] && s.checked_at) { seen[s.id] = ids(s); ch = true; }
    if (ch) keepSeen();
  }
  const keepSeen = () => { try { localStorage.setItem(SEEN, JSON.stringify(seen)); } catch (e) {} };
  const news = (s) => (seen && seen[s.id] ? s.things.filter((t) => !t.done && !seen[s.id].includes(t.key)) : []);
  const newIn = (k) => (B.data?.sources || []).filter((s) => s.tab === k).reduce((n, s) => n + news(s).length, 0);
  function opened(s) { const n = news(s); if (n.length) { fresh[s.id] = new Set([...(fresh[s.id] || []), ...n.map((t) => t.key)]); } if (seen) { seen[s.id] = ids(s); keepSeen(); } }

  let keptText = "", whose = null;
  /* Each profile has a desk of its own: after a switch nothing of the last one's is shown, from memory or from the kept copy */
  function own() {
    const me = String(Prof.cur); if (whose === me) return;
    if (whose !== null) { B.data = null; keptText = ""; B.at = 0; B.found = B.editing = B.more = null; B.adding = false; }
    whose = me;
    try { const k = localStorage.getItem(KEPT), by = localStorage.getItem(KEPT + "-who"); if (k && by && by !== me) localStorage.removeItem(KEPT); } catch (e) {}
  }
  async function load() {           // true when the computer's answer changed what's on screen
    own(); const me = whose;
    try {
      const d = await api("GET", "/sync/broadcast"), txt = JSON.stringify(d);
      if (String(Prof.cur) !== me) return false;          // (switched while it was on its way: that was the other one's)
      B.offline = false;
      if (txt === keptText && B.data) return false;
      B.data = d; keptText = txt; mark(); try { localStorage.setItem(KEPT, txt); localStorage.setItem(KEPT + "-who", me); } catch (e) {}
      return true;
    } catch (e) {
      if (!B.data) { try { B.data = JSON.parse(localStorage.getItem(KEPT) || "null"); } catch (x) {} }
      if (!B.data) throw e;
      B.offline = true; return true;
    }
  }

  const head = (flip) => `<div class="ct-head nz-head bc-head"><header class="ct-mast">
      <div class="ct-issue"><span>${esc(new Date().toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" }))}</span><span>On the air</span></div>
      <h1><small>Babel's</small> <button class="ct-swap${flip ? " flip" : ""}" data-press="catalogue" type="button" aria-label="Broadcast Desk. Tap for the catalogue">Broadcast</button> Desk</h1>
      <div class="ct-strap">★ Channels & feeds you follow ★ Tap Broadcast for the catalogue ★</div></header>
      <nav class="ct-views">${[["news", "#8fc7d9", "Tab A"], ["slop", "#f08a6b", "Tab B"], ["anime", "#b9a3e8", "Tab C"]].map(([k, c, d]) => { const n = k === "anime" ? 0 : newIn(k); return `<button data-bc-tab="${k}" class="${B.tab === k ? "on" : ""}" style="--tab:${c}"><i>${d}</i><b>${TAB[k]}${n ? ` <em class="bc-new">${n} new</em>` : ""}</b></button>`; }).join("")}</nav></div>`;

  function card(s, t) {
    const av = isYT(s) || !!t.media;   // (a podcast episode is played like a video)
    things[t.key] = t;
    t.src = s.name; t.s = s;
    const it = t.item_id ? S.items[t.item_id] : null;
    const here = it && onPhone(it), dl = it && S.downloads[it.id] && S.dlState[S.downloads[it.id]];
    const tags = [];
    if (fresh[s.id]?.has(t.key) && !t.done) tags.push(`<span class="bc-new">New</span>`);
    if (t.kept) tags.push(`<span class="bc-tag kept">📌 Kept</span>`);
    else if (t.leaves_at && t.why === "grace") tags.push(`<span class="bc-tag soon">⏳ Finish it: ${left(t.leaves_at)}</span>`);
    else if (t.soon) tags.push(`<span class="bc-tag soon">${left(t.leaves_at)}</span>`);
    if (t.state === "queued") tags.push(`<span class="bc-tag">Waiting</span>`);
    if (t.state === "fetching") tags.push(`<span class="bc-tag on">${av ? "Your computer is getting it" : "Saving…"}</span>`);
    if (t.state === "failed") tags.push(`<span class="bc-tag err">Couldn't get it</span>`);
    const ready = t.state === "ready";
    const pic = it && it.has_cover ? `/cover/${it.id}?v=${esc(it.cover_v || 0)}` : t.image && t.image.startsWith("/api/broadcast/pic/") ? "/net/sync/broadcast/pic/" + encodeURIComponent(t.key) : t.image && t.image.startsWith("http") ? t.image : "";
    const pct = Math.round((t.progress || 0) * 100);
    const dlBtn = !av || !ready || !it ? "" : here ? `<button class="btn sm bc-del" data-bc-del="${esc(t.key)}">Take it off the phone</button>`
      : dl ? "" : streamBtn(it);
    // where a video is, in plain sight under its picture: on this phone, on its way, or a button to get it
    const dp = dl && dl.total > 0 ? Math.round(100 * dl.done / dl.total) : 0;
    const where = !av ? "" : here ? `<span class="bc-at here">On phone</span>` : dl ? `<span class="bc-at way" style="--p:${dp}%">${dp ? `Getting ${dp}%` : "Getting it…"}</span>`
      : ready ? `<button class="bc-at get" data-bc-get="${esc(t.key)}" aria-label="Get it on the phone: ${esc(t.title || "")}">Get${it && it.file_size ? " " + fmtSize(it.file_size) : " it"}</button>` : "";
    const open = ready ? `data-bc-open="${esc(t.key)}"` : "disabled";
    const art = `<span class="bc-pic ${av ? "wide" : ""}"><i>${esc((s.name || "?").trim()[0] || "?")}</i>${pic ? `<img loading="lazy" alt="" src="${esc(pic)}" onerror="this.remove()">` : ""}${t.duration ? `<em class="bc-dur">${mins(t.duration)}</em>` : ""}${pct > 0 && !t.done ? `<em class="bc-prog"><b style="width:${pct}%"></b></em>` : ""}</span>`;
    return `<div class="bc-it bc-card ${av ? "vid" : ""} ${ready ? "" : "pending"} ${t.done ? "seen" : ""}">
      <div class="bc-line">${av ? `<div class="bc-left"><button class="bc-picgo" ${open} tabindex="-1" aria-hidden="true">${art}</button>${where}</div>` : ""}<button class="gz-go bc-hit" ${open}>${!av && pic ? art : ""}
        <span class="bc-t"><b>${esc(t.title || "")}</b><small>${t.date ? ago(t.date) : ""}${t.words ? ` · ${Math.max(1, Math.round(t.words / 230))} min read` : ""}</small>${tags.length ? `<span class="bc-tags">${tags.join("")}</span>` : ""}</span></button>
      ${ready ? `<span class="bc-side"><button class="gz-fin ${t.done ? "on" : ""}" data-bc-done="${esc(t.key)}" aria-label="${t.done ? "Finished: tap if you haven't" : "I've finished it"}">✓</button><button class="bc-more" data-bc-more="${esc(t.key)}" aria-expanded="${B.more === t.key}" aria-label="More for this one">⋯</button></span>` : ""}</div>
      ${ready && B.more === t.key ? `<div class="bc-acts">${dlBtn}<button class="btn sm ${t.kept ? "on" : ""}" data-bc-keep="${esc(t.key)}">${!av ? "Keep in the Library" : t.kept ? "Kept: let it go" : "Keep for good"}</button></div>` : ""}</div>`;
  }

  const ruleForm = (s) => `<div class="bc-f"><span>Keep</span><select name="rule">${Object.entries(s.rule === "kept" ? { kept: "Only what I keep", ...RULE } : RULE).map(([k, l]) => `<option value="${k}" ${s.rule === k ? "selected" : ""}>${l}</option>`).join("")}</select>
      <label class="bc-nn">newest <input type="number" name="n" min="1" max="200" value="${s.n || 10}"></label></div>
    ${isYT(s) ? `<div class="bc-f"><span>Quality</span><select name="quality">${[[480, "480p"], [720, "720p"], [1080, "1080p"], [0, "Audio only"]].map(([q, l]) => `<option value="${q}" ${Number(s.quality ?? 720) === q ? "selected" : ""}>${l}</option>`).join("")}</select></div>` : ""}
    ${s.id ? `<div class="bc-f"><span>Tab</span><select name="tab">${Object.entries(TAB).map(([k, l]) => `<option value="${k}" ${s.tab === k ? "selected" : ""}>${l}</option>`).join("")}</select></div>` : ""}
    <label class="bc-f bc-ck"><input type="checkbox" name="done" ${s.delete_done ? "checked" : ""}> Remove each one once I've ${isYT(s) ? "watched" : "read"} it</label>`;
  const readForm = (f) => ({ rule: f.rule.value, n: Number(f.n.value) || 10, quality: f.quality ? Number(f.quality.value) : undefined, delete_done: f.done.checked, tab: f.tab ? f.tab.value : undefined });

  function addForm() {
    const f = B.found;
    const sugg = (B.data?.suggested || []).map((g) => `<p class="bc-sgh">${esc(g.group)}</p><div class="bc-chips">${g.items.map(([n, u]) => {
      const have = B.data.sources.some((s) => s.url === u);
      return `<button type="button" class="bc-chip" data-bc-try="${esc(u)}" ${have ? "disabled" : ""}>${have ? "✓ " : ""}${esc(n)}</button>`;
    }).join("")}</div>`).join("");
    const slop = B.tab === "slop";
    return `<form class="panel bc-add" id="bcAdd"><h3>Add to ${TAB[B.tab]}</h3>
      <p class="hint">${slop ? "A YouTube channel (link, @handle or one of its videos). A feed added here stays in Slop too." : "A website or its news feed."}</p>
      <div class="bc-look"><input name="url" placeholder="${slop ? "@kurzgesagt" : "phys.org"}" value="${esc(B.look)}" autocomplete="off" autocapitalize="off"><button class="btn primary">${B.busy ? "…" : "Look"}</button></div>
      ${B.err ? `<p class="bc-err">${esc(B.err)}</p>` : ""}
      ${f ? `<div class="bc-found"><span class="bc-type">${isYT(f) ? "YouTube channel" : "News feed"}</span><b>${esc(f.name)}</b><small>${(f.recent || []).slice(0, 2).map(esc).join(" · ")}</small></div>
        ${ruleForm({ type: f.type, rule: "week", n: 10, quality: 720 })}
        <div class="btns"><button type="button" class="btn primary" data-bc-add>Put it in ${TAB[B.tab]}</button><button type="button" class="btn" data-bc-cancel>Cancel</button></div>`
      : `${slop ? "" : sugg}<div class="btns"><button type="button" class="btn" data-bc-cancel>Cancel</button></div>`}</form>`;
  }

  const editForm = (s) => `<form class="panel bc-edit" data-bc-form="${s.id}">${ruleForm(s)}<div class="btns"><button type="button" class="btn primary" data-bc-save="${s.id}">Save</button><button type="button" class="btn" data-bc-cancel>Cancel</button><button type="button" class="btn danger" data-bc-remove="${s.id}">Stop following</button></div></form>`;
  /* Every feed is a fold of its own (the user's pick, D): closed, its newest title and how many it has you haven't
     finished; open, its things, its rule (⚙) and nothing of anyone else's. One open at a time in each tab. Feeds with
     nothing right now come last, quietly. */
  const small = (u) => String(u || "").replace(/=s\d+(-[\w-]+)?$/, "=s160");
  const lastOut = (s) => s.error ? "Can't be reached" : s.latest ? "Last one: " + new Date(s.latest * 1000).toLocaleDateString([], { month: "short", day: "numeric", ...(Date.now() / 1000 - s.latest > 300 * 86400 ? { year: "numeric" } : {}) }) : s.checked_at ? "Nothing yet" : "Checking for the first time…";
  const FEW = 8;
  /* Slop's "On this phone": only the videos that are on it, under the ones who made them, all open. Stays on until it's tapped again. */
  const got = (t) => !!(t.item_id && S.items[t.item_id] && onPhone(S.items[t.item_id]));
  const only = () => B.tab === "slop" && !!B.here;
  function row(s) {
    const on = only() ? !B.fold[s.id] : B.open[B.tab] === s.id; if (on && !only()) opened(s);
    const here = only(), nu = news(s).length, list = here ? s.things.filter(got) : s.things, n = list.filter((t) => !t.done).length, first = (!here && news(s)[0]) || list.find((t) => !t.done) || list[0], have = list.filter(got).length, all = here || B.all[s.id];
    const body = () => `<div class="gz-body">${here ? "" : `<div class="bc-tools"><span>${isYT(s) ? "YouTube" : "Feed"} · ${s.rule === "latest" ? "latest " + s.n : esc(RULE[s.rule] || "only what you keep")}</span><button class="bc-gear" data-bc-edit="${s.id}" aria-expanded="${B.editing === s.id}">Change</button></div>`}
      ${B.editing === s.id ? editForm(s) : ""}${s.error && !here ? `<p class="bc-err">${esc(s.error[0].toUpperCase() + s.error.slice(1))}. ${list.length ? "These are the stories it already had." : ""}${/asks again/.test(s.error) ? "" : " Babel keeps trying."}</p>` : ""}
      ${list.length ? list.slice(0, all ? undefined : FEW).map((t) => card(s, t)).join("") : note(lastOut(s) + ".")}${list.length > FEW && !all ? `<button class="gz-more" data-bc-all="${s.id}">Show all ${list.length}</button>` : ""}</div>`;
    return `<section class="gz-desk bc-feed ${list.length ? "" : "off"}"><button class="gz-h" data-bc-feed="${s.id}" aria-expanded="${on}"><span class="bc-face"><i>${esc((s.name || "?").trim()[0] || "?")}</i>${s.icon ? `<img alt="" loading="lazy" referrerpolicy="no-referrer" src="${esc(small(s.icon))}" onerror="this.remove()">` : ""}</span><span><b>${esc(s.name)}</b>${on ? "" : `<small>${esc(first ? first.title || "" : lastOut(s))}</small>${have ? `<small class="bc-have">${have} on this phone</small>` : ""}`}</span>${here ? `<em class="bc-n" aria-label="${have} on this phone">${have}</em>` : nu ? `<em class="bc-new">${nu} new</em>` : n ? `<em class="bc-n" aria-label="${n} not finished">${n}</em>` : ""}<i class="gz-c"></i></button>${on ? body() : ""}</section>`;
  }

  async function render(v) {
    const id = ++B.seq;
    const flip = window.__pressFlip; window.__pressFlip = false;
    things = {};
    if (B.tab === "anime") { clearTimeout(B.timer); return AnimeTab.render(v, head, flip); }    // the Anime tab: anime.js
    const fill = (html) => { if (id === B.seq && S.tab === "broadcast") keepPaint(v, head(flip) + html); };
    const later = () => { B.at = Date.now(); load().then((ch) => { if (ch && S.tab === "broadcast" && B.tab !== "anime" && !B.adding && !B.editing && $("#sheet").hidden) render(v); }).catch(() => {}); };
    own();
    if (!B.data) {                  // the last desk at once (kept on the phone), then the computer's answer
      try { const k = localStorage.getItem(KEPT); if (k) { B.data = JSON.parse(k); keptText = k; mark(); } } catch (e) {}
      if (B.data) later();
      else { fill(note("Tuning in…")); try { await load(); B.at = Date.now(); } catch (e) { return fill(note(esc(e.message))); } }
    }
    else if (!B.adding && !B.editing && Date.now() - (B.at || 0) > 20000) later();
    const d = B.data, st = d.status || {};
    const mine = d.sources.filter((s) => s.tab === B.tab);
    const busy = st.setup || st.busy || (st.queue ? `${st.queue} waiting` : "");
    let html = `<div class="nz-where"><span>${mine.length} source${mine.length === 1 ? "" : "s"}${B.offline ? " · <i>last copy (computer not reachable)</i>" : busy ? ` · <i class="bc-busy">${esc(busy)}</i>` : ""}</span>
      <button class="btn sm" data-bc-new>＋ Follow</button>${d.sources.length ? `<button class="btn sm" data-bc-check aria-label="Check now">↻</button>` : ""}</div>`;
    const here = only(), mineHere = B.tab === "slop" ? mine.reduce((n, s) => n + s.things.filter(got).length, 0) : 0;
    if (B.tab === "slop" && mine.length) html += `<button class="bc-here" data-bc-here aria-pressed="${here}"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="2.500" width="12" height="19" rx="2.500"/><path d="M10.500 18.500h3"/></svg><span>On this ${WEB ? "device" : "phone"}</span><b>${mineHere}</b></button>`;
    if (B.adding || !mine.length) html += (!mine.length && !B.adding ? note(B.tab === "slop" ? "YouTube channels you follow: your computer downloads what's new for as long as you choose, then tidies it away." : "News sites and journals you follow: your computer saves each new story for as long as you choose, then tidies it away.") : "") + addForm();
    if (B.open[B.tab] === undefined || (B.open[B.tab] && !mine.some((x) => x.id === B.open[B.tab]))) B.open[B.tab] = (mine.find((x) => x.things.length) || {}).id || "";      // (the first time: the first feed with something)
    // creators with something new come first; those with nothing right now are one line at the end
    const has = mine.filter((s) => here ? s.things.some(got) : s.things.length || !s.checked_at), none = here ? [] : mine.filter((s) => !s.things.length && s.checked_at), lost = none.filter((s) => s.error).length;
    const isNew = new Set(has.filter((s) => news(s).length || fresh[s.id]).map((s) => s.id));
    html += [...has.filter((s) => isNew.has(s.id)), ...has.filter((s) => !isNew.has(s.id))].map(row).join("");
    if (here && !has.length && mine.length) html += note(`Nothing from Slop is on this ${WEB ? "device" : "phone"}. Tap the button again to see everything, then get what you want.`);
    if (none.length) html += `<section class="bc-quiet"><button data-bc-quiet aria-expanded="${!!B.quiet}"><span><b>${none.length} with nothing right now</b><small>${lost ? `${lost} can't be reached` : esc(none.slice(0, 3).map((s) => s.name).join(", ")) + (none.length > 3 ? "…" : "")}</small></span><i class="gz-c"></i></button>${B.quiet ? none.map(row).join("") : ""}</section>`;
    fill(html);
    clearTimeout(B.timer);
    if (busy || d.sources.some((s) => !s.checked_at || s.things.some((t) => busy && (t.state === "queued" || t.state === "fetching"))) || Object.keys(S.downloads).length)
      B.timer = setTimeout(async () => { if (S.tab === "broadcast" && B.tab !== "anime" && !B.adding && !B.editing && $("#sheet").hidden) { B.at = Date.now(); try { await load(); } catch (e) {} render(v); } }, 6000);
  }

  const storyOf = (t) => ({ key: t.key, title: t.title, link: t.link, source: t.src || (B.data?.sources.find((s) => s.things.some((x) => x.key === t.key)) || {}).name || "", date: t.date || null });
  /* a saved story, in the sheet (the same look as the Gazette's) */
  async function read(t) {
    const sh = $("#sheet"), st = Stories.reading = storyOf(t);
    const bar = (u) => `<div class="sheet-bar"><button class="back" data-close>‹</button><h2>${esc(t.src)}</h2></div>
      <div class="btns nz-rbtns"><button class="btn sm ${t.done ? "on" : ""}" data-bc-done="${esc(t.key)}">${t.done ? "✓ Finished" : "✓ Finished?"}</button><button class="btn sm" data-bc-keep="${esc(t.key)}">📌 Keep</button><button class="btn sm" data-go-url="${esc(u)}">Original ↗</button></div>`;
    const end = () => `<div class="bc-rend"><button class="btn ${t.done ? "on" : ""}" data-bc-done="${esc(t.key)}" data-end="1">${t.done ? "✓ Finished" : "✓ I've finished it"}</button></div>`;
    sh.innerHTML = bar(t.link) + `<div class="it-body nz-read"><h1>${esc(t.title)}</h1>${note("Setting the type…")}</div>`;
    sh.hidden = false; sh.scrollTop = 0;
    try {
      const a = await api("GET", "/sync/broadcast/story?" + new URLSearchParams({ key: t.key }));
      if (sh.hidden || Stories.reading !== st) return;
      let out = false;
      if (Stories.thin(a) && (a.url || t.link)) {        // (not the whole story: its own page, if the site lets this phone in)
        const u = a.url || t.link, ok = await Stories.reach(u);
        if (sh.hidden || Stories.reading !== st) return;
        if (ok) return Stories.go(u, st);
        out = true;
      }
      const blocks = a.blocks.length ? a.blocks : a.feed_summary ? [{ t: "p", x: a.feed_summary }] : [];
      const text = blocks.map((b) => b.t === "h2" || b.t === "h3" ? `<h3>${esc(b.x)}</h3>` : b.t === "blockquote" ? `<blockquote>${esc(b.x)}</blockquote>` : `<p>${esc(b.x)}</p>`).join("");
      const pic = a.pic ? "/net/sync/broadcast/pic/" + encodeURIComponent(t.key) : "";
      sh.innerHTML = bar(a.url || t.link) + `<div class="it-body nz-read"><p class="nz-kick">${esc(a.site || t.src)}${t.date ? " · " + ago(t.date) : ""}</p><h1>${esc(a.title || t.title)}</h1>
        ${a.dek ? `<p class="nz-dek">${esc(a.dek)}</p>` : ""}${a.by ? `<p class="nz-rby">By ${esc(a.by)}</p>` : ""}
        ${pic ? `<img class="nz-hero" alt="" src="${esc(pic)}" onerror="this.remove()">` : ""}<div class="nz-text">${text}</div>
        ${blocks.reduce((n, b) => n + b.x.length, 0) < 900 ? `<p class="nz-more">${out ? Stories.shutOut(a.url || t.link) : a.summary ? "This is the site's own summary: it isn't letting Babel have the full stories." : "That's all the site lets through."} <button class="btn sm" data-go-url="${esc(a.url || t.link)}">Read it there ↗</button></p>` : ""}${end()}</div>`;
    } catch (e) {
      if (sh.hidden || Stories.reading !== st) return;
      const b = sh.querySelector(".nz-read"); if (b) b.insertAdjacentHTML("beforeend", `<p class="nz-more">Couldn't fetch the story (${esc(e.message)}).</p>${end()}`);
    }
  }

  async function look(u) {
    B.look = u; B.busy = true; B.err = ""; B.found = null; render($("#view"));
    try { B.found = await api("POST", "/sync/broadcast/preview", { url: u }); } catch (e) { B.err = e.message; }
    B.busy = false; render($("#view"));
  }
  const again = async () => { B.at = Date.now(); try { await load(); } catch (e) {} render($("#view")); };

  document.addEventListener("click", async (e) => {
    if (S.tab !== "broadcast" && !e.target.closest("#sheet [data-bc-keep], #sheet [data-bc-done]")) return;
    const t = e.target;
    const tb = t.closest("[data-bc-tab]");
    if (tb) { B.tab = tb.dataset.bcTab; B.more = null; B.adding = false; B.editing = null; B.found = null; try { localStorage.setItem("bc-tab", B.tab); } catch (err) {} $("#view").scrollTop = 0; return render($("#view")); }
    if (t.closest("[data-bc-new]")) { B.adding = true; B.found = null; B.err = ""; B.look = ""; return render($("#view")); }
    if (t.closest("[data-bc-cancel]")) { B.adding = false; B.editing = null; B.found = null; return render($("#view")); }
    const tr = t.closest("[data-bc-try]"); if (tr) return look(tr.dataset.bcTry);
    if (t.closest("[data-bc-add]")) {
      try { const s = await api("POST", "/sync/broadcast/sources", { source: B.found, ...readForm($("#bcAdd")), tab: B.tab }); toast(`${s.name} is in ${TAB[B.tab]}`); B.adding = false; B.found = null; }
      catch (err) { return toast(err.message); }
      return again();
    }
    if (t.closest("[data-bc-check]")) { try { await api("POST", "/sync/broadcast/check", {}); toast("Checking your sources…"); } catch (err) { toast(err.message); } return setTimeout(again, 1500); }
    if (t.closest("[data-bc-quiet]")) { B.quiet = !B.quiet; return render($("#view")); }
    if (t.closest("[data-bc-here]")) { B.here = !B.here; B.fold = {}; B.more = null; B.editing = null; try { localStorage.setItem("bc-here", B.here ? "1" : ""); } catch (err) {} return render($("#view")); }
    const fd = t.closest("[data-bc-feed]");
    if (fd && only()) { const id = fd.dataset.bcFeed; B.fold[id] = !B.fold[id]; return render($("#view")); }
    if (fd) {
      const id = fd.dataset.bcFeed; B.open[B.tab] = B.open[B.tab] === id ? "" : id; B.more = null; B.editing = null; try { localStorage.setItem("bc-open", JSON.stringify(B.open)); } catch (err) {} await render($("#view"));
      const h = document.querySelector(`[data-bc-feed="${CSS.escape(id)}"]`); if (h) { const y = h.getBoundingClientRect().top; if (y < 60 || y > innerHeight * 0.6) $("#view").scrollTop += y - 64; }
      return;
    }
    const mo = t.closest("[data-bc-more]"); if (mo) { B.more = B.more === mo.dataset.bcMore ? null : mo.dataset.bcMore; return render($("#view")); }
    const al = t.closest("[data-bc-all]"); if (al) { B.all[al.dataset.bcAll] = true; return render($("#view")); }
    const ed = t.closest("[data-bc-edit]"); if (ed) { B.editing = B.editing === ed.dataset.bcEdit ? null : ed.dataset.bcEdit; return render($("#view")); }
    const sv = t.closest("[data-bc-save]");
    if (sv) { try { await api("PATCH", `/sync/broadcast/sources/${sv.dataset.bcSave}`, readForm(t.closest("form"))); B.editing = null; toast("Saved"); } catch (err) { toast(err.message); } return again(); }
    const rm = t.closest("[data-bc-remove]");
    if (rm) {
      const s = B.data.sources.find((x) => x.id === rm.dataset.bcRemove);
      if (!(await askKeep(`Stop following ${s.name}?`, "Everything kept from it is removed from your computer (except what you've 📌 kept).", [["Stop following", true, "danger"], ["Cancel", false]]))) return;
      try { await api("DELETE", `/sync/broadcast/sources/${s.id}`); B.editing = null; } catch (err) { toast(err.message); }
      return again();
    }
    const kp = t.closest("[data-bc-keep]");
    if (kp) {
      const th = things[kp.dataset.bcKeep]; if (!th) return;
      if (!th.item_id) {          // a story: filed in the library (Articles → News stories), and off the desk
        kp.disabled = true;
        try { await api("POST", "/sync/broadcast/thing", { key: th.key, do: "keep" }); } catch (err) { kp.disabled = false; return toast(err.message); }
        toast("Filed in your library: Articles → News stories");
        if (!$("#sheet").hidden) closeSheet();
        sync().catch(() => {});
        return again();
      }
      try { await api("POST", "/sync/broadcast/thing", { key: th.key, do: th.kept ? "unkeep" : "keep" }); th.kept = !th.kept; toast(th.kept ? "Kept for good" : "It'll go when its time comes"); } catch (err) { return toast(err.message); }
      return again();
    }
    const dn = t.closest("[data-bc-done]");
    if (dn) {
      const th = things[dn.dataset.bcDone]; if (!th) return;
      try { await api("POST", "/sync/broadcast/thing", { key: th.key, do: th.done ? "undone" : "done" }); } catch (err) { return toast(err.message); }
      th.done = !th.done;
      const it = th.item_id && S.items[th.item_id];
      if (it) { it.watched = th.done ? 1 : 0; it.watched_at = th.done ? Date.now() / 1000 : null; }
      $$("#sheet [data-bc-done]").forEach((x) => { x.classList.toggle("on", th.done); x.textContent = th.done ? "✓ Finished" : x.dataset.end ? "✓ I've finished it" : "✓ Finished?"; });
      if (!th.item_id) toast(th.done ? "Finished: it's in your Journal (📰 Read)" : "Not finished: taken out of your Journal");
      else toast(!th.done ? "Not finished" : th.kept ? "Finished. It's 📌 kept, so it stays." : th.s && th.s.delete_done ? "Finished. It leaves in an hour." : th.s?.rule === "latest" ? "Finished. It leaves when newer videos push it out." : "Finished. It leaves when its time is up.");
      return again();
    }
    const dd = t.closest("[data-bc-del]");
    if (dd) {
      const it = S.items[things[dd.dataset.bcDel]?.item_id]; if (!it) return;
      removeFile(it); toast("Deleted from the phone. It's still on your computer.");
      return render($("#view"));
    }
    const g = t.closest("[data-bc-get]");
    if (g) { const it = S.items[things[g.dataset.bcGet].item_id]; if (!it) return toast("Sync first: the phone doesn't know this video yet."); await getFile(it); return render($("#view")); }
    const op = t.closest("[data-bc-open]");
    if (op) {
      const th = things[op.dataset.bcOpen];
      if (!th.item_id) return read(th);
      const it = S.items[th.item_id];
      if (it && onPhone(it)) return Reader.start(it);
      if (!it) return toast("Sync first: the phone doesn't know this video yet.");
      const go = await askKeep("Get it on the phone?", `Videos play from the phone once they're downloaded${it.file_size ? " (" + fmtSize(it.file_size) + ")" : ""}. They leave the phone when your computer removes them.`, [...(canStream(it) ? [["▶ Stream", "stream", "primary"]] : []), ["⬇ Get it", true, canStream(it) ? "" : "primary"], ["Not now", false]]);
      if (go === "stream") return streamIt(it);
      if (go) { await getFile(it); render($("#view")); }
    }
  });
  document.addEventListener("submit", (e) => {
    if (e.target.id !== "bcAdd") return;
    e.preventDefault();
    const u = e.target.url.value.trim();
    if (u) look(u);
  });
  // after a sync (at most every ten minutes): what's new, for the Newsstand's dot
  setTimeout(() => { own(); if (!B.data) try { const k = localStorage.getItem(KEPT); if (k) { B.data = JSON.parse(k); keptText = k; mark(); } } catch (e) {} }, 0);
  /* for the Browser's Finished: the story a page is, and its ✓ here */
  const each = (fn) => { for (const s of B.data?.sources || []) for (const t of s.things) if (!t.item_id && fn(t)) return t; return null; };
  const byLink = (n) => { const t = each((x) => x.link && Stories.norm(x.link) === n); return t ? storyOf(t) : null; };
  const setDone = (key, on) => { const t = each((x) => x.key === key); if (t) { t.done = on; keptText = ""; } };
  return { render, byLink, setDone, forget() { B.data = null; seen = null; } };
})();
window.BroadcastTab = BroadcastTab;
