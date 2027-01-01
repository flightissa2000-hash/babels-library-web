/* Music on the phone: a jukebox. Albums are its selection strips (one per album, not every song), and a player that
   keeps going while you use the rest of the app: the small player on the right edge (minitape.js), and the full jukebox window with the
   record turning, shuffle, repeat (all or one) and a queue you can rearrange. Only songs on the phone play (like
   everything else, music is got from the computer first: ⬇ on an album or a song). */
const Jukebox = (() => {
  const J = { tracks: [], order: [], pos: 0, shuffle: false, repeat: "off", ...load("jukebox.json", {}) };
  const audio = new Audio();
  audio.preload = "auto";
  let albumsNow = [];
  const fmt = (s) => { s = Math.max(0, Math.floor(s || 0)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
  const keep = () => store("jukebox.json", { tracks: J.tracks, order: J.order, pos: J.pos, shuffle: J.shuffle, repeat: J.repeat });
  const cur = () => S.items[J.tracks[J.order[J.pos]]];
  const shuffled = (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const albumKey = (it) => `${(it.album_artist || (it.authors || [])[0] || "Unknown artist").toLowerCase()}|${(it.album || "Singles").toLowerCase()}`;
  const trackOrder = (x, y) => (x.disc || 1) - (y.disc || 1) || (x.track || 999) - (y.track || 999) || String(x.title).localeCompare(String(y.title));

  function albums(items) {
    const m = new Map();
    for (const it of items) {
      if (it.kind !== "music") continue;
      const k = albumKey(it);
      if (!m.has(k)) m.set(k, { key: k, title: it.album || "Singles", artist: it.album_artist || (it.authors || [])[0] || "Unknown artist", year: it.year, tracks: [] });
      const a = m.get(k);
      a.tracks.push(it);
      if (it.has_cover && !a.cover) a.cover = it;
      a.year = a.year || it.year;
    }
    for (const a of m.values()) a.tracks.sort(trackOrder);
    return [...m.values()];
  }
  const playable = (it) => onPhone(it);
  const getting = (it) => !!S.downloads[it.id];

  /* ---------------- the Library's Music drawer (28 Dec 2026, the user's pick B): a rack of cassettes, spines out. A tap pulls one
     out where it stands. Albums, Artists or Songs; and All, or only what's on this phone ---------------- */
  const M = { tab: "albums", here: false, ...load("music-page.json", {}), open: "", artist: "", more: false };
  const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const GET = svg('<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>'), HERE = svg('<path d="M5 12l5 5 9-10"/>'), MORE = svg('<circle cx="5" cy="12" r="1.500"/><circle cx="12" cy="12" r="1.500"/><circle cx="19" cy="12" r="1.500"/>'), SHUF = svg('<path d="M3 7h3c5 0 7 10 12 10h3M3 17h3c2 0 3-1.500 4-3M14 9c1-1.300 2-2 4-2h3M18 4l3 3-3 3M18 14l3 3-3 3"/>');
  const by = (t) => t.album_artist || (t.authors || [])[0] || "Unknown artist";
  let songsNow = [];
  const count = (a) => a.tracks.filter(onPhone).length;
  const chip = (a) => { const n = a.tracks.length, h = count(a); return a.tracks.some(getting) ? `Getting, ${h} of ${n}` : h === n ? "On phone" : h ? `${h} of ${n}` : ""; };
  const artOf = (a) => (a.cover ? cover(a.cover, false) : `<span class="jx-vinyl"></span>`);
  function songRow(t, i, attr, small) {
    const h = onPhone(t);
    return `<li class="${h ? "" : "off"}" data-jx-id="${t.id}"><button class="jx-trk" ${attr}="${i}">${small ? `<span class="jx-sm">${t.has_cover ? cover(t, false) : `<span class="jx-vinyl"></span>`}</span><span class="tt"><b>${esc(t.title)}</b><small>${esc(by(t))}</small></span>` : `<span class="tn">${t.track || i + 1}</span><span class="tt">${esc(t.title)}</span>`}<span class="td">${t.duration ? fmt(t.duration) : ""}</span></button>
      ${h ? `<span class="jx-ok" title="On this phone">${HERE}</span>` : getting(t) ? `<span class="jx-ok way">…</span>` : t.has_file ? `<button class="jx-q" data-jx-one="${t.id}" aria-label="Get ${esc(t.title)} from the computer">${GET}</button>` : `<span class="jx-ok"></span>`}</li>`;
  }
  function spine(a) {
    const i = albumsNow.push(a) - 1, on = M.open === a.key, c = chip(a);
    return `<div class="jx-tape${on ? " out" : ""}"><button class="jx-spine" data-jx-spine="${i}" aria-expanded="${on}" style="--c:${colorFor(a.cover || a.tracks[0])}"><span class="jx-sm">${artOf(a)}</span><span class="jx-st"><b>${esc(a.title)}</b><small>${esc(a.artist)}</small></span><em class="jx-chip"${c ? "" : " hidden"}>${c}</em></button>${on ? pulled(a, i) : ""}</div>`;
  }
  function pulled(a, i) {
    const n = a.tracks.length, h = count(a), miss = a.tracks.filter((t) => !onPhone(t) && !getting(t) && t.has_file).length, list = M.here ? a.tracks.filter(onPhone) : a.tracks;
    return `<div class="jx-pulled" data-jx-in="${i}"><div class="jx-ph"><span class="jx-pc">${artOf(a)}</span><div><h3>${esc(a.title)}</h3><p>${esc(a.artist)}${a.year ? `, ${esc(a.year)}` : ""}</p><p class="jx-pn">${h === n ? "On this phone" : h ? `${h} of ${n} on this phone` : "On the computer"}</p></div></div>
      <div class="jx-pb"><button class="btn primary" data-jx-a="play">Play</button><button class="btn" data-jx-a="shuffle">Shuffle</button><button class="btn" data-jx-more aria-expanded="${M.more}" aria-label="More">${MORE}</button></div>
      ${M.more ? `<div class="jx-pm"><button data-jx-a="next">Play it next</button><button data-jx-a="queue">Add to the queue</button>${window.Remote && S.conn.token ? `<button data-jx-a="pc">Play it on the computer</button>` : ""}</div>` : ""}
      ${miss ? `<button class="btn jx-getall" data-jx-a="get">${GET}${h ? (miss === 1 ? "Get the last song" : `Get the other ${miss}`) : "Get it from the computer"}</button>` : ""}
      <ol class="jx-tracks">${list.map((t) => songRow(t, a.tracks.indexOf(t), "data-jx-t")).join("")}</ol></div>`;
  }
  function html(groups) {
    albumsNow = []; songsNow = [];
    const items = [...new Set(groups.flatMap(([, l]) => l))], every = albums(items), list = M.here ? every.filter(count) : every;
    let body = "";
    if (M.tab === "songs") {
      songsNow = items.filter((t) => t.kind === "music" && (!M.here || onPhone(t))).sort((a, b) => String(a.title).localeCompare(String(b.title), undefined, { sensitivity: "base", numeric: true }));
      body = `<ol class="jx-tracks jx-songs">${songsNow.slice(0, S.limit).map((t, i) => songRow(t, i, "data-jx-s", true)).join("")}</ol>${songsNow.length > S.limit ? `<button class="btn more" id="more">Show more</button>` : ""}`;
    } else if (M.tab === "artists") {
      const m = new Map(); for (const a of list) { const k = a.artist.toLowerCase(); if (!m.has(k)) m.set(k, []); m.get(k).push(a); }
      body = `<div class="jx-arts">${[...m].sort(([a], [b]) => a.localeCompare(b)).map(([k, l]) => { const on = M.artist === k, two = [l.find((a) => a.cover) || l[0]]; const z = l.find((a) => a !== two[0]); if (z) two.push(z);
        return `<section class="${on ? "on" : ""}"><button class="jx-art1" data-jx-artist="${esc(k)}" aria-expanded="${on}"><span class="jx-two">${two.reverse().map((a) => `<i>${artOf(a)}</i>`).join("")}</span><span class="jx-st"><b>${esc(l[0].artist)}</b><small>${l.length === 1 ? esc(l[0].title) : `${l.length} albums`}</small></span></button>${on ? `<div class="jx-rack">${l.map(spine).join("")}</div>` : ""}</section>`; }).join("")}</div>`;
    } else {
      const seen = new Set(); let last = null;
      body = `<div class="jx-rack">${groups.map(([name, l]) => {
        const g = albums(l).map((a) => list.find((x) => x.key === a.key)).filter((a) => a && !seen.has(a.key)); g.forEach((a) => seen.add(a.key)); if (!g.length) return "";
        // (a group that is just its one album needs no label)
        const label = g.length === 1 && String(name).toLowerCase() === g[0].title.toLowerCase() ? "" : name, h = label && label !== last ? `<h4>${esc(label)}</h4>` : ""; last = label; return h + g.map(spine).join("");
      }).join("")}</div>`;
    }
    const none = M.tab === "songs" ? !songsNow.length : !list.length;
    return `<div class="jx-page"><div class="jx-seg" role="group" aria-label="Show">${[["albums", "Albums"], ["artists", "Artists"], ["songs", "Songs"]].map(([k, n]) => `<button data-jx-tab="${k}" aria-pressed="${M.tab === k}">${n}</button>`).join("")}</div>
      <div class="jx-line"><div class="jx-seg" role="group" aria-label="Which music">${[["", "All"], ["1", "On this phone"]].map(([k, n]) => `<button data-jx-here="${k}" aria-pressed="${M.here === !!k}">${n}</button>`).join("")}</div><button class="jx-mix" data-jx-all aria-label="Shuffle everything on this phone">${SHUF}</button></div>
      ${none ? `<p class="empty">${M.here ? "No music on this phone yet. Get an album under All." : "No music yet."}</p>` : body}</div>`;
  }
  /* downloads moving: each cassette says how many of its songs are here */
  let drew = "";
  function paintDl() {
    document.querySelectorAll("[data-jx-spine]").forEach((el) => { const a = albumsNow[+el.dataset.jxSpine], c = el.querySelector(".jx-chip"); if (!a) return; const t = chip(a); if (c.textContent !== t) { c.textContent = t; c.hidden = !t; } });
    // (a song that has just arrived gets its tick)
    const now = [...document.querySelectorAll("[data-jx-id]")].map((el) => { const t = S.items[el.dataset.jxId]; return t ? (onPhone(t) ? 2 : getting(t) ? 1 : 0) : 0; }).join("");
    if (drew && now.length === drew.length && now !== drew && $("#sheet").hidden && !Reader.open && document.activeElement?.tagName !== "INPUT") { drew = ""; return render(); }
    drew = now;
  }
  const paintNow = () => { const t = cur(); document.querySelectorAll("[data-jx-id]").forEach((el) => el.classList.toggle("now", !!t && el.dataset.jxId === String(t.id))); };
  const controls = (big) => `<button class="jx-b ${J.shuffle ? "on" : ""}" data-jx="shuffle" aria-label="Shuffle">⤨</button><button class="jx-b" data-jx="prev" aria-label="Previous">⏮</button>
    <button class="jx-b jx-play" data-jx="toggle" aria-label="Play or pause">${audio.paused ? "▶" : "❚❚"}</button><button class="jx-b" data-jx="next" aria-label="Next">⏭</button>
    <button class="jx-b ${J.repeat !== "off" ? "on" : ""}" data-jx="repeat" aria-label="Repeat">${J.repeat === "one" ? "🔂" : "🔁"}</button>${big ? "" : ""}`;

  /* an album: its songs, play / shuffle / play next / add to queue */
  function openAlbum(a) {
    const sh = $("#sheet");
    const missing = a.tracks.filter((t) => !onPhone(t) && !getting(t) && t.has_file).length;
    sh.innerHTML = `<div class="sheet-bar"><button class="back" data-close>‹</button><h2>${esc(a.title)}</h2></div>
      <div class="it-body jx-album"><div class="jx-ahead"><span class="jx-art big">${a.cover ? cover(a.cover, false) : `<span class="jx-vinyl"></span>`}</span>
        <div><h3>${esc(a.title)}</h3><p class="hint">${esc(a.artist)}${a.year ? " · " + esc(a.year) : ""} · ${a.tracks.length} songs</p>
        <div class="btns"><button class="btn primary" data-jx-a="play">▶ Play</button><button class="btn" data-jx-a="shuffle">⤨ Shuffle</button></div>
        <div class="btns"><button class="btn sm" data-jx-a="next">Play next</button><button class="btn sm" data-jx-a="queue">＋ Queue</button>${window.Remote && S.conn.token ? `<button class="btn sm" data-jx-a="pc">🖥 Play on the computer</button>` : ""}</div>
        ${missing ? `<div class="btns"><button class="btn sm" data-jx-a="get">⬇ Get ${missing === a.tracks.length ? "the album" : `the other ${missing}`} from the computer</button></div>` : ""}</div></div>
        <ol class="jx-tracks">${a.tracks.map((t, i) => `<li class="${playable(t) ? "" : "off"}"><button class="jx-trk" data-jx-t="${i}"><span class="tn">${t.track || i + 1}</span><span class="tt">${esc(t.title)}</span><span class="td">${t.duration ? fmt(t.duration) : ""}${onPhone(t) ? " 📱" : getting(t) ? " ⏳" : ""}</span></button>
          ${playable(t) ? `<button class="jx-q" data-jx-tq="${i}" aria-label="Add to queue">＋</button>` : getting(t) ? "" : `<button class="jx-q" data-jx-tget="${i}" aria-label="Get from the computer">⬇</button>`}</li>`).join("")}</ol>
        <p class="hint">📱 on this phone. Songs play from the phone only: ⬇ gets one (or the whole album) from your computer.</p></div>`;
    sh.hidden = false; sh.scrollTop = 0;
    sh.dataset.jxAlbum = a.key;
    openAlbum.a = a;
  }

  /* the full jukebox window: the record, the controls, the queue */
  function openNow() {
    const sh = $("#sheet"), t = cur();
    const up = J.order.slice(J.pos + 1).map((i, k) => ({ it: S.items[J.tracks[i]], n: J.pos + 1 + k })).filter((x) => x.it);
    const queue = up.length ? `<ol class="jx-queue">${up.map((x) => `<li><button class="jx-qgo" data-jx-jump="${x.n}"><b>${esc(x.it.title)}</b><small>${esc(x.it.album || "")}</small></button>
          <button class="jx-q" data-jx-up="${x.n}" aria-label="Move up">▲</button><button class="jx-q" data-jx-del="${x.n}" aria-label="Remove">✕</button></li>`).join("")}</ol><button class="btn" data-jx="clear">Clear</button>` : `<p>Nothing queued. Add albums or songs with ＋.</p>`;
    sh.innerHTML = t ? Tape.win({ who: "jx", close: "data-close", kind: "Music", title: t.title || "", by: t.album_artist || (t.authors || [])[0] || "", part: t.album || "", playing: !audio.paused, seek: "jxSeek", now: "jxAt", end: "jxDur", max: audio.duration, at: audio.currentTime,
      keys: [{ at: `data-jx="prev"`, ic: "prev", say: "Previous song" }, { at: `data-jx="toggle"`, ic: audio.paused ? "play" : "pause", say: audio.paused ? "Play" : "Pause" }, { at: `data-jx="next"`, ic: "next", say: "Next song" }],
      foot: [[`data-jx="shuffle"`, "Shuffle", J.shuffle], [`data-jx="repeat"`, J.repeat === "one" ? "Repeat one" : "Repeat", J.repeat !== "off"], ["nap", "Sleep", !!(window.Nap && Nap.on)], [`data-jx="stop"`, "Stop"]],
      panels: { nap: { title: "Stop playing after", html: window.Nap ? Nap.row("song") : "" }, list: { title: `Up next${J.shuffle ? " (shuffled)" : ""}`, html: queue } } })
      : `<div class="sheet-bar"><button class="back" data-close>‹</button><h2>Music</h2></div><p class="empty">Nothing playing.</p>`;
    if (t) { $("#jxAt").textContent = fmt(audio.currentTime); $("#jxDur").textContent = fmt(audio.duration); }
    sh.hidden = false;
    sh.dataset.jxNow = "1";
  }

  Tape.on("jx", () => { if ($("#sheet").dataset.jxNow) openNow(); });
  /* ---------------- playing ---------------- */
  function playList(list, start = 0, shuffle = J.shuffle) {
    list = list.filter(playable);
    if (!list.length) return toast("None of these songs are on the phone yet: open the album and ⬇ get them from the computer.");
    J.tracks = list.map((t) => t.id);
    J.shuffle = shuffle;
    const idx = J.tracks.map((_, i) => i);
    if (shuffle) { const first = start >= 0 ? Math.min(start, idx.length - 1) : Math.floor(Math.random() * idx.length); J.order = [first, ...shuffled(idx.filter((i) => i !== first))]; J.pos = 0; }
    else { J.order = idx; J.pos = Math.max(0, Math.min(start, idx.length - 1)); }
    loadTrack(true);
  }
  function enqueue(list, nextUp) {
    list = list.filter(playable);
    if (!list.length) return;
    if (!cur()) return playList(list, 0, false);
    const base = J.tracks.length;
    J.tracks.push(...list.map((t) => t.id));
    const add = list.map((_, i) => base + i);
    if (nextUp) J.order.splice(J.pos + 1, 0, ...add); else J.order.push(...add);
    changed();
    toast(nextUp ? "Plays next" : `Added ${list.length === 1 ? "“" + list[0].title + "”" : list.length + " songs"} to the queue`);
  }
  async function loadTrack(play) {
    const t = cur();
    if (!t) { audio.pause(); audio.removeAttribute("src"); return changed(); }
    if (!onPhone(t)) {          // (taken off the phone since it was queued: skipped)
      J.order.splice(J.pos, 1);
      if (J.pos >= J.order.length) { J.pos = 0; J.order = []; J.tracks = []; audio.pause(); audio.removeAttribute("src"); return changed(); }
      return loadTrack(play);
    }
    const src = (A && A.mediaUrl && A.mediaUrl(fileName(t))) || (A && A.mediaUrlAsync ? await A.mediaUrlAsync(fileName(t)) : "") || "/local/" + encodeURIComponent(fileName(t));
    if (cur() !== t) return;        // (stopped or skipped while it was being found)
    audio.src = src;
    if (play) audio.play().catch(() => {});
    change(t.id, { opened_at: now() });
    if ("mediaSession" in navigator) {
      try { navigator.mediaSession.metadata = new MediaMetadata({ title: t.title, artist: t.album_artist || (t.authors || [])[0] || "", album: t.album || "" }); } catch (e) {}
    }
    changed();
  }
  function next(auto) {
    if (!J.order.length) return;
    if (auto && J.repeat === "one" && !(window.Nap && Nap.on && Nap.atEnd())) { audio.currentTime = 0; audio.play().catch(() => {}); return; }
    const rest = auto && window.Nap && Nap.atEnd();        // (the sleep timer: the next song waits, not playing)
    if (J.pos < J.order.length - 1) { J.pos++; return loadTrack(!rest); }
    if (J.repeat === "all") { J.pos = 0; if (J.shuffle) J.order = shuffled(J.order); return loadTrack(!rest); }
    if (auto) { audio.pause(); changed(); }
  }
  function prev() {
    if (audio.currentTime > 3 || J.pos === 0) { audio.currentTime = 0; return; }
    J.pos--; loadTrack(true);
  }
  function toggle() {
    if (!cur()) return;
    if (!audio.src) return loadTrack(true);
    audio.paused ? audio.play().catch(() => {}) : audio.pause();
  }
  function setShuffle(on) {
    J.shuffle = on;
    if (J.order.length) {
      const done = J.order.slice(0, J.pos + 1), rest = J.order.slice(J.pos + 1);
      J.order = [...done, ...(on ? shuffled(rest) : rest.sort((a, b) => a - b))];
    }
    toast(on ? "Shuffle on" : "Shuffle off");
    changed();
  }
  function changed() {
    keep();
    note();
    paintNow();
    paintBar();
    if (!$("#sheet").hidden && $("#sheet").dataset.jxNow) openNow();
  }
  /* the phone's media notification: ⏮ ⏯ ⏭ ✕ */
  function note() {
    const t = cur();
    if (!t) return Media.hide(self);
    Media.show(self, { title: t.title || "", artist: [t.album_artist || (t.authors || [])[0], t.album].filter(Boolean).join(" · "), kind: "music", playing: !audio.paused });
  }
  const self = {
    command(cmd) {
      if (cmd === "toggle") toggle();
      else if (cmd === "play") { if (audio.paused) toggle(); }
      else if (cmd === "pause") { if (!audio.paused) audio.pause(); }
      else if (cmd === "next" || cmd === "fwd") next();
      else if (cmd === "prev" || cmd === "back") prev();
      else if (cmd === "stop") stop();
    },
  };
  // (load() after the src goes: the player lets go of the song completely, rather than holding it paused)
  function stop() { J.tracks = []; J.order = []; J.pos = 0; audio.pause(); audio.removeAttribute("src"); audio.load(); changed(); }
  /* the small player (minitape.js); while you read, a little record in the corner (#jxBar) */
  function paintBar() {
    let b = $("#jxBar");
    const t = cur(), by = t ? t.album_artist || (t.authors || [])[0] || "" : "";
    if (window.MiniTape) { MiniTape.put("jx", t ? { title: t.title || "", by, hue: (t.title || "") + by, playing: !audio.paused, song: true, do: { toggle, back: prev, fwd: () => next(), full: openNow, stop: eject } } : null); far(); }
    if (!t) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement("div"); b.id = "jxBar"; b.className = "jx-bar"; document.body.append(b); }
    b.innerHTML = `<button class="jx-puck ${audio.paused ? "" : "spin"}" data-jx-puck aria-label="Music controls">${t.has_cover ? cover(t, false) : `<span class="jx-vinyl"></span>`}</button><small class="jx-rtitle">${esc(t.title)}</small>
      <button class="jx-b jx-replay" data-jx="replay" aria-label="Play this song again">↺</button>
      <button class="jx-b" data-jx="prev" aria-label="Previous">⏮</button><button class="jx-b jx-play" data-jx="toggle" aria-label="Play or pause">${audio.paused ? "▶" : "❚❚"}</button><button class="jx-b" data-jx="next" aria-label="Next">⏭</button><button class="jx-b jx-stop" data-jx="stop" aria-label="Stop">■</button>`;
  }
  const far = () => { if (window.MiniTape) MiniTape.tick("jx", audio.currentTime || 0, audio.duration ? audio.currentTime / audio.duration : 0); };
  /* ejected from the small player: what brings the queue back as it was */
  function eject() {
    const was = { tracks: J.tracks, order: J.order, pos: J.pos }, at = audio.currentTime || 0, on = !audio.paused; stop();
    return async () => { if (cur()) return; Object.assign(J, was); await loadTrack(false); const go = () => { try { audio.currentTime = at; } catch (e) {} if (on) audio.play().catch(() => {}); }; if (audio.readyState >= 1) go(); else audio.addEventListener("loadedmetadata", go, { once: true }); };
  }
  let fold = null;
  function foldLater() { clearTimeout(fold); fold = setTimeout(() => { const b = $("#jxBar"); if (b) b.classList.remove("open"); }, 5000); }

  audio.addEventListener("ended", () => next(true));
  audio.addEventListener("play", () => { if (typeof Listen !== "undefined") try { Listen.pause(); } catch (e) {} changed(); });       // (one thing at a time)
  audio.addEventListener("pause", changed);
  audio.addEventListener("error", () => { if (cur()) { toast(onPhone(cur()) ? "That song couldn't be played." : "Can't reach your computer to stream that song."); } });
  audio.addEventListener("timeupdate", () => {
    far();
    const b = $("#jxBar"); if (b) b.style.setProperty("--jp", (audio.duration ? (audio.currentTime / audio.duration) * 100 : 0).toFixed(1) + "%");
    const sk = $("#jxSeek");
    if (sk && document.activeElement !== sk) { sk.max = audio.duration || 0; sk.value = audio.currentTime; $("#jxAt").textContent = fmt(audio.currentTime); $("#jxDur").textContent = fmt(audio.duration); }
  });
  if ("mediaSession" in navigator) {
    try {
      navigator.mediaSession.setActionHandler("play", toggle); navigator.mediaSession.setActionHandler("pause", toggle);
      navigator.mediaSession.setActionHandler("nexttrack", () => next()); navigator.mediaSession.setActionHandler("previoustrack", prev);
    } catch (e) {}
  }

  document.addEventListener("click", (e) => {
    const t = e.target;
    const save = () => { store("music-page.json", { tab: M.tab, here: M.here }); S.limit = 60; render(); };
    const tb = t.closest("[data-jx-tab]"); if (tb) { M.tab = tb.dataset.jxTab; return save(); }
    const hr = t.closest("[data-jx-here]"); if (hr) { M.here = !!hr.dataset.jxHere; return save(); }
    const sp = t.closest("[data-jx-spine]"); if (sp) { const a = albumsNow[+sp.dataset.jxSpine]; if (!a) return; M.open = M.open === a.key ? "" : a.key; M.more = false; render(); return hold(`[data-jx-spine][aria-expanded=true]`); }
    const ar = t.closest("[data-jx-artist]"); if (ar) { M.artist = M.artist === ar.dataset.jxArtist ? "" : ar.dataset.jxArtist; M.open = ""; render(); return hold(`[data-jx-artist][aria-expanded=true]`); }
    if (t.closest("[data-jx-more]")) { M.more = !M.more; return render(); }
    const g1 = t.closest("[data-jx-one]"); if (g1) { getFile(S.items[g1.dataset.jxOne]); return setTimeout(render, 500); }
    const s1 = t.closest("[data-jx-s]"); if (s1) { const x = songsNow[+s1.dataset.jxS]; if (!playable(x)) return toast(getting(x) ? "Still coming from the computer…" : "Not on the phone yet: the arrow gets it from the computer."); const l = songsNow.filter(playable); return playList(l, l.indexOf(x), false); }
    if (t.closest("[data-jx-all]")) { const all = albums(Object.values(S.items)).flatMap((a) => a.tracks); return playList(all, -1, true); }
    if (t.closest("[data-jx-open]")) return openNow();
    const box = t.closest("[data-jx-in]"), a = box ? albumsNow[+box.dataset.jxIn] : openAlbum.a, again = () => (box ? render() : openAlbum(a));
    const aa = t.closest("[data-jx-a]");
    if (aa && a && aa.dataset.jxA === "get") { a.tracks.filter((x) => !onPhone(x) && !getting(x) && x.has_file).forEach((x) => getFile(x, true)); toast("Getting the songs from your computer…"); return setTimeout(again, 600); }
    if (aa && a && aa.dataset.jxA === "pc") return Remote.songs(a.tracks.map((x) => x.id));
    if (aa && a) { const k = aa.dataset.jxA; return k === "play" ? playList(a.tracks, 0, false) : k === "shuffle" ? playList(a.tracks, -1, true) : enqueue(a.tracks, k === "next"); }
    const tg = t.closest("[data-jx-tget]"); if (tg && a) { getFile(a.tracks[Number(tg.dataset.jxTget)]); return setTimeout(again, 600); }
    const tr = t.closest("[data-jx-t]");
    if (tr && a) { const x = a.tracks[Number(tr.dataset.jxT)]; if (!playable(x)) return toast(getting(x) ? "Still coming from the computer…" : "Not on the phone yet: the arrow gets it from the computer."); return playList(a.tracks, a.tracks.filter(playable).indexOf(x), false); }
    const tq = t.closest("[data-jx-tq]"); if (tq && a) return enqueue([a.tracks[Number(tq.dataset.jxTq)]], false);
    const j = t.closest("[data-jx-jump]"); if (j) { Tape.shut("jx"); J.pos = Number(j.dataset.jxJump); return loadTrack(true); }
    const up = t.closest("[data-jx-up]");
    if (up) { const n = Number(up.dataset.jxUp); if (n > J.pos + 1) { [J.order[n - 1], J.order[n]] = [J.order[n], J.order[n - 1]]; changed(); } return; }
    const dl = t.closest("[data-jx-del]"); if (dl) { J.order.splice(Number(dl.dataset.jxDel), 1); return changed(); }
    // reading: the bar is a little record in the corner; a tap opens its controls, which fold away again by themselves
    if (t.closest("[data-jx-puck]")) { const b = $("#jxBar"); b.classList.toggle("open"); return foldLater(); }
    if (t.closest("#jxBar")) foldLater();
    const c = t.closest("[data-jx]");
    if (!c) return;
    const k = c.dataset.jx;
    if (k === "toggle") toggle();
    else if (k === "replay") { audio.currentTime = 0; if (audio.paused) toggle(); }
    else if (k === "next") next();
    else if (k === "prev") prev();
    else if (k === "shuffle") setShuffle(!J.shuffle);
    else if (k === "repeat") { J.repeat = { off: "all", all: "one", one: "off" }[J.repeat]; toast({ off: "Repeat off", all: "Repeat all", one: "Repeat this song" }[J.repeat]); changed(); }
    else if (k === "clear") { J.order = J.order.slice(0, J.pos + 1); changed(); }
    else if (k === "stop") { stop(); if ($("#sheet").dataset.jxNow) closeSheet(); toast("Music stopped"); }
  });
  document.addEventListener("input", (e) => { if (e.target.id === "jxSeek") { audio.currentTime = Number(e.target.value); $("#jxAt").textContent = fmt(audio.currentTime); } });
  // the sheet closing: it's no longer the jukebox window or an album
  new MutationObserver(() => { const sh = $("#sheet"); if (sh && sh.hidden) { Tape.shut("jx"); delete sh.dataset.jxNow; delete sh.dataset.jxAlbum; } })
    .observe(document.getElementById("sheet") || document.body, { attributes: true, attributeFilter: ["hidden"] });
  setTimeout(paintBar, 500);           // (what was playing when the app closed: ready to carry on)

  // (something opened further up can push what you tapped off the screen: bring it back)
  function hold(q) { const el = document.querySelector(q); if (el) { const y = el.getBoundingClientRect().top; if (y < 60 || y > innerHeight * 0.55) $("#view").scrollTop += y - 90; } }
  /* a song opened from anywhere else (its details, search): plays its album from that song */
  function playItem(it) {
    const a = albums(Object.values(S.items)).find((x) => x.key === albumKey(it));
    const list = a ? a.tracks : [it];
    playList(list, Math.max(0, list.indexOf(it)), false);
  }
  function pauseForVideo() { if (!audio.paused) audio.pause(); }
  return { audio, album(it) { const a = albums(Object.values(S.items)).find((x) => x.tracks.some((t) => t.id === it.id)); if (a) openAlbum(a); }, html: (g) => { const h = html(g); drew = ""; setTimeout(paintNow, 0); return h; }, playItem, openNow, albums, paint: paintBar, note, pauseForVideo, paintDl, command: self.command };
})();
