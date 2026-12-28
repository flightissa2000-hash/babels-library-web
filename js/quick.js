/* The quick panel (Android): the face in the top bar opens Wi-Fi, volume, brightness and battery, and your other apps'
   notifications, in the same pop-up the profile picker used. (Switching profiles is in Settings → Profiles now.)
   The iPhone web app keeps the face as the profile picker. */
(() => {
  if (typeof A === "undefined" || !A || !A.quickStatus || (typeof WEB !== "undefined" && WEB)) return;
  let box = null, timer = null, st = {};
  const ago = (ms) => { const s = (Date.now() - ms) / 1000; return s < 60 ? "now" : s < 3600 ? Math.round(s / 60) + " min" : s < 86400 ? Math.round(s / 3600) + " h" : Math.round(s / 86400) + " d"; };
  const read = () => { try { st = JSON.parse(A.quickStatus()); } catch (e) { st = {}; } return st; };

  const dexOn = () => { try { return !!A.isDex(); } catch (e) { return false; } };
  // the battery tile: tap = power saving on/off (Android's own page when Babel isn't allowed to), hold = the battery page
  function saver() {
    const want = !read().battery?.saver;
    if (!A.setSaver(want)) { toast("Switch it on this page: Babel hasn't been allowed to do it itself"); return A.openSystem("saver"); }
    let n = 0;
    const look = () => {
      if (!!read().battery?.saver === want) { paint(false); return toast(want ? "Power saving on" : "Power saving off"); }
      if (++n < 6) return setTimeout(look, 300);
      A.setSaver(!want);                 // (refused: don't leave it waiting to happen later)
      paint(false);
      toast(st.battery?.charging ? "Your phone won't change that while it's charging" : "Your phone didn't change it: here's its own page");
      if (!st.battery?.charging) A.openSystem("saver");
    };
    setTimeout(look, 250);
  }
  // holding a tile
  let holdT = 0, pressing = false, held = false, startXY = [0, 0];
  const HOLD = { "data-qp-saver": "battery", "data-qp-dex": "cast" };
  const letGo = () => { clearTimeout(holdT); pressing = false; };
  document.addEventListener("pointerdown", (e) => {
    held = false;
    const el = box && box.contains(e.target) ? e.target.closest("[data-qp-saver],[data-qp-dex]") : null;
    if (!el) return;
    pressing = true; startXY = [e.clientX, e.clientY];
    const what = HOLD[Object.keys(HOLD).find((k) => el.hasAttribute(k))];
    clearTimeout(holdT);
    holdT = setTimeout(() => { held = true; A.openSystem(what); }, 500);
  }, true);
  document.addEventListener("pointermove", (e) => { if (pressing && Math.hypot(e.clientX - startXY[0], e.clientY - startXY[1]) > 12) clearTimeout(holdT); }, true);
  document.addEventListener("pointerup", letGo, true);
  document.addEventListener("pointercancel", letGo, true);
  document.addEventListener("contextmenu", (e) => { if (e.target.closest?.(".qp-tile")) e.preventDefault(); });

  function tiles() {
    const w = st.wifi || {}, b = st.battery || {}, br = st.bright || {}, r = st.ring || {};
    const bars = w.connected ? "▂▄▆█".slice(0, Math.max(1, w.bars)) : "";
    return `<div class="qp-tiles">
      <button class="qp-tile ${w.connected ? "on" : ""}" data-qp-sys="wifi"><i>📶</i><b>Wi-Fi</b><small>${w.connected ? `Connected ${bars}` : w.on ? "Not connected" : "Off"}</small></button>
      <button class="qp-tile ${st.cell && !w.connected ? "on" : ""}" data-qp-sys="internet"><i>🌐</i><b>Internet</b><small>${w.connected ? "Over Wi-Fi" : st.cell ? "Mobile data" : st.online ? "Online" : "Offline"}</small></button>
      <button class="qp-tile ${b.saver ? "on" : ""}" data-qp-saver aria-pressed="${!!b.saver}" aria-label="Power saving. Hold for the battery page"><i>${b.charging ? "⚡" : "🔋"}</i><b>${b.level >= 0 ? b.level + "%" : "Battery"}</b><small>${b.saver ? "Power saving" : b.charging ? "Charging" : "Saving off"}</small></button>
      <button class="qp-tile ${br.auto ? "on" : ""}" data-qp-auto><i>🔆</i><b>Auto</b><small>${br.auto ? "Brightness auto" : "Brightness manual"}</small></button>
      ${st.samsung ? `<button class="qp-tile wide ${dexOn() ? "on" : ""}" data-qp-dex aria-label="Samsung DeX. Hold for screen casting"><i>🖥</i><b>DeX</b><small>${dexOn() ? "On" : "Tap to start"}</small></button>` : ""}
      ${window.Remote && S.conn.token ? `<button class="qp-tile wide" data-remote><i>📺</i><b>The computer</b><small>What's playing there</small></button>` : ""}
    </div>`;
  }
  function sliders() {
    const m = st.music || { v: 0, max: 15 }, r = st.ring || { v: 0, max: 7 }, br = st.bright || { v: .5 };
    return `<div class="qp-sliders">
      <label class="qp-sl"><i>🔊</i><span>Media</span><input type="range" min="0" max="${m.max}" value="${m.v}" data-qp-vol="music"></label>
      <label class="qp-sl"><i>${r.mode === "silent" ? "🔕" : r.mode === "vibrate" ? "📳" : "🔔"}</i><span>Ringer</span><input type="range" min="0" max="${r.max}" value="${r.v}" data-qp-vol="ring"></label>
      <label class="qp-sl"><i>☀</i><span>Brightness</span><input type="range" min="2" max="100" value="${Math.round((br.v || .5) * 100)}" data-qp-bright></label>
      ${br.system === false ? `<p class="qp-note">This changes Babel's screen only. <button class="linkish" data-qp-sys="write" type="button">Let it change the whole phone…</button></p>` : ""}
    </div>`;
  }
  function notifsHtml() {
    if (!st.notifAccess) return `<div class="qp-nacc"><b>Your notifications, here</b><small>Android needs you to switch this on for Babel (Notification access). Nothing is kept or sent anywhere.</small><button class="btn sm primary" data-qp-sys="notif" type="button">Allow notification access…</button></div>`;
    let list = []; try { list = JSON.parse(A.notifs()); } catch (e) {}
    if (!list.length) return `<p class="qp-none">No notifications.</p>`;
    return `${list.some((n) => n.clear) ? `<button class="linkish qp-clearall" data-qp-clearall type="button">Clear all</button>` : ""}<div class="qp-list">${list.map((n) => `<div class="qp-n">
        <button class="qp-nb" data-qp-open="${esc(n.key)}" type="button"><img alt="" src="/pkgicon?p=${encodeURIComponent(n.pkg)}" onerror="this.remove()"><span><small>${esc(n.app)} · ${esc(ago(n.when))}</small><b>${esc(n.title)}</b>${n.text ? `<em>${esc(n.text.slice(0, 160))}</em>` : ""}</span></button>
        <button class="qp-x" data-qp-clear="${esc(n.key)}" type="button" aria-label="${n.clear ? "Clear" : "Hide"}">✕</button></div>`).join("")}</div>`;
  }
  function paint(full) {
    if (!box) return;
    read();
    const me = typeof Prof !== "undefined" && Prof.me ? Prof.me() : null;
    if (full) {
      box.querySelector(".ka-card").innerHTML = `<div class="qp-head"><span class="qp-face">${esc(me ? me.face : "☺")}</span><span><b>${esc(me ? me.name : "Quick settings")}</b><small>${esc(new Date().toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" }))}</small></span><button class="qp-gear" data-qp-set type="button" aria-label="Settings"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1"/><circle cx="12" cy="12" r="6.4"/></svg></button><button class="qp-close" data-qp-close type="button" aria-label="Close">✕</button></div>
        <div id="qpTiles">${tiles()}</div><div id="qpSliders">${sliders()}</div>
        <h4 class="qp-h">Notifications</h4><div id="qpNotifs">${notifsHtml()}</div>`;
    } else {
      // (while it's open: the tiles and the list kept fresh; the sliders left alone while one is being dragged)
      if (!pressing) box.querySelector("#qpTiles").innerHTML = tiles();      // (a tile being pressed stays put)
      if (!box.querySelector("#qpSliders input:active")) box.querySelector("#qpSliders").innerHTML = sliders();
      box.querySelector("#qpNotifs").innerHTML = notifsHtml();
    }
  }
  function openPanel() {
    if (box) return close();
    box = document.createElement("div");
    box.className = "keep-ask qp";
    box.innerHTML = `<div class="ka-card" role="dialog" aria-label="Quick settings"></div>`;
    document.body.append(box);
    paint(true);
    timer = setInterval(() => { if (box && !document.hidden) paint(false); }, 4000);
  }
  function close() { clearInterval(timer); if (box) box.remove(); box = null; }

  // the face: this panel (capture: before the old profile picker's handler)
  document.addEventListener("click", (e) => {
    const t = e.target;
    if (t.closest?.("#profChip")) { e.stopImmediatePropagation(); e.preventDefault(); return openPanel(); }
    if (!box || !box.contains(t)) return;
    if (t.closest("[data-remote]")) { close(); return Remote.open(); }
    if (t.closest("[data-qp-set]")) { close(); return setTab("settings"); }
    if (t === box || t.closest("[data-qp-close]")) return close();
    if (t.closest("[data-qp-saver],[data-qp-dex]")) {
      if (held) { held = false; return; }
      if (t.closest("[data-qp-saver]")) return saver();
      if (dexOn()) return toast("DeX is already on");
      return A.startDex();
    }
    const sys = t.closest("[data-qp-sys]"); if (sys) return A.openSystem(sys.dataset.qpSys);
    if (t.closest("[data-qp-auto]")) { if (!A.setAutoBrightness(!(st.bright || {}).auto)) A.openSystem("write"); return paint(false); }
    const o = t.closest("[data-qp-open]"); if (o) { if (A.openNotif(o.dataset.qpOpen)) close(); else toast("That one can't be opened from here"); return; }
    const c = t.closest("[data-qp-clear]"); if (c) { A.clearNotif(c.dataset.qpClear); return setTimeout(() => paint(false), 200); }
    if (t.closest("[data-qp-clearall]")) { let l = []; try { l = JSON.parse(A.notifs()); } catch (err) {} l.filter((n) => n.clear).forEach((n) => A.clearNotif(n.key)); return setTimeout(() => paint(false), 300); }
  }, true);
  let bT = 0;
  document.addEventListener("input", (e) => {
    if (!box || !box.contains(e.target)) return;
    const v = e.target.closest("[data-qp-vol]"); if (v) { if (!A.setVolume(v.dataset.qpVol, Number(v.value))) toast("Android won't change the ringer right now (Do Not Disturb?)"); return; }
    const b = e.target.closest("[data-qp-bright]"); if (b) { clearTimeout(bT); bT = setTimeout(() => A.setBrightness(Number(b.value) / 100), 40); }
  });
  window.Native.notifsChanged = () => { if (box) box.querySelector("#qpNotifs").innerHTML = (read(), notifsHtml()); };
  // Back closes it
  const back0 = window.Native.onBack;
  window.Native.onBack = () => { if (box) { close(); return true; } return back0 ? back0() : false; };
  const resume0 = window.Native.onResume;
  window.Native.onResume = () => { if (resume0) resume0(); if (box) paint(false); };      // (back from Android's own page: show what changed)
  // the face is always there on the phone (it's the quick panel now, not only for switching profiles)
  const show = () => { const c = $("#profChip"); if (c) { c.hidden = false; c.title = "Quick settings"; } };
  show();
  new MutationObserver(show).observe($("#profChip"), { attributes: true, attributeFilter: ["hidden"] });
  window.QuickPanel = { open: openPanel, close };
})();
