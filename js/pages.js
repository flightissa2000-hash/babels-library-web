/* 27 Dec 2026: an item's page (poster on top) and a show's season (a list). app.js's openSheet draws the page with the
   pieces here. Ticking an episode ticks the ones before it in its season too: you got that far, here or somewhere else. */
window.Pages = (() => {
  const svg = (d, fill) => `<svg aria-hidden="true" viewBox="0 0 24 24" ${fill ? 'class="f"' : ""}>${d}</svg>`;
  const I = { play: svg('<path d="M6 4l15 8-15 8z"/>', 1), check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'), get: svg('<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>'),
    down: svg('<path d="M6 9l6 6 6-6"/>'), next: svg('<path d="M9 6l6 6-6 6"/>'), pen: svg('<path d="M4 20l1-5L16 4l4 4L9 19z"/>') };
  const sheet = () => $("#sheet"), num = (x) => x.season ?? 1, seen = (x) => !!x.watched || pct(x) >= 98;
  const seasonName = (n) => (n === 0 ? "Specials" : `Season ${n}`);

  /* ---------------- a show's episodes */
  const showOf = (key) => Object.values(S.items).filter((x) => x.kind === "tv" && x.has_file && !isCopy(x) && seriesKey(x.series) === key).sort(seriesOrder);
  const seasonOf = (it) => { const k = seriesKey(it.series); return k ? showOf(k).filter((x) => num(x) === num(it)) : [it]; };
  // (the same episode twice, 1080p and 720p, is one row: the one on the phone, if one is)
  function once(list) {
    const m = new Map();
    for (const x of list) { const k = x.episode ?? "i" + x.id, h = m.get(k); if (!h || (!hereAny(h) && hereAny(x))) m.set(k, x); }
    return [...m.values()];
  }
  // its own name, without the show's in front; "Episode 6" when that's all it has
  function epName(it) {
    const n = it.episode != null ? `Episode ${it.episode}` : "", t = String(it.title || "").trim();
    const own = t.replace(/^.*?\s[-–:]\s(?=(episode|ep\.?|s\d+\s*e)\s*\d+\b)/i, "");
    return !own || /^(episode|ep\.?|e|s\d+\s*e)\s*\d+$/i.test(own) ? n || own || "Untitled" : own;
  }
  const plain = (it) => epName(it) === `Episode ${it.episode}`;

  /* ---------------- ticking. On: this one and every earlier one of its season; off: only this one. Gives back {n, undo} */
  function tick(it, on) {
    const all = seasonOf(it), row = Prof.isMain() ? Journal.rowOf(it) : null, st0 = row && { status: row.status || "", finished: row.finished || null };
    const same = (x) => x.id === it.id || (it.episode != null && x.episode === it.episode);
    const l = all.filter((x) => same(x) || (on && it.episode != null && x.episode != null && x.episode < it.episode)).filter((x) => (on ? !x.watched : x.watched || pct(x) > 0));
    const was = l.map((x) => [x.id, { progress: x.progress || 0, watched: x.watched ? 1 : 0, watched_at: x.watched_at || null }]);
    for (const x of l) change(x.id, on ? { watched: 1, watched_at: now(), progress: 1 } : { watched: 0, watched_at: null, progress: 0 });
    // (the whole season seen: the computer finishes it in the journal; shown here at once)
    const whole = on && l.length && all.every(seen);
    if (whole && row && !row.finished) Object.assign(row, { status: "finished", finished: new Date().toLocaleDateString("en-CA") });
    return { n: l.length, undo() {
      for (const [id, f] of was) change(id, f);
      const r = whole && Prof.isMain() && Journal.rowOf(it);
      if (r && Journal.statusOf(r) === "finished" && !(st0 && (st0.finished || st0.status === "finished"))) Journal.setFields(r, st0 || { status: "", finished: null });
    } };
  }
  function tickTold(it, on) {
    const r = tick(it, on), first = on && r.n > 1;
    toast(!on ? `Episode ${it.episode ?? ""} isn't watched any more`.replace("  ", " ") : first ? `Watched up to episode ${it.episode}` : `${it.episode != null ? "Episode " + it.episode : "It"} is watched`, () => { r.undo(); redraw(); });
    redraw();
  }

  /* ---------------- where you are with it (for a show: with the season) */
  const NAMES = (it) => ({ next: "Up next", reading: isVideo(it) ? "Watching" : "Reading", finished: "Finished", hold: "On hold", dropped: "Dropped" });
  function state(it) {
    const row = Journal.rowOf(it), s = row ? Journal.statusOf(row) : "";
    if (it.kind !== "tv") return stNow(it, row);
    const eps = seasonOf(it), some = eps.some((x) => pct(x) > 1);
    return s && !(s === "next" && some) ? s : eps.every(seen) ? "finished" : some ? "reading" : s;
  }
  const stateName = (it) => NAMES(it)[state(it)] || "Not started";
  function setState(it, k) {
    const off = state(it) === k, tv = it.kind === "tv", row0 = Journal.rowOf(it), was = { status: row0?.status || "", finished: row0?.finished || null };
    let undo;
    if (!tv) undo = markStatus(it, k, off);
    else {
      const last = seasonOf(it).filter((x) => x.episode != null).pop(), t = k === "finished" && !off && last ? tick(last, true) : null;
      Journal.setFields(Journal.forItem(it), { status: off ? "" : k, ...(k === "finished" ? { finished: off ? null : was.finished || new Date().toLocaleDateString("en-CA") } : {}) });
      undo = () => { t?.undo(); Journal.setFields(Journal.forItem(it), was); };
    }
    toast(off ? "Status taken off" : `${tv ? seasonName(num(it)) + ": " : ""}${NAMES(it)[k]}`, () => { undo(); redraw(); });
    redraw();
  }
  function pick(title, opts, cur, fn) {
    const w = handyCard("pg-pick", `<h3>${esc(title)}</h3><div class="im-list" role="radiogroup">${opts.map(([v, l]) => `<button class="btn ${v === cur ? "primary" : ""}" role="radio" aria-checked="${v === cur}" data-v="${v}">${esc(l)}</button>`).join("")}</div>`);
    w.addEventListener("click", (e) => { const b = e.target.closest("[data-v]"); if (b) { w.close(); fn(b.dataset.v); } });
  }
  const askState = (it) => pick(it.kind === "tv" ? `${seasonName(num(it))} is` : "Where you are with it", Object.entries(NAMES(it)), state(it), (v) => setState(it, v));

  /* ---------------- pieces of the item's page */
  const row = (attr, label, val, ic = I.down) => `<button class="ip-row" ${attr}><span>${label}</span><b>${esc(val)}${ic}</b></button>`;
  function seenBtn(it) {
    if (it.kind === "music" || (!it.has_file && it.kind === "tv")) return "";
    const on = isVideo(it) ? seen(it) : pct(it) >= 98, w = isVideo(it) ? "Watched" : "Finished";
    return `<button class="ip-seen ${on ? "on" : ""}" data-pg-seen="${it.id}" aria-pressed="${on}" aria-label="${w}">${I.check}</button>`;
  }
  function strip(it) {
    const l = once(seasonOf(it)); if (it.kind !== "tv" || l.length < 2) return "";
    return `<div class="ip-strip" role="group" aria-label="Episodes">${l.map((x) => `<button data-pg-ep="${x.id}" class="${x.id === it.id || (it.episode != null && x.episode === it.episode) ? "cur" : ""} ${seen(x) ? "seen" : hereAny(x) ? "here" : ""}" aria-label="${esc(`Episode ${x.episode ?? ""}${seen(x) ? ", watched" : hereAny(x) ? ", on this phone" : ""}`)}">${x.episode ?? "?"}</button>`).join("")}</div>`;
  }
  const rows = (it) => it.kind === "music" ? "" : `<div class="ip-rows">${Prof.isMain() ? row(`data-pg-state="${it.id}"`, it.kind === "tv" ? "This season" : "Status", stateName(it)) : ""}${window.Keep ? Keep.html(it) : ""}${row(`data-journal="${it.id}"`, "Write about it", "", I.pen)}</div>`;

  /* ---------------- a season */
  const at = { key: "", season: null };
  const onSeason = () => !sheet().hidden && !!sheet().querySelector(":scope > .sea");
  function nextOf(l) {                      // the one you're in the middle of, else the first after the last one you've seen
    const going = l.filter((x) => !seen(x) && pct(x) > 1).sort((a, b) => (b.opened_at || 0) - (a.opened_at || 0))[0];
    return going || l.slice(l.reduce((n, x, i) => (seen(x) ? i + 1 : n), 0)).find((x) => !seen(x)) || l.find((x) => !seen(x));
  }
  const coming = (x) => S.downloads[x.id] || Later.q()[x.id];
  function epRow(x) {
    const w = seen(x), here = hereAny(x), p = pct(x), where = coming(x) ? (S.downloads[x.id] ? "Coming to this phone" : Later.say(x.id)) : w ? "Watched" : `${here ? "On this phone" : "On the computer"}${p > 1 ? ` · ${p}%` : ""}`, name = plain(x) ? "" : epName(x);
    const act = w ? `<i class="se-b"></i>` : here ? `<button class="se-b go" data-open="${x.id}" aria-label="Watch episode ${x.episode ?? ""}">${I.play}</button>`
      : coming(x) ? `<i class="se-b wait" aria-hidden="true">⏳</i>` : canStream(x) ? `<button class="se-b go" data-stream="${x.id}" aria-label="Stream episode ${x.episode ?? ""}">${I.play}</button>`
      : `<button class="se-b" data-pg-get="${x.id}" aria-label="Get episode ${x.episode ?? ""} from the computer">${I.get}</button>`;
    return `<div class="se-row ${w ? "seen" : ""}" data-se="${x.id}"><button class="se-main" data-pg-ep="${x.id}"><b>${x.episode ?? "–"}</b><span>${name ? `<strong>${esc(name)}</strong><small>${esc(where)}</small>` : esc(where)}</span></button>
      <button class="se-b tick ${w ? "on" : ""}" data-pg-seen="${x.id}" aria-pressed="${w}" aria-label="Episode ${x.episode ?? ""} watched">${I.check}</button>${act}</div>`;
  }
  function paint() {
    const all = showOf(at.key); if (!all.length) return closeSheet();
    const ns = [...new Set(all.map(num))]; if (!ns.includes(at.season)) at.season = ns[0];
    const raw = all.filter((x) => num(x) === at.season), l = once(raw), n = nextOf(l), first = l[0], sh = sheet();
    const more = n ? l.slice(l.indexOf(n)).filter((x) => !seen(x) && !hereAny(x) && !coming(x)).slice(0, 3) : [], go = n && (hereAny(n) || canStream(n));
    S.sheetId = null;
    sh.innerHTML = `<div class="sea"><div class="sheet-bar it-bar"><button class="back" data-pg-back aria-label="Back">‹</button><h2></h2></div>
      <header class="se-head">${cover(first, false)}<div><h1>${esc(first.series)}</h1>${Prof.isMain() ? `<button data-pg-state="${first.id}">${seasonName(at.season)} · ${esc(stateName(first))}${I.down}</button>` : `<p>${seasonName(at.season)}</p>`}</div></header>
      ${ns.length > 1 ? `<div class="chips se-ns">${ns.map((s) => `<button data-pg-season="${s}" class="${s === at.season ? "on" : ""}" aria-pressed="${s === at.season}">${seasonName(s)}${all.filter((x) => num(x) === s).every(seen) ? " ✓" : ""}</button>`).join("")}</div>` : ""}
      <div class="se-list">${l.map(epRow).join("")}</div>
      <div class="ip-rows">${window.Keep ? Keep.html(first) : ""}</div></div>
      ${n ? `<footer class="se-foot">${go ? `<button class="btn primary" ${hereAny(n) ? "data-open" : "data-stream"}="${n.id}">${I.play}Episode ${n.episode ?? ""}</button>` : coming(n) ? "" : `<button class="btn primary" data-pg-get="${n.id}">${I.get}Episode ${n.episode ?? ""}</button>`}
        ${more.length > (go ? 0 : 1) ? `<button class="btn" data-pg-more="${more.map((x) => x.id).join(",")}">${I.get}Next ${more.length}</button>` : ""}</footer>` : ""}`;
    sh.hidden = false;
    return n;
  }
  function open(key, season, y) {
    const all = showOf(key); if (!all.length) return false;
    const last = all.reduce((a, b) => ((b.opened_at || 0) > (a.opened_at || 0) ? b : a));
    Object.assign(at, { key, season: season ?? num(last.opened_at && !all.filter((x) => num(x) === num(last)).every(seen) ? last : all.find((x) => !seen(x)) || last) });
    const n = paint(), sh = sheet();
    sh.scrollTop = y || 0;
    if (y == null && n) { const r = sh.querySelector(`[data-se="${n.id}"]`); if (r && r.offsetTop > sh.clientHeight * .6) sh.scrollTop = r.offsetTop - sh.clientHeight * .4; }
    return true;
  }
  // the page that's open, drawn again where it was
  function redraw() {
    if (sheet().hidden) return render();
    if (onSeason()) { const y = sheet().scrollTop; paint(); sheet().scrollTop = y; } else if (S.sheetId != null && sheet().querySelector(":scope > .ip")) openSheet(S.sheetId); else render();
  }

  /* ---------------- back: from an episode to its season (or the other way), then out */
  let from = null;
  const here = () => (onSeason() ? { season: at.season, key: at.key, y: sheet().scrollTop } : S.sheetId != null ? { id: S.sheetId } : null);
  function restore(p) { if (p.id != null) { if (!S.items[p.id]) return false; openSheet(p.id); return true; } return open(p.key, p.season, p.y); }
  function back() {
    if (sheet().hidden || !(onSeason() || sheet().querySelector(":scope > .ip")) || !from) return false;
    const p = from; from = null; return restore(p);
  }
  document.addEventListener("click", (e) => {
    const t = e.target.closest?.("[data-pg-back],[data-pg-seen],[data-pg-ep],[data-pg-state],[data-pg-get],[data-pg-more],[data-pg-season],[data-pg-show],[data-keep-ask]"); if (!t) return;
    const d = t.dataset, it = S.items[d.pgSeen || d.pgEp || d.pgState || d.pgGet || d.pgShow];
    if ("pgBack" in d) { if (!back()) closeSheet(); return; }
    if (d.pgSeason) { at.season = Number(d.pgSeason); return void open(at.key, at.season); }
    if (d.pgMore) { t.disabled = true; return void getFiles(d.pgMore.split(",").map((i) => S.items[i]).filter(Boolean)).then(redraw); }
    if (d.keepAsk) return pick("Keep the next ones here", [[0, "Off"], [1, "The next one"], [3, "The next 3"], [5, "The next 5"]], (S.keep || {})[d.keepAsk] || 0, (v) => Keep.set(d.keepAsk, Number(v)));
    if (!it) return;
    if (d.pgSeen) {
      const on = t.getAttribute("aria-pressed") !== "true";
      if (it.kind === "tv") return tickTold(it, on);
      let undo;
      if (Prof.isMain()) undo = markStatus(it, "finished", !on);
      else { const was = { progress: it.progress || 0, ...(isVideo(it) ? { watched: it.watched ? 1 : 0, watched_at: it.watched_at || null } : {}) }; change(it.id, isVideo(it) ? { watched: on ? 1 : 0, watched_at: on ? now() : null, progress: on ? 1 : 0 } : { progress: on ? 1 : 0 }); undo = () => change(it.id, was); }
      toast(on ? (isVideo(it) ? "Watched" : "Finished") : "Not finished any more", () => { undo(); redraw(); });
      return redraw();
    }
    if (d.pgState) return askState(it);
    if (d.pgGet) { t.disabled = true; return void getFile(it).then(redraw); }
    if (d.pgShow) { const p = from; from = p && p.key ? null : here(); return void (p && p.key === seriesKey(it.series) && p.season === num(it) ? restore(p) : open(seriesKey(it.series), num(it))); }
    if (d.pgEp) { if (onSeason()) from = here(); return openSheet(it.id); }
  });
  return { I, epName, plain, seasonName, tick, state, stateName, seenBtn, strip, rows, open, redraw, onSeason, back, here, restore, seasonOf, nextOf, forget: () => { from = null; } };
})();
