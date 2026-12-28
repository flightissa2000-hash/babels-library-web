/* Jots and Keepers on the phone: the same ones as the computer's (jots.py), each profile's own, kept here too so they
   work without it. A jot changed here is marked (d: 1) and sent on the next sync; the newest change wins. Times are the
   computer's clock (S.skew). Photos taken here are kept in their own files (qp-<id>.json) and sent after their jot. */
const Jots = (() => {
  /* tag: "" everything, "*keep", "*todo", "*done", or a #tag; open: a jot's id, or "new"; mode: "" (to read), "edit", "name" */
  const Z = { q: "", find: false, tag: "", open: "", mode: "", ver: 0, menu: false, more: 0, draft: "", kind: "", head: "" };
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

  /* A list and a quote are ordinary jots whose words have a shape, so they're readable anywhere:
     "Shopping list / - [ ] milk / - [x] eggs", and "“the words” / — who said it". */
  const BOX = /^\s*[-*] \[([ xX])\](?: (.*))?$/;
  function listOf(j) {
    if (j.keep) return null;
    const ls = (j.body || "").split("\n"), at = ls.findIndex((l) => BOX.test(l)); if (at < 0) return null;
    const items = [], rest = [];
    for (const l of ls.slice(at)) { const m = l.match(BOX); if (!m) { if (l.trim()) rest.push(l); } else if ((m[2] || "").trim()) items.push({ t: m[2].trim(), on: m[1] !== " " }); }
    return { head: ls.slice(0, at).join(" ").trim(), items, rest };
  }
  const listBody = (l) => [l.head || "Shopping list", ...(l.items.length ? l.items.map((i) => `- [${i.on ? "x" : " "}] ${i.t}`) : ["- [ ]"]), ...(l.rest || [])].join("\n");      // (an empty box: still a list with nothing on it)
  const quoteOf = (j) => { const m = !j.keep && (j.body || "").match(/^“([\s\S]+)”(?:\n— ?(.+))?(?:\n([\s\S]*))?$/); return m ? { t: m[1], who: m[2] || "", rest: (m[3] || "").trim() } : null; };
  const quoteBody = (q) => `“${q.t.trim().replace(/^["“”]+|["“”]+$/g, "").trim()}”${q.who.trim() ? `\n— ${q.who.trim().replace(/^[—–-]+\s*/, "")}` : ""}${q.rest ? "\n" + q.rest : ""}`;
  const kindOf = (j) => (listOf(j) ? "list" : quoteOf(j) ? "quote" : "");
  const bare = (l) => l.replace(BOX, (m, x, t) => t || "").replace(/^\s*[-*•]\s+/, "").trim();
  const plain = (j) => { const l = listOf(j); return l ? [l.head, ...l.items.map((i) => i.t), ...l.rest].join("\n") : textOf(j); };
  // the words typed for a new one, or for one being changed, as a jot's body ("" if there's nothing); ticks stay on what was ticked
  function shape(kind, text, head = "", old = null) {
    if (!text.trim() && !(kind === "list" && old)) return "";
    if (kind === "quote") return quoteBody({ t: text, who: head, rest: old ? quoteOf(old)?.rest : "" });
    if (kind !== "list") return text.trim();
    const was = old && listOf(old), left = was ? was.items.filter((i) => i.on).map((i) => i.t) : [];
    const items = text.split("\n").map(bare).filter(Boolean).map((t) => { const k = left.indexOf(t); if (k >= 0) left.splice(k, 1); return { t, on: k >= 0 }; });
    return listBody({ head: head.trim().replace(/\s+/g, " "), items, rest: was ? was.rest : [] });
  }
  /* a pile: notes pinned together carry the same "stack" (and the pile's name, if you gave it one). Newest on top. */
  const pile = (j) => (j.stack && !j.keep ? live().filter((x) => !x.keep && x.stack === j.stack).sort((x, y) => y.created_at - x.created_at) : [j]);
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
  const when = (t) => { const d = new Date(t * 1000), n = new Date(), k = Math.round((new Date(n.getFullYear(), n.getMonth(), n.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5), at = d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    return k === 0 ? "Today, " + at : k === 1 ? "Yesterday, " + at : k > 0 && k < 7 ? d.toLocaleDateString([], { weekday: "long" }) : d.toLocaleDateString([], { day: "numeric", month: "short", year: d.getFullYear() === n.getFullYear() ? undefined : "numeric" }); };
  const b = (a, id, label, cls = "") => `<button type="button" class="nb ${cls}" data-jt="${a}" data-id="${esc(id)}">${label}</button>`;
  const photoBtn = (id, text = "Photo", cam = "") => `<label class="nb">${text}<input type="file" accept="image/*" ${cam || "multiple"} data-qphoto="${esc(id)}" hidden></label>`;
  // the paper: green for Keepers, a colour of its own for each #tag (the first one counts), white without one
  const paper = (j) => { if (j.keep) return "keep"; const g = tagsOf(j)[0]; if (!g) return kindOf(j) || "none"; let h = 7; for (const c of g) h = (h * 31 + c.charCodeAt(0)) >>> 0; return "np" + (h % 5); };
  const flat = (s) => esc(s).replace(/https?:\/\/(www\.)?/g, "");
  const say = (j) => { const l = listOf(j), q = quoteOf(j); return (l ? l.head : q ? q.t : j.body.replace(/(^|\s)#[\p{L}\d_-]+/gu, "").replace(/https?:\/\/(www\.)?/g, "")).trim().split("\n")[0] || (j.photos?.length ? "Photo" : "Note"); };      // (a note in a few words: its tab in a pile)
  const short = (t, n = 16) => (t.length > n ? t.slice(0, n).replace(/\s+\S*$/, "").replace(/[\s,.;:!?–—-]+$/, "") + "…" : t);
  // what a note on the wall says
  function face(j) {
    const l = listOf(j), q = quoteOf(j);
    if (l) { const left = l.items.filter((i) => !i.on), n = l.items.length - left.length;
      return `<strong>${flat(l.head)}</strong><span class="nt-l">${left.slice(0, 7).map((i) => `<span>${flat(i.t)}</span>`).join("")}</span><small>${left.length > 7 ? `${left.length - 7} more` : left.length ? (n ? `${n} ticked off` : "") : l.items.length ? "All ticked off" : "Nothing on it"}</small>`; }
    if (q) return `<span class="nt-q">${flat(q.t)}</span>${q.who ? `<small>${esc(q.who)}</small>` : ""}`;
    const text = j.keep ? parts(j).map((p) => (p.n ? `<b>${esc(p.n)}</b> ` : "") + flat(p.t)).join("\n") : flat(j.body);
    return text.trim() ? `<span class="nt-t">${text}</span>` : "";
  }
  // a note on the wall: a tap opens it; held, it can be dropped on another (all: the pile it's on top of)
  function note(j, all = [j]) {
    const ph = j.photos || [], many = all.length > 1;
    return `<article class="nt ${paper(j)}${j.todo === 2 ? " done" : ""}${many ? ` pile${all.length > 2 ? " deep" : ""}` : ""}" data-id="${esc(j.id)}">
      ${j.todo ? `<label class="nt-tick"><input type="checkbox" class="jt-tick" data-jt-tick="${esc(j.id)}" ${j.todo === 2 ? "checked" : ""} aria-label="Done"></label>` : ""}
      <button data-jt-open="${esc(j.id)}">${j.keep ? `<strong>${esc(j.name)}<i aria-hidden="true">📌</i></strong>` : many ? `<em>${esc(j.name || "Pinned together")}<i aria-label="${all.length} notes">${all.length}</i></em>` : ""}
      ${ph.length ? `<span class="nt-pic"><img alt="" draggable="false" src="${src(ph[0])}" onerror="this.parentNode?.classList.add('wait');this.remove()">${ph.length > 1 ? `<i>${ph.length} photos</i>` : ""}</span>` : ""}
      ${face(j)}${j.keep || listOf(j) ? "" : `<time>${when(j.created_at)}</time>`}</button></article>`;
  }
  /* the wall's columns: each note goes to the shorter one, by a guess at its height */
  function columns(list) {
    const w = $("#view").clientWidth - ($("#view .jt") ? 0 : 24), n = Math.max(2, Math.min(6, Math.floor(w / 230))), cols = Array.from({ length: n }, () => ({ h: 0, html: "" }));
    for (const [j, all] of list) {
      const li = listOf(j), t = li ? ["", ...li.items.filter((i) => !i.on).slice(0, 7).map((i) => i.t)].join("\n") : j.keep ? parts(j).map((p) => p.n + p.t).join("\n") : j.body, lines = Math.min(9, t.split("\n").reduce((a, l) => a + Math.max(1, Math.ceil(l.length / 19)), 0));
      const c = cols.reduce((a, x) => (x.h < a.h - 1 ? x : a)); c.h += 52 + lines * 21 + ((j.photos || []).length ? 118 : 0) + (j.keep ? 8 : 0); c.html += note(j, all); if (all.length > 1) c.h += 34;
    }
    return cols.map((c) => `<div>${c.html}</div>`).join("");
  }
  /* the boxes to write in: a note's words; a list's name and its things, one on each line; a quote and who said it */
  function fields(kind, text, head) {
    const area = (ph, label) => `<textarea id="qText" name="t" placeholder="${ph}" aria-label="${label}">${esc(text)}</textarea>`;
    if (kind === "list") return `<input name="h" value="${esc(head)}" maxlength="80" placeholder="Shopping list" aria-label="The list's name" autocomplete="off">${area("Milk\nEggs\nBread", "What's on it, one on each line")}`;
    if (kind === "quote") return `${area("The words", "The quote")}<input name="h" value="${esc(head)}" maxlength="160" placeholder="Who said it, or where it's from" aria-label="Who said it, or where it's from" autocomplete="off">`;
    return area("Jot something down…", "A new jot");
  }
  const row = (i, k, id) => `<label class="nt-item${i.on ? " on" : ""}"><input type="checkbox" data-jt-item="${k}" data-id="${id}" ${i.on ? "checked" : ""}><span>${rich(i.t)}</span></label>`;
  // a list, opened: what's left first, what's ticked under it (a tap puts it back on), and a box to add to it
  function openList(l, id) {
    const at = l.items.map((i, k) => [i, k]), left = at.filter(([i]) => !i.on), on = at.filter(([i]) => i.on);
    return `<div class="nt-items">${left.map(([i, k]) => row(i, k, id)).join("")}</div>
      <form class="nt-add" data-jt-form="item" data-id="${id}"><input id="jtItem" data-id="${id}" enterkeyhint="done" placeholder="Add to the list" aria-label="Add to the list" autocomplete="off"><button class="nb">Add</button></form>
      ${on.length ? `<div class="nt-items off">${on.map(([i, k]) => row(i, k, id)).join("")}</div><div class="nt-acts">${b("again", id, "Untick all")}${b("clear", id, "Remove ticked")}</div>` : ""}${l.rest.length ? `<div class="jt-b">${rich(l.rest.join("\n"))}</div>` : ""}`;
  }
  /* the note you opened (or a blank one), over the wall */
  function opened() {
    if (!Z.open) return "";
    const x = `<button type="button" class="nt-x" data-jt="shut" aria-label="Close">✕</button>`;
    if (Z.open === "new") return `<form class="nt-big ${Z.kind || "none"}" role="dialog" aria-label="A new jot" data-jt-form="new"><header><div class="nt-kind" role="group" aria-label="What to write">${[["", "Note"], ["list", "List"], ["quote", "Quote"]].map(([k, n]) => `<button type="button" class="${Z.kind === k ? "on" : ""}" aria-pressed="${Z.kind === k}" data-jt-kind="${k}">${n}</button>`).join("")}</div>${x}</header>${fields(Z.kind, Z.draft, Z.head)}
      <div class="nt-acts"><button class="nb go" id="qAdd">Save</button>${Z.kind ? "" : photoBtn("new", "Photo", 'capture="environment"') + photoBtn("new", "Gallery")}</div></form>`;
    const j = get(Z.open); if (!j) return "";
    const id = esc(j.id), cls = `class="nt-big ${paper(j)}" role="dialog" data-id="${id}"`;
    if (Z.mode === "name") return `<form ${cls} data-jt-form="keep"><header><h3>Keep it</h3>${x}</header><div class="jt-b">${rich(j.body)}</div><input name="n" maxlength="60" required placeholder="Give it a name: “Chipotle”" aria-label="Name" autocomplete="off"><div class="nt-acts"><button class="nb go">Keep</button>${b("cancel", j.id, "Cancel")}</div></form>`;
    const kind = kindOf(j), all = pile(j), many = all.length > 1, li = listOf(j), q = quoteOf(j);
    if (Z.mode === "pname") return `<form ${cls} data-jt-form="pname"><header><h3>Name this pile</h3>${x}</header><input name="n" value="${esc(j.name)}" maxlength="60" placeholder="Pinned together" aria-label="The pile's name" autocomplete="off"><div class="nt-acts"><button class="nb go">Save</button>${b("cancel", j.id, "Cancel")}</div></form>`;
    if (Z.mode === "edit" && kind) return `<form ${cls} data-jt-form="edit"><header><h3>${kind === "list" ? "The list" : "The quote"}</h3>${x}</header>${li ? fields("list", li.items.map((i) => i.t).join("\n"), li.head) : fields("quote", q.t, q.who)}<div class="nt-acts"><button class="nb go">Save</button>${b("cancel", j.id, "Cancel")}</div></form>`;
    if (Z.mode === "edit" && j.keep) return `<form ${cls} data-jt-form="card"><header><h3>${esc(j.name)}</h3>${x}</header><label>Name<input name="nm" value="${esc(j.name)}" maxlength="60" required autocomplete="off"></label>
      ${parts(j).map((p, i) => `<div class="jt-v"><input name="n${i}" value="${esc(p.n)}" maxlength="40" placeholder="Whose or which one? (can be empty)" aria-label="Version's name" autocomplete="off"><textarea name="t${i}" rows="${Math.min(8, p.t.split("\n").length + 1)}" aria-label="What it says">${esc(p.t)}</textarea></div>`).join("")}
      <p>Empty a version to remove it.</p><div class="nt-acts"><button class="nb go">Save</button>${b("addver", j.id, "Add a version")}${photoBtn(j.id)}</div></form>`;
    if (Z.mode === "edit") return `<form ${cls} data-jt-form="edit"><div class="j-entry"><header><h3>${when(j.created_at)}</h3>${x}</header><textarea name="t" class="j-editbox" rows="${Math.min(10, j.body.split("\n").length + 4)}" aria-label="The jot">${esc(j.body)}</textarea><div class="nt-acts"><button class="nb go">Save</button>${photoBtn(j.id)}<button type="button" class="nb mic" data-dict-for="near" aria-label="Dictate (hold to talk, or tap)">🎙</button></div></div></form>`;
    const ps = parts(j), v = Math.min(Z.ver, ps.length - 1);
    return `<section ${cls} aria-label="${j.keep ? esc(j.name) : many ? esc(j.name || "Pinned together") : "Jot"}"><header>${many ? `<h3><button type="button" class="nt-nm" data-jt="pname" data-id="${id}" aria-label="Name this pile">${esc(j.name || "Pinned together")} <i aria-hidden="true">✎</i></button></h3>` : `<h3>${j.keep ? esc(j.name) : li ? rich(li.head) : when(j.created_at)}</h3>`}${x}</header>
      ${many ? `<nav aria-label="The notes in this pile">${all.map((n) => `<button class="${n === j ? "on" : ""}" aria-pressed="${n === j}" data-jt-open="${esc(n.id)}">${esc(short(say(n)))}</button>`).join("")}</nav>${li ? `<h4>${rich(li.head)}</h4>` : `<time>${when(j.created_at)}</time>`}` : ""}
      ${j.keep ? `${ps.length > 1 ? `<nav>${ps.map((p, i) => `<button class="${i === v ? "on" : ""}" aria-pressed="${i === v}" data-jt-ver="${i}">${esc(p.n || `No. ${i + 1}`)}</button>`).join("")}</nav>` : ps[0].n ? `<p>${esc(ps[0].n)}</p>` : ""}
        <div class="jt-lines">${ps[v].t.split("\n").map((l) => (l.trim() ? `<button data-jt-copy>${esc(l)}</button>` : "<br>")).join("")}</div>`
        : li ? openList(li, id) : q ? `<blockquote>${rich(q.t)}</blockquote>${q.who ? `<p class="nt-who">${rich(q.who)}</p>` : ""}${q.rest ? `<div class="jt-b">${rich(q.rest)}</div>` : ""}` : `<div class="jt-b" data-jt-write="${id}">${rich(j.body)}</div>`}${pics(j)}
      <div class="nt-acts">${b("edit", j.id, "Edit", li ? "" : "go")}${j.keep ? b("unkeep", j.id, "Unpin") : kind ? (q ? b("copyq", j.id, "Copy") : "") : b("keep", j.id, "Keep") + b("todo", j.id, j.todo ? "Not a to-do" : "To-do")}${many ? b("out", j.id, "Take it off the pile") : ""}${b("del", j.id, "Delete", "bad")}</div>
      ${Z.menu ? `<div class="nt-acts nt-into">${b("pin", j.id, "Pin to another note")}${j.keep ? "" : `<b>Turn it into</b>${kind ? b("aplain", j.id, "A plain note") : b("alist", j.id, "A list") + b("aquote", j.id, "A quote")}${b("review", j.id, "A journal entry")}${kind ? "" : b("shop", j.id, "Something to download")}${pk() === "1" ? b("ws", j.id, "A Workstation to-do") : ""}`}</div>` : `<button type="button" class="nt-turn" data-jt="menu" data-id="${id}">More…</button>`}</section>`;
  }
  function blocks() {
    const q = Z.q.trim().toLowerCase(), hit = (j) => q.split(/\s+/).every((w) => textOf(j).toLowerCase().includes(w));
    const ks = live().filter((j) => j.keep).sort((x, y) => (y.used || 0) - (x.used || 0) || x.name.localeCompare(y.name)), all = live().filter((j) => !j.keep).sort((x, y) => y.created_at - x.created_at), lists = all.filter((j) => listOf(j)), quotes = all.filter((j) => quoteOf(j));
    const count = {}; for (const j of all) if (j.todo !== 2) for (const t of tagsOf(j)) count[t] = (count[t] || 0) + 1;
    const todo = all.some((j) => j.todo === 1), done = all.some((j) => j.todo === 2), here = { "*keep": ks.length, "*list": lists.length, "*quote": quotes.length, "*todo": todo, "*done": done };
    if (Z.tag && !(Z.tag[0] === "*" ? here[Z.tag] : count[Z.tag])) Z.tag = "";
    // (searching looks through everything, ticked off too)
    const l = q ? [...ks, ...all].filter(hit) : Z.tag === "*keep" ? ks : Z.tag === "*list" ? lists : Z.tag === "*quote" ? quotes : Z.tag === "*todo" ? all.filter((j) => j.todo === 1) : Z.tag === "*done" ? all.filter((j) => j.todo === 2)
      : Z.tag ? all.filter((j) => j.todo !== 2 && tagsOf(j).includes(Z.tag)) : [...ks, ...all.filter((j) => j.todo !== 2)];
    // (one place on the wall for a pile, whichever of its notes was found)
    const seen = new Set(), units = []; for (const j of l) { const p = pile(j); if (p.length > 1) { if (seen.has(j.stack)) continue; seen.add(j.stack); } units.push([j, p]); }
    const n = 60 + Z.more, chip = (k, label) => `<button class="${!q && Z.tag === k ? "on" : ""}" aria-pressed="${!q && Z.tag === k}" data-jt-tag="${esc(k)}">${esc(label)}</button>`;
    const chips = [ks.length ? ["*keep", "Kept"] : 0, lists.length ? ["*list", "Lists"] : 0, quotes.length ? ["*quote", "Quotes"] : 0, todo ? ["*todo", "To do"] : 0, ...Object.entries(count).sort((x, y) => y[1] - x[1]).slice(0, 12).map(([t]) => [t, "#" + t]), done ? ["*done", "Ticked off"] : 0].filter(Boolean);
    return { tags: chips.length ? chip("", "All") + chips.map(([k, x]) => chip(k, x)).join("") : "",
      list: units.length ? `<div class="nt-cols">${columns(units.slice(0, n))}</div>${units.length > n ? `<button class="btn more" data-jt="older">Show older (${units.length - n})</button>` : ""}`
        : `<p class="empty">${q ? "Nothing matches." : "Nothing jotted down yet. Tap ✎ to write, or hold 🎙 and say it."}</p>`,
      open: opened() };
  }
  function paint() {
    const h = $("#view .jt"); if (!h || lift) return;                       // (not under a note in your hand)
    if (Z.open && Z.open !== "new" && !get(Z.open)) { Z.open = Z.mode = ""; }            // (deleted on the computer)
    h.dataset.nt = Z.open === "new" ? "new" : Z.open ? "note" : "";
    const bl = blocks(), mode = Z.open === "new" || Z.mode ? `${Z.open}|${Z.mode}|${Z.kind}` : "";
    for (const [k, html] of Object.entries(bl)) {
      const x = h.querySelector(".jt-" + k);
      if (k === "open") { if (mode && x._m === mode) continue; x._m = mode; }              // (never under what's being typed)
      if (x._h !== html) {
        const at = x.scrollLeft, up = x.scrollTop, t = k === "open" && $("#jtItem"), half = t && [t.dataset.id, t.value, document.activeElement === t];      // (half a word on its way onto the list stays)
        x._h = html; x.innerHTML = html; x.scrollLeft = at; x.scrollTop = up;
        const n = half && $("#jtItem"); if (n && n.dataset.id === half[0]) { n.value = half[1]; if (half[2]) n.focus({ preventScroll: true }); }
      }
    }
  }
  function render(v, seg) {
    adopt();
    if (v.querySelector(".jt") && v.querySelector(".jt")._k === pk()) return paint();         // (a sync while you type or dictate leaves the box alone)
    Z.open = Z.mode = Z.q = Z.tag = ""; Z.menu = Z.find = false; Z.more = 0;
    v.innerHTML = `<div class="jv jt">${seg}<div class="jt-top"><button class="tk-rnd" data-jt="find" aria-label="Search your jots">${GLASS}</button><div class="jt-tags"></div></div>
      <input class="jt-find" type="search" placeholder="Search your jots" aria-label="Search your jots" hidden><div class="jt-list" id="jList"></div><div class="jt-open"></div>
      <button class="nt-pen" data-jt="pen" aria-label="Write a jot">✎</button><button class="jw-fab mic" data-dict-for="#qText" aria-label="Dictate: hold to talk, or tap to start and stop">🎙</button></div>`;
    v.querySelector(".jt")._k = pk(); paint();
  }
  const GLASS = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/></svg>`;
  let wide = innerWidth; addEventListener("resize", () => { if (innerWidth !== wide) { wide = innerWidth; paint(); } });     // (turned sideways: more columns)
  /* a blank note: from ✎ and the launcher (focus: ready to type), or from 🎙 (to speak into) */
  function compose(focus) {
    if (!$("#view .jt")) return;
    if (Z.open !== "new") { keepText(); Z.open = "new"; Z.mode = ""; Z.menu = false; if (!Z.draft) Z.kind = { "*list": "list", "*quote": "quote" }[Z.tag] || ""; paint(); }
    if (focus) $("#qText")?.focus();
  }
  function search(on, q = "") { Z.find = on; Z.q = q; const f = $("#view .jt-find"); if (f) { f.hidden = !on; f.value = q; $("[data-jt=find]").classList.toggle("on", on); if (on && !q) f.focus(); } }
  /* closing never loses words: a new jot waits as a draft, and what you changed in an old one is saved */
  function keepText() {
    if (Dictate.active) Dictate.end();
    const f = $("#view .jt-open form"); if (!f) return;
    if (f.dataset.jtForm === "new") { Z.draft = f.elements.t.value; Z.head = f.elements.h ? f.elements.h.value : Z.head; }
    else if (!["keep", "pname", "item"].includes(f.dataset.jtForm) && commit(f)) toast("Saved");
  }
  // what's in an edit form, into its jot: true if that changed it, null if there's nothing left to save
  function commit(f) {
    const j = get(f.dataset.id), el = f.elements; if (!j || f.dataset.jtForm === "item") return false;
    if (f.dataset.jtForm === "edit") { const body = shape(kindOf(j), el.t.value, el.h ? el.h.value : "", j); if (!body && !(j.photos || []).length) return null; if (body === j.body) return false; put({ id: j.id, body }); return true; }
    const name = el.nm.value.trim() || j.name, ps = parts(j).map((_, i) => ({ n: el["n" + i].value.trim(), t: el["t" + i].value.trim() })).filter((p) => p.t);
    if (!ps.length) return null;
    if (name === j.name && JSON.stringify(ps) === JSON.stringify(parts(j))) return false;
    put({ id: j.id, name, parts: ps, body: ps.map((p) => p.t).join("\n\n") }); return true;
  }
  function shut() { const t = $("#jtItem"); if (t && t.value.trim()) more(get(t.dataset.id)); keepText(); Z.open = Z.mode = ""; Z.menu = false; }

  // what's in the "Add to the list" box, onto the list (several at once with commas); something ticked before comes back
  function more(j) {
    const t = $("#jtItem"), l = j && listOf(j); if (!t || !l) return;
    for (const w of t.value.split(/[,\n]/).map((x) => x.trim()).filter(Boolean)) { const had = l.items.findIndex((i) => i.t.toLowerCase() === w.toLowerCase()); if (had >= 0) l.items.splice(had, 1); l.items.push({ t: w, on: false }); }
    if (!t.value.trim()) return; t.value = ""; put({ id: j.id, body: listBody(l) });
  }
  /* pinning notes together. Onto a Keeper (or a Keeper onto a note): another version on its card, as with an order of yours. */
  function join(a, c) {
    if (!a || !c || a === c || (a.stack && a.stack === c.stack && !a.keep && !c.keep)) return false;
    const was = [], keep = (j) => was.push(JSON.parse(JSON.stringify(j))), back = () => { for (const { d, changed, ...j } of was) put({ ...j, stack: j.stack || "", deleted: false }); paint(); };
    if (a.keep || c.keep) {
      const k = c.keep ? c : a, others = pile(k === c ? a : c), ps = [...parts(k)], named = ps.some((p) => p.n);      // (a card whose versions are only numbered stays that way)
      for (const o of others) ps.push(...(o.keep ? parts(o).map((p) => ({ n: p.n || o.name, t: p.t })) : [{ n: named ? short(say(o), 24) : "", t: plain(o) }]));
      if (ps.length > 20) { toast("That card is full."); return false; }
      const pics2 = others.flatMap((o) => o.photos || []), ids = others.map((o) => o.id); keep(k); others.forEach(keep);
      put({ id: k.id, parts: ps.filter((p) => p.t || p.n), photos: [...(k.photos || []), ...pics2], body: ps.map((p) => p.t).join("\n\n") });
      store("jot-pics.json", load("jot-pics.json", []).map((w) => (ids.includes(w.id) ? { ...w, id: k.id } : w)));
      others.forEach((o) => put({ id: o.id, deleted: true }));
      toast(`Added to ${k.name}`, back); return true;
    }
    const A = pile(a), C = pile(c), s = C.length > 1 ? c.stack : A.length > 1 ? a.stack : cid(), name = (C.length > 1 && c.name) || (A.length > 1 && a.name) || "";
    for (const j of [...A, ...C]) { keep(j); put({ id: j.id, stack: s, name }); }
    toast("Pinned together", back); return true;
  }
  /* hold a note until it lifts, then drop it on another */
  let hold = null, lift = null, lifted = 0;
  const scroller = (e) => { for (let x = e; x && x !== document.body; x = x.parentElement) if (x.scrollHeight > x.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(x).overflowY)) return x; return document.scrollingElement; };
  function unhold() { if (hold) clearTimeout(hold.t); hold = null; }
  function pickUp() {
    const { el, x, y, pid } = hold, r = el.getBoundingClientRect(), g = el.cloneNode(true); hold = null;
    g.classList.add("up"); g.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px`; g.setAttribute("aria-hidden", "true"); g.inert = true;
    $("#view .jt").append(g); el.classList.add("gone"); lift = { el, g, x0: x, y0: y, x, y, pid, on: null, sc: scroller(el) };
    if (navigator.vibrate) navigator.vibrate(12);
    const go = () => { if (!lift) return; const top = lift.y - 130, low = innerHeight - 150 - lift.y, d = top < 0 ? top / 7 : low < 0 ? -low / 7 : 0; if (d) { lift.sc.scrollTop += d; aim(); } lift.raf = requestAnimationFrame(go); }; go();
  }
  function aim() {
    const { g, x, y, x0, y0 } = lift; g.style.transform = `translate(${x - x0}px,${y - y0 - 64}px) rotate(-3deg) scale(.92)`;
    const on = document.elementsFromPoint(x, y).map((e) => e.closest?.(".nt-cols .nt")).find((e) => e && e !== lift.el) || null;
    if (on !== lift.on) { lift.on?.classList.remove("onto"); on?.classList.add("onto"); lift.on = on; g.classList.toggle("over", !!on); if (on && navigator.vibrate) navigator.vibrate(6); }
  }
  function letGo(drop) {
    if (!lift) return; const { el, g, on, raf } = lift; cancelAnimationFrame(raf); lift = null; lifted = Date.now();
    g.remove(); el.classList.remove("gone"); on?.classList.remove("onto");
    if (drop && on) join(get(el.dataset.id), get(on.dataset.id)); paint();
  }
  document.addEventListener("pointerdown", (e) => {
    const el = e.target.closest?.(".nt-cols .nt"); unhold(); if (lift) return letGo(false);
    if (!el || !e.isPrimary || e.button || e.target.closest(".nt-tick")) return;
    hold = { el, x: e.clientX, y: e.clientY, pid: e.pointerId, t: setTimeout(() => { if (hold && hold.el.isConnected) pickUp(); else hold = null; }, 380) };
  });
  document.addEventListener("pointermove", (e) => { if (hold && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > 9) unhold(); if (lift && e.pointerId === lift.pid) { lift.x = e.clientX; lift.y = e.clientY; aim(); } });
  document.addEventListener("pointerup", (e) => { unhold(); if (lift && e.pointerId === lift.pid) letGo(true); });
  document.addEventListener("pointercancel", () => { unhold(); letGo(false); });
  document.addEventListener("touchmove", (e) => { if (lift && e.cancelable) e.preventDefault(); }, { passive: false });      // (the page stays put under a lifted note)
  document.addEventListener("contextmenu", (e) => { if (e.target.closest?.(".nt-cols .nt")) e.preventDefault(); });
  document.addEventListener("click", (e) => { if (lifted && Date.now() - lifted < 80 && e.target.closest?.(".jt")) { e.stopPropagation(); e.preventDefault(); } lifted = 0; }, true);      // (letting go isn't a tap)

  /* ---------------- what the buttons do ---------------- */
  function add(body, photos = []) { const j = put({ body, photos }); if (photos.length) { store("jot-pics.json", [...load("jot-pics.json", []), ...photos.map((pid) => ({ pid, id: j.id }))]); } Z.tag = ""; search(false); paint(); return j; }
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
  const gone = (j) => { (j.photos || []).forEach(qpDrop); put({ id: j.id, deleted: true }); if (Z.open === j.id) Z.open = Z.mode = ""; };
  const ACTS = {
    cancel() { Z.mode = ""; }, shut, older() { Z.more += 60; }, pen() { compose(); }, find() { search(!Z.find); },
    menu() { Z.menu = true; }, pname() { Z.mode = "pname"; Z.menu = false; },
    again(j) { const l = listOf(j); l.items.forEach((i) => { i.on = false; }); put({ id: j.id, body: listBody(l) }); },
    clear(j) { const l = listOf(j), was = j.body; l.items = l.items.filter((i) => !i.on); put({ id: j.id, body: listBody(l) }); toast("Removed", () => { put({ id: j.id, body: was }); paint(); }); },
    async copyq(j) { await copy(j.body); toast("Copied"); },
    out(j) { const s = j.stack, name = j.name; put({ id: j.id, stack: "", name: "" }); shut(); toast("Off the pile", () => { put({ id: j.id, stack: s, name }); paint(); }); },
    async pin(j) { const mine = pile(j), c = await pick("Pin it to which note?", live().filter((x) => !mine.includes(x) && x.todo !== 2).sort((x, y) => !!y.keep - !!x.keep || y.created_at - x.created_at).map((x) => [x.keep ? x.name : say(x), x.keep ? "Kept" : when(x.created_at), x.id])); if (c && join(get(j.id), get(c))) shut(); },
    alist(j) { const ls = j.body.split("\n").map((l) => l.trim()).filter(Boolean), tags = ls.filter((l) => /^(#\S+\s*)+$/.test(l)), rest = ls.filter((l) => !tags.includes(l)), h = rest.length > 1 && /:$/.test(rest[0]) ? rest.shift().slice(0, -1) : "List"; put({ id: j.id, todo: 0, body: listBody({ head: [h, ...tags].join(" "), items: rest.map((l) => ({ t: bare(l), on: false })).filter((i) => i.t) }) }); Z.menu = false; },
    aquote(j) { const m = j.body.trim().match(/^([\s\S]+?)\n\s*[—–-]+\s*(.+)$/); put({ id: j.id, todo: 0, body: quoteBody({ t: m ? m[1] : j.body, who: m ? m[2] : "" }) }); Z.menu = false; },
    aplain(j) { put({ id: j.id, body: listOf(j) ? plain(j) : j.body.replace(/^“([\s\S]+)”/, "$1") }); Z.menu = false; }, edit(j) { Z.open = j.id; Z.mode = "edit"; Z.menu = false; }, keep(j) { Z.mode = "name"; Z.menu = false; },
    todo(j) { put({ id: j.id, todo: j.todo ? 0 : 1 }); Z.open = ""; toast(j.todo ? "On your to-do list" : "Not a to-do any more"); },
    async del(j) { if (await askYes(j.keep ? `Delete ${j.name}?` : "Delete this jot?", "It goes from the computer too.", "Delete")) gone(j); },
    unkeep(j) { put({ id: j.id, keep: false, body: textOf(j), parts: [], name: "" }); },
    addver(j) { const f = $("#view .jt-open form"); if (f) commit(f); put({ id: j.id, parts: [...parts(j), { n: `Version ${parts(j).length + 1}`, t: "" }] }); Z.mode = "edit"; const x = $("#view .jt-open"); if (x) x._m = ""; },
    async review(j) { const l = await pick("Which one is it about?", Journal.rows()); if (!l) return; Journal.addEntry(l, plain(j)); gone(j); toast(`Added to your journal, under ${l.title}`); },
    shop(j) { shut(); Catalogue.find(textOf(j).replace(/(^|\s)#[\p{L}\d_-]+/gu, "").trim().split("\n")[0].slice(0, 120)); },
    async ws(j) {
      let ps; try { ps = (await api("GET", "/sync/ws")).projects; } catch (e) { return toast(e.offline ? "That needs the computer." : e.message); }
      if (!ps.length) return toast("You have no projects yet: make one on the computer.");
      const p = await pick("Which project is it for?", ps.map((x) => [x.name, "", x])); if (!p) return;
      try { await api("POST", `/sync/ws/${p.id}/todo`, { text: plain(j) }); } catch (e) { return toast(e.offline ? "That needs the computer." : e.message); }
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
    const it = e.target.closest?.("[data-jt-item]"); if (it) { const j = get(it.dataset.id), l = j && listOf(j); if (l && l.items[+it.dataset.jtItem]) { l.items[+it.dataset.jtItem].on = it.checked; put({ id: j.id, body: listBody(l) }); } return paint(); }
    const k = e.target.closest?.("[data-jt-tick]"); if (k) { const id = k.dataset.jtTick; put({ id, todo: k.checked ? 2 : 1 }); if (k.checked) toast("Ticked off", () => { put({ id, todo: 1 }); paint(); }); return paint(); }
    const inp = e.target.closest?.("input[data-qphoto]"); if (!inp || !inp.files.length) return;
    const to = inp.dataset.qphoto, fs = [...inp.files], pids = []; inp.value = "";
    for (const f of fs) try { const data = await shrink(f), pid = cid(); store(`qp-${pid}.json`, data); pids.push(pid); } catch (err) { toast(err.message); }
    if (!pids.length) return;
    if (to === "new") { const t = $("#qText"); add(t ? t.value.trim() : "", pids); if (t) t.value = ""; Z.draft = ""; Z.open = ""; paint(); }
    else { const j = get(to); if (!j) return; put({ id: to, photos: [...(j.photos || []), ...pids] }); store("jot-pics.json", [...load("jot-pics.json", []), ...pids.map((pid) => ({ pid, id: to }))]); const f = $("#view .jt-open form"); if (f) commit(f); Z.mode = ""; paint(); }
    toast(pids.length > 1 ? `${pids.length} photos added` : "Photo added");
  });
  function see1(id) {
    const j = get(id); if (!j) return;
    Z.open = id; Z.mode = ""; Z.menu = false; Z.ver = 0;
    if (j.keep) { j.used = (j.used || 0) + 1; save(); api("POST", `/sync/jots/${id}/used`, {}).catch(() => {}); }
    paint();
  }
  document.addEventListener("click", async (e) => {
    const t = e.target, a = t.closest?.("[data-jt]");
    if (a) {
      const j = a.dataset.id ? get(a.dataset.id) : null; if (a.dataset.id && !j) return;
      await ACTS[a.dataset.jt](j); paint();
      const f = $({ edit: "#view .jt-open textarea", keep: "#view .jt-open input[name=n]", pen: "#qText" }[a.dataset.jt] || "#none"); if (f) { f.focus(); f.setSelectionRange(f.value.length, f.value.length); }
      return;
    }
    const kd = t.closest?.("[data-jt-kind]"); if (kd) { keepText(); Z.kind = kd.dataset.jtKind; paint(); return $("#qText")?.focus(); }
    const o = t.closest?.("[data-jt-open]"); if (o && Z.open) shut(); if (o) return see1(o.dataset.jtOpen);
    if (t.classList?.contains("jt-open")) { shut(); return paint(); }                      // (a tap beside the note closes it)
    const v = t.closest?.("[data-jt-ver]"); if (v) { Z.ver = +v.dataset.jtVer; return paint(); }
    const g = t.closest?.("[data-jt-tag]"); if (g) { if (Z.open) shut(); search(false); Z.tag = Z.tag === g.dataset.jtTag ? "" : g.dataset.jtTag; return paint(); }
    const c = t.closest?.("[data-jt-copy]"); if (c) { await copy(c.textContent.trim()); return toast("Copied"); }
    const p = t.closest?.("[data-jt-pic]"); if (p) return see(p.dataset.jtPic, p.dataset.id);
    const w = t.closest?.("[data-jt-write]"); if (w && !t.closest("button") && !String(getSelection())) { ACTS.edit(get(w.dataset.jtWrite)); paint(); $("#view .jt-open textarea")?.focus(); }     // (a tap on the words: change them)
  });
  document.addEventListener("input", (e) => { if (e.target.id === "qText" && Z.open === "new") Z.draft = e.target.value; if (e.target.matches?.(".jt-find")) { Z.q = e.target.value; paint(); } });
  document.addEventListener("submit", (e) => {
    const f = e.target.closest?.("[data-jt-form]"); if (!f) return;
    e.preventDefault(); if (Dictate.active) Dictate.end();
    const k = f.dataset.jtForm, id = f.dataset.id;
    if (k === "item") { more(get(id)); paint(); const t = $("#jtItem"); t?.focus(); t?.scrollIntoView({ block: "nearest" }); return; }      // (a submit, not the Enter key: Android's keyboard is still composing the word then)
    if (k === "new") { const body = shape(Z.kind, f.elements.t.value, f.elements.h ? f.elements.h.value : ""); if (!body) return toast("Write something first."); Z.draft = Z.head = Z.open = Z.kind = ""; add(body); return; }
    if (k === "pname") { const n = f.elements.n.value.trim(); pile(get(id)).forEach((j) => put({ id: j.id, name: n })); Z.mode = ""; return paint(); }
    if (k === "keep") { put({ id, keep: true, todo: 0, stack: "", name: f.elements.n.value.trim(), parts: [{ n: "", t: get(id).body }] }); Z.ver = 0; }
    else if (commit(f) === null) return toast("Nothing left in it: use Delete instead.");
    Z.mode = ""; paint();
  });
  /* the big 🎙: said into an empty box, it's saved straight away (one hand, no reaching) */
  const said = (t) => { if (t) { const x = $("#qText"); const kind = Z.kind, h = x?.form?.elements.h; const body = shape(kind, kind === "list" ? t.replace(/,\s*/g, "\n") : t, h ? h.value : ""); if (x) x.value = ""; Z.draft = Z.head = Z.open = Z.kind = ""; add(body); toast(kind === "list" ? "List saved" : kind ? "Quote saved" : "Jot saved"); } };
  /* from the search over everything: the jots page with those words, and the Keeper opened */
  function look(q, id) { Journal.page("jots"); Z.tag = ""; search(!!q, q); if (get(id)) see1(id); else paint(); }
  /* Back closes the note first */
  const back0 = window.Native.onBack;
  window.Native.onBack = () => { if (S.tab === "journal" && Z.open && $("#view .jt") && $("#sheet").hidden && !Reader.open) { shut(); paint(); return true; } return back0 ? back0() : false; };
  return { render, push, merge, query, said, add, look, compose, list: live };
})();
