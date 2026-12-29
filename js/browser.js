/* 28 Dec 2026: the Browser tab (the user's pick, B): your open pages as cards, with a search on top and History and your bookmarks
   along the bottom. On a page the address is on top and four named buttons are below; the page itself is the phone's own
   (BrowserPanel, shown in .bp-hole; Pages.java keeps the pages). On the iPhone pages open in Safari, so there are no cards. */
window.BrowserTab = (() => {
  const many = !!(A && !WEB && A.browserPages);
  const Z = { at: "start", ask: false, hist: false, menu: false, edit: false, sel: 0, opened: 0, asked: false };
  let P = { pages: [] };
  const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const I = { find: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', left: '<path d="M15 5l-7 7 7 7"/>', right: '<path d="M9 5l7 7-7 7"/>', again: '<path d="M20 12a8 8 0 1 1-2.500-5.800M20 4v5h-5"/>',
    star: '<path d="M12 4l2.500 5.200 5.500.800-4 4 1 5.700-5-2.700-5 2.700 1-5.700-4-4 5.500-.800z"/>', lib: '<path d="M5 4h5v16H5zM10 4h4v16h-4zM15 5l4-1 3 15-4 1z"/>', two: '<rect x="4" y="4" width="16" height="7" rx="1.500"/><rect x="4" y="13" width="16" height="7" rx="1.500"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l8-8M16 7l3 3"/>', wiki: '<path d="M3 6l5 13 4-9 4 9 5-13"/>', clock: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7v5l3 2"/>', more: '<circle cx="5" cy="12" r="1.500"/><circle cx="12" cy="12" r="1.500"/><circle cx="19" cy="12" r="1.500"/>' };
  const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch (e) { return ""; } };
  const letter = (u, t) => esc((host(u) || t || "?")[0].toUpperCase());
  const tint = (u) => { let h = 0; for (const c of host(u)) h = (h * 31 + c.charCodeAt(0)) % 360; return `hsl(${h} 38% 30%)`; };
  const pics = new Map();
  const pic = (p) => { if (!p.pic || !A.browserPic) return ""; const o = pics.get(p.id); if (o && o.at === p.pic) return o.src; const src = A.browserPic(p.id) || ""; if (src) pics.set(p.id, { at: p.pic, src }); return src; };
  const marks = () => { try { return JSON.parse(A ? A.bookmarks() : "[]"); } catch (e) { return []; } };
  const act = (o) => A.browserDo(JSON.stringify(o));
  function read() {
    if (many) try { P = JSON.parse(A.browserPages()); } catch (e) {}
    if ((P.opened || 0) !== Z.opened) opened();
    Z.opened = P.opened || 0;
  }
  function opened() { Object.assign(Z, { at: "page", ask: false, hist: false, menu: false, edit: false, sel: 0 }); }       // (a page was asked for, here or anywhere in the app)
  const onPage = () => Z.at === "page" && !Z.ask && !Z.hist && (P.watch || P.pages.length > 0);

  /* ---------------- the screens */
  const face = (p) => { const s = pic(p); return s ? `<img src="${s}" alt="">` : `<i style="background:${tint(p.url)}">${letter(p.url, p.title)}</i>`; };
  const name = (p) => esc(p.title || host(p.url) || "New page");
  const mark = (b) => `<button class="bp-mk" data-go-url="${esc(b.url)}"><i style="background:${tint(b.url)}">${letter(b.url, b.title)}</i><span>${esc(b.title || b.site || host(b.url))}</span>${Z.edit ? `<em data-unpin="${esc(b.url)}" role="button" aria-label="Remove the bookmark ${esc(b.title || "")}">${svg(I.x)}</em>` : ""}</button>`;
  function start() {
    const l = [...P.pages].sort((a, b) => b.at - a.at), one = l.find((p) => p.id === Z.sel) || l[0], bm = marks();
    const hist = `<button class="bp-mk" data-bp="hist"><i class="pl">${svg(I.clock)}</i><span>History</span></button>`, edit = bm.length ? `<button class="bp-mk" data-bp="edit" aria-pressed="${Z.edit}"><i class="pl">${svg(Z.edit ? '<path d="M5 12l5 5 9-10"/>' : I.x)}</i><span>${Z.edit ? "Done" : "Remove"}</span></button>` : "";
    return `<div class="bp bp-start"><button class="bp-addr" data-bp="ask">${svg(I.find)}<span>Search, or type an address</span></button>
      ${one ? `<section class="bp-one"><button class="bp-big" data-bp-open="${one.id}">${face(one)}<span><b>${name(one)}</b><small>${esc(host(one.url))}</small></span></button><button class="bp-x" data-bp-close="${one.id}" aria-label="Close ${name(one)}">${svg(I.x)}</button></section>
        ${l.length > 1 ? `<div class="bp-strip" data-keep="bp-strip">${l.map((p) => `<button data-bp-sel="${p.id}" aria-pressed="${p === one}" class="${p === one ? "on" : ""}">${face(p)}<span>${name(p)}</span></button>`).join("")}</div>` : ""}`
      : `<div class="bp-none"><p>${bm.length ? "" : many ? "Pages you open are kept here as cards until you close them. A bookmark made on a page, here or on your computer, shows up here too." : "Pages open in Safari. Your bookmarks from the computer show up here."}</p></div>`}
      <div class="bp-marks${one ? "" : " all"}" data-keep="bp-marks">${hist}${bm.map(mark).join("")}${edit}</div></div>`;
  }
  const row = (k, ic, t) => `<button class="bp-row" data-bp="${k}">${svg(I[ic])}<span>${t}</span></button>`;
  function page() {
    if (P.watch) return `<div class="bw-hole" id="bwHole"></div>`;
    return `<div class="bp bp-page"><div class="bp-top"><button class="bp-addr" data-bp="ask">${svg(I.find)}<span id="bpUrl"></span></button><button class="bp-ic" data-bp="again" id="bpAgain"></button></div>
      <div class="bp-hole"></div>
      ${Z.menu ? `<div class="bp-menu">${row("star", "star", P.star ? "Take the bookmark off" : "Bookmark it")}${row("split", "two", P.split ? "One page again" : "Second page")}${row("wiki", "wiki", "Look it up on Wikipedia")}${P.logins ? row("fill", "key", "Fill in my password") : ""}${P.fwd ? row("fwd", "right", "Forward") : ""}${row("hist", "clock", "History")}</div>` : ""}
      <nav class="bp-bar"><button data-bp="back">${svg(I.left)}Back</button><button data-bp="keep">${svg(I.lib)}Keep</button><button data-bp="done" id="bpDone"></button><button data-bp="pages"><i id="bpN"></i>Pages</button><button data-bp="menu" aria-expanded="${Z.menu}">${svg(I.more)}More</button></nav></div>`;
  }
  function paint() {        // what the page says of itself, without drawing the screen again
    const u = $("#bpUrl"); if (!u) return;
    u.textContent = /^https?:\/\/babel\.invalid/.test(P.url || "") ? "Pick a page, or type one here" : host(P.url || "") || "New page"; $("#bpN").textContent = P.pages.length;
    const d = $("#bpDone"), on = !!Stories.entry(P.url || ""); if (d.dataset.on !== String(on)) { d.dataset.on = on; d.setAttribute("aria-pressed", on); d.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8 12.400l2.800 2.800L16 9.600"/></svg>${on ? "Finished" : "Finished?"}`; }
    d.disabled = !Stories.can(P);
    const b = $("#bpAgain"); if (b.dataset.busy !== String(!!P.busy)) { b.dataset.busy = !!P.busy; b.innerHTML = svg(P.busy ? I.x : I.again); b.setAttribute("aria-label", P.busy ? "Stop loading" : "Load it again"); }
  }
  function found(q) {
    const w = q.toLowerCase().split(/\s+/).filter(Boolean), seen = new Set(), l = [];
    for (const x of [...P.pages.map((p) => ({ ...p, open: 1 })), ...marks(), ...history().reverse()]) {
      if (l.length > 24) break;
      if (!x.url || seen.has(x.url) || !w.every((y) => (x.url + " " + (x.title || "")).toLowerCase().includes(y))) continue;
      seen.add(x.url); l.push(x);
    }
    return l.map((x) => `<button class="bp-hit" data-bp-url="${esc(x.url)}"><b>${esc(x.title || x.url)}</b><small>${x.open ? "Open now, " : ""}${esc(host(x.url))}</small></button>`).join("");
  }
  const ask = () => `<div class="bp bp-ask"><form class="bp-top" id="bpForm"><input id="bpQ" type="search" enterkeyhint="go" placeholder="Search, or type an address" aria-label="Search, or type an address" autocomplete="off" autocapitalize="off" spellcheck="false"><button class="bp-ic" type="button" data-bp="noask" aria-label="Close the search">${svg(I.x)}</button></form>
      <div class="bp-two"><button class="btn primary" form="bpForm">Search the web</button><button class="btn" data-bp="askwiki">Wikipedia</button></div><div class="bp-found">${found("")}</div></div>`;
  function hist() {
    const h = history().reverse(), words = S.bq.toLowerCase().split(/\s+/).filter(Boolean), list = h.filter((x) => words.every((w) => (x.url + " " + (x.title || "")).toLowerCase().includes(w)));
    let html = "", cur = "";
    for (const x of list.slice(0, S.limit)) {
      const d = new Date(x.t * 1000).toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" });
      if (d !== cur) { html += `<h3 class="bp-day">${esc(d)}</h3>`; cur = d; }
      html += `<div class="bp-h"><button class="bp-hit" data-bp-url="${esc(x.url)}"><b>${esc(x.title || x.url)}</b><small>${esc(host(x.url))}, ${new Date(x.t * 1000).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</small></button><button class="bp-ic" data-hdel="${esc(x.url)}" data-ht="${x.t}" aria-label="Take out of History">${svg(I.x)}</button></div>`;
    }
    return `<div class="bp-hist"><div class="bp-top"><button class="bp-ic" data-bp="nohist" aria-label="Back">${svg(I.left)}</button><h2>History</h2><button class="btn" data-bp="clear" aria-expanded="${!!Z.clear}">Clear</button></div>
      ${Z.clear ? `<div class="chips"><button data-bclear="hour">Last hour</button><button data-bclear="today">Today</button><button data-bclear="all">Everything</button>${WEB ? "" : `<button data-bclear="sites" class="${S.bSites ? "on" : ""}">One website</button><button data-bclear="cookies">Cookies and site data</button>`}</div>` : ""}
      <input id="bq" type="search" placeholder="${S.bSites ? "Find a website" : "Find a page"}" aria-label="Search history" value="${esc(S.bq)}">
      ${S.bSites ? sitesHtml(h) : html || `<p class="empty">${S.bq ? "Nothing matches." : "Pages you visit show up here."}</p>`}${!S.bSites && list.length > S.limit ? `<button class="btn more" id="more">Show more</button>` : ""}</div>`;
  }
  function render(v) {
    read();
    if (Z.at === "page" && !P.watch && !P.pages.length) Z.at = "start";
    if (!Z.asked && S.conn.token) {         // (the computer's bookmarks are the real ones: fetched once)
      Z.asked = true;
      api("GET", "/sync/bookmarks").then((d) => { A.setBookmarks(JSON.stringify(d.items || [])); if (S.tab === "browser" && Z.at === "start" && !Z.ask) window.render(); }).catch(() => { Z.asked = false; });
    }
    if (Z.ask && v.querySelector(".bp-ask")) return;             // (you're typing)
    const html = Z.ask ? ask() : Z.hist ? hist() : onPage() ? page() : start();
    if (Z.ask || Z.hist) v.innerHTML = html; else keepPaint(v, html);
    if (onPage() && window.NewsTab) NewsTab.syncFin(paint);
    paint(); requestAnimationFrame(placeBrowser);
  }
  /* where the phone's page goes: the room between the address and the buttons (a film from the computer has it all) */
  function rect() {
    const h = document.querySelector(".bp-hole"), all = browserRect();
    if (P.watch || !h) return all;
    const r = h.getBoundingClientRect();
    return { ...all, x: Math.round(r.left), y: Math.round(r.top), w: Math.round(Math.min(r.width, all.w - r.left)), h: Math.round(r.height), cut: 0 };
  }
  const go = (q) => { q = q.trim(); if (!q) return; document.activeElement?.blur(); const here = Z.at === "page" && P.pages.length && !P.watch; Z.ask = Z.hist = Z.menu = false; if (here) { act({ do: "go", url: q }); window.render(); } else A.openBrowser(q); if (WEB) window.render(); };
  function askFor() { Z.ask = true; Z.menu = false; window.render(); const i = $("#bpQ"); if (i) i.focus(); }

  window.Native.pages = (s) => {
    const was = JSON.stringify([P.pages.map((p) => [p.id, p.pic, p.title]), P.cur, P.watch]), menu = JSON.stringify([P.star, P.split, P.logins, P.fwd]);
    try { P = JSON.parse(s); } catch (e) { return; }
    Stories.settled(P);
    const nu = (P.opened || 0) !== Z.opened; if (nu) opened(); Z.opened = P.opened || 0;
    if (S.tab !== "browser" || Reader.open) return;
    const now = JSON.stringify([P.pages.map((p) => [p.id, p.pic, p.title]), P.cur, P.watch]);
    if (nu || (Z.at === "start" && !Z.ask && !Z.hist && was !== now) || (Z.menu && menu !== JSON.stringify([P.star, P.split, P.logins, P.fwd]))) return window.render();
    paint();
  };
  const back0 = window.Native.onBack;
  window.Native.onBack = () => {
    if (S.tab !== "browser" || Reader.open || !$("#sheet").hidden || document.querySelector(".keep-ask")) return back0 ? back0() : false;
    if (streamIt.from) { Z.at = "start"; return back0(); }
    for (const k of ["ask", "menu", "hist", "edit"]) if (Z[k]) { Z[k] = false; if (k === "hist") { S.bq = ""; S.bSites = false; } window.render(); return true; }
    if (Z.at === "page" && Stories.back(P)) { Z.at = "start"; return true; }
    if (Z.at === "page") { Z.at = "start"; window.render(); return true; }
    return back0 ? back0() : false;
  };
  document.addEventListener("submit", (e) => { if (e.target.id !== "bpForm") return; e.preventDefault(); go($("#bpQ").value); });
  document.addEventListener("input", (e) => { if (e.target.id === "bpQ") document.querySelector(".bp-found").innerHTML = found(e.target.value); });
  document.addEventListener("click", (e) => {
    const t = e.target; if (S.tab !== "browser" || !t.closest) return;
    const u = t.closest("[data-bp-url]"); if (u) return go(u.dataset.bpUrl);
    const o = t.closest("[data-bp-open]"); if (o) { Z.at = "page"; act({ do: "show", id: +o.dataset.bpOpen }); return window.render(); }
    const x = t.closest("[data-bp-close]"); if (x) { pics.delete(+x.dataset.bpClose); Z.sel = 0; return act({ do: "close", id: +x.dataset.bpClose }); }
    const s = t.closest("[data-bp-sel]"); if (s) { Z.sel = +s.dataset.bpSel; return window.render(); }
    const b = t.closest("[data-bp]"); if (!b) return;
    const k = b.dataset.bp;
    if (k === "ask") return askFor();
    if (k === "noask") { Z.ask = false; return window.render(); }
    if (k === "askwiki") { const q = $("#bpQ").value.trim(); return go(q ? WIKI + encodeURIComponent(q) : "https://en.wikipedia.org/"); }
    if (k === "hist") { Z.hist = true; Z.menu = Z.clear = false; S.limit = 60; return window.render(); }
    if (k === "nohist") { Z.hist = false; S.bq = ""; S.bSites = false; return window.render(); }
    if (k === "clear") { Z.clear = !Z.clear; if (!Z.clear) S.bSites = false; return window.render(); }
    if (k === "edit") { Z.edit = !Z.edit; return window.render(); }
    if (k === "menu") { Z.menu = !Z.menu; return window.render(); }
    if (k === "pages") { Z.at = "start"; Z.menu = false; Z.sel = P.cur; return window.render(); }
    if (k === "back") { if (P.back) return act({ do: "back" }); if (Stories.back(P)) { Z.at = "start"; return; } Z.at = "start"; Z.menu = false; return window.render(); }
    if (k === "done") return void Stories.toggle(P).then(paint);
    if (k === "again") return act({ do: P.busy ? "stop" : "reload" });
    if (Z.menu) { Z.menu = false; window.render(); }
    if (k === "wiki") return A.openBrowser(WIKI + encodeURIComponent((P.title || host(P.url)).split(/ [|–—-] /)[0]));
    act({ do: k });         // star, split, fill, fwd, keep
  });
  return { render, rect, onPage, now: () => P, state: () => ({ ...Z, P }) };
})();
