/* The audio player's face: a cassette (the user's pick, 2026-12-27). One face for everything that's only sound: audiobooks
   and feed videos (listen.js) and music (jukebox.js). They keep their own playing; this draws the window and its panels
   (speed, sleep, what's in it), which open over the keys. */
window.Tape = (() => {
  const INK = [["#2f4a8f", "#ffd98a"], ["#7a3b2a", "#f2b56b"], ["#2c6a62", "#ffe9c2"], ["#5b3a7d", "#f0b7d3"], ["#8a2f3c", "#f6d9a0"], ["#3d5a33", "#e9dd9a"]];
  const look = (s) => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return INK[h % INK.length]; };
  const open = {};                    // which panel is open, by player
  const svg = (d, w = 26) => `<svg aria-hidden="true" width="${w}" height="${w}" viewBox="0 0 24 24" fill="currentColor">${d}</svg>`;
  const IC = { play: svg(`<path d="M7 4l13 8-13 8z"/>`, 34), pause: svg(`<rect x="6" y="4" width="4.5" height="16" rx="1"/><rect x="13.5" y="4" width="4.5" height="16" rx="1"/>`, 34),
    prev: svg(`<rect x="5" y="5" width="3" height="14"/><path d="M20 5v14L9 12z"/>`), next: svg(`<rect x="16" y="5" width="3" height="14"/><path d="M4 5v14l11-7z"/>`) };
  const key = (k, cls = "") => `<button class="tp-key ${cls}" ${k.at} aria-label="${k.say}">${IC[k.ic] || esc(k.t)}</button>`;
  /** o: who, close (attribute), kind, title, by, part, playing, seek/now/end (ids), max, at, keys [back, play, on], foot [[panel or attribute, label, on]], panels {name: {title, html}}, more */
  function win(o) {
    const [c, a] = look(o.title + o.by), p = o.panels[open[o.who]];
    return `<div class="tp ${o.playing ? "on" : ""}" style="--tc:${c};--ta:${a}">
      <div class="tp-top"><button class="tp-ib" ${o.close} aria-label="Close">⌄</button><b>${esc(o.kind)}</b>${o.panels.list ? `<button class="tp-ib" data-tp="list" data-who="${o.who}" aria-label="${esc(o.panels.list.title)}">☰</button>` : `<span class="tp-ib"></span>`}</div>
      <div class="tp-mid"><div class="tp-case"><div class="tp-label"><b>${esc(o.title)}</b><span>${esc(o.by)}</span></div><div class="tp-face"><div class="tp-win"><i class="tp-reel"><i></i></i><i class="tp-reel"><i></i></i></div></div><i class="tp-foot"></i></div>
        ${o.part ? `<p class="tp-part">${esc(o.part)}</p>` : ""}${o.note ? `<p class="tp-note">${o.note}</p>` : ""}
        <input type="range" id="${o.seek}" class="tp-seek" min="0" max="${o.max || 0}" step="1" value="${o.at || 0}" aria-label="Your place"><div class="tp-times"><span id="${o.now}"></span><span id="${o.end}"></span></div></div>
      <div class="tp-low"><div class="tp-keys">${key(o.keys[0])}${key(o.keys[1], "tp-pp")}${key(o.keys[2])}</div>
        <div class="tp-row">${o.foot.map(([at, t, on, say]) => `<button class="${on ? "on" : ""}" ${at.startsWith("data-") ? at : `data-tp="${at}" data-who="${o.who}"`}${say ? ` aria-label="${esc(say)}"` : ""}>${t}</button>`).join("")}</div>
        ${o.more ? `<div class="tp-more">${o.more}</div>` : ""}</div>
      ${p ? `<div class="tp-ask"><button class="tp-out" data-tp="" data-who="${o.who}" aria-label="Close"></button><section><h2>${esc(p.title)}</h2>${p.html}</section></div>` : ""}</div>`;
  }
  const draw = {};
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-tp]");
    if (!b) return;
    const w = b.dataset.who; open[w] = open[w] === b.dataset.tp ? "" : b.dataset.tp; if (draw[w]) draw[w]();
  });
  return { win, look, on(who, f) { draw[who] = f; }, shut(who) { const was = !!open[who]; open[who] = ""; return was; }, open: (who) => open[who] || "" };
})();
