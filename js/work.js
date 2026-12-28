/* The Workstation on the phone (2026-12-27, the user's picks: 1C 2B 3C 4A 5B 6B 7C 8A 9A 10A 11A 12A 13A). The same projects
   as on the computer, through /sync/ws. This file: the frame, the first page, a project's page, plan, notes, files,
   sources. workdesk.js: slides, storyboard, log, results, corkboard, drawing, writing. What's typed is kept on the phone
   until the computer has it (UNSENT), so nothing is lost when it's out of reach. */
window.WS = (() => {
  const P = "/sync/ws", X = { list: load("ws-list.json", []), stacks: load("ws-stacks.json", []), st: null, p: null, tool: null, view: null, root: null };
  const TOOLS = { todo: ["Plan", "M4 6l2 2 3-4M4 14l2 2 3-4M12 6h8M12 14h8M4 21h16"], note: ["Notes", "M6 3h9l4 4v14H6zM9 11h7M9 15h7"], file: ["Files", "M3 6h6l2 3h10v11H3z"], deck: ["Slides", "M3 4h18v12H3zM12 16v5M8 21h8"], story: ["Storyboard", "M3 5h18v14H3zM8 5v14M16 5v14M3 12h18"], log: ["Log", "M9 3h6M10 3v6l-6 11h16L14 9V3M7 15h10"], data: ["Results", "M4 20V10M10 20V4M16 20v-7M22 20H2"], board: ["Corkboard", "M12 14v7M8 3h8l-1 6 3 5H6l3-5z"], draw: ["Drawing", "M4 20l1-5L16 4l4 4L9 19z"], tex: ["Writing", "M5 4h14M12 4v16M8 20h8"], src: ["Sources", "M5 4h5v16H5zM10 4h4v16h-4zM15 5l4-1 3 15-4 1z"] };
  const NEW = { note: "note", deck: "set of slides", story: "storyboard", log: "log", data: "table of results", board: "corkboard", draw: "drawing", tex: "writing" };
  const KINDS = { any: ["Anything", ["todo", "note", "board", "file", "draw"]], homework: ["Homework", ["file", "note", "todo", "tex"]], talk: ["Presentation", ["deck", "note", "todo", "board", "file", "draw"]], story: ["Storyboard", ["story", "note", "board", "draw", "todo", "file"]], experiment: ["Experiment", ["note", "log", "data", "todo", "file", "board"]], writing: ["Writing", ["tex", "draw", "board", "src", "note", "todo", "file"]] };
  const PHOTOS = [["weic2216b", "Pillars of Creation", "NASA, ESA, CSA, STScI; J. DePasquale, A. Koekemoer, A. Pagan (STScI), CC BY 4.0"], ["PIA01492", "Neptune", "NASA/JPL"], ["PIA16884", "NGC 602", "NASA/CXC/JPL-Caltech/STScI"], ["PIA04866", "Jupiter", "NASA/JPL/Space Science Institute"], ["weic2218a", "Pillars in infrared", "NASA, ESA, CSA, STScI, J. DePasquale (STScI), A. Pagan (STScI), CC BY 4.0"], ["PIA00407", "Mars", "NASA/JPL/USGS"], ["potm2604a", "Spiral galaxy", "ESA/Webb, NASA & CSA, A. Leroy, CC BY 4.0"], ["PIA03606", "Crab Nebula", "NASA/ESA/JPL/Arizona State Univ"], ["weic2514a", "NGC 6072", "NASA, ESA, CSA, STScI, CC BY 4.0"], ["weic2602a", "Uranus", "ESA/Webb, NASA, CSA, STScI, P. Tiranti, H. Melin, M. Zamani (ESA/Webb), CC BY 4.0"], ["weic2518a", "Pismis 24", "NASA, ESA, CSA, and STScI, A. Pagan (STScI), CC BY 4.0"], ["PIA19952", "Pluto", "NASA/Johns Hopkins University Applied Physics Laboratory/Southwest Research Institute"], ["weic2620a", "NGC 7129", "NASA, ESA, CSA, STScI; Image Processing: A. Pagan (STScI), CC BY 4.0"], ["as17-148-22727", "Earth", "NASA"], ["potm2602a", "Red spiral galaxy", "ESA/Webb, NASA & CSA, A. Leroy, CC BY 4.0"], ["PIA11667", "Saturn", "NASA/JPL/Space Science Institute"], ["weic2513a", "Cat's Paw Nebula", "NASA, ESA, CSA, STScI, CC BY 4.0"], ["PIA03149", "The Sun", "ESA/NASA/SOHO"], ["weic2519a", "Jets of a young star", "NASA, ESA, CSA, STScI, Y. Cheng (NAOJ), J. DePasquale (STScI), CC BY 4.0"], ["PIA15416", "Andromeda", "NASA/JPL-Caltech"]];
  const cover = (n) => `img/covers/${PHOTOS[(n || 0) % PHOTOS.length][0]}.webp`, ic = (d, z = 24) => `<svg viewBox="0 0 24 24" width="${z}" height="${z}" aria-hidden="true"><path d="${d}"/></svg>`;
  const I = { back: "M15 5l-7 7 7 7", plus: "M12 5v14M5 12h14", more: "M5 12h.01M12 12h.01M19 12h.01", go: "M9 5l7 7-7 7", down: "M5 9l7 7 7-7", find: "M17 11a6 6 0 1 1-12 0 6 6 0 0 1 12 0zM15.5 15.5L20 20", cam: "M3 7h18v13H3zM8 7l2-3h4l2 3M15.5 13.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0z", play: "M7 4l13 8-13 8z", undo: "M9 7L4 12l5 5M4 12h11a5 5 0 0 1 0 10", x: "M6 6l12 12M18 6L6 18", check: "M5 12l5 5 9-11", link: "M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1", list: "M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01" };
  const uid = () => Math.random().toString(16).slice(2, 10), at = (r = "", id) => `${P}/${id || X.p.id}${r}`, net = (r, id) => "/net" + at(r, id), fig = (f) => net(`/figures/${encodeURIComponent(f)}`);
  const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); }, plus = (n) => { const d = new Date(today() + "T12:00"); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
  const away = (d) => Math.round((new Date(d + "T12:00") - new Date(today() + "T12:00")) / 864e5);
  const day = (d) => { const n = away(d); return n === 0 ? "Today" : n === 1 ? "Tomorrow" : n === -1 ? "Yesterday" : new Date(d + "T12:00").toLocaleDateString([], n > 1 && n < 7 ? { weekday: "long" } : { month: "short", day: "numeric" }); };
  const due = (d) => (d ? `<em class="ws-due ${away(d) < 0 ? "late" : away(d) < 2 ? "soon" : ""}">${esc(day(d))}</em>` : "");
  const oops = (e) => toast(e.offline ? "That needs the computer." : e.message || String(e));
  const docs = (k) => X.p.docs.filter((d) => d.kind === k), docOf = (k) => docs(k).find((d) => d.id === (X.last[X.p.id] || {})[k]) || docs(k)[0];
  X.last = load("ws-last.json", {}); X.got = {}; X.now = null;
  const remember = (k, id) => { (X.last[X.p.id] = X.last[X.p.id] || {})[k] = id; store("ws-last.json", X.last); };

  /* ---------------------------------------------------------------- the frame: a page with its head, kept while it's in view */
  function page(cls, small, title, right, html) {
    if (X.view) { const v = X.view; X.view = null; v.leave && v.leave(); }
    const r = X.root; r.className = "ws " + cls.split(" ").map((c) => "p-" + c).join(" "); document.documentElement.dataset.ws = X.p ? "in" : "first"; r.dataset.at = X.tool || (X.p ? "project" : "first");
    r.innerHTML = `<header class="ws-head">${small == null ? "" : `<button class="ws-ib plain" data-w="back" aria-label="Back">${ic(I.back, 26)}</button>`}<div class="ws-ti">${small == null ? "" : `<small><span>${esc(small)}</span><i class="ws-st" aria-live="polite"></i></small>`}<h2>${title}</h2></div>${right || ""}</header>${html}`;
    return r;
  }
  const ib = (w, icon, label, cls = "", z = 24) => `<button class="ws-ib ${cls}" data-w="${w}" aria-label="${label}">${ic(icon, z)}</button>`;
  const status = (t) => { const s = X.root && X.root.querySelector(".ws-st"); if (s) s.textContent = t ? " · " + t : ""; };
  // a window at the bottom; the answers are buttons with data-a. ask() -> the answer, or null
  function ask(html, then) { const w = handyCard("wsc", html); return new Promise((ok) => { let out = null; w.onclosed = () => ok(out); w.addEventListener("click", (e) => { const b = e.target.closest("[data-a]"); if (b) { out = b.dataset.a; w.close(); } }); w.addEventListener("submit", (e) => { e.preventDefault(); out = Object.fromEntries(new FormData(e.target)); w.close(); }); if (then) then(w); }); }
  const row = (a, label, sub, cls = "") => `<button class="ws-row ${cls}" data-a="${esc(a)}"><b>${esc(label)}</b>${sub ? `<small>${esc(sub)}</small>` : ""}</button>`;
  const seg = (name, l, v) => `<div class="ws-seg" data-seg="${name}">${l.map(([k, n]) => `<button type="button" data-v="${esc(k)}" aria-pressed="${String(v) === String(k)}">${esc(n)}</button>`).join("")}</div>`;
  const choose = (accept, many, cam) => new Promise((ok) => { const i = document.createElement("input"); i.type = "file"; if (accept) i.accept = accept; i.multiple = !!many; if (cam) i.setAttribute("capture", "environment"); i.style.display = "none"; i.onchange = () => { ok([...i.files]); i.remove(); }; i.oncancel = () => { ok([]); i.remove(); }; document.body.append(i); i.click(); });
  const small = (f, most = 2400) => new Promise((ok, no) => { const u = URL.createObjectURL(f), i = new Image(); i.onload = () => { const k = Math.min(1, most / Math.max(i.width, i.height)), c = document.createElement("canvas"); c.width = Math.round(i.width * k); c.height = Math.round(i.height * k); const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(i, 0, 0, c.width, c.height); URL.revokeObjectURL(u); ok(c.toDataURL("image/jpeg", 0.88)); }; i.onerror = () => { URL.revokeObjectURL(u); no(new Error("That isn't a picture this phone can read.")); }; i.src = u; });
  const figure = async (data, name) => (await api("POST", at("/phone-figure"), { data, name })).file.replace(/^figures\//, "");
  /* a picture for a slide, a panel, a try or a note -> its name in the project's figures/ (null: none) */
  async function picture(o = {}) {
    const a = await ask(`<h3>${o.now ? "Picture" : "Add a picture"}</h3>${row("cam", "Take a photo")}${row("pick", "From the phone")}${X.p.files.length || sharedFiles().length ? row("files", "From this project's files") : ""}${o.sketch ? row("sketch", o.now ? "Draw on it" : "Sketch it") : ""}${o.now ? row("none", "Take it off", "", "danger") : ""}<button class="btn" data-x>Cancel</button>`);
    if (!a) return undefined; if (a === "none") return null; if (a === "sketch") return o.sketch();
    if (a === "files") { const [g] = await pickFiles("Use it", (f) => /^(image|pdf|office)$/.test(f.kind), true); if (!g) return undefined; try { const [n] = (await api("POST", at("/put"), { from: g.of, files: g.ids, to: "figure" })).names; if (!n) toast("That file can't be shown as a picture."); return n; } catch (e) { oops(e); return undefined; } }
    const [f] = await choose("image/*", false, a === "cam"); if (!f) return undefined;
    toast("Sending the picture…"); try { const n = await figure(await small(f), (f.name || "photo").replace(/\.\w+$/, "") + ".jpg"); toast("The picture is in"); return n; } catch (e) { oops(e); return undefined; }
  }

  /* ---------------------------------------------------------------- documents: read, kept on the phone, saved as you go */
  const UNSENT = load("ws-unsent.json", {}), keepUnsent = () => store("ws-unsent.json", UNSENT);
  const put = (id, u) => (u.kind === "board" ? api("PUT", `${P}/${u.pid}/board/${id}`, u.body) : u.kind === "draw" ? api("POST", `${P}/${u.pid}/doc/${id}/merge`, u.body) : api("PUT", `${P}/${u.pid}/doc/${id}`, { ...u.body, rev: u.rev }));
  // MARKS: which version of each document this phone has; the computer tells when one is newer (live, below)
  const MARKS = load("ws-marks.json", {}); let mt = 0; const cache = (id, c, mark) => { store(`ws-doc-${id}.json`, c); if (mark) MARKS[id] = mark; else delete MARKS[id]; clearTimeout(mt); mt = setTimeout(() => store("ws-marks.json", MARKS), 200); };
  const typing = () => { const a = document.activeElement; return !!document.querySelector(".ws-over,.wsc") || (!!a && X.root && X.root.contains(a) && (a.isContentEditable || a.matches("input,textarea")) && Date.now() - (X.typed || 0) < 4000); };
  document.addEventListener("input", () => { X.typed = Date.now(); }, true);
  // o: word (text, data), draw(content, first), read(); for the corkboard and drawings also their own body(), took(answer), again(unsent), busy()
  function keeper(d, o) {
    let rev = null, timer = 0, busy = null, dirty = false, dead = false, shown = false, pulling = false;
    const file = `ws-doc-${d.id}.json`, ask1 = () => (d.kind === "board" ? api("GET", at(`/board/${d.id}`)) : api("GET", at(`/doc/${d.id}?from=phone`))), idle = () => !dead && !dirty && !busy && !UNSENT[d.id];
    const k = {
      // what the phone has is there at once; the computer is only asked when it has something newer
      async open() {
        const u = UNSENT[d.id]; let c = load(file, null); const mark = X.now && X.now.docs[d.id];
        if (!c && !u) { try { c = await ask1(); cache(d.id, c, mark); } catch (e) { if (e.offline) throw new Error("This hasn't been opened on the phone before, and the computer can't be reached."); throw e; } if (dead) return; }
        rev = u ? u.rev : c.rev; if (u) { dirty = true; timer = setTimeout(k.flush, 300); }
        o.draw(u && !o.again ? u.body[o.word] : o.word ? c[o.word] : c || { items: [], strings: [], scene: {} }, true); if (u && o.again) o.again(u.body); shown = true;
        if (!u && (!mark || MARKS[d.id] !== mark)) k.pull(mark);
      },
      // newer on the computer: taken over, unless something here isn't saved yet or is being written this moment
      async pull(mark) {
        if (!shown || pulling || dead) return; if (!idle() || typing() || (o.busy && o.busy())) { clearTimeout(k.later); k.later = setTimeout(() => k.pull(X.now && X.now.docs[d.id]), 1500); return; }
        if (mark && MARKS[d.id] === mark) return; pulling = true;
        try { const c = await ask1(); if (!idle() || typing()) return; cache(d.id, c, mark); if (c.rev === undefined || c.rev !== rev) { rev = c.rev; const sc = X.root.querySelector(".ws-scroll"), y = sc && sc.scrollTop; o.draw(o.word ? c[o.word] : c, false); if (sc && sc.isConnected) sc.scrollTop = y; } status(""); }
        catch (e) { if (e.offline) status("Computer out of reach"); else if (e.status !== 404) oops(e); } finally { pulling = false; }
      },
      touch(ms = 350) { dirty = true; UNSENT[d.id] = { pid: X.p.id, kind: d.kind, name: d.name, rev, body: o.body ? o.body() : { [o.word]: o.read() }, at: Date.now() }; clearTimeout(k.kt); k.kt = setTimeout(keepUnsent, 250); status("Saving…"); clearTimeout(timer); timer = setTimeout(k.flush, ms); },
      async flush() {
        clearTimeout(timer); timer = 0; if (busy) { await busy; } if (!dirty || !UNSENT[d.id]) return true;
        dirty = false; const u = UNSENT[d.id], was = u.at; let good = true;
        busy = (async () => {
          try {
            const r = await put(d.id, u);
            if (r.conflict) { good = false; const mine = dead ? null : await ask(`<h3>This was also changed on the computer</h3><p>Which one goes on? The other isn't kept, so copy anything you need from it first.</p>${row("mine", "What's on this phone")}${row("theirs", "What's on the computer")}`); if (mine === "mine") { u.rev = rev = r.rev; dirty = true; UNSENT[d.id] = u; } else if (mine === "theirs") { delete UNSENT[d.id]; rev = r.rev; cache(d.id, { text: r.text, rev }); o.draw(r.text, false); } return; }
            if (r.rev) { rev = r.rev; if (UNSENT[d.id]) UNSENT[d.id].rev = rev; }
            cache(d.id, d.kind === "board" || d.kind === "draw" ? r : { ...load(file, {}), ...u.body, rev }, r.mark);
            if (UNSENT[d.id] && UNSENT[d.id].at === was) { delete UNSENT[d.id]; if (!dead) status("Saved"); } if (o.took && !dead) o.took(r, u.body);
            if (r.other) toast("This was also changed on the computer. That version is under ⋯, Older versions.");
          } catch (e) { good = false; dirty = true; if (!dead) { status(e.offline ? "Kept on this phone" : "Not saved"); if (!e.offline) oops(e); timer = setTimeout(k.flush, 15000); } }
          finally { keepUnsent(); }
        })(); await busy; busy = null; if (dirty && good && !timer) return k.flush(); return good;
      },
      leave() { k.flush(); dead = true; clearTimeout(timer); clearTimeout(k.later); }, get rev() { return rev; },
    };
    return k;
  }
  /* What changes on the computer shows here by itself: one question stays open (/marks), answered the moment something in
     the open project changes. Only while the Workstation is on the screen. */
  async function live() {
    const me = (X.liveNo = (X.liveNo || 0) + 1), pid = X.p.id, on = () => me === X.liveNo && X.p && X.p.id === pid && S.tab === "work" && !document.hidden && X.root && X.root.isConnected; let out = false;
    while (on()) {
      const t0 = Date.now(); try {
        const m = await api("GET", at(`/marks?wait=${X.now && !out ? 20 : 0}&have=${X.now ? X.now.all : ""}`, pid)); if (!on()) break; const was = X.now; X.now = m;
        if (out) { out = false; if (X.view && X.view.k) X.view.k.flush(); sendWaiting(); }
        const v = X.view; if (v && v.doc && m.docs[v.doc] && m.docs[v.doc] !== MARKS[v.doc]) v.k.pull(m.docs[v.doc]);
        if (!was || was.all !== m.all) { if (was && (was.p !== m.p || !X.tool)) refresh(); else if (Object.entries(m.docs).some(([i, x]) => MARKS[i] !== x)) ahead(pid); }
      } catch (e) { if (e.status === 404) return; out = true; }
      if (!on()) break; const dt = Date.now() - t0; if (out) await new Promise((ok) => setTimeout(ok, 4000)); else if (dt < 250) await new Promise((ok) => setTimeout(ok, 250));
    }
    if (me === X.liveNo) X.liveNo++;
  }
  const refresh = () => { clearTimeout(X.rt); X.rt = setTimeout(() => X.p && project(X.p.id, true), 60); };
  // a project with everything in it the phone hasn't got as it is now. quiet: fetched ahead
  async function fetchProject(id, quiet) {
    const have = {}; for (const [i, m] of Object.entries(MARKS)) if (load(`ws-doc-${i}.json`, null)) have[i] = m;
    const p = await api("POST", at("/glance", id), { have, quiet: !!quiet }), full = p.full || {}; delete p.full; const m = p.marks; delete p.marks; store(`ws-project-${id}.json`, p);
    for (const [i, f] of Object.entries(full)) if (!UNSENT[i] && !(X.view && X.view.doc === i)) cache(i, f.doc, f.mark); return [p, m];
  }
  let going = false; async function ahead(id) { if (going) return; going = true; try { await fetchProject(id, true); } catch (e) {} finally { going = false; } }
  async function sendWaiting() { for (const [id, u] of Object.entries(UNSENT)) { if (X.view && X.view.doc === id) continue; try { const was = u.at, r = await put(id, u); if (!r.conflict && UNSENT[id] && UNSENT[id].at === was) { delete UNSENT[id]; keepUnsent(); } } catch (e) { if (e.offline) return; if (e.status === 404) { delete UNSENT[id]; keepUnsent(); toast(`“${u.name}” isn't on the computer any more, so what you changed in it couldn't be saved.`); } } } }

  /* ================================================================ 1. the first page: one project up front, the others under it */
  const kindLine = (x) => [x.kind && x.kind !== "any" ? (KINDS[x.kind] || KINDS.any)[0] : "Project", x.deadline ? `due ${day(x.deadline).replace(/^To/, "to")}` : ""].filter(Boolean).join(", ");
  // projects that belong together are a stack (a class's homework, one thing's experiments): X.list has each one's "stack", X.stacks their names and shared files
  const inIt = (sid) => { const l = X.list.filter((x) => x.stack === sid), late = (x) => (x.deadline && away(x.deadline) < 0 && !x.todo ? 1 : 0), d = (x) => (late(x) ? "9999" : x.deadline || (x.next && x.next[0] ? x.next[0].due : "9998")); return l.sort((a, b) => d(a).localeCompare(d(b))); };
  const stackOf = (id) => X.stacks.find((s) => s.id === id), when = (x) => x.deadline || (x.next && x.next[0] ? x.next[0].due : ""), steps = (x, n) => (x.first || x.next || []).slice(0, n).map((t) => `<label class="ws-step"><span>${esc(t.text)}</span>${due(t.due)}<input type="checkbox" data-tick="${esc(t.id)}" data-of="${esc(x.id)}" aria-label="Done: ${esc(t.text)}"></label>`).join("");
  const units = () => { const seen = new Set(), out = []; for (const x of X.list) { const s = x.stack && stackOf(x.stack); if (!s) out.push({ x }); else if (!seen.has(s.id)) { seen.add(s.id); out.push({ s, l: inIt(s.id) }); } } for (const s of X.stacks) if (!seen.has(s.id)) out.push({ s, l: [] }); return out; };
  const hole = (x, n) => `<img alt="" ${n ? 'loading="lazy"' : ""} src="${cover(x.look)}">`;
  function oneCell(x, wide) { const t = (x.first || x.next || [])[0]; return `<div class="w1-c one${wide ? " wide" : ""}" data-pj="${esc(x.id)}">${hole(x)}<button class="w1-o" data-pjo="${esc(x.id)}" aria-label="Open ${esc(x.name)}"></button><div class="w1-t"><b>${esc(x.name)}</b>${wide ? `<small>${esc(kindLine(x))}</small>${steps(x, 2)}` : t || when(x) ? `<span>${esc(t ? t.text : "")}${due(when(x))}</span>` : `<span>${esc(x.about || kindLine(x))}</span>`}</div></div>`; }
  function stackCell({ s, l }) { const t = l[0]; return `<div class="w1-c st" data-st="${esc(s.id)}">${l[2] ? `<i class="u3">${hole(l[2], 1)}</i>` : ""}${l[1] ? `<i class="u2">${hole(l[1], 1)}</i>` : ""}<i class="u1">${t ? hole(t) : ""}${t ? `<span><b>${esc(t.name)}</b>${due(when(t))}</span>` : ""}</i><b class="w1-n">${esc(s.name)}</b><button class="w1-o" data-stack="${esc(s.id)}" aria-label="Open the stack ${esc(s.name)}"></button></div>`; }
  function first() {
    X.p = null; X.tool = null; if (lift) return; if (X.st && stackOf(X.st)) return stackPage(); X.st = null; const U = units(), one = U.length === 1 && U[0].x, odd = U.length % 2 ? U.findIndex((u) => u.x) : -1; if (odd >= 0) U.unshift(...U.splice(odd, 1));
    const top = X.root.querySelector(".ws-scroll"), y = top && X.root.dataset.at === "first" ? top.scrollTop : 0;
    page("first", null, "Workstation", ib("new", I.plus, "New project", "main"), !U.length ? `<div class="ws-none"><b>${X.asked ? "Your first project" : "Getting your projects…"}</b>${X.asked ? `<p>A project keeps its plan, notes, files, drawings and writing together, here and on the computer.</p><button class="btn primary" data-w="new">Start a project</button>` : ""}</div>` : one ? `<div class="w1">
      <div class="w1-big"><img alt="" src="${cover(one.look)}"><div class="w1-t"><b data-w="open">${esc(one.name)}</b><small>${esc(kindLine(one))}</small>${steps(one, 3) || (one.about ? `<p>${esc(one.about)}</p>` : "")}</div></div>
      <button class="btn primary w1-go" data-w="open">Open it</button></div>`
      : `<div class="ws-scroll"><div class="w1s">${U.map((u, n) => (u.x ? oneCell(u.x, (n === 0 && odd >= 0) || (U.length < 4 && !X.stacks.length)) : stackCell(u))).join("")}</div>${X.stacks.length || X.list.length < 2 ? "" : `<p class="ws-hint">Things that belong together, like a class's homework? Hold one and drop it on another.</p>`}</div>`);
    if (y) X.root.querySelector(".ws-scroll").scrollTop = y;
  }
  /* a stack, open: its projects like cards in a wallet, one pulled out at a time, the next one due first */
  function stackPage() {
    const s = stackOf(X.st), l = inIt(s.id); if (!l.some((x) => x.id === X.out) && X.out !== "") X.out = l[0] ? l[0].id : ""; const top = X.root.querySelector(".ws-scroll"), y = top && X.root.dataset.at === "stack" ? top.scrollTop : 0;
    page("stack", "Workstation", esc(s.name), ib("stmenu", I.more, "More about this stack", "dots") + ib("new", I.plus, `New in ${esc(s.name)}`, "main"), `<div class="ws-scroll"><div class="w14">${l.map((x) => { const on = x.id === X.out; return `<section class="w14-c${on ? " on" : ""}" data-pj="${esc(x.id)}">${hole(x)}<button class="w14-h" data-out="${esc(x.id)}" aria-expanded="${on}"><b>${esc(x.name)}</b>${due(when(x))}</button>${on ? `<div class="w14-b">${steps(x, 4) || `<p>${esc(x.about || "No steps in its plan yet.")}</p>`}<div class="ws-foot in"><button class="btn primary" data-pjo="${esc(x.id)}">Open it</button><button class="btn dots" data-pjmenu="${esc(x.id)}" aria-label="More about ${esc(x.name)}">${ic(I.more)}</button></div></div>` : ""}</section>`; }).join("")}</div>
      <section class="w14-f"><h3>Files for the whole stack</h3>${s.files.length ? `<div class="ws-chips">${s.files.slice(-6).reverse().map((f) => `<button data-sf="${esc(f.id)}">${ic(f.kind === "link" ? I.link : f.kind === "image" ? I.cam : TOOLS.file[1], 19)}<span>${esc(f.name.replace(/\.\w{1,5}$/, ""))}</span></button>`).join("")}</div>` : `<p>A syllabus or a formula sheet, say. Every project in the stack can use what's here.</p>`}<button class="btn" data-w="stfiles">${s.files.length ? "All of them, or add one" : "Add a file"}</button></section></div>`);
    X.root.dataset.at = "stack"; if (y) X.root.querySelector(".ws-scroll").scrollTop = y;
  }
  const took = (r) => { X.list = r.projects; X.stacks = r.stacks || []; store("ws-list.json", X.list); store("ws-stacks.json", X.stacks); };
  async function onto(id, on, name, undo) { const r = await api("POST", at("/stack", id), { on, ...(name ? { name } : {}), ...(undo ? { undo: true } : {}) }); took(r); if (!X.p) first(); return r; }
  const pjName = (id) => (X.list.find((x) => x.id === id) || X.p || {}).name || "";
  async function putOn(id, on) {        // (dropped, or picked in the menu)
    const was = (X.list.find((x) => x.id === id) || {}).stack || null; let r; try { r = await onto(id, on); } catch (e) { return oops(e); }
    if (r.made) { const n = await askText("Name the stack", "Like “Physics 201”", "", "Name it"); if (n) try { await api("PATCH", at("", r.stack), { name: n }); const s = stackOf(r.stack); if (s) { s.name = n; s.named = true; } if (!X.p) first(); } catch (e) { oops(e); } }
    toast(`“${pjName(id)}” is in “${(stackOf(r.stack) || {}).name || "the stack"}”`, () => onto(id, was, "", true).catch(oops));
  }
  async function takeOut(id) { const sid = X.list.find((x) => x.id === id).stack, n = (stackOf(sid) || {}).name; try { await onto(id, null); if (X.p && X.p.id === id) delete X.p.stack; toast(`“${pjName(id)}” is on its own again`, async () => { try { await onto(id, stackOf(sid) ? sid : "new", n); } catch (e) { oops(e); } }); } catch (e) { oops(e); } }
  async function whichStack(id) {
    const l = X.list.filter((x) => x.id !== id && !x.stack), a = await ask(`<h3>Stack “${esc(pjName(id))}”</h3>${X.stacks.map((s) => row(s.id, s.name, inIt(s.id).map((x) => x.name).join(", "))).join("")}${row("new", "A new stack")}${l.length ? `<h4>Or with another project</h4>${l.map((x) => row(x.id, x.name)).join("")}` : ""}<button class="btn" data-x>Cancel</button>`); if (!a) return;
    if (a !== "new") return putOn(id, a); const n = await askText("Name the stack", "Like “Physics 201”", "", "Make it"); if (n) try { await onto(id, "new", n); toast(`“${pjName(id)}” is in “${n}”`, () => onto(id, null, "", true).catch(oops)); } catch (e) { oops(e); }
  }
  async function stackMenu() {
    const s = stackOf(X.st), a = await ask(`<h3>${esc(s.name)}</h3>${row("name", "Rename it")}${row("files", "Files for the whole stack")}${row("apart", "Take the stack apart", s.files.length ? "Its projects stay. Its own files go to the computer's “removed” folder." : "Its projects stay, each on its own.", "danger")}<button class="btn" data-x>Close</button>`);
    if (a === "name") { const n = await askText("Rename the stack", "Name", s.name); if (n) try { await api("PATCH", at("", s.id), { name: n }); s.name = n; s.named = true; store("ws-stacks.json", X.stacks); first(); } catch (e) { oops(e); } }
    if (a === "files") stackFiles();
    if (a === "apart" && (await askYes(`Take “${s.name}” apart?`, s.files.length ? "Its projects stay, each on its own. The files that belong to the whole stack are taken away." : "Its projects stay, each on its own.", "Take it apart"))) try { await api("DELETE", at("", s.id)); X.st = null; X.stacks = X.stacks.filter((x) => x !== s); X.list.forEach((x) => { if (x.stack === s.id) x.stack = null; }); first(); getList(); toast(`“${s.name}” is taken apart`); } catch (e) { oops(e); }
  }
  function stackFiles() { const s = stackOf(X.st); X.liveNo = (X.liveNo || 0) + 1; X.now = null; X.p = { id: s.id, is: "stack", name: s.name, docs: [], todos: [], sources: [], off: [], peek: {}, files: s.files, look: (inIt(s.id)[0] || {}).look }; open("file"); live(); }
  /* hold a project until it lifts, then drop it on another or on a stack (as in Jots) */
  let hold = null, lift = null, lifted = 0; const unhold = () => { if (hold) clearTimeout(hold.t); hold = null; };
  function pickUp() {
    const { el, x, y, pid } = hold, r = el.getBoundingClientRect(), g = el.cloneNode(true), sc = el.closest(".ws-scroll"); hold = null; g.classList.add("up"); g.classList.remove("wide"); const w = Math.min(r.width, 190); g.style.cssText = `left:${Math.max(4, Math.min(x - w / 2, innerWidth - w - 4))}px;top:${y - 70}px;width:${w}px`; g.setAttribute("aria-hidden", "true"); g.inert = true;
    document.body.append(g); el.classList.add("gone"); lift = { el, g, x0: x, y0: y, x, y, pid, on: null, sc }; if (navigator.vibrate) navigator.vibrate(12);
    const go = () => { if (!lift) return; const top = lift.y - 150, low = innerHeight - 130 - lift.y, d = top < 0 ? top / 7 : low < 0 ? -low / 7 : 0; if (d) { lift.sc.scrollTop += d; aim(); } lift.raf = requestAnimationFrame(go); }; go();
  }
  function aim() {
    const { g, x, y, x0, y0 } = lift; g.style.transform = `translate(${x - x0}px,${y - y0 - 60}px) rotate(-3deg) scale(.86)`; const on = document.elementsFromPoint(x, y).map((e) => e.closest?.(".w1s .w1-c")).find((e) => e && e !== lift.el) || null;
    if (on !== lift.on) { lift.on?.classList.remove("onto"); on?.classList.add("onto"); lift.on = on; g.classList.toggle("over", !!on); if (on && navigator.vibrate) navigator.vibrate(6); }
  }
  function letGo(drop) { if (!lift) return; const { el, g, on, raf } = lift; cancelAnimationFrame(raf); lift = null; lifted = Date.now(); g.remove(); el.classList.remove("gone"); on?.classList.remove("onto"); if (drop && on) putOn(el.dataset.pj, on.dataset.st || on.dataset.pj); }
  document.addEventListener("pointerdown", (e) => { const el = e.target.closest?.(".w1s .w1-c.one"); unhold(); if (lift) return letGo(false); if (!el || !e.isPrimary || e.button || e.target.closest(".ws-step")) return; hold = { el, x: e.clientX, y: e.clientY, pid: e.pointerId, t: setTimeout(() => { if (hold && hold.el.isConnected) pickUp(); else hold = null; }, 380) }; });
  document.addEventListener("pointermove", (e) => { if (hold && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > 9) unhold(); if (lift && e.pointerId === lift.pid) { lift.x = e.clientX; lift.y = e.clientY; aim(); } });
  document.addEventListener("pointerup", (e) => { unhold(); if (lift && e.pointerId === lift.pid) letGo(true); }); document.addEventListener("pointercancel", () => { unhold(); letGo(false); });
  document.addEventListener("touchmove", (e) => { if (lift && e.cancelable) e.preventDefault(); }, { passive: false }); document.addEventListener("contextmenu", (e) => { if (e.target.closest?.(".w1s .w1-c")) e.preventDefault(); });
  document.addEventListener("click", (e) => { if (lifted && Date.now() - lifted < 80 && e.target.closest?.(".ws")) { e.stopPropagation(); e.preventDefault(); } lifted = 0; }, true);
  async function getList() { X.at = Date.now(); try { const r = await api("GET", P), same = JSON.stringify([r.projects, r.stacks || []]) === JSON.stringify([load("ws-list.json", null), load("ws-stacks.json", [])]); if (lift) return; X.asked = true; took(r); if (!X.p && !(same && X.root && /first|stack/.test(X.root.dataset.at) && X.root.querySelector(".w1,.w1s,.w14"))) first(); sendWaiting(); if (!X.p) { const one = X.list.find((x) => x.id === X.sel) || X.list[0]; for (const x of [one, ...X.list.filter((y) => y !== one).slice(0, 3)]) { if (!x || X.p || X.got[x.id] === x.updated_at) continue; X.got[x.id] = x.updated_at; await ahead(x.id); } } } catch (e) { X.asked = true; if (!X.p) { if (!X.list.length) { first(); X.root.querySelector(".ws-none").innerHTML = `<b>${e.offline ? "The computer can't be reached" : esc(e.message)}</b><p>Your projects live there. Once they've been here, you can read them and go on writing without it.</p><button class="btn" data-w="again">Try again</button>`; } else first(); } } }
  async function create() {
    const s0 = X.st && stackOf(X.st), last = s0 && [...inIt(s0.id)].sort((a, b) => (b.created_at || 0) - (a.created_at || 0))[0]; let kind = (last && last.kind) || "any", to = s0 ? s0.id : "";
    const chips = (d, l, v) => `<div class="ws-chips" ${d}>${l.map(([k, n]) => `<button type="button" data-v="${esc(k)}" aria-pressed="${k === v}">${esc(n)}</button>`).join("")}</div>`;
    const f = await ask(`<form><h3>New project</h3><label class="field"><span>Name</span><input name="name" maxlength="120" autocomplete="off" required></label><p>What is it for? This only picks the tools it opens with.</p>${chips("data-k", Object.entries(KINDS).map(([k, [n]]) => [k, n]), kind)}<p>Does it belong with others, like a class's homework?</p>${chips("data-s", [["", "On its own"], ...X.stacks.map((s) => [s.id, s.name]), ["new", "New stack…"]], to)}<label class="field" data-sn hidden><span>Name of the stack</span><input name="stack_name" maxlength="120" autocomplete="off" placeholder="Physics 201"></label><button class="btn primary">Start it</button><button type="button" class="btn" data-x>Cancel</button></form>`, (w) => { w.querySelector("input").focus(); const on = (sel, then) => { w.querySelector(sel).onclick = (e) => { const b = e.target.closest("[data-v]"); if (!b) return; then(b.dataset.v); w.querySelectorAll(sel + " button").forEach((x) => x.setAttribute("aria-pressed", x === b)); }; }; on("[data-k]", (v) => { kind = v; }); on("[data-s]", (v) => { to = v; const n = w.querySelector("[data-sn]"); n.hidden = v !== "new"; n.querySelector("input").required = v === "new"; if (v === "new") n.querySelector("input").focus(); }); });
    if (!f || !f.name.trim()) return; try { const p = await api("POST", P, { name: f.name.trim(), kind, template: null, ...(to ? { stack: to, stack_name: (f.stack_name || "").trim() } : {}) }); X.sel = p.id; X.st = p.stack || null; X.out = p.id; getList(); await project(p.id); } catch (e) { oops(e); }
  }

  /* ================================================================ 2. a project: everything at a glance */
  const isOn = (k) => { const off = X.p.off || []; return k === "src" ? !off.includes("src") || !off.includes("hl") : !off.includes(k); };
  const order = () => { const f = (KINDS[X.p.kind] || KINDS.writing)[1], n = (k) => (f.includes(k) ? f.indexOf(k) : 50); return Object.keys(TOOLS).sort((a, b) => n(a) - n(b)); };
  async function project(id, quiet) {
    if (!quiet) X.tool = null; const file = `ws-project-${id}.json`, have = X.p && X.p.id === id ? X.p : load(file, null);
    if (have && !quiet) { X.p = have; glance(); } else if (!quiet) { X.p = { id, name: (X.list.find((x) => x.id === id) || {}).name || "", docs: [], todos: [], files: [], sources: [], off: Object.keys(TOOLS), peek: {}, wait: true }; glance(); }
    if (!quiet) X.now = null;
    try { const [p, m] = await fetchProject(id, quiet); if (X.p && X.p.id === id) { const same = X.tool || JSON.stringify(p) === JSON.stringify(X.p); if (X.steps) p.todos = X.p.todos; X.p = p; if (!X.now) X.now = m; if (!X.tool) same || typing() || glance(); else if (X.view && X.view.draw && !document.querySelector(".ws-over,.wsc")) X.view.draw(); if (!quiet) live(); } }
    catch (e) { if (!X.p || X.p.id !== id) return; if (!e.offline) { toast(e.message); X.p = null; return getList(); } if (X.p.wait) { X.p = null; first(); } else { toast("The computer can't be reached. This is how the project was."); live(); } }
  }
  const tile = (k, cls, html) => `<button class="w2-t t-${k} ${cls}" data-tool="${k}"><span class="w2-h">${ic(TOOLS[k][1], 20)}${TOOLS[k][0]}</span>${html || ""}</button>`;
  const STAMP = { yes: "Worked", no: "Didn't work", unsure: "Not sure" };
  const GL = {
    todo() { const l = byDay(X.p.todos.filter((t) => !t.done)).slice(0, 3); return `<div class="w2-t t-todo wide"><button class="w2-h" data-tool="todo">${ic(TOOLS.todo[1], 20)}Plan</button>${l.map((t) => `<label class="ws-step"><span>${esc(t.text)}</span>${due(t.due)}<input type="checkbox" data-tick="${esc(t.id)}" aria-label="Done: ${esc(t.text)}"></label>`).join("") || `<button class="w2-e" data-tool="todo">${X.p.todos.length ? "Everything is done" : "What has to happen first?"}</button>`}</div>`; },
    note(d) { return tile("note", "paper", d ? `<b class="w2-b">${esc(d.name)}</b><small>${esc(d.text || "")}</small>` : ""); },
    data(d) { const y = (d && d.ys) || [], m = Math.max(...y.map(Math.abs), 1e-9); return tile("data", "", y.length ? `<span class="w2-bars">${y.map((v) => `<i style="height:${Math.max(4, Math.abs(v) / m * 100)}%"></i>`).join("")}</span>` : `<small>${d ? "No numbers yet" : ""}</small>`); },
    log(d) { const r = d && d.run; return tile("log", "", r ? `<b class="w2-s">${esc(r.title || "A try")}${r.result ? `<em>${STAMP[r.result]}</em>` : ""}</b><small>${esc(r.next ? "Next: " + r.next : r.saw)}</small>` : `<small>Nothing tried yet</small>`); },
    board(d) { const l = (d && d.cards) || []; if (!l.length) return tile("board", "", `<small>Nothing pinned yet</small>`); const w = (c) => c.w || 210, x0 = Math.min(...l.map((c) => c.x)), y0 = Math.min(...l.map((c) => c.y)), x1 = Math.max(...l.map((c) => c.x + w(c))), y1 = Math.max(...l.map((c) => c.y + 170)); return tile("board", "", `<svg class="w2-map" viewBox="${x0 - 20} ${y0 - 20} ${x1 - x0 + 40} ${y1 - y0 + 40}" aria-hidden="true">${l.map((c) => `<rect x="${c.x}" y="${c.y}" width="${w(c)}" height="150" fill="${c.type === "note" ? NOTE[c.color] || NOTE.yellow : "#fffdf6"}"/>`).join("")}</svg>`); },
    draw(d) { return tile("draw", "", d && (d.elements || []).length && WS.sketchSVG ? WS.sketchSVG(d.elements) : `<small>${d ? "An empty page" : ""}</small>`); },
    tex(d) { return tile("tex", "", d ? `<b class="w2-b">${esc(d.name)}</b><small>${esc((d.parts || []).join(", "))}</small>` : `<small>Nothing written yet</small>`); },
    src() { const l = X.p.sources.slice(0, 4); return tile("src", "", l.length ? `<span class="w2-books">${l.map((s) => { const it = S.items[s.item_id]; return `<i style="--c:${colorFor(it || { title: (s.was || {}).title || "" })}">${it && it.has_cover ? `<img alt="" loading="lazy" src="/cover/${it.id}?v=${esc(it.cover_v || 0)}" onerror="this.remove()">` : `<u>${esc((it || s.was || {}).title || "")}</u>`}</i>`; }).join("")}</span>` : `<small>No books or papers yet</small>`); },
    file() { const l = X.p.files.slice(-4).reverse(); return tile("file", "wide", l.length ? `<span class="w2-files">${l.map((f) => `<i class="k-${esc(f.kind)}">${f.kind === "image" ? `<img alt="" loading="lazy" src="${net(`/files/${f.id}`)}" onerror="this.remove()">` : ""}<u>${esc(f.name)}</u></i>`).join("")}</span>` : `<small>Photos, papers and links go here</small>`); },
    deck(d) { return tile("deck", "wide pic", `${d && d.pic ? `<img alt="" src="${fig(d.pic)}" onerror="this.remove()">` : ""}<b class="w2-b">${esc((d && (d.title || d.name)) || "")}</b>${d ? "" : "<small>No slides yet</small>"}`); },
    story(d) { const l = (d && d.panels) || []; return tile("story", "wide", !l.length ? `<small>No panels yet</small>` : `<span class="w2-film">${l.map((c) => `<i>${c.pic ? `<img alt="" loading="lazy" src="${fig(c.pic)}" onerror="this.remove()">` : `<u>${esc(c.say)}</u>`}</i>`).join("")}</span>`); },
  };
  const NOTE = { yellow: "#fff176", pink: "#f8bbd0", blue: "#b3e5fc", green: "#c5e1a5", orange: "#ffcc80", purple: "#d1c4e9" };
  const byDay = (l) => [...l].sort((a, b) => (a.due || "9999").localeCompare(b.due || "9999"));
  function glance() {
    if (X.p.is === "stack") { X.p = null; return first(); }        // (a stack's files are shown like a project's; it has no page like one)
    const p = X.p, wide = (k) => ["todo", "file", "deck", "story"].includes(k); let on = order().filter(isOn);
    // the plan on top (or under what the project is about), and no holes: a wide tile waits for a pair of small ones
    if (on.includes("todo")) { on = on.filter((k) => k !== "todo"); on.splice(wide(on[0]) && on[0] !== "file" ? 1 : 0, 0, "todo"); }
    { const l = [], wait = []; let n = 0; for (const k of on) { if (!wide(k)) { l.push(k); n++; if (n % 2 === 0) l.push(...wait.splice(0)); } else if (n % 2) wait.push(k); else l.push(k); } on = [...l, ...wait]; }
    const half = on.filter((k) => !wide(k));
    page("glance", p.deadline ? "Due " + day(p.deadline).replace(/^To/, "to") : (KINDS[p.kind] || KINDS.any)[0] === "Anything" ? "Project" : (KINDS[p.kind] || KINDS.any)[0], esc(p.name), ib("tools", I.plus, "Show or hide tools") + ib("menu", I.more, "More about this project", "dots"), `<div class="ws-scroll"><div class="w2">${p.wait ? `<p class="ws-hint">Opening it…</p>` : on.map((k) => GL[k](p.peek[k])).join("")}</div></div>`);
    if (half.length % 2) { const e = X.root.querySelector(`.t-${half[half.length - 1]}`); if (e) e.classList.add("wide"); }
    document.documentElement.style.setProperty("--wcover", `url("${new URL(cover(p.look), document.baseURI).href}")`);
  }
  async function patch(o) { try { const p = await api("PATCH", at(""), o); Object.assign(X.p, p, { peek: X.p.peek }); glance(); getList(); } catch (e) { oops(e); } }
  async function toolsCard() {
    const off = new Set(X.p.off || []); let any = false;
    await ask(`<h3>Tools in this project</h3><p>Tap to show or hide one. What's in a hidden tool stays.</p><div class="ws-chips tools">${Object.entries(TOOLS).map(([k, [n, d]]) => `<button type="button" data-t="${k}" aria-pressed="${isOn(k)}">${ic(d, 20)}${n}</button>`).join("")}</div><button class="btn primary" data-x>Done</button>`, (w) => { w.querySelector(".tools").onclick = (e) => { const b = e.target.closest("[data-t]"); if (!b) return; const k = b.dataset.t, v = b.getAttribute("aria-pressed") !== "true", on = [...w.querySelectorAll("[aria-pressed=true]")].length; if (!v && on < 2) return toast("A project needs at least one tool."); b.setAttribute("aria-pressed", v); any = true; for (const x of k === "src" ? ["src", "hl"] : k === "tex" ? ["tex", "pdf"] : [k]) v ? off.delete(x) : off.add(x); }; });
    if (any) patch({ off: [...off] });
  }
  async function menu() {
    const p = X.p, a = await ask(`<h3>${esc(p.name)}</h3>${row("name", "Rename it")}${row("due", "When it's due", p.deadline ? day(p.deadline) : "")}${row("about", "What it's about", p.about || "")}${row("cover", "Cover photo", PHOTOS[(p.look || 0) % 20].slice(1).join(". Photo: "))}${stackOf(p.stack) ? row("out", `Take it out of “${stackOf(p.stack).name}”`) : row("stack", "Stack it with others", "A class's homework, or experiments that belong together")}${row("del", "Delete the project", "", "danger")}<button class="btn" data-x>Close</button>`);
    if (a === "name") { const n = await askText("Rename the project", "Name", p.name); if (n) patch({ name: n }); }
    if (a === "due") { const f = await ask(`<form><h3>When it's due</h3><label class="field"><span>Date</span><input type="date" name="d" value="${esc(p.deadline || "")}"></label><button class="btn primary">Save</button>${p.deadline ? `<button type="button" class="btn" data-a="none">No date</button>` : ""}<button type="button" class="btn" data-x>Cancel</button></form>`); if (f) patch({ deadline: f === "none" ? null : f.d || null }); }
    if (a === "out") takeOut(p.id); if (a === "stack") { await whichStack(p.id); if (X.p === p || (X.p && X.p.id === p.id)) X.p.stack = (X.list.find((x) => x.id === p.id) || {}).stack; }
    if (a === "about") { const f = await ask(`<form><h3>What it's about</h3><textarea name="t" rows="4" maxlength="600" aria-label="What it's about">${esc(p.about || "")}</textarea><button class="btn primary">Save</button><button type="button" class="btn" data-x>Cancel</button></form>`); if (f) patch({ about: f.t }); }
    if (a === "cover") { const n = await ask(`<h3>Cover photo</h3><div class="ws-covers">${PHOTOS.map((x, i) => `<button data-a="${i}" aria-label="${esc(x[1])}" aria-pressed="${i === (p.look || 0) % 20}"><img alt="" loading="lazy" src="${cover(i)}"></button>`).join("")}</div>`); if (n) patch({ look: +n }); }
    if (a === "del" && (await askYes(`Delete “${p.name}”?`, "Everything in it goes with it, here and on the computer. (The computer keeps its folder under “removed”.)", "Delete it"))) { try { await api("DELETE", at("")); X.p = null; X.sel = null; X.list = X.list.filter((x) => x.id !== p.id); first(); getList(); toast(`“${p.name}” is deleted`); } catch (e) { oops(e); } }
  }

  /* ---------------------------------------------------------------- a tool, full size */
  const VIEWS = {};
  function open(k, id) {
    X.tool = k; const V = VIEWS[k]; if (!NEW[k]) { X.view = null; const v = V(); X.view = v; return v; }
    if (id) remember(k, id); const d = docOf(k);
    if (!d) { X.view = null; page("empty", X.p.name, TOOLS[k][0], "", `<div class="ws-none"><b>No ${NEW[k]} yet</b>${k === "tex" ? `<p>How should your writing start?</p>${[["article", "Article", "Title, abstract and sections"], ["essay", "Essay", "Double spaced, 12 point"], ["report", "Report", "Chapters and a table of contents"], ["book", "Book", "6 by 9 inches, like a printed novel"], ["problems", "Problem set", "Numbered problems, for homework"], ["blank", "Blank page", ""]].map(([a, n, s]) => `<button class="ws-row" data-start="${a}"><b>${n}</b><small>${s}</small></button>`).join("")}` : `<button class="btn primary" data-start="">Start one</button>`}</div>`); return; }
    X.view = null; const v = V(d); v.doc = d.id; X.view = v; return v;
  }
  async function newDoc(k, name, template) { try { const d = await api("POST", at("/docs"), { kind: k, name: name || (k === "tex" ? X.p.name : TOOLS[k][0]), ...(template ? { template } : {}) }); X.p.docs.push(d); open(k, d.id); } catch (e) { oops(e); } }
  const headOf = (d, right = "") => [X.p.name, docs(d.kind).length > 1 || d.kind === "note" ? esc(d.name) : TOOLS[d.kind][0], right + ib("doc", I.more, `More about ${d.name}`, "dots")];
  // the ⋯ of a document: its own things first (extra: [[key, label, sub]]), then the others of its kind
  async function docMenu(d, extra = [], then) {
    const l = docs(d.kind).filter((x) => x !== d), a = await ask(`<h3>${esc(d.name)}</h3>${extra.map((x) => row(...x)).join("")}${l.length ? `<h4>Others in this project</h4>${l.map((x) => row("go:" + x.id, x.name)).join("")}` : ""}<h4>This ${NEW[d.kind].replace("set of ", "")}</h4>${row("new", `New ${NEW[d.kind]}`)}${row("name", "Rename it")}${d.kind === "board" ? "" : row("old", "Older versions")}${row("del", "Delete it", "", "danger")}<button class="btn" data-x>Close</button>`);
    if (!a) return; if (a.startsWith("go:")) return open(d.kind, a.slice(3));
    if (a === "new") { const n = await askText(`New ${NEW[d.kind]}`, "Name", "", "Start it"); return n ? newDoc(d.kind, n, d.kind === "tex" ? "article" : "") : null; }
    if (a === "name") { const n = await askText("Rename it", "Name", d.name); if (n) try { Object.assign(d, await api("PATCH", at(`/doc/${d.id}`), { name: n })); const h = X.root.querySelector(".ws-ti h2"); if (h && (docs(d.kind).length > 1 || d.kind === "note")) h.textContent = d.name; } catch (e) { oops(e); } return; }
    if (a === "del") { if (await askYes(`Delete “${d.name}”?`, "It goes from the computer too. (The computer keeps the file under “removed”.)", "Delete it")) try { const v = X.view; if (v && v.k) { await v.k.flush(); v.leave = null; } await api("DELETE", at(`/doc/${d.id}`)); delete UNSENT[d.id]; keepUnsent(); X.p.docs = X.p.docs.filter((x) => x !== d); delete X.p.peek[d.kind]; docs(d.kind).length ? open(d.kind) : project(X.p.id); toast(`“${d.name}” is deleted`); } catch (e) { oops(e); } return; }
    if (a === "old") { try { if (X.view && X.view.k) await X.view.k.flush(); const l = await api("GET", at(`/doc/${d.id}/versions`)); const w = (t) => new Date(t * 1000).toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
      const v = await ask(`<h3>Older versions</h3><p>${l.length ? "Kept by itself while you work, here and on the computer. Putting one back keeps how it is now as a version too." : "None yet. They're kept by themselves once you change something."}</p>${l.map((x) => row(x.id, x.label || w(x.at), x.label ? w(x.at) : "")).join("")}<button class="btn" data-x>Close</button>`);
      if (v && (await askYes("Put this version back?", w(l.find((x) => x.id === v).at), "Put it back", "primary"))) { await api("POST", at(`/doc/${d.id}/versions/${v}/restore`), {}); if (X.view) X.view.leave = null; open(d.kind, d.id); toast("That version is back"); } } catch (e) { oops(e); } return; }
    if (then) then(a);
  }
  // something slow on the computer: started, then asked after
  async function job(what, id, say, of) { toast(say); const pid = of || X.p.id; await api("POST", at(`/job/${what}/${id}`, pid), {}); for (let i = 0; i < 120; i++) { await new Promise((ok) => setTimeout(ok, i < 5 ? 900 : 2000)); const r = await api("GET", at(`/job/${what}/${id}`, pid)); if (r.error) throw new Error(r.error); if (r.done) return r.done; } throw new Error("It's taking very long. Look at it on the computer."); }

  /* ================================================================ 3. the plan, along the days */
  VIEWS.todo = () => {
    let when = "", showDone = false;
    // (shown at once, then sent, one after the other; put back if the computer can't be reached)
    const quick = (o) => { const l = JSON.parse(JSON.stringify(X.p.todos)), t = l.find((x) => x.id === o.id); if (o.op === "add") l.splice(o.at ?? l.length, 0, { id: "new" + uid(), text: o.text, due: o.due || null, group: o.group || "", state: o.state || "todo", done: o.state === "done", subs: o.subs || [], fresh: true }); else if (!t) return; else if (o.op === "del") l.splice(l.indexOf(t), 1); else if (o.op === "set") { const { op, id, ...r } = o; if ("done" in r) r.state = r.done ? "done" : "todo"; if ("state" in r) r.done = r.state === "done"; Object.assign(t, r); } else if (o.op === "sub" && o.sub && "done" in o) { const q = t.subs.find((x) => x.id === o.sub); if (q) q.done = o.done; } else return; X.p.todos = l; draw(); };
    let line = Promise.resolve(), waiting = 0; const step = (o) => { const was = X.p.todos, pid = X.p.id; quick(o); waiting++; X.steps = (X.steps || 0) + 1; const r = line.then(async () => { try { const a = await api("POST", at("/step", pid), o); waiting--; X.steps--; if (!waiting && X.p && X.p.id === pid) { X.p.todos = a.todos; draw(); } return true; } catch (e) { waiting--; X.steps--; if (X.p && X.p.id === pid) X.p.todos = was; oops(e); draw(); return false; } }); line = r; return r; };
    const one = (t) => `<div class="w3-s ${t.done ? "done" : ""} ${t.state}"><button ${t.fresh ? "disabled" : `data-step="${esc(t.id)}"`}><b>${esc(t.text)}</b>${t.group || t.state === "doing" || t.subs.length ? `<small>${esc([t.state === "doing" ? "Doing it now" : "", t.group].filter(Boolean).join(", "))}</small>` : ""}</button><input type="checkbox" data-tick="${esc(t.id)}" ${t.fresh ? "disabled" : ""} ${t.done ? "checked" : ""} aria-label="Done: ${esc(t.text)}">${t.done ? "" : t.subs.map((s) => `<label class="w3-sub ${s.done ? "done" : ""}"><input type="checkbox" data-sub="${esc(s.id)}" data-in="${esc(t.id)}" ${s.done ? "checked" : ""}><span>${esc(s.text)}</span></label>`).join("")}</div>`;
    const root = page("plan", X.p.name, "Plan", "", `<div class="ws-scroll w3"></div><form class="w3-add"><div class="ws-chips when">${[["", "No date"], [today(), "Today"], [plus(1), "Tomorrow"], ["pick", "Another day"]].map(([v, n]) => `<button type="button" data-when="${v}" aria-pressed="${v === when}">${n}</button>`).join("")}</div><div><input name="t" placeholder="Add a step" maxlength="500" autocomplete="off" aria-label="Add a step"><button class="ws-ib main" aria-label="Add it">${ic(I.plus, 26)}</button></div><input type="date" class="w3-date" aria-label="Another day" tabindex="-1"></form>`);
    const box = root.querySelector(".w3"), form = root.querySelector("form"), date = root.querySelector(".w3-date");
    const mark = () => form.querySelectorAll("[data-when]").forEach((b) => { const other = when && ![today(), plus(1)].includes(when); b.setAttribute("aria-pressed", b.dataset.when === "pick" ? !!other : b.dataset.when === when); if (b.dataset.when === "pick") b.textContent = other ? day(when) : "Another day"; });
    function draw() {
      if (!box.isConnected) return; const l = X.p.todos, live = l.filter((t) => !t.done), done = l.filter((t) => t.done), days = [...new Set(l.filter((t) => t.due && (!t.done || showDone || away(t.due) >= 0)).map((t) => t.due))].sort(), none = live.filter((t) => !t.due), rest = done.filter((t) => !t.due || (away(t.due) < 0 && !showDone));
      const node = (n, cls, l2) => (l2.length ? `<section class="w3-d ${cls}"><h3>${esc(n)}</h3><div>${l2.map(one).join("")}</div></section>` : "");
      box.innerHTML = l.length ? days.map((d) => node(day(d), away(d) < 0 ? "past" : away(d) === 0 ? "now" : "", l.filter((t) => t.due === d && (!t.done || showDone || away(d) >= 0)))).join("") + node("Any time", "any", none) + (rest.length || showDone ? `<button class="ws-more" data-w="done">${showDone ? "Hide what's done" : "Show what's done"}</button>` : "") + (showDone ? node("Done", "past", done.filter((t) => !t.due)) : "") : `<div class="ws-none"><b>No steps yet</b><p>Write the first thing that has to happen. Give it a day and it takes its place on the line.</p></div>`;
    }
    async function edit(t) {
      let state = t.state; const others = X.p.todos, i = others.indexOf(t), groups = [...new Set(others.map((x) => x.group).filter(Boolean))];
      const f = await ask(`<form><h3>Step</h3><textarea name="text" rows="2" maxlength="500" aria-label="What it is">${esc(t.text)}</textarea>${seg("state", [["todo", "To do"], ["doing", "Doing"], ["done", "Done"]], state)}<div class="ws-two"><label class="field"><span>Day</span><input type="date" name="due" value="${esc(t.due || "")}"></label><label class="field"><span>Group</span><input name="group" list="w3g" maxlength="120" autocomplete="off" value="${esc(t.group || "")}"><datalist id="w3g">${groups.map((g) => `<option value="${esc(g)}">`).join("")}</datalist></label></div>
        <h4>Smaller steps</h4>${t.subs.map((s) => `<div class="w3-e"><span>${esc(s.text)}</span><button type="button" class="ws-ib plain" data-a="rm:${esc(s.id)}" aria-label="Remove ${esc(s.text)}">${ic(I.x, 20)}</button></div>`).join("")}<input name="sub" placeholder="Add a smaller step" maxlength="500" autocomplete="off" aria-label="Add a smaller step"><button class="btn primary">Save</button><button type="button" class="btn danger" data-a="del">Delete the step</button><button type="button" class="btn" data-x>Cancel</button></form>`, (w) => { w.querySelector(".ws-seg").onclick = (e) => { const b = e.target.closest("[data-v]"); if (!b) return; state = b.dataset.v; w.querySelectorAll(".ws-seg button").forEach((x) => x.setAttribute("aria-pressed", x === b)); }; });
      if (!f) return; if (f === "del") { if (await step({ op: "del", id: t.id })) toast("Step deleted", () => step({ op: "add", at: i, text: t.text, due: t.due, group: t.group, state: t.state, subs: t.subs })); return; }
      if (typeof f === "string") { if (await step({ op: "sub", id: t.id, sub: f.slice(3), remove: true })) { const n = X.p.todos.find((x) => x.id === t.id); if (n) edit(n); } return; }
      if (await step({ op: "set", id: t.id, text: f.text.trim() || t.text, due: f.due || null, group: f.group.trim(), state })) if (f.sub.trim()) step({ op: "sub", id: t.id, text: f.sub.trim() });
    }
    root.querySelector(".when").onclick = (e) => { const b = e.target.closest("[data-when]"); if (!b) return; if (b.dataset.when === "pick") { date.value = when || plus(2); try { date.showPicker(); } catch (x) { date.focus(); date.click(); } return; } when = b.dataset.when; mark(); };
    date.onchange = () => { when = date.value; mark(); };
    form.onsubmit = async (e) => { e.preventDefault(); const i = form.elements.t, t = i.value.trim(); if (!t) return i.focus(); i.value = ""; if (!(await step({ op: "add", text: t, due: when || null })) && !i.value) i.value = t; };
    box.addEventListener("click", (e) => { const b = e.target.closest("[data-step]"); if (b) edit(X.p.todos.find((t) => t.id === b.dataset.step)); if (e.target.closest("[data-w=done]")) { showDone = !showDone; draw(); } });
    box.addEventListener("change", (e) => { const t = e.target; e.stopPropagation(); if (t.dataset.sub) step({ op: "sub", id: t.dataset.in, sub: t.dataset.sub, done: t.checked }); else if (t.dataset.tick) step({ op: "set", id: t.dataset.tick, done: t.checked }); });
    draw(); return { draw };
  };

  /* ================================================================ 4. notes: one sheet of paper, its bar part of it */
  let kx = null; const katex = () => (kx ??= new Promise((ok, no) => { const l = document.createElement("link"); l.rel = "stylesheet"; l.href = "vendor/katex/katex.min.css"; const s = document.createElement("script"); s.src = "vendor/katex/katex.min.js"; s.onload = ok; s.onerror = () => { kx = null; no(new Error("Equations couldn't be shown.")); }; document.head.append(l, s); }));
  const formula = (s) => { const big = s.classList.contains("big"); s.contentEditable = "false"; try { window.katex.render(s.dataset.tex || "?", s, { displayMode: big, throwOnError: false, errorColor: "#b3261e", trust: false, maxSize: 20, maxExpand: 200 }); } catch (e) { s.textContent = s.dataset.tex; } };
  const SYM = [["½", "\\frac{a}{b}"], ["x²", "x^{2}"], ["x₁", "x_{1}"], ["√", "\\sqrt{x}"], ["∑", "\\sum_{i=1}^{n}"], ["∫", "\\int_{a}^{b}"], ["∂", "\\partial"], ["→", "\\to"], ["±", "\\pm"], ["×", "\\times"], ["≈", "\\approx"], ["≤", "\\le"], ["≥", "\\ge"], ["≠", "\\ne"], ["∞", "\\infty"], ["α", "\\alpha"], ["β", "\\beta"], ["θ", "\\theta"], ["λ", "\\lambda"], ["μ", "\\mu"], ["π", "\\pi"], ["σ", "\\sigma"], ["Δ", "\\Delta"], ["Ω", "\\Omega"]];
  VIEWS.note = (d) => {
    const B = (a, html, name, cls = "") => `<button data-nt="${a}" class="${cls}" aria-label="${name}">${html}</button>`;
    const root = page("sheet note", ...headOf(d), `<div class="ws-scroll"><div class="w4" contenteditable="true" role="textbox" aria-multiline="true" aria-label="${esc(d.name)}"><p class="ws-hint">Opening it…</p></div></div>
      <div class="w4-bar"><div class="w4-up" hidden></div><div class="w4-in">${B("style", `<span class="aa">Aa</span>`, "Heading or text", "say")}<i></i>${B("bold", "<b>B</b>", "Bold")}${B("italic", "<em>I</em>", "Italic")}<i></i>${B("ck", ic("M4 5h6v6H4zM5.5 8l1.3 1.3L9 6.5M14 8h6M4 15h6v6H4zM14 18h6"), "Checklist")}${B("ul", ic(I.list), "List")}<i></i>${B("add", ic(I.plus), "Add a picture, equation or table")}${B("undo", ic(I.undo, 22), "Undo")}</div></div>`);
    const ed = root.querySelector(".w4"), up = root.querySelector(".w4-up"), bar = root.querySelector(".w4-bar"); let range = null;
    const show = (t) => { ed.innerHTML = t || "<p><br></p>"; ed.querySelectorAll("img[data-fig]").forEach((i) => { i.src = fig(i.dataset.fig); i.onerror = () => { i.alt = "This picture can't be shown right now"; }; }); if (ed.querySelector(".eq")) katex().then(() => ed.querySelectorAll(".eq").forEach(formula)).catch(oops); };
    const read = () => { const c = ed.cloneNode(true); c.querySelectorAll("p > ul, p > ol, p > table, p > blockquote").forEach((x) => { const q = x.parentNode; if (q && q.tagName === "P") q.replaceWith(...q.childNodes); }); c.querySelectorAll(".eq").forEach((s) => { s.innerHTML = ""; s.removeAttribute("contenteditable"); s.removeAttribute("style"); }); c.querySelectorAll("img").forEach((i) => { for (const a of [...i.attributes]) if (a.name !== "data-fig") i.removeAttribute(a.name); }); return c.innerHTML; };
    const k = keeper(d, { word: "text", draw: show, read });
    const cmd = (c, v) => { ed.focus(); document.execCommand(c, false, v); }, here = () => { const s = getSelection(), n = s.rangeCount && s.anchorNode; const e = n && (n.nodeType === 1 ? n : n.parentElement); return e && ed.contains(e) ? e : null; };
    const save = () => { const s = getSelection(); if (s.rangeCount && ed.contains(s.anchorNode)) range = s.getRangeAt(0).cloneRange(); }, back = () => { ed.focus(); if (range) { const s = getSelection(); s.removeAllRanges(); s.addRange(range); } };
    const lit = () => { const e = here(); if (!e) return; const b = e.closest("h2,h3,blockquote,li,p"), t = b ? b.tagName : "P", ck = !!e.closest("ul.checks"); const on = { bold: document.queryCommandState("bold") && !/^H/.test(t), italic: document.queryCommandState("italic"), ck, ul: !!e.closest("ul") && !ck }; bar.querySelectorAll(".w4-in [data-nt]").forEach((x) => x.classList.toggle("on", !!on[x.dataset.nt])); bar.querySelector(".aa").textContent = { H2: "Title", H3: "Head", BLOCKQUOTE: "Quote" }[t] || "Aa"; };
    const insert = (html) => { back(); document.execCommand("insertHTML", false, html); range = null; k.touch(); };
    async function equation(s) {
      if (!s) save(); await katex().catch(oops); let big = s ? s.classList.contains("big") : false;
      const f = await ask(`<form><h3>Equation</h3><div class="w4-pre" aria-live="polite"></div><textarea name="t" rows="2" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="E = mc^2" aria-label="The equation, in LaTeX">${esc(s ? s.dataset.tex : "")}</textarea><div class="w4-sym">${SYM.map(([n, t]) => `<button type="button" data-s="${esc(t)}">${n}</button>`).join("")}</div>${seg("big", [["", "In the line"], ["1", "On its own"]], big ? "1" : "")}<button class="btn primary">${s ? "Save" : "Put it in"}</button>${s ? `<button type="button" class="btn danger" data-a="del">Take it out</button>` : ""}<button type="button" class="btn" data-x>Cancel</button></form>`, (w) => { const t = w.querySelector("textarea"), pre = w.querySelector(".w4-pre"), dr = () => { const x = document.createElement("span"); x.dataset.tex = t.value; if (big) x.className = "big"; t.value.trim() ? formula(x) : (x.textContent = ""); pre.replaceChildren(x); }; t.oninput = dr; dr(); t.focus(); w.querySelector(".w4-sym").onclick = (e) => { const b = e.target.closest("[data-s]"); if (b) { t.setRangeText(b.dataset.s, t.selectionStart, t.selectionEnd, "end"); t.focus(); dr(); } }; w.querySelector(".ws-seg").onclick = (e) => { const b = e.target.closest("[data-v]"); if (!b) return; big = !!b.dataset.v; w.querySelectorAll(".ws-seg button").forEach((x) => x.setAttribute("aria-pressed", x === b)); dr(); }; });
      if (!f) return; if (f === "del") { s.remove(); return k.touch(); } if (!f.t.trim()) return;
      if (s) { s.dataset.tex = f.t.trim(); s.classList.toggle("big", big); formula(s); return k.touch(); }
      insert(`<span class="eq${big ? " big" : ""}" data-tex="${esc(f.t.trim())}">?</span>&nbsp;`); ed.querySelectorAll(".eq").forEach(formula);
    }
    const block = (t) => { const e = here(), li = e && e.closest("li"); if (li) cmd(li.closest("ol") ? "insertOrderedList" : "insertUnorderedList"); cmd("formatBlock", t); };
    const DO = {
      style() { const o = up.dataset.for === "style" && !up.hidden; up.dataset.for = "style"; up.hidden = o; up.innerHTML = [["h2", "Title"], ["h3", "Heading"], ["p", "Text"], ["blockquote", "Quote"]].map(([a, n]) => `<button data-nt="${a}" class="s-${a}">${n}</button>`).join(""); },
      add() { const o = up.dataset.for === "add" && !up.hidden; up.dataset.for = "add"; up.hidden = o; up.innerHTML = [["pic", "Picture"], ["eq", "Equation"], ["table", "Table"], ["ol", "1, 2, 3"], ["hr", "Line"], ["underline", "Underline"]].map(([a, n]) => `<button data-nt="${a}">${n}</button>`).join(""); },
      h2: () => block("h2"), h3: () => block("h3"), p: () => block("p"), blockquote: () => block("blockquote"), bold: () => cmd("bold"), italic: () => cmd("italic"), underline: () => cmd("underline"), undo: () => cmd("undo"), ol: () => cmd("insertOrderedList"), hr: () => cmd("insertHTML", "<hr><p><br></p>"),
      ul() { const e = here(), u = e && e.closest("ul.checks"); if (u) u.classList.remove("checks"); else cmd("insertUnorderedList"); },
      ck() { const e = here(), u = e && e.closest("ul"); if (u) { if (u.classList.toggle("checks")) return; return cmd("insertUnorderedList"); } cmd("insertUnorderedList"); const n = here() && here().closest("ul"); if (n) n.classList.add("checks"); },
      table: () => cmd("insertHTML", `<table><tbody>${`<tr>${"<td><br></td>".repeat(3)}</tr>`.repeat(3)}</tbody></table><p><br></p>`), eq: () => equation(),
      async pic() { save(); const n = await picture(); if (n) insert(`<img data-fig="${esc(n)}" src="${fig(n)}"><p><br></p>`); },
    };
    bar.addEventListener("pointerdown", (e) => { if (e.target.closest("button")) e.preventDefault(); });      // (the keyboard stays up)
    bar.addEventListener("click", (e) => { const b = e.target.closest("[data-nt]"); if (!b) return; const a = b.dataset.nt; DO[a](); if (b.parentNode === up) up.hidden = true; if (!["style", "add", "eq", "pic"].includes(a)) k.touch(); lit(); });
    ed.addEventListener("input", () => { ed.querySelectorAll("ul.checks li.done").forEach((l) => { if (!l.textContent.trim()) l.classList.remove("done"); }); k.touch(); });
    ed.addEventListener("focus", () => { try { document.execCommand("defaultParagraphSeparator", false, "p"); document.execCommand("styleWithCSS", false, false); } catch (e) {} });
    ed.addEventListener("paste", (e) => { const t = e.clipboardData && e.clipboardData.getData("text/plain"); if (t == null) return; e.preventDefault(); const l = t.replace(/\r/g, "").split(/\n+/); l.length > 1 ? document.execCommand("insertHTML", false, l.map((x) => `<p>${esc(x) || "<br>"}</p>`).join("")) : document.execCommand("insertText", false, t); });
    ed.addEventListener("click", (e) => { const s = e.target.closest(".eq"); if (s) return equation(s); const li = e.target.closest("ul.checks li"); if (li && e.clientX < li.getBoundingClientRect().left + 34) { li.classList.toggle("done"); return k.touch(); } const a = e.target.closest("a[href]"); if (a) { e.preventDefault(); A.openBrowser ? A.openBrowser(a.href) : window.open(a.href); } if (e.target.matches("img[data-fig]")) see(e.target.src, d.name); });
    const sel = () => { if (ed.isConnected) lit(); }; document.addEventListener("selectionchange", sel);
    k.open().catch((e) => { ed.innerHTML = `<p class="ws-hint">${esc(e.message)}</p>`; ed.contentEditable = "false"; });
    return { k, menu: () => docMenu(d, [["pdf", "Save it as a PDF", "In the computer's Downloads"], ["tex", "Go on with it as LaTeX", "The note stays as it is"]], async (a) => { try { await k.flush(); if (a === "pdf") { const r = await job("paper", d.id, "Making the PDF…"); toast(`“${r.name}” is in Downloads on the computer`); } else { const n = await api("POST", at(`/doc/${d.id}/to-tex`), {}); X.p.docs.push(n); open("tex", n.id); } } catch (e) { oops(e); } }), leave() { document.removeEventListener("selectionchange", sel); k.leave(); } };
  };

  /* ---------------------------------------------------------------- looking at a thing, over the page */
  function over(title, html, cls = "") { const o = document.createElement("div"); o.className = "ws-over" + (cls ? " o-" + cls : ""); o.innerHTML = `<header><b>${esc(title)}</b><button class="ws-ib plain" data-close aria-label="Close">${ic(I.x)}</button></header>${html}`; o.close = () => { if (o.isConnected) { o.remove(); o.closed && o.closed(); } }; o.addEventListener("click", (e) => { if (e.target.closest("[data-close]")) o.close(); }); document.body.append(o); return o; }
  function see(src, title) { const o = over(title || "", `<div class="ov-pic"><img alt="${esc(title || "")}" src="${src}"></div>`); o.querySelector("img").onclick = (e) => { const b = o.querySelector(".ov-pic"), r = e.target.getBoundingClientRect(), fx = (e.clientX - r.left) / r.width, fy = (e.clientY - r.top) / r.height; if (b.classList.toggle("big")) { b.scrollLeft = fx * b.scrollWidth - b.clientWidth / 2; b.scrollTop = fy * b.scrollHeight - b.clientHeight / 2; } }; return o; }
  async function seePdf(url, title) {
    const o = over(title, `<div class="ov-pdf"><p class="ws-hint">Opening it…</p></div>`, "pdf"), box = o.querySelector(".ov-pdf");
    try {
      const r = await fetch(url); if (!r.ok) { let m = ""; try { m = (await r.json()).error; } catch (e) {} throw new Error(m || "The computer can't be reached."); }
      pdfjsLib.GlobalWorkerOptions.workerSrc = "vendor/pdf.worker.min.js"; const doc = await pdfjsLib.getDocument({ data: new Uint8Array(await r.arrayBuffer()) }).promise; o.closed = () => doc.destroy(); if (!o.isConnected) return doc.destroy();
      const one = (await doc.getPage(1)).getViewport({ scale: 1 }); box.innerHTML = Array.from({ length: doc.numPages }, (_, i) => `<div class="pg" data-n="${i + 1}" style="aspect-ratio:${one.width}/${one.height}"></div>`).join("");
      const io = new IntersectionObserver((l) => l.forEach(async (e) => { const el = e.target; if (!e.isIntersecting || el.dataset.on) return; el.dataset.on = 1; const pg = await doc.getPage(+el.dataset.n).catch(() => null); if (!pg) return; const v1 = pg.getViewport({ scale: 1 }), v = pg.getViewport({ scale: Math.min(3.2, 1700 / v1.width) }), c = document.createElement("canvas"); c.width = v.width; c.height = v.height; el.style.aspectRatio = `${v1.width}/${v1.height}`; el.replaceChildren(c); await pg.render({ canvasContext: c.getContext("2d"), viewport: v }).promise.catch(() => {}); }), { root: box, rootMargin: "600px" });
      box.querySelectorAll(".pg").forEach((x) => io.observe(x)); box.ondblclick = (e) => { const f = (e.clientX - box.getBoundingClientRect().left + box.scrollLeft) / box.scrollWidth, y = (box.scrollTop + e.clientY) / box.scrollHeight; box.classList.toggle("big"); box.scrollLeft = f * box.scrollWidth - box.clientWidth / 2; box.scrollTop = y * box.scrollHeight - e.clientY; };
    } catch (e) { box.innerHTML = `<div class="ws-none"><b>${esc(e.message)}</b></div>`; }
    return o;
  }

  /* ================================================================ 5. files, sorted by kind */
  const SORTS = [["Photos", ["image"]], ["Papers", ["pdf", "office"]], ["Numbers", ["table"]], ["Sound and video", ["audio", "video"]], ["Links", ["link"]], ["Everything else", null]];
  const known = SORTS.flatMap((x) => x[1] || []), what = (f) => ({ image: "Photo", pdf: "PDF", office: { doc: "Word", ppt: "PowerPoint", xls: "Excel" }[(/\.(doc|ppt|xls)/i.exec(f.file || "") || [])[1]] || "Document", table: "Table", audio: "Sound", video: "Video", text: "Text", link: (f.url || "").replace(/^https?:\/\/(www\.)?/, "").split("/")[0] }[f.kind] || (/\.(\w{1,5})$/.exec(f.file || "") || [])[1]?.toUpperCase() || "File");
  const bareName = (f) => f.name.replace(/\.\w{1,5}$/, "") || f.name, sharedFiles = () => (X.p && X.p.stack && stackOf(X.p.stack) ? stackOf(X.p.stack).files : []);
  // pages of a notebook from the reMarkable (linked on the computer): kept together, in their order
  const byBook = (l) => { const m = new Map(); for (const f of l) if (f.rm) (m.get(f.rm.doc) || m.set(f.rm.doc, []).get(f.rm.doc)).push(f); return [...m.values()].map((v) => v.sort((a, b) => a.rm.n - b.rm.n || a.rm.part - b.rm.part)); };
  const bookOf = (f) => bareName(f).replace(/, page \d+( \(\d+\))?$/, ""), pageOf = (f) => `Page ${f.rm.n}${f.rm.of > 1 ? `, part ${f.rm.part + 1}` : ""}`;
  const faceOf = (f, of) => `<i class="k-${esc(f.kind)}">${f.kind === "image" ? `<img alt="" loading="lazy" src="${net(`/files/${f.id}`, of)}${f.rm ? `?v=${f.rm.v}` : ""}" onerror="this.remove()">` : `<u>${esc(f.kind === "link" ? "Link" : what(f))}</u>`}</i>`;
  async function lookAt(f, of) {
    if (f.kind === "link") return A && A.openBrowser ? A.openBrowser(f.url) : window.open(f.url); const u = net(`/files/${f.id}`, of);
    if (f.kind === "image") return see(f.rm ? `${u}?v=${f.rm.v}` : u, bareName(f)); if (f.kind === "pdf") return seePdf(u, f.name);
    if (f.kind === "office") { try { await job("preview", f.id, "Getting it ready to look at…", of); return seePdf(u + "/preview", f.name); } catch (e) { return oops(e); } }
    if (f.kind === "audio" || f.kind === "video") return over(f.name, `<div class="ov-pic"><${f.kind} src="${u}" controls autoplay playsinline></${f.kind}></div>`);
    if (f.kind === "text" || f.kind === "table") { try { const r = await fetch(u); if (!r.ok) throw new Error("The computer can't be reached."); const t = await r.text(); return over(f.name, `<pre class="ov-text">${esc(t.slice(0, 400000))}</pre>`); } catch (e) { return oops(e); } }
    toast("This kind of file only opens on the computer.");
  }
  /* the project's files (and its stack's) to pick from, over what's open -> [{ of, ids }]. one: a single tap is the pick */
  function pickFiles(verb, can = () => true, one) {
    return new Promise((done) => {
      let src = "p", out = []; const got = new Set(), sh = sharedFiles().filter(can), all = () => (src === "p" ? X.p.files.filter(can) : sh), of = () => (src === "p" ? X.p.id : X.p.stack);
      if (!X.p.files.some(can) && sh.length) src = "s";
      const o = over("Files", `${sh.length ? seg("src", [["p", "This project"], ["s", stackOf(X.p.stack).name]], src) : ""}<div class="w5-g pick"></div>${one ? "" : `<div class="ws-foot in"><button class="btn primary" data-ok></button></div>`}`, "pick"), box = o.querySelector(".w5-g"), b = o.querySelector("[data-ok]");
      const draw = () => { box.innerHTML = [...all()].reverse().map((f) => `<button data-f="${esc(f.id)}" aria-pressed="${got.has(of() + "/" + f.id)}">${faceOf(f, of())}<b>${esc(bareName(f))}</b></button>`).join("") || `<p class="ws-hint">Nothing here that fits.</p>`; if (b) { b.disabled = !got.size; b.textContent = !got.size ? "Tap the ones you want" : got.size === 1 ? `${verb} it` : `${verb} these ${got.size}`; } };
      const finish = () => { const m = {}; for (const x of got) { const [p, f] = x.split("/"); (m[p] = m[p] || []).push(f); } out = Object.entries(m).map(([k, ids]) => ({ of: k, ids })); o.close(); };
      o.closed = () => done(out); o.addEventListener("click", (e) => { const v = e.target.closest("[data-v]"), f = e.target.closest("[data-f]"); if (v) { src = v.dataset.v; o.querySelectorAll("[data-v]").forEach((x) => x.setAttribute("aria-pressed", x === v)); draw(); } if (f) { const k = of() + "/" + f.dataset.f; got.has(k) ? got.delete(k) : got.add(k); if (one) return finish(); draw(); } if (e.target.closest("[data-ok]") && got.size) finish(); }); draw();
    });
  }
  VIEWS.file = () => {
    let q = ""; const got = new Set(), mine = X.p.is !== "stack", root = page("files", X.p.name, "Files", "", `<label class="ws-find">${ic(I.find, 20)}<input type="search" placeholder="Find a file" autocomplete="off" aria-label="Find a file"></label><div class="ws-scroll"></div><div class="w5-put" hidden></div><div class="ws-foot"><button class="btn primary" data-f="cam">Photo</button><button class="btn" data-f="pick">From the phone</button><button class="btn" data-f="link">Link</button></div>`), box = root.querySelector(".ws-scroll"), bar = root.querySelector(".w5-put");
    const find = (k) => { const [of, id] = k.split("/"); return [(of === X.p.id ? X.p.files : sharedFiles()).find((f) => f.id === id), of]; };
    const cell = (f, of) => { const k = of + "/" + f.id, own = of === X.p.id; return `<div class="w5-r${got.has(k) ? " got" : ""}"><button data-id="${esc(k)}" aria-label="Open ${esc(f.name)}">${faceOf(f, of)}</button>${mine ? `<button class="w5-c" data-got="${esc(k)}" aria-pressed="${got.has(k)}" aria-label="Pick ${esc(f.name)}">${ic(I.check, 20)}</button>` : ""}<div><span data-id="${esc(k)}"><b>${esc(f.rm ? pageOf(f) : bareName(f))}</b><small>${esc(f.rm ? "Handwritten" : what(f))}</small></span>${own ? `<button class="ws-ib plain" data-more="${f.id}" aria-label="More about ${esc(f.name)}">${ic(I.more, 22)}</button>` : ""}</div></div>`; };
    const draw = () => {
      for (const k of [...got]) if (!find(k)[0]) got.delete(k); const hit = (f) => q.toLowerCase().split(/\s+/).every((w) => `${f.name} ${f.url || ""}`.toLowerCase().includes(w)), l0 = [...X.p.files].reverse().filter(hit), l = l0.filter((f) => !f.rm), sh = mine ? [...sharedFiles()].reverse().filter(hit) : []; root.querySelector(".ws-find").hidden = X.p.files.length + sharedFiles().length < 8 && !q;
      const sec = (n, m, of) => (m.length ? `<section class="w5"><h3>${esc(n)}</h3><div class="w5-g">${m.map((f) => cell(f, of)).join("")}</div></section>` : "");
      box.innerHTML = byBook(l0).map((v) => sec(bookOf(v[0]), v, X.p.id)).join("") + SORTS.map(([n, ks]) => sec(n, l.filter((f) => (ks ? ks.includes(f.kind) : !known.includes(f.kind))), X.p.id)).join("") + (sh.length ? sec(`All of ${stackOf(X.p.stack).name}`, sh, X.p.stack) : "") || `<div class="ws-none"><b>${q ? "Nothing matches" : "No files yet"}</b><p>${q ? "" : mine ? "Photograph a handout, bring a file over from the phone, or save a link. It's on the computer right away." : "What's here can be used in every project of the stack: a syllabus, a formula sheet."}</p></div>`;
      const n = got.size, f = n === 1 && find([...got][0])[0], own = [...got].every((k) => k.startsWith(X.p.id + "/")); bar.hidden = !n; root.querySelector(".ws-foot").hidden = !!n;
      bar.innerHTML = n ? `<p><b>Put ${n === 1 ? `“${esc(bareName(f))}”` : `${n} files`} in</b><button data-none>Cancel</button></p><div>${[["board", "Corkboard"], ["note", "Notes"], ["deck", "Slides"], ["log", "Log"], ["story", "Storyboard"], ...([...got].every((k) => find(k)[0].rm) ? [["draw", "Drawing"]] : []), ...(X.p.stack && own ? [["stack", "Whole stack"]] : [])].map(([k, t]) => `<button data-to="${k}">${ic(k === "stack" ? "M4 9l8-5 8 5-8 5zM4 14l8 5 8-5" : TOOLS[k][1], 25)}${t}</button>`).join("")}</div>` : "";
    };
    async function putIn(to, el) {
      const m = {}; for (const k of got) { const [of, id] = k.split("/"); (m[of] = m[of] || []).push(id); } el.disabled = true; let n = 0, skip = [], doc = null;
      try {
        for (const [from, files] of Object.entries(m)) { const d = NEW[to] && docOf(to), r = await api("POST", at("/put"), { from, files, to, doc: d ? d.id : null }); n += r.n; skip.push(...r.skipped); doc = r.doc; if (r.docs) { X.p.docs = r.docs; X.p.off = r.off; } if (r.stack_files) { X.p.files = r.files; const s = stackOf(X.p.stack); if (s) s.files = r.stack_files; store("ws-stacks.json", X.stacks); } }
        got.clear(); if (X.tool !== "file") return; draw(); const where = to === "stack" ? "for the whole stack" : { board: "on the corkboard", note: "in your notes", deck: "in the slides", log: "in the log", story: "in the storyboard", draw: "in the drawing, line by line" }[to];
        toast(n ? `${n === 1 ? "It's" : `${n} files are`} ${where}${skip.length ? `. ${skip.join(", ")} can't be shown there` : ""}` : `${skip.join(", ")} can't be shown there. The corkboard takes any file.`);
        if (n && doc) { remember(to, doc); const t = document.querySelector("#toast"), b = document.createElement("button"); b.type = "button"; b.dataset.undo = ""; b.textContent = "Go there"; b.onclick = (e) => { e.stopPropagation(); t.hidden = true; if (X.p) open(to, doc); }; t.classList.add("has-undo"); t.append(b); clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 6000); }
      } catch (e) { oops(e); draw(); }
    }
    async function send(files) { let n = 0; try { for (const f of files) { toast(files.length > 1 ? `Sending ${n + 1} of ${files.length}…` : "Sending it…"); let r; if (/^image\/(jpeg|png|heic|heif|webp)/.test(f.type)) r = await api("POST", at("/photo"), { data: await small(f, 3200), name: /^(image|photo)?\.?\w*$/i.test(f.name || "") ? "" : f.name.replace(/\.\w+$/, "") }); else { if (f.size > 25e6) throw new Error(`“${f.name}” is over 25 MB, too big to send this way.`); r = await api("POST", at("/phone-file"), { name: f.name, data: await new Promise((ok, no) => { const x = new FileReader(); x.onload = () => ok(x.result); x.onerror = () => no(new Error("That file can't be read.")); x.readAsDataURL(f); }) }); } if (!X.p.files.some((x) => x.id === r.id)) X.p.files.push(r); n++; draw(); } if (n) toast(`${n === 1 ? "It's" : `${n} files are`} in the ${mine ? "project" : "stack"}`); } catch (e) { toast((n ? `${n} sent. ` : "") + (e.offline ? "The computer can't be reached. Try again when it's on." : e.message)); } }
    root.querySelector("input[type=search]").oninput = (e) => { q = e.target.value; draw(); };
    root.addEventListener("click", X.fileClick = async (e) => {
      const b = e.target.closest("[data-f]"), r = e.target.closest("[data-id]"), c = e.target.closest("[data-got]"), m = e.target.closest("[data-more]"), to = e.target.closest("[data-to]"); if (X.tool !== "file") return;
      if (to) return putIn(to.dataset.to, to); if (e.target.closest("[data-none]")) { got.clear(); return draw(); }
      const k = c ? c.dataset.got : r && got.size ? r.dataset.id : null; if (k) { got.has(k) ? got.delete(k) : got.add(k); return draw(); }      // (once one is picked, a tap picks the next)
      if (r) return lookAt(...find(r.dataset.id));
      if (b) { const a = b.dataset.f; if (a !== "link") return send(await choose(a === "cam" ? "image/*" : "", a !== "cam", a === "cam")); const f = await ask(`<form><h3>Add a link</h3><label class="field"><span>Address</span><input name="u" inputmode="url" autocapitalize="off" autocomplete="off" required></label><label class="field"><span>Name (if you like)</span><input name="t" maxlength="120" autocomplete="off"></label><button class="btn primary">Add it</button><button type="button" class="btn" data-x>Cancel</button></form>`); if (f) try { X.p.files.push(await api("POST", at("/links"), { url: f.u, title: f.t || null })); draw(); } catch (x) { oops(x); } return; }
      if (m) { const f = X.p.files.find((x) => x.id === m.dataset.more), a = await ask(`<h3>${esc(f.name)}</h3>${row("name", "Rename it")}${row("del", f.kind === "link" ? "Take the link out" : "Delete it", "", "danger")}<button class="btn" data-x>Close</button>`); try { if (a === "name") { const n = await askText("Rename it", "Name", f.name); if (n) { Object.assign(f, await api("PATCH", at(`/files/${f.id}`), { name: n })); draw(); } } if (a === "del" && (await askYes(`Delete “${f.name}”?`, `It goes from the ${mine ? "project" : "stack"} on the computer too.`, "Delete it"))) { X.p.files = (await api("DELETE", at(`/files/${f.id}`))).files; draw(); } } catch (x) { oops(x); } }
    });
    if ([...X.p.files, ...sharedFiles()].some((f) => f.rm)) { const pid = X.p.id; api("POST", at("/tablet/look"), {}).then((r) => { if (!X.p || X.p.id !== pid || !(r.new || r.changed)) return; X.p.files = r.files; if (X.tool === "file") draw(); }).catch(() => {}); }       // (written on since, with the tablet at the computer)
    draw(); return { draw, back() { if (!got.size) return false; got.clear(); draw(); return true; }, leave() { root.removeEventListener("click", X.fileClick); if (!mine) { const s = stackOf(X.st); if (s && X.p && X.p.id === s.id) { s.files = X.p.files; store("ws-stacks.json", X.stacks); } } } };
  };

  /* ================================================================ 13. sources: books that open on what you marked in them */
  VIEWS.src = () => {
    let on = null, hl = load(`ws-hl-${X.p.id}.json`, []); const pid = X.p.id;
    const root = page("sources", X.p.name, "Sources", ib("addsrc", I.plus, "Add from your library", "main"), `<div class="ws-scroll"></div>`), box = root.querySelector(".ws-scroll");
    const of = (s) => S.items[s.item_id] || s.was || {}, COL = { yellow: "#ffe08a", green: "#cfe8c0", blue: "#cfe0f7", pink: "#f7d6de" };
    const draw = () => { box.innerHTML = X.p.sources.length ? X.p.sources.map((s) => { const x = of(s), it = S.items[s.item_id], me = hl.filter((h) => h.item_id === s.item_id), o = on === s.item_id; return `<section class="w13"><button class="w13-h" data-src="${s.item_id}" aria-expanded="${o}"><i style="--c:${colorFor(x)}"><u>${esc(x.title || "")}</u>${it && it.has_cover ? `<img alt="" loading="lazy" src="/cover/${it.id}?v=${esc(it.cover_v || 0)}" onerror="this.remove()">` : ""}</i><span><b>${esc(x.title || "Untitled")}</b><small>${esc([(x.authors || []).join(", "), x.year].filter(Boolean).join(", "))}${it ? "" : " (no longer in your library)"}</small></span>${ic(I.down)}</button>${o ? `<div class="w13-in">${me.map((h) => `<button class="w13-q" data-mark="${h.id}" style="background:${COL[h.color] || COL.yellow}">${h.quote ? `<b>${esc(h.quote)}</b>` : ""}${h.note ? `<span>${esc(h.note)}</span>` : ""}<small>${esc(h.page ? "page " + h.page : h.chapter || "")}</small></button>`).join("") || `<p class="ws-hint">Nothing marked in it yet. What you highlight while reading shows up here.</p>`}<div class="ws-foot in"><button class="btn" data-cite="${s.item_id}">Copy the citation</button>${it ? `<button class="btn" data-item="${it.id}">Its page</button>` : ""}<button class="btn" data-rm="${s.item_id}">Take it off</button></div></div>` : ""}</section>`; }).join("") : `<div class="ws-none"><b>No sources yet</b><p>Add the books and papers this project uses. What you highlighted in them comes along, ready to cite.</p><button class="btn primary" data-w="addsrc">Add from your library</button></div>`; };
    const copy = async (t, say) => { try { await navigator.clipboard.writeText(t); } catch (e) { const a = document.createElement("textarea"); a.value = t; document.body.append(a); a.select(); document.execCommand("copy"); a.remove(); } toast(say); };
    async function add() {
      const have = new Set(X.p.sources.map((s) => s.item_id)), pick = new Set(), all = Object.values(S.items).filter((x) => !have.has(x.id) && ["book", "article", "graphic"].includes(x.kind)).sort((a, b) => (b.opened_at || 0) - (a.opened_at || 0) || (b.added_at || 0) - (a.added_at || 0));
      const a = await ask(`<h3>Add from your library</h3><input type="search" placeholder="Title or author" autocomplete="off" aria-label="Title or author"><div class="w13-pick"></div><button class="btn primary" data-a="ok">Add</button><button class="btn" data-x>Cancel</button>`, (w) => { const i = w.querySelector("input"), l = w.querySelector(".w13-pick"), dr = () => { const q = i.value.toLowerCase().split(/\s+/).filter(Boolean); l.innerHTML = all.filter((x) => q.every((y) => `${x.title} ${(x.authors || []).join(" ")}`.toLowerCase().includes(y))).slice(0, 40).map((x) => `<label class="ws-step"><span>${esc(x.title)}<small>${esc((x.authors || []).join(", "))}</small></span><input type="checkbox" value="${x.id}" ${pick.has(x.id) ? "checked" : ""}></label>`).join("") || `<p class="ws-hint">Nothing matches.</p>`; }; i.oninput = dr; dr(); l.onchange = (e) => { e.stopPropagation(); const n = +e.target.value; e.target.checked ? pick.add(n) : pick.delete(n); w.querySelector("[data-a]").textContent = pick.size > 1 ? `Add ${pick.size}` : "Add"; }; });
      if (a && pick.size) try { const p = await api("POST", at("/sources"), { ids: [...pick] }); X.p.sources = p.sources; draw(); get(); } catch (e) { oops(e); }
    }
    async function put(h) {
      const s = X.p.sources.find((x) => x.item_id === h.item_id), said = h.quote || h.note, a = await ask(`<h3>${esc(said.length > 90 ? said.slice(0, 88) + "…" : said)}</h3>${docs("tex").length ? row("tex", "Put it in the writing", `At the end of “${docOf("tex").name}”, with its citation`) : ""}${row("note", "Put it in the notes", docOf("note") ? docOf("note").name : "")}${row("copy", "Copy it")}<button class="btn" data-x>Close</button>`), who = `${(of(s).authors || [])[0] || of(s).title || ""}${h.page ? `, page ${h.page}` : ""}`;
      try {
        if (a === "copy") return copy(`“${said}” (${who})`, "Copied");
        if (a === "tex") { const d = docOf("tex"), r = await api("GET", at(`/doc/${d.id}?from=phone`)), e = (t) => t.replace(/[&%$#_{}]/g, "\\$&"), q = `\n\\begin{quote}\n${e(said)} ${WS.citeTex(s.key, h.page)}\n\\end{quote}\n`, i = r.text.lastIndexOf("\\end{document}"), t = i < 0 ? r.text + q : r.text.slice(0, i) + q.slice(1) + "\n" + r.text.slice(i), x = await api("PUT", at(`/doc/${d.id}`), { text: t, rev: r.rev }); if (x.conflict) throw new Error("The writing is being changed on the computer. Try again."); toast(`It's at the end of “${d.name}”`); }
        if (a === "note") { const d = docOf("note"); if (!d) return toast("This project has no notes yet."); await intoNote(d, `<blockquote>${esc(said)}</blockquote><p>${esc(who)}</p>`); toast(`It's in “${d.name}”`); }
      } catch (e) { oops(e); }
    }
    root.addEventListener("click", X.srcClick = async (e) => {
      if (X.tool !== "src") return; const t = e.target, h = t.closest("[data-src]"), q = t.closest("[data-mark]"), c = t.closest("[data-cite]"), r = t.closest("[data-rm]"), i = t.closest("[data-item]");
      if (h) { on = on === +h.dataset.src ? null : +h.dataset.src; return draw(); } if (q) return put(hl.find((x) => String(x.id) === q.dataset.mark)); if (i) return openSheet(+i.dataset.item);
      if (c) try { const x = await api("GET", at(`/cites/${c.dataset.cite}`)), a = await ask(`<h3>Copy the citation</h3>${Object.entries(x.cites).map(([n, s]) => row(n, n.replace(/ \(.*/, ""), s)).join("")}<button class="btn" data-x>Close</button>`); if (a) copy(x.cites[a], "Citation copied"); } catch (x) { oops(x); }
      if (r) { const s = X.p.sources.find((x) => x.item_id === +r.dataset.rm); if (await askYes("Take it off this project?", `“${of(s).title}” stays in your library.`, "Take it off")) try { X.p.sources = (await api("DELETE", at(`/sources/${s.item_id}`))).sources; draw(); } catch (x) { oops(x); } }
    });
    const get = () => api("GET", at("/highlights")).then((l) => { hl = l; store(`ws-hl-${pid}.json`, l); if (box.isConnected && X.tool === "src") draw(); }).catch((e) => { if (!e.offline) oops(e); });
    draw(); get(); return { draw, add, leave() { root.removeEventListener("click", X.srcClick); } };
  };
  async function intoNote(d, html) { const r = await api("GET", at(`/doc/${d.id}?from=phone`)); await api("PUT", at(`/doc/${d.id}`), { text: r.text + html, rev: r.rev }); }

  /* ---------------------------------------------------------------- taps, Back, and the tab */
  function click(e) {
    const t = e.target, w = t.closest("[data-w]"), tool = t.closest("[data-tool]"), st = t.closest("[data-start]");
    const go = t.closest("[data-pjo]"), st1 = t.closest("[data-stack]"), out = t.closest("[data-out]"), pm = t.closest("[data-pjmenu]"), sf = t.closest("[data-sf]");
    if (go) return project(go.dataset.pjo); if (st1) { X.st = st1.dataset.stack; X.out = null; return first(); } if (out) { X.out = X.out === out.dataset.out ? "" : out.dataset.out; return first(); } if (sf) return lookAt(stackOf(X.st).files.find((f) => f.id === sf.dataset.sf), X.st);
    if (pm) { const id = pm.dataset.pjmenu, x = X.list.find((y) => y.id === id); return ask(`<h3>${esc(x.name)}</h3>${row("out", `Take it out of “${stackOf(X.st).name}”`)}${row("move", "Put it in another stack")}<button class="btn" data-x>Close</button>`).then((a) => (a === "out" ? takeOut(id) : a === "move" ? whichStack(id) : null)); }
    if (tool) return open(tool.dataset.tool); if (st) return newDoc(X.tool, "", st.dataset.start); if (!w) return;
    const a = w.dataset.w; if (a === "back") return back(); if (a === "new") return create(); if (a === "stmenu") return stackMenu(); if (a === "stfiles") return stackFiles(); if (a === "again") return getList(); if (a === "open") return project(X.list[0].id); if (a === "tools") return toolsCard(); if (a === "menu") return menu(); if (a === "doc") return X.view && X.view.menu && X.view.menu(); if (a === "addsrc") return X.view.add();
    if (X.view && X.view[a]) X.view[a](w);
  }
  async function tick(e) {        // (a step ticked on the first page or the project's page)
    const t = e.target; if (!t.dataset || !t.dataset.tick || X.tool) return; e.stopPropagation(); const id = t.dataset.of || X.p.id; t.closest(".ws-step").classList.toggle("done", t.checked);
    try { const r = await api("POST", at("/step", id), { op: "set", id: t.dataset.tick, done: t.checked }); if (X.p && X.p.id === id) X.p.todos = r.todos; clearTimeout(X.tt); X.tt = setTimeout(() => { if (!X.tool) X.p ? glance() : getList(); }, 1600); } catch (x) { t.checked = !t.checked; t.closest(".ws-step").classList.toggle("done", t.checked); oops(x); }
  }
  function back() { const o = [...document.querySelectorAll(".ws-over")].pop(); if (o) { o.close(); return true; } if (X.view && X.view.back && X.view.back()) return true; if (X.tool) { const v = X.view; X.view = null; X.tool = null; const f = v && v.leave ? v.leave() : null; glance(); Promise.resolve(v && v.k ? v.k.flush() : f).then(() => { if (X.p && !X.tool) project(X.p.id, true); else if (!X.p) getList(); }); return true; } if (X.p) { X.sel = X.p.id; X.out = X.p.id; first(); getList(); return true; } if (X.st) { X.st = null; first(); return true; } return false; }
  // the page is as tall as what's left over the keyboard
  const fit = () => { const r = X.root, vv = window.visualViewport; if (!r || !r.isConnected || !vv) return; const a = document.activeElement, typing = a && r.contains(a) && (a.isContentEditable || a.matches("input,textarea")), h = vv.height + vv.offsetTop - r.getBoundingClientRect().top; r.style.height = typing && h < r.parentNode.clientHeight - 60 ? Math.max(220, h - 4) + "px" : ""; r.classList.toggle("typing", !!r.style.height); };
  if (window.visualViewport) visualViewport.addEventListener("resize", () => requestAnimationFrame(fit)); document.addEventListener("focusin", () => setTimeout(fit, 60)); document.addEventListener("focusout", () => setTimeout(fit, 60));
  function render(v) {
    if (+Prof.cur !== 1) { X.root = null; v.innerHTML = `<section class="ws"><div class="ws-none"><b>Workstation</b><p>The Workstation belongs to the library's first profile.</p></div></section>`; return; }
    if (X.root && v.contains(X.root)) { if (!X.p && Date.now() - (X.at || 0) > 4000) getList(); return; }
    const r = document.createElement("section"); r.className = "ws"; r.addEventListener("click", (e) => { try { click(e); } catch (x) { oops(x); } }); r.addEventListener("change", tick);
    const tool = X.tool, p = X.p; X.view && X.view.leave && X.view.leave(); X.view = null; X.root = r; v.replaceChildren(r);
    if (p && tool) { open(tool); live(); if (Date.now() - (X.at || 0) > 20000) getList(); } else if (p) { X.tool = null; project(p.id); } else { first(); getList(); }
  }
  setInterval(() => { if (S.tab === "work" && !document.hidden && X.root && X.root.isConnected && !X.p && S.conn.token && !document.querySelector(".wsc") && Date.now() - (X.at || 0) > 8000) getList(); }, 4000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden && S.tab === "work" && X.root && X.root.isConnected) { if (X.p) { X.now = null; live(); } else getList(); } });
  addEventListener("pagehide", () => { if (X.view && X.view.k) X.view.k.flush(); }); document.addEventListener("visibilitychange", () => { if (document.hidden) { keepUnsent(); if (X.view && X.view.k) X.view.k.flush(); } });
  { const pause = window.Native.onPause; window.Native.onPause = () => { keepUnsent(); if (X.view && X.view.k) X.view.k.flush(); if (pause) pause(); }; const b0 = window.Native.onBack; window.Native.onBack = () => { const o = [...document.querySelectorAll(".ws-over")].pop(); if (o && !document.querySelector(".keep-ask")) { o.close(); return true; } return b0 ? b0() : false; }; }
  return { stackOf, sharedFiles, pickFiles, lookAt, X, VIEWS, I, P, NOTE, STAMP, ic, ib, page, headOf, docMenu, keeper, picture, figure, small, choose, ask, row, seg, over, see, seePdf, job, at, net, fig, uid, today, day, oops, status, docs, docOf, open, project, intoNote, cover, UNSENT, render, back, askText };
})();
window.Projects = { render: WS.render, back: WS.back, open: () => setTab("work"), get state() { return { p: WS.X.p, list: WS.X.list }; } };
document.addEventListener("click", (e) => { if (e.target.closest?.("[data-projects]")) setTab("work"); });
