/* Stories and the Browser (asked 2026-12-28). A story its site won't let Babel have in full opens on its own page straight away, and the
   Browser's bottom bar has "Finished": it writes the page you're on into Journal, Read, the same as the ✓ on a story (which then gets its ✓ too).
   Any web page will do; one that came from the Gazette or the Broadcast Desk is known by its address, also after the site sent it on to another.
   Phone only: on the iPhone pages open in Safari, so there the reader and its ✓ stay as they were. */
window.Stories = (() => {
  const KEEP = "story-links", JR = "bc-journal.json";
  let known = [], pend = null, from = null, busy = false;
  try { known = JSON.parse(localStorage.getItem(KEEP)) || []; } catch (e) {}
  /* an address without what doesn't change the page: http(s), www, the last slash, #part and the "where you came from" tags */
  function norm(u) {
    try {
      const x = new URL(u), q = [...x.searchParams].filter(([k]) => !/^(utm_\w+|fbclid|gclid|mc_[ce]id|cmpid)$/i.test(k)).sort((a, b) => (a[0] < b[0] ? -1 : 1));
      return x.hostname.toLowerCase().replace(/^www\./, "") + x.pathname.replace(/\/+$/, "") + (q.length ? "?" + new URLSearchParams(q) : "");
    } catch (e) { return String(u || ""); }
  }
  const slim = (s) => ({ title: s.title || "", link: s.link || "", source: s.source || "", date: s.date || null, key: s.key || "" });
  function learn(s, ...urls) {
    let ch = false;
    for (const u of [s.link, ...urls]) { const n = u && norm(u); if (!n) continue; if (known.some((k) => k.u === n && k.s.link === s.link)) continue; known = known.filter((k) => k.u !== n); known.push({ u: n, s: slim(s) }); ch = true; }
    if (ch) { known = known.slice(-120); try { localStorage.setItem(KEEP, JSON.stringify(known)); } catch (e) {} }
  }
  const of = (u) => { const n = norm(u); return (known.find((k) => k.u === n) || {}).s || (window.BroadcastTab && BroadcastTab.byLink(n)) || null; };
  const list = () => load(JR, null) || [];
  function entry(u) { const n = norm(u), s = of(u); return list().find((a) => norm(a.link) === n || (s && (a.link === s.link || (s.key && a.key === s.key)))) || null; }

  /* ---- opening one: where you were is kept, so Back from its page goes there */
  const REDIR = /(^|\.)(news\.google\.com|feedproxy\.google\.com|feeds\.feedburner\.com)$/;
  function go(url, story) {
    if (WEB) return A.openBrowser(url);
    if (story) learn(story, url);
    const s = story || of(url), P = BrowserTab.now();
    pend = s ? { s, opened: P.opened || 0 } : null;
    from = S.tab === "browser" ? null : { tab: S.tab, y: $("#view").scrollTop, opened: P.opened || 0, id: 0 };
    A.openBrowser(url);
  }
  /* what the Browser says of its page: the address a story ended up at is remembered as that story's */
  function settled(P) {
    if (from && !from.id && (P.opened || 0) !== from.opened) from.id = P.cur;
    if (!pend || (P.opened || 0) === pend.opened || P.busy || !/^https?:/.test(P.url || "")) return;
    learn(pend.s, P.url);
    let h = ""; try { h = new URL(P.url).hostname; } catch (e) {}
    if (!REDIR.test(h)) pend = null;
  }
  /* Back with nothing before it on the page: to where you opened it. A finished one doesn't stay behind as an open page. */
  function back(P) {
    if (!from || !from.id || from.id !== P.cur) return false;
    const f = from, done = !!entry(P.url); from = null;
    if (done) A.browserDo(JSON.stringify({ do: "close", id: P.cur }));
    setTab(f.tab);
    const to = () => { if (S.tab === f.tab) $("#view").scrollTop = f.y; };
    to(); requestAnimationFrame(to); setTimeout(to, 250);
    return true;
  }

  /* ---- finished, or not after all */
  const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch (e) { return ""; } };
  function titleOf(P) {        // "A headline | The Site" → "A headline"
    const t = (P.title || "").trim(), m = t.match(/^(.{12,}?)\s+[|–—-]\s+([^|–—]{2,40})$/), flat = (x) => x.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (m) { const a = flat(m[2]), b = flat(host(P.url).split(".").slice(0, -1).join("")), c = flat(host(P.url)); if (a && (b.includes(a) || a.includes(b) || c === a)) return m[1]; }
    return t || host(P.url);
  }
  const can = (P) => /^https?:/.test(P.url || "") && !/^https?:\/\/babel\.invalid/.test(P.url) && !P.watch;
  async function toggle(P) {
    if (busy || !can(P)) return;
    busy = true;
    const was = entry(P.url), s = of(P.url), url = P.url, title = titleOf(P);
    try {
      let e = null;
      if (was) {
        if (String(was.key).startsWith("g:")) await api("POST", "/sync/news/finished", { title: was.title, link: was.link, on: false });
        else try { await api("POST", "/sync/broadcast/thing", { key: was.key, do: "undone" }); } catch (err) { if (err.offline) throw err; await api("POST", "/sync/broadcast/journal/remove", { key: was.key }); }      // (it has left the Desk since)
      } else {
        if (s && s.key) try { await api("POST", "/sync/broadcast/thing", { key: s.key, do: "done" }); e = { key: s.key, title: s.title, link: s.link, source: s.source, date: s.date }; } catch (err) { if (err.offline) throw err; }
        if (!e) { const f = s || { title, link: url, source: host(url), date: null }; await api("POST", "/sync/news/finished", { title: f.title || title, link: f.link, source: f.source, date: f.date || null, on: true }); e = { key: "g:" + f.link, title: f.title || title, link: f.link, source: f.source, date: f.date || null }; }
      }
      const k = (was || e).key, l = list().filter((a) => a.key !== k);
      if (e) l.unshift({ ...e, at: Date.now() / 1000 });
      store(JR, l);
      if (window.BroadcastTab) BroadcastTab.setDone(k, !!e);
      if (window.NewsTab) NewsTab.refin();
      toast(e ? "Finished: it's in your Journal, under Read" : "Not finished: taken out of your Journal");
    } catch (err) { toast(err.offline ? "Can't reach your computer, so it isn't marked. Try again in a moment." : err.message); }
    busy = false;
  }
  /* is this answer less than the story? (the site's own summary, or only a few lines) */
  const thin = (a) => !WEB && !!A.browserShow && (a.summary || (a.blocks || []).reduce((n, b) => n + b.x.length, 0) < 900);
  /* does the site let this phone in from here? (phys.org turns the whole home connection away: there the summary is better than an error page.)
     One small knock; no answer in four seconds counts as yes, the page can say it itself */
  async function reach(u) {
    if (!/^https:/.test(u || "")) return true;
    const c = new AbortController(); let slow = false; const t = setTimeout(() => { slow = true; c.abort(); }, 4000);
    try { await fetch(u, { method: "HEAD", mode: "no-cors", cache: "no-store", credentials: "omit", signal: c.signal }); return true; } catch (e) { return slow; } finally { clearTimeout(t); }
  }
  const shutOut = (u) => `${esc(host(u))} isn't letting this internet connection in right now, so this is only its summary. On mobile data the story should open by itself.`;
  return { reach, shutOut, norm, learn, of, entry, go, settled, back, toggle, can, thin, forget() { from = pend = null; }, reading: null };
})();
