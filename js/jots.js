/* Jots and Keepers on the phone: the same ones as the computer's (jots.py), each profile's own, kept here too so they
   work without it. A jot changed here is marked (d: 1) and sent on the next sync; the newest change wins. Times are the
   computer's clock (S.skew). Photos taken here are kept in their own files (qp-<id>.json) and sent after their jot. */
const Jots = (() => {
  const Z = { q: "", tag: "", open: "", ver: 0, edit: "", naming: "", menu: "", all: false, done: false, more: 0, draft: "" };
  const cid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  const pk = () => String(Prof.server ? Prof.cur : "main");
  const files = {};
  const file = (k = pk()) => files[k] || (files[k] = load(`jots-${k}.json`, null) || { since: 0, list: [] });
  const save = (k = pk()) => store(`jots-${k}.json`, file(k));
  const clock = () => now() + (S.skew || 0);
  const live = () => file().list.filter((j) => !j.deleted), get = (id) => live().find((j) => j.id === id);
  const parts = (j) => (j.parts && j.parts.length ? j.parts : [{ n: "", t: j.body }]);
  const textOf = (j) => (j.keep ? [j.name, ...parts(j).flatMap((p) => [p.n, p.t])].filter(Boolean).join("\n") : j.body);
  const tagsOf = (j) => [...new Set((j.body.match(/(?:^|\s)#[\p{L}\d][\p{L}\d_-]*/gu) || []).map((t) => t.trim().slice(1).toLowerCase()))];
  const qpGet = (pid) => load(`qp-${pid}.json`, null), qpDrop = (pid) => store(`qp-${pid}.json`, null);

  function put(d) {
    const f = file(); let j = f.list.find((x) => x.id === d.id);
    if (!j) { j = { id: cid(), body: "", keep: false, name: "", parts: [], todo: 0, photos: [], used: 0, created_at: clock() }; f.list.unshift(j); }
    Object.assign(j, d, { changed: Math.max(clock(), (j.changed || 0) + 0.001), d: 1 });
    save(); clearTimeout(put.t); put.t = setTimeout(() => sync(), 2500);
    return j;
  }
  /* what earlier versions kept on this phone: quick notes (and their photos) become jots, once */
  function adopt() {
    const f = file(), old = load("quicknotes.json", null) || [], wait = load("qp-pending.json", null) || [];
    if (Prof.server) {                       // (jots made before this phone knew its profile are the profile's in use)
      const m = load("jots-main.json", null);
      if (m && m.list && m.list.length) { for (const j of m.list) if (!f.list.some((x) => x.id === j.id)) f.list.push({ ...j, d: 1 }); save(); store("jots-main.json", null); delete files.main; }
    }
    if (!old.length && !wait.length) return;
    const pend = load("jot-pics.json", []), mk = (id, body, at, photos) => {
      if (f.list.some((x) => x.id === id)) return;
      f.list.push({ id, body, keep: false, name: "", parts: [], todo: 0, photos, used: 0, created_at: at + (S.skew || 0), changed: at + (S.skew || 0), d: 1 });
      for (const pid of photos) pend.push({ pid, id });
    };
    for (const n of old) mk(n.id, n.body || "", n.at, n.photos || []);
    for (const w of wait) mk("p" + w.pid, w.caption || "", now(), [w.pid]);
    save(); store("jot-pics.json", pend); store("quicknotes.json", null); store("qp-pending.json", null);
  }

  /* ---------------- syncing (app.js calls these around its own) ---------------- */
  async function push() {
    adopt();
    const keys = new Set([pk(), ...(Prof.server ? Prof.list.map((p) => String(p.id)) : [])]);
    for (const k of keys) {
      const f = file(k), dirty = f.list.filter((j) => j.d);
      if (!dirty.length) continue;
      const sent = dirty.map((j) => [j, j.changed]), sk = S.skew || 0;
      const r = await api("POST", "/sync/push", { now: now(), ...(k !== "main" ? { profile: Number(k) } : {}), jots: dirty.map(({ d, used, ...j }) => ({ ...j, changed: j.changed - sk, created_at: j.created_at - sk })) });
      if (r.jots == null) return;             // (a computer that doesn't know jots yet: they wait here)
      for (const [j, at] of sent) if (j.changed === at) delete j.d;
      save(k);
    }
    let wait = load("jot-pics.json", []);
    for (const w of [...wait]) {
      if (!get(w.id) && ![...keys].some((k) => file(k).list.some((j) => j.id === w.id && !j.deleted))) { wait = wait.filter((x) => x !== w); continue; }
      if (!get(w.id)) continue;              // (another profile's: when it's in use)
      const data = qpGet(w.pid);
      if (data) try { await api("POST", `/sync/jots/${w.id}/photos`, { pid: w.pid, data }); } catch (e) { if (e.offline || !(e.status >= 400 && e.status < 500)) break; }
      wait = wait.filter((x) => x !== w); store("jot-pics.json", wait);
    }
    store("jot-pics.json", wait);
  }
  const query = () => `&jsince=${file().since || 0}&jp=${encodeURIComponent(pk())}`;
  function merge(d) {
    if (!d.jots) return;                     // (a computer without jots yet)
    const k = d.profile != null ? String(d.profile) : pk(), f = file(k), at = new Map(f.list.map((j) => [j.id, j]));
    if (d.jots_all) f.list = f.list.filter((j) => j.d);
    for (const n of d.jots) {
      const mine = at.get(n.id);
      if (mine && mine.d && mine.changed > n.changed) continue;       // (changed here since: ours goes up next time)
      f.list = f.list.filter((j) => j.id !== n.id);
      if (!n.deleted) f.list.push(n);
    }
    f.list = f.list.filter((j) => !(j.deleted && !j.d));
    f.since = d.now - 3; save(k);
    paint();                                 // (even with the cursor in the box: only what's below it changes)
  }

  /* ---------------- how it's drawn ---------------- */
  const rich = (t) => esc(t).replace(/https?:\/\/[^\s<]+[^\s<.,;:!?)\]]/g, (u) => `<button class="jt-url" data-go-url="${u}">${u.replace(/^https?:\/\/(www\.)?/, "").slice(0, 60)}</button>`)
    .replace(/(^|\s)#([\p{L}\d][\p{L}\d_-]*)/gu, (m, a, tg) => `${a}<button class="jt-tag" data-jt-tag="${tg.toLowerCase()}">#${tg}</button>`);
  const src = (pid) => qpGet(pid) || (S.conn.token ? `/net/sync/jots/photo/${pid}` : "");
  const pics = (j) => ((j.photos || []).length ? `<div class="qn-pics">${j.photos.map((p) => `<button class="qn-pic" data-jt-pic="${esc(p)}" data-id="${esc(j.id)}" aria-label="See the photo"><img alt="" src="${src(p)}" onerror="this.parentNode?.classList.add('wait');this.remove()"></button>`).join("")}</div>` : "");
  const time = (t) => new Date(t * 1000).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const day = (t) => { const d = new Date(t * 1000), n = new Date(), k = Math.round((new Date(n.getFullYear(), n.getMonth(), n.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5);
    return k === 0 ? "Today" : k === 1 ? "Yesterday" : d.toLocaleDateString([], { weekday: k < 7 ? "long" : undefined, day: "numeric", month: "long", year: d.getFullYear() === n.getFullYear() ? undefined : "numeric" }); };
  const b = (a, id, label, cls = "") => `<button class="btn sm ${cls}" data-jt="${a}" data-id="${esc(id)}">${label}</button>`;
  const photoBtn = (id) => `<label class="btn sm">📷 Photo<input type="file" accept="image/*" multiple data-qphoto="${esc(id)}" hidden></label>`;
  function jot(j) {
    if (Z.edit === j.id) return `<article class="jt-j j-entry" data-id="${esc(j.id)}"><form data-jt-form="edit"><textarea name="t" class="j-editbox" rows="${Math.min(12, j.body.split("\n").length + 3)}" aria-label="The jot">${esc(j.body)}</textarea><div class="btns"><button type="button" class="btn sm mic" data-dict-for="near" aria-label="Dictate (hold to talk, or tap)">🎙</button><button class="btn sm primary">Save</button>${photoBtn(j.id)}<button type="button" class="btn sm" data-jt="cancel">Cancel</button></div></form></article>`;
    if (Z.naming === j.id) return `<article class="jt-j" data-id="${esc(j.id)}"><div class="jt-b">${rich(j.body)}</div><form data-jt-form="keep"><input name="n" maxlength="60" required placeholder="Give it a name: “Chipotle”" aria-label="Name" autocomplete="off"><div class="btns"><button class="btn sm primary">📌 Keep it</button><button type="button" class="btn sm" data-jt="cancel">Cancel</button></div></form></article>`;
    const on = Z.menu === j.id;
    return `<article class="jt-j ${j.todo === 2 ? "done" : ""}" data-id="${esc(j.id)}">${j.todo ? `<input type="checkbox" class="jt-tick" data-jt-tick="${esc(j.id)}" ${j.todo === 2 ? "checked" : ""} aria-label="Done">` : ""}
      <div class="jt-w"><div class="jt-b">${rich(j.body)}</div>${pics(j)}<div class="jt-f"><time>${time(j.created_at)}</time><button class="jt-more" data-jt="menu" data-id="${esc(j.id)}" aria-expanded="${on}" aria-label="What you can do with it">⋯</button></div>
      ${on ? `<div class="jt-menu">${b("edit", j.id, "Edit")}${b("keep", j.id, "📌 Keep")}${b("todo", j.id, j.todo ? "Not a to-do" : "☑ To-do")}${b("del", j.id, "Delete", "danger")}<b>Turn it into…</b>${b("review", j.id, "A journal entry")}${b("shop", j.id, "A shopping list item")}${pk() === "1" ? b("ws", j.id, "A Workstation to-do") : ""}</div>` : ""}</div></article>`;
  }
  function card(j) {
    if (Z.edit === j.id) return `<form class="jt-card" data-jt-form="card" data-id="${esc(j.id)}"><label class="field"><span>Name</span><input name="nm" value="${esc(j.name)}" maxlength="60" required autocomplete="off"></label>
      ${parts(j).map((p, i) => `<div class="jt-v"><input name="n${i}" value="${esc(p.n)}" maxlength="40" placeholder="Whose or which one? (can be empty)" aria-label="Version's name" autocomplete="off"><textarea name="t${i}" rows="${Math.min(10, p.t.split("\n").length + 1)}" aria-label="What it says">${esc(p.t)}</textarea></div>`).join("")}
      <p class="hint">Empty a version to remove it.</p><div class="btns"><button class="btn sm primary">Save</button><button type="button" class="btn sm" data-jt="cancel">Cancel</button></div></form>`;
    const ps = parts(j), v = Math.min(Z.ver, ps.length - 1), on = Z.menu === j.id;
    return `<section class="jt-card" data-id="${esc(j.id)}"><header><h3>${esc(j.name)}</h3><button class="jt-more" data-jt="menu" data-id="${esc(j.id)}" aria-expanded="${on}" aria-label="What you can do with it">⋯</button><button class="jt-more" data-jt="shut" aria-label="Close the card">✕</button></header>
      ${ps.length > 1 ? `<nav>${ps.map((p, i) => `<button class="${i === v ? "on" : ""}" data-jt-ver="${i}">${esc(p.n || `No. ${i + 1}`)}</button>`).join("")}</nav>` : ps[0].n ? `<p class="hint">${esc(ps[0].n)}</p>` : ""}
      <div class="jt-lines">${ps[v].t.split("\n").map((l) => (l.trim() ? `<button data-jt-copy>${esc(l)}</button>` : "<br>")).join("")}</div>${pics(j)}
      ${on ? `<div class="jt-menu">${b("edit", j.id, "Edit")}${b("addver", j.id, "Add another version")}${b("unkeep", j.id, "Back to a jot")}${b("del", j.id, "Delete", "danger")}</div>` : ""}</section>`;
  }
  function blocks() {
    const q = Z.q.trim().toLowerCase(), hit = (j) => q.split(/\s+/).every((w) => textOf(j).toLowerCase().includes(w));
    const ks = live().filter((j) => j.keep && (!q || hit(j))).sort((x, y) => (y.used || 0) - (x.used || 0) || x.name.localeCompare(y.name)), all = live().filter((j) => !j.keep).sort((x, y) => y.created_at - x.created_at);
    const count = {}; for (const j of all) for (const t of tagsOf(j)) count[t] = (count[t] || 0) + 1;
    if (Z.tag && !count[Z.tag]) Z.tag = "";
    const l = all.filter((j) => (!q || hit(j)) && (!Z.tag || tagsOf(j).includes(Z.tag))), open = l.filter((j) => j.todo !== 2), done = l.filter((j) => j.todo === 2), n = 40 + Z.more, k = Z.open && get(Z.open);
    let html = "", cur = "";
    for (const j of open.slice(0, n)) { const d = day(j.created_at); if (d !== cur) { html += `<h4>${esc(d)}</h4>`; cur = d; } html += jot(j); }
    if (open.length > n) html += `<button class="btn more" data-jt="older">Show older (${open.length - n})</button>`;
    if (done.length) html += `<button class="jt-donebar" data-jt="done" aria-expanded="${Z.done}">${Z.done ? "▾" : "▸"} Ticked off (${done.length})</button>${Z.done ? done.map(jot).join("") : ""}`;
    return { keep: ks.map((j) => `<button class="${j.id === Z.open ? "on" : ""}" data-jt-open="${esc(j.id)}">${esc(j.name)}</button>`).join(""), cardbox: k ? card(k) : "",
      tags: Object.entries(count).sort((x, y) => y[1] - x[1]).slice(0, 12).map(([t]) => `<button class="jt-tag ${t === Z.tag ? "on" : ""}" data-jt-tag="${esc(t)}">#${esc(t)}</button>`).join(""),
      list: html || `<p class="empty">${q || Z.tag ? (ks.length && q ? "" : "Nothing matches.") : "Nothing jotted down yet. Type above, or hold 🎙 and say it."}</p>` };
  }
  function paint() {
    const h = $("#view .jt"); if (!h) return;
    for (const [k, html] of Object.entries(blocks())) {
      const x = h.querySelector(".jt-" + k), f = (Z.edit || Z.naming) && x.querySelector("form");
      if (f && f.closest("[data-id]")?.dataset.id === (Z.edit || Z.naming)) continue;          // (never under what's being typed)
      if (x._h !== html) { x._h = html; x.innerHTML = html; }
    }
  }
  function render(v, seg) {
    adopt();
    if (v.querySelector(".jt") && v.querySelector(".jt")._k === pk()) return paint();         // (a sync while you type or dictate leaves the box alone)
    Z.open = Z.edit = Z.naming = Z.menu = Z.q = Z.tag = "";
    v.innerHTML = `<div class="jv jt">${seg}<form class="jt-new" data-jt-form="new"><textarea id="qText" rows="3" placeholder="Jot something down…" aria-label="A new jot">${esc(Z.draft)}</textarea>
      <div class="btns"><button class="btn primary" id="qAdd">Save</button><label class="btn">📷 Photo<input type="file" accept="image/*" capture="environment" data-qphoto="new" hidden></label><label class="btn">🖼 Gallery<input type="file" accept="image/*" multiple data-qphoto="new" hidden></label></div></form>
      <div class="jt-keep"></div><div class="jt-cardbox"></div><input class="jt-find" type="search" placeholder="Search your jots" aria-label="Search your jots"><div class="jt-tags"></div><div class="jt-list" id="jList"></div>
      <button class="jw-fab mic" data-dict-for="#qText" aria-label="Dictate: hold to talk, or tap to start and stop">🎙</button></div>`;
    v.querySelector(".jt")._k = pk(); paint();
  }

  /* ---------------- what the buttons do ---------------- */
  function add(body, photos = []) { const j = put({ body, photos }); if (photos.length) { store("jot-pics.json", [...load("jot-pics.json", []), ...photos.map((pid) => ({ pid, id: j.id }))]); } Z.q = Z.tag = ""; const f = $(".jt-find"); if (f) f.value = ""; paint(); return j; }
  async function copy(t) { try { await navigator.clipboard.writeText(t); } catch (e) { const x = document.createElement("textarea"); x.value = t; document.body.append(x); x.select(); document.execCommand("copy"); x.remove(); } }
  function pick(title, rows) {
    return new Promise((done) => {
      const w = document.createElement("div"); w.className = "keep-ask jt-pick";
      w.innerHTML = `<div class="ka-card" role="dialog"><h3>${esc(title)}</h3><input type="search" placeholder="Search" aria-label="Search"><div class="jt-rows"></div><div class="ka-row"><button class="btn" data-x>Cancel</button></div></div>`;
      const show = (q = "") => { w.querySelector(".jt-rows").innerHTML = rows.map((r, i) => [r, i]).filter(([r]) => r[0].toLowerCase().includes(q.toLowerCase())).slice(0, 40).map(([r, i]) => `<button data-i="${i}"><b>${esc(r[0])}</b><small>${esc(r[1] || "")}</small></button>`).join("") || `<p class="hint">Nothing by that name.</p>`; };
      show(); w.oninput = (e) => show(e.target.value);
      w.onclick = (e) => { e.stopPropagation(); const x = e.target.closest("[data-i]"); if (x || e.target.closest("[data-x]") || e.target === w) { w.remove(); done(x ? rows[+x.dataset.i][2] : null); } };
      document.body.append(w);
    });
  }
  const gone = (j) => { (j.photos || []).forEach(qpDrop); put({ id: j.id, deleted: true }); if (Z.open === j.id) Z.open = ""; };
  const ACTS = {
    cancel() { if (Dictate.active) Dictate.end(); Z.edit = Z.naming = ""; }, shut() { Z.open = Z.edit = ""; }, older() { Z.more += 60; }, done() { Z.done = !Z.done; },
    menu(j) { Z.menu = Z.menu === j.id ? "" : j.id; }, edit(j) { Z.edit = j.id; Z.naming = Z.menu = ""; }, keep(j) { Z.naming = j.id; Z.edit = Z.menu = ""; },
    todo(j) { put({ id: j.id, todo: j.todo ? 0 : 1 }); Z.menu = ""; },
    del(j) { if (confirm(j.keep ? `Delete ${j.name}? (On the computer too.)` : "Delete this jot? (On the computer too.)")) gone(j); },
    unkeep(j) { put({ id: j.id, keep: false, body: textOf(j), parts: [], name: "" }); Z.open = Z.menu = ""; },
    addver(j) { put({ id: j.id, parts: [...parts(j), { n: `Version ${parts(j).length + 1}`, t: "" }] }); Z.edit = j.id; Z.menu = ""; },
    async review(j) { const l = await pick("Which one is it about?", Journal.rows()); if (!l) return; Journal.addEntry(l, textOf(j)); gone(j); toast(`Added to your journal, under ${l.title}`); },
    shop(j) { Z.menu = ""; Catalogue.find(textOf(j).replace(/(^|\s)#[\p{L}\d_-]+/gu, "").trim().split("\n")[0].slice(0, 120)); },
    async ws(j) {
      let ps; try { ps = (await api("GET", "/sync/ws")).projects; } catch (e) { return toast(e.offline ? "That needs the computer." : e.message); }
      if (!ps.length) return toast("You have no projects yet: make one on the computer.");
      const p = await pick("Which project is it for?", ps.map((x) => [x.name, "", x])); if (!p) return;
      try { await api("POST", `/sync/ws/${p.id}/todo`, { text: textOf(j) }); } catch (e) { return toast(e.offline ? "That needs the computer." : e.message); }
      gone(j); toast(`On the to-do list of ${p.name}`);
    },
  };
  function see(pid, id) {
    const w = document.createElement("div"); w.className = "qn-view";
    w.innerHTML = `<img alt="" src="${src(pid)}"><div class="qn-view-bar"><button class="btn danger" data-rm>Delete photo</button><button class="btn" data-x>Close</button></div>`;
    w.onclick = (e) => { e.stopPropagation(); if (e.target.closest("[data-rm]")) { const j = get(id), left = (j.photos || []).filter((p) => p !== pid); qpDrop(pid); left.length || j.body || j.keep ? put({ id, photos: left }) : put({ id, deleted: true }); paint(); } w.remove(); };
    document.body.append(w);
  }
  function shrink(f) {
    return new Promise((ok, no) => {
      const img = new Image(), url = URL.createObjectURL(f);
      img.onload = () => { const k = Math.min(1, 1600 / Math.max(img.width, img.height)), c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); ok(c.toDataURL("image/jpeg", 0.82)); };
      img.onerror = () => { URL.revokeObjectURL(url); no(new Error("That picture couldn't be opened")); };
      img.src = url;
    });
  }
  document.addEventListener("change", async (e) => {
    const k = e.target.closest?.("[data-jt-tick]"); if (k) { put({ id: k.dataset.jtTick, todo: k.checked ? 2 : 1 }); return paint(); }
    const inp = e.target.closest?.("input[data-qphoto]"); if (!inp || !inp.files.length) return;
    const to = inp.dataset.qphoto, fs = [...inp.files], pids = []; inp.value = "";
    for (const f of fs) try { const data = await shrink(f), pid = cid(); store(`qp-${pid}.json`, data); pids.push(pid); } catch (err) { toast(err.message); }
    if (!pids.length) return;
    if (to === "new") { const t = $("#qText"); add(t ? t.value.trim() : "", pids); if (t) t.value = ""; Z.draft = ""; }
    else { const j = get(to); if (!j) return; put({ id: to, photos: [...(j.photos || []), ...pids] }); store("jot-pics.json", [...load("jot-pics.json", []), ...pids.map((pid) => ({ pid, id: to }))]); paint(); }
    toast(pids.length > 1 ? `${pids.length} photos added` : "Photo added");
  });
  document.addEventListener("click", async (e) => {
    const t = e.target, a = t.closest?.("[data-jt]");
    if (a) { const j = a.dataset.id ? get(a.dataset.id) : null; if (a.dataset.id && !j) return; await ACTS[a.dataset.jt](j); paint(); const f = $(Z.naming ? ".jt-j input[name=n]" : Z.edit ? ".jt-j textarea[name=t]" : "#none"); if (f && ["edit", "keep"].includes(a.dataset.jt)) { f.focus(); f.setSelectionRange(f.value.length, f.value.length); } return; }
    const o = t.closest?.("[data-jt-open]"); if (o) { const id = o.dataset.jtOpen, on = Z.open !== id; Z.open = on ? id : ""; Z.edit = Z.menu = ""; Z.ver = 0; if (on) { get(id).used = (get(id).used || 0) + 1; save(); api("POST", `/sync/jots/${id}/used`, {}).catch(() => {}); } return paint(); }
    const v = t.closest?.("[data-jt-ver]"); if (v) { Z.ver = +v.dataset.jtVer; return paint(); }
    const g = t.closest?.("[data-jt-tag]"); if (g) { Z.tag = Z.tag === g.dataset.jtTag ? "" : g.dataset.jtTag; return paint(); }
    const c = t.closest?.("[data-jt-copy]"); if (c) { await copy(c.textContent.trim()); return toast("Copied"); }
    const p = t.closest?.("[data-jt-pic]"); if (p) see(p.dataset.jtPic, p.dataset.id);
  });
  document.addEventListener("input", (e) => { if (e.target.id === "qText") Z.draft = e.target.value; if (e.target.matches?.(".jt-find")) { Z.q = e.target.value; paint(); } });
  document.addEventListener("submit", (e) => {
    const f = e.target.closest?.("[data-jt-form]"); if (!f) return;
    e.preventDefault(); if (Dictate.active) Dictate.end();
    const k = f.dataset.jtForm, id = f.closest("[data-id]")?.dataset.id, el = f.elements;
    if (k === "new") { const t = $("#qText"), body = t.value.trim(); if (!body) return toast("Write something first."); t.value = Z.draft = ""; add(body); return; }
    if (k === "edit") { const body = el.t.value.trim(); if (!body && !(get(id).photos || []).length) return toast("An empty jot: use Delete instead."); put({ id, body }); }
    if (k === "keep") { put({ id, keep: true, name: el.n.value.trim(), parts: [{ n: "", t: get(id).body }] }); Z.open = id; Z.ver = 0; }
    if (k === "card") { const ps = parts(get(id)).map((_, i) => ({ n: el["n" + i].value.trim(), t: el["t" + i].value.trim() })).filter((p) => p.t); if (!ps.length) return toast("An empty card: use Delete instead."); put({ id, name: el.nm.value.trim(), parts: ps, body: ps.map((p) => p.t).join("\n\n") }); }
    Z.edit = Z.naming = ""; paint();
  });
  /* the big 🎙: said into an empty box, it's saved straight away (one hand, no reaching) */
  const said = (t) => { if (t) { const x = $("#qText"); if (x) x.value = ""; Z.draft = ""; add(t); toast("Jot saved"); } };
  /* from the search over everything: the jots page with those words, and the Keeper opened */
  function look(q, id) { Journal.page("jots"); const j = get(id); Z.q = q; if (j && j.keep) { Z.open = id; Z.ver = 0; } const f = $(".jt-find"); if (f) f.value = q; paint(); }
  return { render, push, merge, query, said, add, look, list: live };
})();
